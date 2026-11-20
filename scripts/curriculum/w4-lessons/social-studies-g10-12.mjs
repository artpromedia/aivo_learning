/**
 * Wave 4 lesson sources — Social Studies Grades 10–12 (`social-studies-g10-12`, Chrono).
 *
 * Covers 42 Grades 10–12 Social Studies skills (14 Grade 10 + 14 Grade 11 + 14 Grade 12)
 * across modern world history, U.S. history, constitutional law and civics,
 * macroeconomics and international trade, geospatial analysis, and young-adult
 * personal finance. Compiles into `social-studies-g10-lessons-fall-2026`,
 * `social-studies-g11-lessons-fall-2026`, and `social-studies-g12-lessons-fall-2026`.
 */

export const lessons = {
  // =========================================================================
  // GRADE 10 SOCIAL STUDIES (14 skills)
  // =========================================================================

  "aivo.social-studies.10.award-letter-real-cost": {
    materials: "financial aid offer worksheet, gift-aid versus loan sorting cards, and postsecondary budget calculator",
    stimulus:
      "Financial Aid Offer — Northbridge State University (1 Academic Year)\n• Billed Direct Costs: Tuition & mandatory fees $14,800 | On-campus housing & meals $11,600 (Subtotal: $26,400)\n• Estimated Indirect Costs: Books & supplies $1,200 | Transportation & personal expenses $2,400 (Subtotal: $3,600)\n• Total Cost of Attendance (COA): $30,000\n• Gift Aid (No Repayment): Federal Pell Grant $5,200 | Institutional Merit Scholarship $4,800 (Total Grants: $10,000)\n• Self-Help & Borrowing Options: Federal Direct Subsidized Loan $3,500 | Federal Direct Unsubsidized Loan $2,000 | Federal Work-Study $2,500 (earned via campus wages, not credited upfront)",
    teach:
      "A postsecondary financial aid letter mixes three very different categories of money under one headline total, so reading it like a budget starts by separating them cleanly. First, calculate the full Cost of Attendance (COA) by adding both billed direct charges—tuition, fees, housing, and meals—and indirect living costs such as books and transit ($30,000 at Northbridge State). Second, subtract only gift aid—grants and scholarships that never need to be repaid ($10,000)—to find the real yearly Net Price ($20,000). Third, treat student loans ($5,500) as postponed cost that accrues debt and treat work-study ($2,500) as future paycheck wages rather than upfront tuition discounts, so you can see both immediate cash outlay and future borrowing clearly.",
    guided: {
      prompt: "Using the Northbridge State University offer letter, what is the student's true yearly Net Price after subtracting only non-repayable gift aid from the full Cost of Attendance?",
      choices: [
        "$20,000, found by subtracting the $10,000 in Pell and merit grants from the $30,000 total Cost of Attendance.",
        "$12,000, found by subtracting grants, federal loans, and work-study together from the $30,000 total Cost of Attendance.",
        "$16,400, found by subtracting $10,000 in grants only from the $26,400 billed charges while dropping books and transit.",
      ],
      correct: 0,
      hint: "Add direct and indirect costs to get the $30,000 COA, then subtract only the grants and scholarships that never require repayment.",
    },
    practice: {
      prompt: "Crestline Technical Institute lists $9,400 for tuition and fees, $1,600 for tools and books, and $10,000 for off-campus living. The offer includes a $4,500 State Opportunity Grant, a $1,500 Employer Scholarship, and a $4,000 Federal Direct Loan. What is the real yearly cost after grants, and how should the loan be recorded?",
      choices: [
        "Real yearly cost is $11,000 after subtracting $10,000 in combined aid, leaving zero debt obligations after graduation.",
        "Real yearly cost is $19,000 because living expenses cannot be offset by state grants and only employer scholarships count.",
        "Real yearly cost is $15,000 after subtracting $6,000 in grants, with the $4,000 loan tracked separately as borrowed debt.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each line item from a postsecondary aid letter by how it affects a student's real yearly cost and borrowing.",
      pairs: [
        ["Federal Pell Grant and institutional merit scholarship", "Reduces real net price permanently"],
        ["Tuition, housing, meal plan, books, and transit", "Adds to total Cost of Attendance"],
        ["Federal Direct Subsidized and Unsubsidized Loans", "Covers bill now but adds future debt"],
        ["Federal Work-Study campus job allocation", "Earned gradually as wages during the term"],
      ],
    },
    check: {
      prompt: "Why do financial-aid advisors caution students against comparing colleges solely by the 'Remaining Balance' line printed at the bottom of an offer letter?",
      choices: [
        "Colleges are legally barred from listing institutional scholarships on an initial financial aid offer letter.",
        "Some offer letters subtract loans and parent borrowing to make the remaining gap appear smaller than the actual net price.",
        "Offer letters exclude tuition charges for first-year students until after the fall semester add-drop deadline passes.",
      ],
      correct: 1,
    },
    reteach:
      "Think of an aid letter as a three-column ledger rather than one blended subtraction problem. Column 1 holds every real expense for the year: tuition, fees, housing, food, books, and transportation. Column 2 holds free money you keep without paying back: federal grants, state grants, and scholarships. Subtract Column 2 from Column 1 to find the honest annual price tag. Column 3 lists how you might pay that price tag—savings, family cash, work-study wages, or loans—keeping every dollar you must pay back clearly separated from money that truly lowers the cost.",
    transfer: {
      setting: "Comparing two college offers",
      prompt: "College A has a $38,000 Cost of Attendance with $16,000 in grants and $5,500 in loans. College B has a $25,000 Cost of Attendance with $6,000 in grants and $3,500 in loans. Which option carries the lower true yearly net price?",
      choices: [
        "College B is $3,000 less expensive per year ($19,000 net price versus $22,000 net price at College A).",
        "College A is $10,000 less expensive per year because it awards $16,000 in grants compared with $6,000 at College B.",
        "Both colleges cost the same amount because College A offers $2,000 more in federal student loans than College B.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A senior receives an offer letter showing $28,500 in total costs, $8,500 in scholarships, $2,000 in work-study, and $5,500 in federal loans. Which summary accurately distinguishes what the year truly costs from how it is financed?",
      choices: [
        "The year costs $12,500 in net price because grants, work-study, and federal student loans all permanently erase billed tuition and housing.",
        "The year costs $28,500 in immediate out-of-pocket cash because institutional scholarships apply only after graduation upon full loan repayment.",
        "The year has a $20,000 net price after scholarships; using loans and work-study still leaves $12,500 in cash needed plus $5,500 owed later.",
      ],
      correct: 2,
      rubric: {
        what: "computing real yearly postsecondary cost from an aid letter and separating grants from loans and work-study",
        notYet: "Subtracts student loans or work-study as if they were free grants, or omits living costs when totaling annual expenses.",
        partly: "Subtracts grants from total Cost of Attendance accurately, but leaves loans and immediate cash costs blended together.",
        yes: "Accurately calculates total COA minus gift aid as net price and clearly separates borrowed loans, earned work-study, and remaining cash outlay.",
      },
    },
  },

  "aivo.social-studies.10.colonial-borders-conflicts": {
    materials: "1885 Berlin Conference and 1916 Sykes-Picot historical maps, current ethnolinguistic boundary overlays, and conflict evaluation matrix",
    stimulus:
      "Comparative Map Brief — Colonial Boundary Drawing & Postcolonial Disputes\n• Case 1 (1884–1885 Berlin Conference & Sahel/Horn of Africa): European diplomats partitioned African territories along geometric latitudes, rivers, and treaty lines negotiated in Europe without local representation. Groups such as the Somali-speaking population were split across British, Italian, French, and Ethiopian jurisdictions, while previously autonomous kingdoms were merged inside single colonies.\n• Case 2 (1916 Sykes-Picot Agreement & 1920 San Remo Mandates): British and French negotiators divided former Ottoman Arab provinces into mandate states (Iraq, Syria, Lebanon, Jordan, Palestine) prioritizing imperial oil routes, ports, and diplomatic spheres rather than existing religious, Kurdish, or tribal regions.\n• Analytical Caution: Post-independence leaders, Cold War superpower arms transfers, and local resource competition also intensified later conflicts along these borders.",
    teach:
      "When evaluating how a colonial-era border contributes to a modern conflict, geographers layer historical partition maps over contemporary demographic and political maps. In both the 1884–1885 Berlin Conference partition of Africa and the post-World War I Middle East mandates, imperial officials drew borders to satisfy European diplomatic bargains, trade corridors, and administrative convenience rather than local linguistic, ethnic, or economic ties. Those superimposed boundaries created two recurring fault lines after independence: partitioned peoples who lost cross-border grazing or family access and sought reunification, and diverse communities suddenly forced to contest control of one centralized state. Careful historical evaluation also tests the limits of the boundary explanation by weighing later political leadership, external intervention, and resource struggles alongside the original map.",
    guided: {
      prompt: "Compare the Berlin Conference and Sykes-Picot summaries in the map brief. What common geographic feature made both sets of colonial boundaries flashpoints after independence?",
      choices: [
        "Imperial officials negotiated the borders through local referendums that shifted lines every decade as populations moved.",
        "External powers drew geometric and strategic borders that split unified communities while grouping rival regions under one state.",
        "Colonial administrators eliminated all international boundaries in favor of open continental trade zones with no customs posts.",
      ],
      correct: 1,
      hint: "Look closely at who drew the borders in both cases and what happened to local linguistic or regional communities when the lines were finalized.",
    },
    practice: {
      prompt: "A researcher overlays a 1914 British colonial map of West Africa onto a present-day language and trade map and notices a straight-line border cutting directly across a historically unified farming region. Which conclusion best fits rigorous geographic analysis?",
      choices: [
        "The colonial border helps explain cross-border identity tensions, while post-independence politics and economics also shape current disputes.",
        "The straight-line colonial border proves that every political disagreement between the two states since 1960 stems from that single 1914 map alone.",
        "Because the colonial administration ended decades ago, the inherited border exercises zero continuing effect on local citizenship, tariffs, or trade.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cartographic observation to the analytical insight it provides when studying colonial borders and modern disputes.",
      pairs: [
        ["One ethnolinguistic group split across three modern states", "Partitioned community with cross-border reunification tensions"],
        ["Border drawn straight across seasonal pastoral grazing routes", "Disruption of traditional livelihoods and mobility"],
        ["Post-independence arms sales and disputed oil royalties", "Later political and economic factor amplifying border conflict"],
        ["1947 Radcliffe Line dividing Punjab and Bengal in five weeks", "Rapid imperial partition triggering mass displacement"],
      ],
    },
    check: {
      prompt: "After independence in the 1960s, why did the Organization of African Unity (OAU) generally agree to keep inherited colonial borders rather than redraw the entire continent?",
      choices: [
        "European armies still garrisoned every border crossing and legally prevented newly independent African parliaments from drafting updated regional maps.",
        "African leaders concluded that nineteenth-century colonial treaty maps already matched every precolonial kingdom with exact linguistic precision.",
        "Leaders feared reopening every boundary at once would spark widespread interstate wars across overlapping ethnic claims.",
      ],
      correct: 2,
    },
    reteach:
      "Use a three-step map check whenever a prompt asks how colonial borders shape a modern conflict. Step 1 (Historical Map): Identify who drew the boundary, when, and for what imperial purpose—such as river access, ports, or diplomatic compromise. Step 2 (Overlay Comparison): Compare that line with present-day ethnic, linguistic, religious, or economic maps to see where communities were split apart or pressed together. Step 3 (Judgment of Limits): State clearly what the border explains (structural tensions, minority status, disputed territory) and what it does NOT explain alone (later domestic policies, economic shocks, or foreign interventions).",
    transfer: {
      setting: "Model UN regional mediation",
      prompt: "In a Model UN briefing on the Kurdish population living across Turkey, Iraq, Syria, and Iran, a delegate cites the post-World War I Treaty of Lausanne and mandate borders. Which statement offers the strongest evidence-based evaluation?",
      choices: [
        "Post-1918 mandate treaties alone determine every modern alliance and border policy in the region regardless of recent constitutions or elections.",
        "Post-1918 borders explain why Kurdish communities became minorities in four states, while modern state policies and wars shaped later disputes.",
        "Because the Ottoman Empire dissolved over a century ago, mandate-era boundaries offer no meaningful background for contemporary autonomy claims.",
      ],
      correct: 1,
    },
    show: {
      prompt: "An editorial claims, 'Modern border conflicts in formerly colonized regions happen strictly because colonial maps drew bad lines.' Which evaluation best tests that claim using historical and current map evidence?",
      choices: [
        "Colonial borders created structural mismatches with communities, yet modern conflicts also reflect post-independence politics and resource competition.",
        "The editorial is completely right because once an imperial treaty map is drawn, successor governments can never negotiate regional borders or autonomy.",
        "The editorial is completely unfounded because imperial survey teams consistently mapped colonial borders strictly along pre-existing linguistic frontiers.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating how colonial-era boundaries contribute to a modern conflict alongside post-independence factors",
        notYet: "Treats colonial borders as either the sole automatic cause of conflict or entirely irrelevant without referencing map evidence.",
        partly: "Identifies how a colonial boundary split or merged communities on a map, but overlooks post-independence political or economic factors.",
        yes: "Uses historical and current map patterns to explain specific tensions created by colonial borders while carefully noting the limits of a single-cause explanation.",
      },
    },
  },

  "aivo.social-studies.10.crisis-cause-response": {
    materials: "1929–1933 and 2007–2010 macroeconomic timelines, policy response evidence tables, and cause-effect evaluation cards",
    stimulus:
      "Comparative Crisis Dossier — Great Depression (1929–1939) & Great Recession (2007–2010)\n• Great Depression Trigger & Amplification: Over-leveraged stock speculation (1929 crash), bank runs wiping out uninsured deposits (over 9,000 U.S. banks collapsed by 1933), and sharp contraction of the money supply drove unemployment to ~25%.\n  — Key Policy Response: Banking Act of 1933 created the Federal Deposit Insurance Corporation (FDIC) to insure deposits, paired with the 1933 Bank Holiday. Outcome evidence: Annual bank suspensions plunged from ~4,000 in 1933 to fewer than 60 in 1934, restoring depositor confidence, though full employment did not return until wartime mobilization.\n• 2008 Financial Crisis Trigger & Amplification: High-risk subprime mortgages bundled into complex mortgage-backed securities spread losses globally once U.S. housing prices fell in 2006–2007, freezing interbank credit after Lehman Brothers collapsed (Sept. 2008).\n  — Key Policy Response: Troubled Asset Relief Program (TARP, Oct. 2008) injected capital into major banks alongside Federal Reserve emergency liquidity and the 2009 American Recovery and Reinvestment Act (ARRA) fiscal stimulus. Outcome evidence: Banking system stabilized and GDP resumed growing in mid-2009, yet unemployment stayed above 8% through 2012 and critics noted homeowners received far less direct relief than large financial institutions.",
    teach:
      "Analyzing an economic crisis requires separating the underlying vulnerability that triggered the crash from the chain reaction that spread it, then judging any policy response against actual timing and outcome data. During the Great Depression, uninsured bank runs turned a stock crash into a monetary collapse until the 1933 Bank Holiday and FDIC deposit insurance broke the cycle of panic—proven by bank failures plunging from roughly 4,000 in 1933 to under 60 in 1934. In 2008, bundled subprime mortgages and frozen credit markets threatened another banking meltdown; emergency bank recapitalization (TARP), Federal Reserve lending, and the 2009 ARRA stimulus prevented a depression-scale banking collapse, yet labor-market recovery remained slow and sparked intense debate over moral hazard and unequal relief for borrowers.",
    guided: {
      prompt: "Review the Great Depression section of the crisis dossier. Which piece of timing and outcome evidence best demonstrates what the 1933 creation of the FDIC directly addressed?",
      choices: [
        "U.S. unemployment dropped immediately from 25% to below 4% within six months of the Banking Act of 1933.",
        "Stock market prices returned to their September 1929 peak by January 1934 without any changes to margin rules.",
        "Annual bank suspensions fell from roughly 4,000 in 1933 to fewer than 60 in 1934 as insured depositors stopped panic runs.",
      ],
      correct: 2,
      hint: "Check the specific outcome statistic recorded right after the Banking Act of 1933 and Bank Holiday took effect.",
    },
    practice: {
      prompt: "In 2008, why did defaults on U.S. subprime home mortgages quickly destabilize banks and credit markets far outside local U.S. housing markets?",
      choices: [
        "Federal banking statutes required every European central bank to buy foreclosed American residential lots and guarantee local county mortgages directly.",
        "Subprime loans were bundled into securitized assets held by leveraged global banks, spreading losses across interbank credit.",
        "Homeowners abruptly converted all checking accounts into physical gold coins, forcing international retail chains to suspend electronic card payments.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each historical crisis element to its proper analytical category (underlying cause, policy response, or measured limitation).",
      pairs: [
        ["Bundling high-risk subprime mortgages into leveraged securities", "Crisis cause (2008)"],
        ["Uninsured bank runs shrinking credit and household savings", "Crisis amplifier (1929–1933)"],
        ["FDIC deposit insurance and 2008 TARP capital injections", "Financial stabilization policy"],
        ["Unemployment lingering above 8% years after banks stabilized", "Documented policy limitation"],
      ],
    },
    check: {
      prompt: "When evaluating the 2008–2009 policy response (TARP and ARRA), which statement best balances documented achievements with documented criticisms?",
      choices: [
        "They stabilized banks and resumed GDP growth by mid-2009, yet job recovery and direct homeowner relief lagged behind.",
        "They erased every recessionary job loss across the economy within ninety days while keeping cumulative federal public debt completely flat.",
        "They failed to slow institutional bank panics, resulting in more than 4,000 U.S. commercial banks closing permanently during 2010 alone.",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating an economic crisis, avoid vague praise or blanket blame by running a three-part evidence audit: (1) Mechanism of Crisis—how did losses spread (e.g., uninsured bank runs in 1930–1933 or securitized subprime loans freezing interbank credit in 2008)? (2) Target of Policy—what exact bottleneck did the law or central-bank tool attack (FDIC insured depositors; TARP recapitalized banks; ARRA boosted spending)? (3) Timing & Outcome Check—what improved right afterward, and what economic pain persisted? That structure separates what a policy actually solved from what it left unfinished.",
    transfer: {
      setting: "Economic policy seminar panel",
      prompt: "During a seminar on the 2020 pandemic downturn, a classmate argues that emergency liquidity and fiscal relief were unnecessary because markets always self-correct within weeks. Which lesson from the 1929–1933 and 2008 evidence best tests that claim?",
      choices: [
        "Historical crises show that letting uninsured bank failures run unchecked in 1930–1932 restored employment faster than federal deposit insurance.",
        "Historical crises show that commercial bank recapitalization alone eliminates prolonged unemployment without needing any fiscal demand support.",
        "Historical crises show unchecked credit freezes deepen downturns, while rapid liquidity and fiscal relief limit collapse despite uneven tradeoffs.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A documentary script needs a concise, evidence-backed summary linking one cause of the 2008 crisis to an evaluation of one policy response. Which draft meets high-school economics standards?",
      choices: [
        "Falling stock prices caused by high import tariffs in 2008 were resolved immediately by FDIC deposit insurance, cutting unemployment to 3% in one quarter.",
        "Securitized subprime defaults froze global credit; TARP and Fed liquidity stabilized banks and GDP by mid-2009, though jobs and homeowner relief lagged.",
        "The 2008 downturn began because lenders refused to originate home mortgages, and TARP responded by forbidding commercial banks from issuing residential loans.",
      ],
      correct: 1,
      rubric: {
        what: "linking an economic crisis cause to a timed, evidence-based evaluation of a specific policy response",
        notYet: "Confuses crises across eras or asserts a policy succeeded or lacked impact without citing timing or outcome evidence.",
        partly: "Identifies an accurate cause and policy response for 1929 or 2008, but leaves out measurable outcome evidence or limitations.",
        yes: "Accurately traces a specific crisis mechanism, links it to a targeted policy response, and weighs both documented outcomes and remaining limits.",
      },
    },
  },

  "aivo.social-studies.10.decolonization-paths": {
    materials: "1945–1965 decolonization comparison chart, speeches by Mahatma Gandhi and Kwame Nkrumah, and historical context cards",
    stimulus:
      "Comparative Independence Dossier — India (1947) & Ghana / Gold Coast (1957)\n• India (British Raj -> Independence Aug. 1947): The Indian National Congress mobilized a vast multi-regional population through Mohandas Gandhi's satyagraha (mass nonviolent civil disobedience)—including the 1930 Salt March, cloth boycotts, and the 1942 Quit India movement—making British rule costly and politically unsustainable after World War II. Deep political divisions between Congress and Muhammad Ali Jinnah's Muslim League led to British-brokered Partition into India and Pakistan, triggering mass displacement and communal violence.\n• Ghana / Gold Coast (British Colony -> Independence Mar. 1957): Kwame Nkrumah broke from cautious elite reformers to found the Convention People's Party (CPP, 1949), mobilizing urban workers, market women, and youth through 'Positive Action'—coordinated general strikes, boycotts, and mass rallies in 1950. Although jailed by British authorities, Nkrumah's CPP won the 1951 colonial legislative elections decisively, leading to negotiated self-government and peaceful transition as the first sub-Saharan African colony to achieve independence.\n• Contrast Note: In settler colonies such as Algeria (against France, 1954–1962), entrenched settler opposition blocked constitutional bargaining, leading to protracted armed struggle.",
    teach:
      "Comparing decolonization paths shows that independence movements did not follow one uniform script; leaders adapted strategies to imperial strength, social structure, and local politics. In India, the Indian National Congress combined constitutional pressure with decades of mass nonviolent civil disobedience (satyagraha), undermining British legitimacy and finances—yet competing nationalisms resulted in a tragic 1947 Partition. In the Gold Coast (Ghana), Kwame Nkrumah paired 'Positive Action' strikes and boycotts with disciplined party organizing to sweep British-supervised elections, winning a negotiated transition in 1957 without partition or war. Comparing both against settler colonies like Algeria reveals how Britain's postwar financial strain and absence of a large European settler minority in Ghana and India shaped why nonviolent pressure and negotiation succeeded there.",
    guided: {
      prompt: "Compare the strategies of the Indian National Congress and Kwame Nkrumah's Convention People's Party in the dossier. What major tactical similarity helped both movements pressure British rule?",
      choices: [
        "Both broadened beyond small elites to mobilize mass boycotts, strikes, and nonviolent civic pressure against colonial rule.",
        "Both relied primarily on prolonged armed guerrilla insurgencies backed by rival empires to expel European civilian settlers.",
        "Both boycotted all constitutional talks and refused to contest any colonial legislative elections before British withdrawal.",
      ],
      correct: 0,
      hint: "Look at how Gandhi's satyagraha campaigns and Nkrumah's 'Positive Action' both engaged everyday citizens to raise the cost of colonial administration.",
    },
    practice: {
      prompt: "Why did Ghana's 1957 transition to independence avoid the territorial partition that accompanied India's independence ten years earlier?",
      choices: [
        "Ghana held a larger total population and territorial span than British India, preventing colonial drafters from proposing regional divisions.",
        "Nkrumah's CPP won broad electoral majorities without two rival nationalist blocs demanding separate sovereign states.",
        "The United Nations Trusteeship Council administered all of the Gold Coast from 1945 to 1957 and prohibited competing domestic parties.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each decolonization strategy or outcome to the specific historical movement it characterizes.",
      pairs: [
        ["1930 Salt March and Quit India mass civil disobedience", "Indian National Congress under Gandhi"],
        ["1950 'Positive Action' strikes followed by 1951 CPP election sweep", "Gold Coast / Ghana under Nkrumah"],
        ["1947 division into two sovereign states amid mass migration", "Partition of British India and Pakistan"],
        ["Protracted armed liberation war against an entrenched settler colony", "Algerian War of Independence against France"],
      ],
    },
    check: {
      prompt: "How did World War II alter the circumstances facing both Indian and Ghanaian independence movements?",
      choices: [
        "World War II expanded Britain's overseas treasury reserves and prompted London to deploy larger permanent garrisons across Asia and West Africa.",
        "World War II prompted the United States to assume direct colonial administration over both British India and the Gold Coast under a joint mandate.",
        "World War II drained Britain's treasury, amplified self-determination ideals, and raised the cost of holding restive colonies.",
      ],
      correct: 2,
    },
    reteach:
      "To compare two independence paths cleanly, set up a side-by-side matrix with three rows: Strategy, Circumstances, and Outcome. For India, mass satyagraha boycotts met postwar British exhaustion, winning independence in 1947—but unresolved communal polarization led to Partition. For Ghana, Nkrumah's CPP united workers and voters through 'Positive Action' strikes and ballot-box victories, achieving negotiated independence in 1957 without partition. Always connect *what leaders did* to *the conditions they faced*—including whether the empire faced a large European settler bloc, as France did in Algeria.",
    transfer: {
      setting: "World history comparative symposium",
      prompt: "A student claims that 'peaceful protest always produced decolonization wherever colonized people chose it.' Which historical comparison provides the strongest nuance to test that claim?",
      choices: [
        "Contrasting Ghana's negotiated 1957 exit with Algeria's 1954–1962 war shows settler politics and imperial stance shaped whether nonviolence worked.",
        "Contrasting India and Ghana proves Britain voluntarily scheduled immediate independence in 1945 before any strikes, marches, or boycotts occurred.",
        "Comparing India in 1947 and Ghana in 1957 demonstrates that protracted rural guerrilla warfare was the decisive method used by Gandhi and Nkrumah.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparative thesis best explains how India's and Ghana's independence movements used strategies shaped by their historical circumstances?",
      choices: [
        "India and Ghana both won independence solely through confidential diplomatic treaties negotiated in London without mass labor protests or civil disobedience.",
        "Both used mass nonviolent pressure—satyagraha in India and 'Positive Action' plus CPP elections in Ghana—yet deeper communal splits caused Indian Partition.",
        "India depended strictly on regional border warfare whereas Ghana gained sovereignty only after European settlers voted in a 1956 referendum to depart.",
      ],
      correct: 1,
      rubric: {
        what: "comparing independence strategies, historical circumstances, and outcomes of two decolonization movements",
        notYet: "Describes only one country or attributes identical strategies and outcomes to both movements without historical evidence.",
        partly: "Identifies strategies in both India and Ghana, but leaves out how postwar or domestic circumstances shaped their differing outcomes.",
        yes: "Accurately compares each movement's strategies (e.g., satyagraha vs. Positive Action and electoral organizing) and explains how circumstances produced distinct transitions.",
      },
    },
  },

  "aivo.social-studies.10.economy-health-report": {
    materials: "macroeconomic indicator reference chart (GDP, CPI, unemployment), three-year country dashboard, and economic brief template",
    stimulus:
      "Macroeconomic Dashboard — Republic of Valen (Annual Indicators)\n• Year 1: Real GDP Growth +2.6% | CPI Inflation +2.4% | Unemployment Rate 4.1%\n• Year 2: Real GDP Growth +0.9% | CPI Inflation +6.8% | Unemployment Rate 4.6%\n• Year 3: Real GDP Growth -0.8% | CPI Inflation +5.9% | Unemployment Rate 6.4%\nReference Benchmarks: Healthy mature-economy targets typically combine steady positive real GDP growth (~2%–3%), low stable CPI inflation (~2%), and low unemployment (~4%–5%).",
    teach:
      "Reading a nation's economic health requires interpreting three core indicators together rather than letting one headline number tell the whole story. Real Gross Domestic Product (GDP) tracks inflation-adjusted total output—showing whether production is expanding or contracting. The Consumer Price Index (CPI) measures how rapidly everyday household prices are rising, eroding purchasing power when inflation spikes. The unemployment rate tracks the share of people actively seeking work who do not have jobs. In the Republic of Valen's dashboard, Year 1 displays balanced expansion, Year 2 reveals slowing output alongside high inflation, and Year 3 combines shrinking GDP (-0.8%), rising joblessness (6.4%), and stubborn 5.9% inflation—a classic stagflation warning that no single metric could capture alone.",
    guided: {
      prompt: "Examine Year 2 and Year 3 in the Republic of Valen dashboard. Why would looking only at Year 2's unemployment rate (4.6%) give an incomplete picture of the economy?",
      choices: [
        "Unemployment of 4.6% automatically proves that real GDP contracted by more than five percent across manufacturing and services.",
        "Low joblessness (4.6%) masked slowing GDP (+0.9%) and surging 6.8% CPI inflation squeezing households.",
        "CPI inflation tracks only corporate equity valuations and bears no measurable connection to everyday household food or rent costs.",
      ],
      correct: 1,
      hint: "Compare Year 2's relatively calm 4.6% unemployment figure against what happened to both CPI inflation and real GDP growth in that same year.",
    },
    practice: {
      prompt: "Economists compare two countries for the same year. Country K posts +3.1% real GDP growth, +2.2% CPI inflation, and 3.8% unemployment. Country M posts -1.4% real GDP growth, +1.1% CPI inflation, and 7.9% unemployment. Which health summary accurately synthesizes all three indicators?",
      choices: [
        "Country M is stronger overall because its +1.1% CPI inflation is lower than Country K's +2.2% inflation, showing stronger household purchasing power.",
        "Both economies display identical stagflation pressures because neither nation managed to hold consumer price inflation at exactly zero percent.",
        "Country K shows balanced expansion and low unemployment, whereas Country M is in a recession with shrinking output and high joblessness.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each macroeconomic condition with the indicator combination that identifies it.",
      pairs: [
        ["Balanced healthy expansion", "Real GDP +2.5%, CPI +2.1%, unemployment 4.0%"],
        ["Recession with weak price pressure", "Real GDP -1.6%, CPI +0.8%, unemployment 8.2%"],
        ["Overheating economy with inflation risk", "Real GDP +4.9%, CPI +7.4%, unemployment 3.1%"],
        ["Stagflation pressure", "Real GDP -0.7%, CPI +6.2%, unemployment 6.8%"],
      ],
    },
    check: {
      prompt: "Why do economists use *real* GDP growth instead of *nominal* GDP growth when evaluating whether a country actually produced more goods and services?",
      choices: [
        "Real GDP removes price inflation so higher prices do not disguise flat or falling physical output as growth.",
        "Nominal GDP tallies solely federal income tax receipts while omitting private household consumption and business capital investment.",
        "Real GDP measures strictly physical factory exports while excluding domestic medical care, public schools, and retail services.",
      ],
      correct: 0,
    },
    reteach:
      "Picture GDP, CPI, and unemployment as three vital signs on one patient chart: growth pulse (real GDP), price fever (CPI inflation), and labor-market strength (unemployment). A country with low inflation (1%) might still be in a painful recession if GDP is negative and unemployment is 8%. Conversely, a country with 3.5% unemployment can still squeeze families hard if CPI inflation surges to 7% faster than wages rise. Always write your economic health paragraph by stating the direction of output, prices, and jobs together—and noting any tension between them.",
    transfer: {
      setting: "Financial news fact-checking",
      prompt: "A viral post celebrates a nation's economy because 'unemployment dipped to 3.4%,' while official data also show CPI inflation at 8.1% and real GDP slipping from +3.2% to +0.4%. Which balanced headline best reflects all three figures?",
      choices: [
        "Tight labor markets at 3.4% unemployment prove households are expanding real purchasing power rapidly across every spending category.",
        "Jobs stay tight at 3.4% unemployment, yet 8.1% inflation and slowing +0.4% GDP signal rising strain.",
        "The economy has entered a deflationary depression because real GDP dipped under one percent alongside 3.4% unemployment.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Draft the concluding sentence for a one-paragraph economic health report on the Republic of Valen's Year 3 figures (Real GDP -0.8%, CPI +5.9%, Unemployment 6.4%). Which summary is most accurate and complete?",
      choices: [
        "Valen's economy is expanding steadily because 5.9% CPI growth proves consumers are purchasing larger quantities of domestic goods.",
        "Valen experiences mild deflation and severe worker shortages that call for immediate rate hikes to cool rapid GDP acceleration.",
        "Valen faces stagflationary strain combining shrinking output (-0.8% GDP), rising unemployment (6.4%), and 5.9% inflation.",
      ],
      correct: 2,
      rubric: {
        what: "synthesizing real GDP growth, CPI inflation, and unemployment into a balanced economic health summary",
        notYet: "Bases the entire economic judgment on one indicator alone or misreads inflation or negative GDP as signs of economic strength.",
        partly: "Reports two of the three indicators accurately, but omits how price changes or employment trends complicate the overall diagnosis.",
        yes: "Integrates real GDP, CPI inflation, and unemployment together to accurately characterize expansion, recession, overheating, or stagflation.",
      },
    },
  },

  "aivo.social-studies.10.fed-policy-tools": {
    materials: "Federal Reserve transmission flowchart, historical federal funds rate and CPI chart (1979–2023), and borrowing-cost cards",
    stimulus:
      "Federal Reserve Monetary Policy — Rate Transmission & Historical Cases\n• Dual Mandate: Promote maximum employment and stable prices (~2% long-run inflation).\n• Tightening (Fighting High Inflation): The Federal Open Market Committee (FOMC) raises its target federal funds rate -> banks charge higher interest on mortgages, auto loans, and business credit lines -> borrowing and aggregate spending slow -> price pressures cool (tradeoff: slower growth and higher unemployment risk).\n  — Historical Case (1979–1982, Volcker Fed): With U.S. CPI inflation climbing above 13% in 1980, Chair Paul Volcker's Fed pushed the federal funds rate near 19%–20%. Inflation dropped below 4% by 1983, though tight credit contributed to a severe 1981–1982 recession (~10.8% peak unemployment).\n• Easing (Fighting Recession): The FOMC cuts its target federal funds rate -> borrowing becomes cheaper -> households refinance or purchase big-ticket goods and firms invest -> aggregate demand and hiring strengthen.\n  — Historical Case (2008–2009): Facing the financial crash, the Fed lowered the federal funds rate to 0.00%–0.25% to support credit flow and recovery.",
    teach:
      "The Federal Reserve shapes borrowing conditions across the economy primarily by adjusting its target for the federal funds rate—the overnight interest rate banks charge one another for reserves. When inflation runs far above target, the Fed raises interest rates so mortgages, credit cards, and business loans cost more; households and firms trim financed purchases, cooling upward pressure on prices. In 1979–1982, Chair Paul Volcker pushed rates near 20% to break double-digit inflation—succeeding in bringing inflation below 4% by 1983, at the steep short-term cost of a recession. Conversely, during severe downturns such as 2008–2009, the Fed cuts rates toward zero so cheaper credit encourages spending, refinancing, and hiring, illustrating the constant balancing act of its dual mandate.",
    guided: {
      prompt: "Trace the monetary policy chain from the dossier. When the Federal Reserve raises its target federal funds rate from 2.50% to 4.50% to combat rising inflation, how does that move affect a small business holding a $100,000 variable-rate credit line whose rate moves from 5.50% to 7.50%?",
      choices: [
        "Its annual interest drops by $2,000, encouraging immediate borrowing for new factory equipment, staffing, and warehouse inventory.",
        "Its annual interest remains fixed at $5,500 because Federal Reserve policy changes alter only federal personal income tax brackets.",
        "Its annual interest rises by $2,000 ($5,500 to $7,500), discouraging expansion borrowing and cooling demand.",
      ],
      correct: 2,
      hint: "Calculate 5.50% versus 7.50% on $100,000, then follow how higher borrowing costs change business spending.",
    },
    practice: {
      prompt: "Why did Federal Reserve policymakers under Paul Volcker keep interest rates sharply elevated in 1980–1981 even as unemployment climbed?",
      choices: [
        "They judged breaking entrenched double-digit inflation required tight credit despite short-term recession costs.",
        "Congress had temporarily suspended the Federal Reserve's statutory authority to lower rates whenever industrial layoffs increased.",
        "Higher federal funds rates immediately reduced monthly fixed-rate mortgage payments for first-time homebuyers across the country.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Federal Reserve action or economic condition to its corresponding monetary-policy mechanism.",
      pairs: [
        ["Raising the federal funds rate target during 9% CPI inflation", "Contractionary (tightening) policy"],
        ["Cutting the federal funds rate near 0% during a severe recession", "Expansionary (easing) policy"],
        ["Higher mortgage and auto loan APRs slowing household big-ticket spending", "Interest-rate transmission channel"],
        ["1979–1982 Volcker tightening breaking inflation while triggering higher joblessness", "Dual-mandate policy tradeoff"],
      ],
    },
    check: {
      prompt: "During a recession marked by rising unemployment and falling consumer demand, how does an expansionary Federal Reserve rate cut aim to help the economy?",
      choices: [
        "It increases federal corporate income tax rates directly so the U.S. Treasury can build larger emergency budget surpluses.",
        "It lowers bank loan and mortgage borrowing costs to encourage household spending and business investment.",
        "It enforces federal price ceilings on groceries, electricity, and gasoline across every domestic retail store.",
      ],
      correct: 1,
    },
    reteach:
      "Keep the Federal Reserve's policy logic anchored to a simple seesaw: **Interest Rates <-> Borrowing & Spending**. To cool high inflation (too much spending chasing goods), push interest rates UP -> loans get pricier -> spending slows -> inflation eases, though unemployment may tick up (Volcker, 1979–1982). To lift a stalling recession (too little spending), push interest rates DOWN -> loans get cheaper -> families and firms borrow and spend more -> hiring recovers (2008–2009). Remember also what the Fed does NOT control: it sets monetary conditions, not federal tax laws or congressional budgets.",
    transfer: {
      setting: "Local housing-market briefing",
      prompt: "Following a year in which the Federal Reserve lifted its benchmark rate by 3 percentage points to slow inflation, local builders report fewer new home starts and slower lumber price growth. Which explanation accurately connects those trends?",
      choices: [
        "The Federal Reserve issued a nationwide municipal zoning mandate capping single-family residential construction permits in every county.",
        "Higher benchmark rates required timber mills to double worker pay, which automatically cut homebuyers' thirty-year mortgage APRs.",
        "Higher benchmark rates lifted mortgage APRs, cooling homebuyer demand and easing construction price pressures.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civics journal asks for a concise explanation of how the Federal Reserve uses interest rates to address either inflation or recession, grounded in one historical case. Which response is accurate?",
      choices: [
        "To fight 1979–1982 inflation, the Fed raised rates sharply, lifting borrowing costs to slow spending despite recession risks.",
        "To fight 1979–1982 inflation, the Fed cut interest rates near zero so firms could borrow freely and lower retail prices through expansion.",
        "To end the 2008 recession, the Fed pushed its benchmark rate to 19% so commercial banks would collect higher interest revenue and hire staff.",
      ],
      correct: 0,
      rubric: {
        what: "tracing Federal Reserve interest-rate changes through borrowing and spending with a documented historical example",
        notYet: "Reverses the direction of rate changes for inflation versus recession, or confuses monetary policy with congressional tax legislation.",
        partly: "Matches higher rates to fighting inflation and lower rates to recessions, but omits the borrowing-cost transmission step or a historical case.",
        yes: "Accurately traces rate hikes or cuts through borrowing costs and aggregate spending and connects them to a documented historical case and tradeoff.",
      },
    },
  },

  "aivo.social-studies.10.holocaust-steps-evidence": {
    materials: "1933–1945 primary-source chronology packet (Nuremberg Laws, Kristallnacht dispatches, Wannsee Protocol summary), and stage-evidence tracker",
    stimulus:
      "Documented Chronology of Escalation — Nazi Persecution to Genocide (1933–1945)\n1. State Propaganda & Exclusion (1933–1934): The Reich Ministry of Public Enlightenment and Propaganda promoted antisemitic stereotypes; the April 1933 Law for the Restoration of the Professional Civil Service dismissed Jewish civil servants and academics.\n2. Legal Stripping of Rights (Sept. 1935): The Nuremberg Laws stripped German Jews of citizenship (Reich Citizenship Law) and outlawed marriage between Jews and non-Jewish Germans, codifying racial exclusion in statute.\n3. State-Organized Terror (Nov. 9–10, 1938): During Kristallnacht ('Night of Broken Glass'), Nazi paramilitaries destroyed over 1,400 synagogues and thousands of Jewish-owned businesses, murdered dozens, and arrested ~30,000 Jewish men into concentration camps.\n4. Forced Ghettoization (1939–1941): After invading Poland, Nazi authorities confined Polish and deported European Jews into sealed urban ghettos (e.g., Warsaw, Łódź) under starvation rations and forced labor.\n5. Systematic Mass Murder (1941–1945): Following the June 1941 invasion of the Soviet Union, Einsatzgruppen mobile killing squads carried out mass shootings; in Jan. 1942, the Wannsee Conference coordinated ministries and rail systems for the 'Final Solution' across extermination camps (Auschwitz-Birkenau, Treblinka, Sobibor), murdering six million Jews alongside millions of Roma, people with disabilities, Soviet POWs, and political prisoners.",
    teach:
      "Historians study the Holocaust as a documented progression of deliberate state policies rather than a sudden, inexplicable outburst or an inevitable destiny. Beginning in 1933, Nazi officials used state propaganda and employment decrees to isolate Jewish citizens socially and economically before enacting the 1935 Nuremberg Laws, which formally erased citizenship rights. Escalating from legal exclusion to state-orchestrated terror in Kristallnacht (1938) and wartime ghettoization in occupied Poland (1939–1941), the regime crossed into industrialized mass murder after 1941 through Einsatzgruppen shootings and the bureaucratic coordination recorded in the 1942 Wannsee Conference minutes. At every step, documented statutes, bureaucratic memos, and diplomatic reports reveal choices made by leaders, civil servants, collaborators, bystanders, and—in vital counterexamples—rescuers.",
    guided: {
      prompt: "Review Steps 1 through 3 of the documented chronology. How did the 1935 Nuremberg Laws change the nature of antisemitic persecution in Germany?",
      choices: [
        "They codified racial exclusion into national statute by stripping German Jews of citizenship and equal civil status.",
        "They reversed earlier civil-service dismissals by restoring Jewish professors and judges to public municipal offices.",
        "They set up the Wannsee Conference railway timetables for extermination camps across occupied Eastern Europe in 1935.",
      ],
      correct: 0,
      hint: "Check Step 2 in the chronology to see what legal status the 1935 Reich Citizenship Law removed.",
    },
    practice: {
      prompt: "Why do historians treat the surviving minutes of the January 1942 Wannsee Conference as crucial primary-source evidence in documenting the Holocaust?",
      choices: [
        "The minutes confirm that mass violence erupted spontaneously among unorganized crowds without any state ministerial involvement.",
        "The minutes record the Allied strategic military talks planning the liberation of Western Europe in the spring of 1944.",
        "The minutes document senior civilian and SS bureaucrats coordinating logistics for the systematic murder of European Jewry.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each documented historical record with the stage of Nazi persecution and genocide it directly evidences.",
      pairs: [
        ["1933 Civil Service dismissal decrees and Propaganda Ministry campaigns", "State propaganda and professional exclusion"],
        ["1935 Reich Citizenship Law and marital prohibitions", "Legal stripping of citizenship rights"],
        ["Nov. 1938 synagogue burnings and mass arrests of ~30,000 Jewish men", "State-orchestrated terror (Kristallnacht)"],
        ["1941 Einsatzgruppen reports and Jan. 1942 Wannsee Protocol", "Bureaucratic coordination of mass murder"],
      ],
    },
    check: {
      prompt: "Why do Holocaust historians emphasize that each stage from 1933 propaganda to 1942 extermination camps was NOT inevitable?",
      choices: [
        "Because no written statutes or government decrees survived between 1933 and 1941 connecting state ministries to persecution.",
        "Because each stage depended on concrete choices by officials, institutions, and citizens that different decisions could have altered.",
        "Because World War II concluded in Europe before Nazi racial citizenship decrees were enforced anywhere outside central Berlin.",
      ],
      correct: 1,
    },
    reteach:
      "When tracing the Holocaust from documentary evidence, follow the chronological chain without skipping links: Propaganda & Exclusion (1933) -> Legal Disenfranchisement (1935 Nuremberg Laws) -> Violent Terror (1938 Kristallnacht) -> Wartime Ghettoization (1939–1941) -> Industrialized Genocide (1941–1945 Einsatzgruppen and Wannsee-coordinated camps). Notice how earlier stages normalized dehumanization and stripped legal protection, making later radicalization easier for state agencies to organize—yet never automatic, because real institutions and individuals chose compliance, collaboration, indifference, or resistance at every turn.",
    transfer: {
      setting: "Museum exhibit curation review",
      prompt: "A student curating a memorial exhibit groups the 1935 Nuremberg Laws, 1938 Kristallnacht newspapers, and the 1942 Wannsee Protocol on a single undated panel labeled 'One Overnight Event.' What historical correction is essential?",
      choices: [
        "Remove the 1935 Nuremberg Laws entirely because civil statutes had no measurable connection to later violence or economic exclusion.",
        "Place the 1942 Wannsee Protocol before 1935 because extermination camps were built prior to the loss of German citizenship rights.",
        "Order the records chronologically to show how propaganda, legal exclusion, terror, and wartime bureaucracy escalated step by step.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which evidence-based thesis accurately traces how the Holocaust unfolded without treating genocide as inevitable?",
      choices: [
        "Records from 1933 propaganda, 1935 Nuremberg Laws, 1938 Kristallnacht, ghettos, and 1942 Wannsee show escalating state choices.",
        "The Holocaust began abruptly in January 1942 with zero prior propaganda campaigns, citizenship laws, or public violence in Germany.",
        "Because centuries of European prejudice made industrial genocide automatic, specific Nazi laws and ministries played minor roles.",
      ],
      correct: 0,
      rubric: {
        what: "tracing documented stages of the Holocaust from propaganda and discriminatory laws to genocide while recognizing human agency",
        notYet: "Treats the Holocaust as either a single sudden event with no documented precursors or an automatic inevitability disconnected from state decisions.",
        partly: "Names several documented events (such as Nuremberg Laws or Kristallnacht), but places them out of sequence or omits how bureaucratic escalation operated.",
        yes: "Accurately sequences documented evidence across propaganda, legal exclusion, terror, ghettoization, and mass murder while emphasizing deliberate choices rather than inevitability.",
      },
    },
  },

  "aivo.social-studies.10.human-rights-compare": {
    materials: "UDHR Article 19 text, U.S. First Amendment and German Basic Law Article 5 excerpts, and legal-safeguard comparison table",
    stimulus:
      "Comparative Legal Safeguards — UDHR Article 19 (Freedom of Expression)\n• Universal Declaration of Human Rights (1948), Article 19: 'Everyone has the right to freedom of opinion and expression; this right includes freedom to hold opinions without interference and to seek, receive and impart information and ideas through any media and regardless of frontiers.' (Non-binding UN General Assembly declaration; countries enforce rights through domestic constitutions and courts.)\n• United States — First Amendment & Supreme Court Precedent: Protects political, religious, and even deeply offensive speech broadly. Under Brandenburg v. Ohio (1969), the government may punish advocacy of illegal acts only when directed to inciting 'imminent lawless action' and likely to produce it.\n• Germany — Basic Law (Grundgesetz, 1949), Article 5 & Criminal Code (§130): Guarantees freedom of expression and bans censorship, yet explicitly bounds speech by 'general laws,' youth protection, and 'personal honor.' Shaped by Weimar-era collapse and Nazi propaganda, German courts uphold bans on Volksverhetzung (incitement to hatred against protected groups) and Holocaust denial.",
    teach:
      "The 1948 Universal Declaration of Human Rights sets shared global ideals, yet because it is not a self-enforcing world statute, rights gain legal teeth only through national constitutions, laws, and independent courts. Comparing how two democracies protect UDHR Article 19 (freedom of expression) reveals meaningful legal differences even between close allies. U.S. jurisprudence prioritizes an exceptionally wide shield around speech, allowing offensive ideological expression unless it meets strict thresholds such as inciting imminent lawless action. Germany's 1949 Basic Law protects free expression too, yet embeds 'militant democracy' safeguards—permitting statutory bans on hate-incitement and Nazi denial to defend human dignity (Article 1) and democratic survival. Legal comparison examines both the written clause and how courts balance competing rights in practice.",
    guided: {
      prompt: "Compare the U.S. and German legal summaries in the stimulus. What key difference separates how the two systems draw the legal boundary around hate speech?",
      choices: [
        "Germany abolishes press freedom altogether, while the United States allows federal agencies to censor print newspapers prior to publication.",
        "U.S. courts shield offensive speech short of imminent lawless incitement, whereas Germany bans hate incitement to protect dignity.",
        "Both democracies enforce UDHR Article 19 identically through one binding international speech tribunal operated by the United Nations.",
      ],
      correct: 1,
      hint: "Compare the Brandenburg imminent-lawless-action test in the United States with Article 5's limits and Section 130 in Germany.",
    },
    practice: {
      prompt: "Suppose Country A includes a sweeping constitutional guarantee of 'free speech for all citizens' but lacks independent courts and routinely jails journalists under vague 'public rumor' decrees. Country B protects expression in its constitution and has an independent constitutional court that strikes down overbroad censorship laws while enforcing narrow anti-defamation rules. What does this comparison illustrate?",
      choices: [
        "Written text alone cannot secure a right; independent courts and enforceable limits decide how strongly it holds in practice.",
        "Country A safeguards expression more reliably than Country B because its written constitutional text mentions zero defamation rules.",
        "Because the UDHR was adopted in 1948, any nation with speech clauses faces automatic UN military action when it detains reporters.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each legal document or standard to its role in protecting or bounding freedom of expression.",
      pairs: [
        ["UDHR Article 19 (1948)", "Global aspirational standard without direct domestic enforcement power"],
        ["Brandenburg v. Ohio (1969) 'imminent lawless action' test", "High U.S. judicial threshold required before restricting advocacy"],
        ["German Basic Law Article 5 + §130 Volksverhetzung limits", "Constitutional speech guarantee balanced with dignity and anti-hatred laws"],
        ["Independent constitutional review by domestic courts", "Institutional mechanism that checks whether statutes honor written rights"],
      ],
    },
    check: {
      prompt: "Why did drafters of Germany's 1949 Basic Law explicitly pair freedom of expression (Article 5) with strong protections for human dignity (Article 1) and limits on anti-democratic incitement?",
      choices: [
        "They intended to copy the 1969 U.S. Brandenburg imminent-lawless-action test directly into West German statutory law.",
        "They were ordered by the 1948 Universal Declaration of Human Rights to abolish judicial review of parliamentary laws.",
        "They aimed to keep extremist movements from using democratic freedoms to dismantle democracy as happened under Weimar.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing how two nations protect the same UDHR right, check three layers: (1) Written Text—what does each constitution or statute promise, and what explicit limits does it state? (2) Balancing Principle—what competing value does the legal system weigh (e.g., U.S. suspicion of state speech policing vs. Germany's post-Nazi protection of human dignity)? (3) Practical Enforcement—do independent courts actually hold officials to those rules? Seeing all three layers prevents mistaking broad paper promises for strong real-world protection.",
    transfer: {
      setting: "International digital-platform compliance",
      prompt: "A social-media company operating in both the United States and Germany receives a legal order from Berlin to remove a post denying the Holocaust, while U.S. users argue the same post is lawful in the United States. Why does that legal divergence occur?",
      choices: [
        "German courts enforce Basic Law dignity limits, while the U.S. First Amendment bars punishing non-imminent political speech.",
        "Germany refused to sign the Universal Declaration of Human Rights, whereas the United States enacted the UDHR as federal criminal law.",
        "Private technology companies are completely exempt from domestic national statutes whenever their servers cross international borders.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A comparative civics paper asks how two countries' laws protect UDHR Article 19 differently. Which analytical statement is strongest?",
      choices: [
        "Both the United States and Germany protect free expression identically because every UN member must copy identical supreme court rulings.",
        "Both protect expression constitutionally, yet U.S. law shields speech short of imminent incitement while Germany balances dignity and anti-hate rules.",
        "Only the United States protects freedom of expression because Germany's Basic Law forbids citizens from criticizing government policies or news.",
      ],
      correct: 1,
      rubric: {
        what: "comparing how two legal systems protect and bound the same UDHR right in text and judicial practice",
        notYet: "Assumes the UDHR directly enforces identical laws worldwide or misstates one country's constitutional protection as total censorship.",
        partly: "Identifies a difference between two countries' speech laws, but omits the shared UDHR right or the legal rationale behind each approach.",
        yes: "Compares written constitutional protections, judicial limits, and historical/legal rationales across two systems for the same UDHR right.",
      },
    },
  },

  "aivo.social-studies.10.map-local-policy-power": {
    materials: "municipal authority chart, county-city-school-district jurisdiction cards, and local policy power-map worksheet",
    stimulus:
      "Local Policy Power Map — Proposed Protected Bike Lane on Oak Street (Riverton)\n• Issue: Oak Street runs past Riverton High School; students and cyclists want a concrete-curbed protected bike lane.\n• Decision Authority: Oak Street is a municipal arterial street, so the Riverton City Council holds final voting power to approve the capital budget and street-redesign ordinance.\n• Advisory & Technical Agencies: The City Department of Transportation (DOT) conducts traffic engineering studies and drafts designs; the volunteer Bicycle & Pedestrian Advisory Board holds public hearings and sends formal recommendations.\n• Funding & Intergovernmental Partners: The Regional Metropolitan Planning Organization (MPO) awards federal/state safety grants; the Riverton Unified School District cannot redesign city streets, yet its Superintendent and School Board can supply student-commute data and co-sign grant letters.",
    teach:
      "Effective local civic engagement depends on mapping who actually holds legal authority to change a rule before launching petitions or testimony. Local governance in the United States is divided across overlapping jurisdictions—city councils, county commissions, independent school boards, transit authorities, and state departments of transportation—each with distinct budgets and statutory powers. In Riverton's Oak Street bike-lane map, petitioning only the School Board would misdirect energy because the school district does not own city streets; the City Council holds voting and budget authority, the City DOT supplies engineering feasibility, the Advisory Board channels public comment, and the Regional MPO controls matching safety grants. Mapping decision-makers alongside advisors, funders, and implementers turns frustration into actionable civic strategy.",
    guided: {
      prompt: "Using the Riverton Local Policy Power Map, which body holds the actual legal authority to vote on funding and approving the Oak Street protected bike lane?",
      choices: [
        "The Riverton Unified School Board, because Oak Street passes directly beside Riverton High School.",
        "The Bicycle and Pedestrian Advisory Board, because it hosts community public-comment hearings.",
        "The Riverton City Council, because Oak Street is a municipal street governed by city ordinances and budgets.",
      ],
      correct: 2,
      hint: "Look under 'Decision Authority' in the power map to separate the body that casts the binding vote from bodies that advise or partner.",
    },
    practice: {
      prompt: "Residents want to extend weekday evening bus service to a suburban community college, but the bus routes are operated by an independent County Transit Authority funded by a dedicated county sales tax. Where should riders direct their formal budget testimony first?",
      choices: [
        "To the U.S. Secretary of Transportation in Washington, D.C., who sets individual county bus evening schedules and local stop routes.",
        "To the County Transit Authority Board of Directors, while recruiting college leaders and councilors as allies.",
        "To the local high school principal, who holds statutory authority over countywide sales taxes and public bus timetables.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each local actor on the Riverton bike-lane power map to its exact institutional role.",
      pairs: [
        ["Riverton City Council", "Final legislative and budget decision-maker"],
        ["City Department of Transportation (DOT)", "Technical design and street-construction implementer"],
        ["Bicycle & Pedestrian Advisory Board", "Public-input and formal recommendation body"],
        ["Regional Metropolitan Planning Organization (MPO)", "External intergovernmental grant funder"],
      ],
    },
    check: {
      prompt: "Suppose students learn halfway through their Oak Street campaign that Oak Street is actually designated a *state highway* rather than a city street. How would that single jurisdictional fact reshape their power map?",
      choices: [
        "Primary design and approval authority shifts to the State DOT, requiring city and state officials to coordinate.",
        "Jurisdiction shifts directly to the local School Board, which gains road-paving powers along every state highway near schools.",
        "No public agency could alter the roadway because state highways are legally prohibited from adding crosswalks or bike paths.",
      ],
      correct: 0,
    },
    reteach:
      "Before taking action on any local issue, build a four-box Power Map: (1) Decider—which elected council, commission, or board has statutory power to pass the rule or budget? (2) Advisor—which commission or board collects hearings and shapes proposals before the vote? (3) Funder—which local, regional, state, or federal office supplies grant or tax dollars? (4) Implementer—which agency staff will actually build, inspect, or enforce the policy once approved? Confusing an advisor or ally (like a school board on a city road) with the legal decider is the most common reason local petitions stall.",
    transfer: {
      setting: "High-school lunch nutrition advocacy",
      prompt: "Students want their public school district to source fresh produce from regional farms for cafeteria lunches. Which authority map accurately places decision, implementation, and funding roles?",
      choices: [
        "The County Sheriff approves cafeteria menus, the City Parks Department negotiates farm contracts, and the U.S. Supreme Court sets lunch prices.",
        "The School Board adopts procurement policy, District Nutrition Services runs vendor contracts, and USDA/state rules guide meal funding.",
        "Only the City Zoning Commission can change cafeteria food suppliers because public school buildings sit inside municipal property limits.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A neighborhood group wants a vacant city-owned lot turned into a shaded pocket park with evening lighting. Which power map accurately identifies who decides, who advises, who funds, and who maintains the site?",
      choices: [
        "The State Supreme Court votes on park site plans, the U.S. Post Office funds solar lighting, and the School Board maintains municipal benches.",
        "The Parks Advisory Board unilaterally levies local property taxes, purchases lighting poles, and overrides City Council capital budget votes.",
        "City Council approves land use and funding, the Parks Commission advises, state grants assist, and City Parks builds and maintains it.",
      ],
      correct: 2,
      rubric: {
        what: "mapping legal decision-making, advisory, funding, and implementation authority for a local policy issue",
        notYet: "Targets an office without legal jurisdiction over the issue or treats advisory boards as final budget authorities.",
        partly: "Identifies the main decision-making board accurately, but omits the agencies that advise, fund, or implement the policy.",
        yes: "Distinguishes the legal decision-maker from advisory, funding, and implementing agencies across accurate local/state jurisdictions.",
      },
    },
  },

  "aivo.social-studies.10.pathway-cost-compare": {
    materials: "Bureau of Labor Statistics (BLS) earnings-by-credential table, 6-year cash-flow comparison sheet, and debt-payoff calculator",
    stimulus:
      "Published 6-Year Postsecondary Pathway Comparison (Illustrative Median Estimates)\n• Pathway 1 — Direct Full-Time Work (Logistics/Retail Entry): Direct tuition $0 | Student debt $0 | Earnings: $34,000/yr (Yrs 1–2), $37,000/yr (Yrs 3–4), $40,000/yr (Yrs 5–6) -> 6-Yr Gross: $222,000 | 6-Yr Net (Gross - Tuition): $222,000 | Yr 6 Salary: $40,000.\n• Pathway 2 — 2-Year Licensed Trade Program (Electrical/HVAC): Direct tuition & tools $18,000 ($8,000 debt) | Part-time work Yrs 1–2: $12,000/yr ($24,000) | Licensed earnings Yrs 3–6: $58,000/yr ($232,000) -> 6-Yr Gross: $256,000 | 6-Yr Net: $238,000 | Yr 6 Salary: $58,000.\n• Pathway 3 — 4-Year Public University (Bachelor's Degree): Net tuition & fees $12,000/yr x 4 = $48,000 ($28,000 debt) | Part-time work Yrs 1–4: $8,000/yr ($32,000) | Post-grad earnings Yrs 5–6: $66,000/yr ($132,000) -> 6-Yr Gross: $164,000 | 6-Yr Net: $116,000 | Yr 6 Salary: $66,000.\nNote: Earnings vary widely by field, credential completion, local demand, and years beyond Year 6.",
    teach:
      "Comparing direct employment, trade certification, and a four-year degree honestly requires evaluating the *same time horizon* across four variables: upfront direct cost, foregone earnings (opportunity cost) during training, accumulated debt, and earnings trajectory over time. Over the first six years in the data table, the 2-year licensed trade pathway generates the highest cumulative net earnings ($238,000) with modest debt ($8,000), while direct work avoids debt completely ($222,000 net) but plateaus at a lower Year 6 wage ($40,000). The four-year bachelor's pathway trails at Year 6 ($116,000 net, $28,000 debt) because four years of reduced earnings and tuition occur upfront—yet its higher Year 6 salary ($66,000) and steeper mid-career growth can overtake earlier pathways over a 15- to 30-year horizon if the student finishes the degree in an in-demand field.",
    guided: {
      prompt: "Examine the 6-year comparison table. Why does the 4-year public university pathway show the lowest 6-year net figure ($116,000) despite having the highest Year 6 annual salary ($66,000)?",
      choices: [
        "Four years of tuition ($48,000) and reduced part-time wages create large upfront opportunity costs before Year 5.",
        "University graduates are legally required to remit half of their Year 5 and Year 6 gross pay directly back to their state college.",
        "Part-time student campus wages earned during four years of college are excluded from all Bureau of Labor Statistics income totals.",
      ],
      correct: 0,
      hint: "Compare how many years each pathway spent earning full-time wages versus paying tuition and working part time during Years 1 through 4.",
    },
    practice: {
      prompt: "In the published data table, how much higher is the 2-year trade pathway's 6-year net total ($238,000) than the direct-work pathway ($222,000), and what key financial tradeoff separates them during Years 1 and 2?",
      choices: [
        "The trade pathway leads by $40,000 over six years while requiring zero upfront tool costs or reduced earnings during Years 1 and 2.",
        "The trade pathway leads by $16,000, trading $18,000 costs and lower Years 1–2 pay for $58,000/yr starting in Year 3.",
        "The direct-work pathway leads by $16,000 over six years because electrical and HVAC apprentices earn zero income until Year 6.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each postsecondary financial concept to how it appears in a multi-year pathway comparison.",
      pairs: [
        ["Wages a student passes up while attending classes full time", "Opportunity cost of training"],
        ["Difference between Year 6 net balance and Year 20 cumulative balance", "Time-horizon effect"],
        ["Leaving college after two years with debt but no credential", "Completion risk"],
        ["Comparing $40,000, $58,000, and $66,000 medians by field rather than one average", "Field-specific earnings variation"],
      ],
    },
    check: {
      prompt: "Why is *credential completion* one of the largest hidden financial risks when comparing a 4-year university or 2-year trade pathway against direct work?",
      choices: [
        "Employers must offer identical starting salaries to licensed graduates and non-completers regardless of industry safety certifications.",
        "Stopping early leaves upfront tuition, foregone wages, and debt without the higher-paying credential that repays them.",
        "Federal loan servicers automatically forgive every dollar of student debt whenever a student withdraws prior to completing a diploma.",
      ],
      correct: 1,
    },
    reteach:
      "When comparing pathways after high school, never rely on a single statistic like 'average college salary' or 'zero tuition today.' Build a timeline across the same years—first at 6 years, then looking ahead to 15+ years—and track four lines: (1) Direct costs paid, (2) Debt borrowed and monthly payments, (3) Foregone full-time income during training, and (4) Realistic local median wages for the *specific* occupation upon completion. That side-by-side method respects every pathway—direct work, apprenticeship/trade school, and college—based on verifiable math rather than stereotypes.",
    transfer: {
      setting: "Senior career-planning conference",
      prompt: "A student choosing between a paid union electrical apprenticeship (earning $38,000–$65,000 while training with minimal debt) and a private university degree requiring $95,000 in loans for an entry salary of $52,000 asks for an evidence-based comparison. Which conclusion is soundest?",
      choices: [
        "The apprenticeship delivers stronger near- and medium-term net returns by avoiding $95,000 debt while earning earlier.",
        "The private degree is automatically stronger financially because four-year diplomas always out-earn trades regardless of debt or field.",
        "Direct entry retail work outperforms both options because neither paid apprenticeships nor degrees produce income during the first decade.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using the 6-year comparison table, which evidence-backed summary accurately evaluates all three pathways without oversimplifying?",
      choices: [
        "Four-year college leads in net wealth by Year 6 ($256,000) because university tuition is far smaller than two years of trade equipment.",
        "Trade school and four-year college incur identical six-year costs, so student debt balances and entry wages rarely alter long-run net worth.",
        "Direct work avoids debt ($222k net), trade training leads at Year 6 ($238k, $8k debt), and college ($116k) relies on long-run degree payoff.",
      ],
      correct: 2,
      rubric: {
        what: "comparing direct work, trade training, and college across cost, debt, opportunity cost, and earnings over the same horizon",
        notYet: "Ranks one pathway best using only starting salary or only zero tuition while ignoring opportunity cost, debt, or time horizon.",
        partly: "Compares upfront tuition and Year 6 wages accurately, but omits foregone earnings during training or long-term horizon tradeoffs.",
        yes: "Weighs direct cost, debt, foregone income, and multi-year earnings across all three pathways using published data and notes completion and field variation.",
      },
    },
  },

  "aivo.social-studies.10.population-flow-patterns": {
    materials: "proportional-arrow migration flow map, UNHCR regional displacement table, and push-pull causal analysis organizer",
    stimulus:
      "Mapped Population Flow Summary — Regional Displacement & Labor Corridors (Illustrative Regional Dataset)\n• Map Key: Arrow width is proportional to annual migrant count (1 mm = 50,000 people); arrow color separates Forced Displacement (amber) from Economic/Labor Migration (teal).\n• Corridor 1 (Forced Displacement — Amber): 1.2 million residents depart Conflict Basin X; 820,000 cross into adjacent Neighboring State Y (broad short arrow, 16.4 mm); 260,000 move to Neighboring State Z (5.2 mm); 120,000 resettle in distant High-Income States via formal asylum channels (thin long arrow, 2.4 mm).\n• Corridor 2 (Labor Migration — Teal): 450,000 working-age adults move from Rural Agricultural Belt A to Coastal Manufacturing & Port Hub B (9.0 mm arrow), coinciding with a 3-year drought in Belt A and 22% industrial job expansion in Hub B.",
    teach:
      "Reading a thematic population-flow map starts with decoding its visual geometry before jumping to explanations. Arrow direction reveals origin and destination, arrow width encodes scale (volume of people moving), and color or symbol coding distinguishes categories such as forced displacement versus labor migration. In Corridor 1, proportional arrows immediately overturn a widespread misconception: more than two-thirds of refugees (820,000 of 1.2 million) relocate just across the nearest border into neighboring countries rather than distant wealthy nations. Once the spatial pattern is accurately described, geographers connect it to documented push factors (armed conflict, multi-year drought) and pull or intervening factors (border proximity, shared language, port-hub job growth, or visa barriers).",
    guided: {
      prompt: "Read the proportional arrow counts for Corridor 1 in the map summary. What primary spatial pattern do the arrow widths reveal about where displaced people from Conflict Basin X go?",
      choices: [
        "More than 90% of displaced residents fly directly to distant high-income nations while bypassing adjacent border countries completely.",
        "Ninety percent (1.08 million of 1.2 million) relocated to adjacent States Y and Z, while only 10% resettled in distant countries.",
        "Roughly equal numbers of displaced residents travel in every compass direction regardless of border distance or asylum quotas.",
      ],
      correct: 1,
      hint: "Add the counts entering Neighboring State Y (820,000) and Neighboring State Z (260,000) and compare that sum with the 120,000 moving to distant states.",
    },
    practice: {
      prompt: "Corridor 2 shows 450,000 adults migrating from Rural Agricultural Belt A to Coastal Hub B during a three-year drought and a 22% manufacturing expansion in Hub B. Which causal explanation aligns most closely with geographic migration theory?",
      choices: [
        "Movement stemmed solely from military annexation by Coastal Hub B, entirely unrelated to regional harvest losses or factory wage shifts.",
        "Rising shipping costs in Coastal Hub B acted as the main push factor compelling farm households to leave port industrial districts.",
        "Three-year drought losses acted as a push factor in Belt A while expanding port and factory jobs served as a pull factor in Hub B.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each element of a population-flow analysis to its geographic function.",
      pairs: [
        ["Arrow width proportional to migrant volume", "Displays scale of movement along each corridor"],
        ["Armed conflict or multi-year agricultural drought at origin", "Push factor driving departure"],
        ["Rapid job growth or family networks at destination", "Pull factor attracting migrants"],
        ["Visa restrictions, deserts, or border checkpoints along the way", "Intervening obstacle shaping route and volume"],
      ],
    },
    check: {
      prompt: "Why must a geographer examine *both* arrow direction and arrow width before concluding that a destination country faces a major population surge?",
      choices: [
        "A long arrow reaching a distant nation looks prominent even when its narrow width shows a small share of movers.",
        "Arrow width encodes only median migrant age while arrow color indicates the exact total number of border crossings.",
        "Thematic flow maps routinely reverse arrow tips so arrowheads always point backward toward the departure region.",
      ],
      correct: 0,
    },
    reteach:
      "Follow the three-step D-S-C check on any migration flow map: **D = Direction** (where do arrows begin and end—rural-to-urban, cross-border, or intercontinental?), **S = Scale** (check the proportional legend and counts so a thin long arrow does not fool you into overestimating volume), and **C = Cause** (link the documented pattern to concrete push factors at the origin, pull factors at the destination, and intervening obstacles or proximity effects along the route). Separating *what the map shows* from *why it happened* keeps spatial claims grounded in evidence.",
    transfer: {
      setting: "Humanitarian logistics planning",
      prompt: "An international relief agency reviews Corridor 1's map to allocate emergency clinics and school tents. Where does the mapped scale justify concentrating the largest immediate medical and shelter capacity?",
      choices: [
        "Exclusively inside distant high-income nations, because the longest arrows on flow maps indicate the highest concentration of recent arrivals.",
        "Equally across every world continent regardless of arrow widths so relief budgets ignore local displacement totals altogether.",
        "Inside adjacent States Y and Z—especially State Y hosting 820,000 displaced people—while supporting distant resettlement.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which brief geographic report accurately describes the mapped pattern in Corridor 1 and supports one cause for the destination distribution?",
      choices: [
        "Displaced residents dispersed evenly across all global regions because international asylum systems eliminate distance and border proximity.",
        "Ninety percent (1.08M of 1.2M) fled armed conflict into adjacent States Y and Z rather than distant states (120k), reflecting border proximity.",
        "Corridor 1 depicts voluntary port-city labor migration driven by rising agricultural factory wages inside Conflict Basin X over three years.",
      ],
      correct: 1,
      rubric: {
        what: "reading direction and proportional scale on a migration flow map and supporting a cause for the route or destination",
        notYet: "Misreads arrow length as migrant volume or confuses forced displacement push factors with voluntary labor pull factors.",
        partly: "States the correct origin and destinations from the map, but leaves out proportional counts or a supported causal factor.",
        yes: "Cites exact direction and proportional scale from the map and links the destination pattern to a well-supported push, pull, or proximity factor.",
      },
    },
  },

  "aivo.social-studies.10.un-conflict-case": {
    materials: "UN Charter Chapters VI and VII excerpts, Security Council structure chart, and 1956 Suez / 1994 Rwanda case dossier",
    stimulus:
      "United Nations Crisis-Response Dossier — Authority vs. Real-World Limits\n• Charter Tools: General Assembly (all 193 member states; passes non-binding resolutions). Security Council (15 members, including 5 permanent members—U.S., UK, France, Russia, China—each holding veto power under Article 27). Chapter VI authorizes consensual peacekeeping observers; Chapter VII authorizes binding sanctions or collective force if the Council determines a threat to peace.\n• Case A — 1956 Suez Crisis: After Britain, France, and Israel invaded Egypt's Suez Canal zone, vetoes blocked Security Council action. Using the 'Uniting for Peace' procedure, the General Assembly authorized UNEF—the first armed UN peacekeeping force—with Egypt's consent and U.S./Soviet diplomatic backing, separating armies and overseeing withdrawal.\n• Case B — 1994 Rwandan Genocide: A small UN mission (UNAMIR) operated under a narrow Chapter VI mandate forbidding offensive force. When genocide began in April 1994, key Security Council members initially voted to shrink UNAMIR from ~2,500 to 270 troops rather than expand its Chapter VII mandate; ~800,000 Rwandans (primarily Tutsi) were murdered in roughly 100 days before delayed reinforcements arrived.",
    teach:
      "Evaluating a United Nations crisis response requires comparing the UN's Charter authority with the political will of its sovereign member states. Because the UN has no standing army of its own and relies on member nations for troops, funding, and Security Council authorization, its reach depends sharply on consensus—especially among the five veto-holding permanent members (P5). During the 1956 Suez Crisis, creative General Assembly diplomacy plus host-country consent allowed UNEF peacekeepers to monitor a ceasefire and troop withdrawal effectively. In stark contrast, during the 1994 Rwandan Genocide, a restrictive Chapter VI mandate and Security Council members' refusal to commit troops or authorize Chapter VII intervention left peacekeepers unable to halt mass slaughter, demonstrating that UN effectiveness rises or collapses with member-state commitment.",
    guided: {
      prompt: "Compare Case A (1956 Suez) and Case B (1994 Rwanda) in the dossier. Why could UN peacekeepers stabilize the Suez disengagement while UNAMIR could not stop the Rwandan genocide?",
      choices: [
        "In 1956, the UN dispatched a permanent standing world army commanded solely by the Secretary-General without member-state approval.",
        "In 1994, Rwanda was not a member state of the United Nations, legally barring the Security Council from debating the emergency.",
        "Suez had host consent and diplomatic backing, whereas Rwanda's narrow Chapter VI mandate and troop cuts barred intervention.",
      ],
      correct: 2,
      hint: "Contrast the mandate, troop decisions, and diplomatic support described in Case A with what happened to UNAMIR in Case B.",
    },
    practice: {
      prompt: "Under Article 27 of the UN Charter, what happens when a proposed Chapter VII resolution imposing binding military sanctions against an aggressor receives 14 votes in favor and 1 'no' vote from a permanent Security Council member?",
      choices: [
        "The resolution fails because any single permanent member's veto blocks binding Security Council action.",
        "The resolution passes automatically because it exceeded a two-thirds majority of the 15 Council seats.",
        "The Secretary-General casts a tie-breaking vote to enact the Chapter VII military deployment immediately.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each UN institutional feature or action to what it enables or constrains during an international crisis.",
      pairs: [
        ["Chapter VI peacekeeping mandate", "Requires host-state consent and limits force to self-defense"],
        ["Chapter VII Security Council resolution", "Authorizes binding sanctions or collective enforcement if P5 agree"],
        ["Permanent-member (P5) veto under Article 27", "Allows one major power to halt binding Council enforcement"],
        ["UNHCR and World Food Programme relief operations", "Delivers humanitarian aid even when military peace enforcement stalls"],
      ],
    },
    check: {
      prompt: "Following the 1994 failure in Rwanda and the 1995 massacre at Srebrenica, why did UN member states adopt the 2005 'Responsibility to Protect' (R2P) framework—and what structural limit still remains?",
      choices: [
        "R2P abolished the five-member Security Council veto permanently, empowering the General Assembly to deploy national armies by majority vote.",
        "R2P affirmed a global duty against mass atrocities, yet forceful action still depends on Security Council votes and member troops.",
        "R2P barred UN humanitarian agencies from entering conflict zones unless every armed faction signs an immediate permanent peace accord.",
      ],
      correct: 1,
    },
    reteach:
      "Judge any UN response through a realistic two-column lens: **What the UN Can Do** (convene diplomacy, verify ceasefires with host consent, coordinate global refugee and food relief, pass binding Chapter VII action *when major powers agree*) versus **What Limits the UN** (no independent army, reliance on member funding/troops, state sovereignty norms, and the P5 Security Council veto). Treating the UN as either an all-powerful world government or a useless forum misses the institutional truth: it is a tool whose reach matches what its member states authorize and resource.",
    transfer: {
      setting: "Foreign policy briefing memo",
      prompt: "A veto by a permanent Security Council member blocks a Chapter VII arms embargo during a regional war. Which assessment accurately identifies what UN bodies can still do—and what they cannot do—under the Charter?",
      choices: [
        "The General Assembly can pass non-binding condemnation and UN agencies can deliver aid, but binding enforcement remains blocked.",
        "The International Court of Justice automatically activates NATO divisions whenever a permanent member casts a Security Council veto.",
        "All UN humanitarian agencies must immediately close refugee camps and halt food relief once a single Security Council draft fails.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A high-school seminar asks you to evaluate the United Nations' response to the 1994 Rwandan crisis. Which judgment best aligns Charter authority with documented outcomes?",
      choices: [
        "The UN kept unilateral combat divisions on standby in Geneva but ignored Rwanda strictly because no diplomatic staff operated in Africa.",
        "The UN halted the genocide inside two weeks through a binding General Assembly military order enacted over Security Council objections.",
        "UNAMIR shielded some civilians, yet Security Council refusal to grant Chapter VII authority or troops left the UN unable to stop genocide.",
      ],
      correct: 2,
      rubric: {
        what: "evaluating a UN crisis response by comparing Charter authority and constraints against documented actions and outcomes",
        notYet: "Treats the UN as possessing an independent world army or overlooks how Security Council mandates and member states shaped the outcome.",
        partly: "Describes what occurred during one UN crisis, but leaves out the specific Charter authority (Chapter VI/VII or P5 veto) that enabled or limited action.",
        yes: "Evaluates both what the UN body could and could not do by linking Charter rules, member-state decisions, and documented crisis outcomes.",
      },
    },
  },

  "aivo.social-studies.10.w2-tax-computation": {
    materials: "fictional W-2 wage statement, simplified progressive tax-bracket worksheet, and marginal-versus-effective rate calculator",
    stimulus:
      "Simplified Practice Federal Income Tax Table (Single Filer)\n• Standard Deduction: $14,600 (subtracted from W-2 Box 1 Gross Wages to find Taxable Income)\n• Progressive Marginal Brackets applied ONLY to dollars inside each slice:\n  — 10% on Taxable Income from $0 to $11,600\n  — 12% on Taxable Income from $11,601 to $47,150\n  — 22% on Taxable Income from $47,151 to $100,525\n• Worked Fictional Example (W-2 Box 1 Wages = $42,600):\n  1. Taxable Income = $42,600 - $14,600 = $28,000\n  2. First slice ($11,600 x 10%) = $1,160\n  3. Second slice (($28,000 - $11,600) = $16,400 x 12%) = $1,968\n  4. Total Federal Income Tax = $1,160 + $1,968 = $3,128 (Marginal rate: 12% | Effective rate on gross wages: $3,128 / $42,600 ≈ 7.34%)",
    teach:
      "U.S. federal income tax uses a progressive marginal bracket system—meaning a higher tax bracket applies only to the slice of taxable income above that threshold, never retroactively to every dollar you earned. Computing tax from a fictional W-2 follows three disciplined steps. First, subtract the standard deduction ($14,600 in our practice table) from W-2 Box 1 gross wages to get taxable income. Second, split that taxable income into bracket slices and multiply each slice by its own rate—10% on the first $11,600, 12% on dollars from $11,601 to $47,150, and 22% on dollars above $47,150. Third, add the slice taxes together to get total federal income tax, which produces a much lower effective tax rate (7.34% in the worked example) than the top marginal bracket (12%).",
    guided: {
      prompt: "Check Step 2 and Step 3 of the worked fictional example ($42,600 gross wages, $28,000 taxable income). Why is the total tax $3,128 rather than $3,360 (12% of $28,000)?",
      choices: [
        "The first $11,600 is taxed at 10% ($1,160) and only the remaining $16,400 above $11,600 is taxed at 12% ($1,968).",
        "The $14,600 single standard deduction is subtracted twice whenever annual gross wages sit between $20,000 and $47,150.",
        "Single filers who enter the 12% marginal bracket pay 0% federal income tax on their first $11,600 of taxable wages.",
      ],
      correct: 0,
      hint: "Look at how the $28,000 taxable income is split between the 10% slice ($0–$11,600) and the 12% slice ($11,601–$28,000).",
    },
    practice: {
      prompt: "A fictional single filer's W-2 Box 1 shows $68,600 in wages. Using the practice standard deduction ($14,600) and brackets (10% up to $11,600; 12% from $11,601 to $47,150; 22% above $47,150), what is the total federal income tax owed?",
      choices: [
        "$11,880, found by multiplying all $54,000 of taxable income straight across by the 22% top marginal bracket rate.",
        "$6,933, found by adding $1,160 (10%) + $4,266 (12% of $35,550) + $1,507 (22% of $6,850).",
        "$15,092, found by multiplying the full $68,600 gross W-2 wages directly by 22% prior to subtracting any deduction.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each federal income tax term to its accurate meaning in a W-2 bracket calculation.",
      pairs: [
        ["W-2 Box 1 Gross Wages", "Total annual taxable wages reported by an employer before deductions"],
        ["Standard Deduction ($14,600)", "Flat dollar amount subtracted before applying any tax bracket"],
        ["Marginal tax rate", "Percentage charged on the very next dollar of taxable income"],
        ["Effective tax rate", "Total income tax divided by total income—lower than the top marginal rate"],
      ],
    },
    check: {
      prompt: "A single filer with $14,600 standard deduction earns $24,600 in W-2 Box 1 wages, giving $10,000 in taxable income. Which calculation correctly yields the federal income tax owed?",
      choices: [
        "$2,460, by applying the 10% tax rate to all $24,600 of gross wages before taking the standard deduction.",
        "$1,200, by applying the 12% bracket rate across the entire $10,000 of single-filer taxable income.",
        "$1,000, because all $10,000 of taxable income sits inside the 10% bracket ($0 to $11,600).",
      ],
      correct: 2,
    },
    reteach:
      "Picture progressive tax brackets like stacking water into labeled measuring buckets. First, pour off the Standard Deduction ($14,600)—that amount pays 0% federal income tax. Next, pour the remaining Taxable Income into Bucket 1 (holds up to $11,600, taxed at 10%). Only the overflow spills into Bucket 2 (holds the next $35,550 up to $47,150, taxed at 12%). Only overflow past $47,150 spills into Bucket 3 (taxed at 22%). Moving into a higher bucket NEVER changes the tax already sitting in the lower buckets, so earning a raise always increases your after-tax take-home pay.",
    transfer: {
      setting: "Evaluating a workplace raise",
      prompt: "A worker whose taxable income is $46,150 receives a $2,000 raise, bringing taxable income to $48,150 (crossing the $47,150 threshold from 12% into 22%). A friend warns them to decline the raise because 'it pushes you into the 22% bracket.' What actually happens to the worker's taxes and take-home pay?",
      choices: [
        "Only the top $1,000 is taxed at 22% ($220) and the first $1,000 at 12% ($120), so net pay rises by $1,660.",
        "Every dollar of their $48,150 taxable income jumps retroactively to 22%, adding over $4,800 in tax and shrinking take-home pay.",
        "The $2,000 raise is completely exempt from federal income tax because merit raises under $5,000 are excluded from W-2 Box 1.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A fictional W-2 shows $46,600 in Box 1 wages. After subtracting the $14,600 standard deduction, taxable income is $32,000. Which step-by-step calculation correctly finds federal income tax owed?",
      choices: [
        "Multiply all $46,600 of gross W-2 Box 1 wages by 12% ($5,592) because the worker reaches the 12% marginal tax bracket.",
        "Multiply the full $32,000 of taxable income by 12% ($3,840) because total taxable income exceeds the $11,600 threshold.",
        "Add 10% of $11,600 ($1,160) plus 12% of the remaining $20,400 ($2,448) for a total tax of $3,608.",
      ],
      correct: 2,
      rubric: {
        what: "computing federal income tax from a fictional W-2 by applying the standard deduction and progressive marginal brackets",
        notYet: "Applies the top marginal tax rate to all gross or taxable income without subtracting the standard deduction or slicing by bracket.",
        partly: "Subtracts the standard deduction accurately, but applies one flat rate to taxable income instead of summing bracket slices.",
        yes: "Subtracts the standard deduction accurately, slices taxable income across marginal brackets, and sums the exact federal income tax owed.",
      },
    },
  },

  "aivo.social-studies.10.ww2-causes-links": {
    materials: "1919–1939 interwar causal-chain timeline, Treaty of Versailles excerpts, Great Depression German voting chart, and Munich Agreement map",
    stimulus:
      "Interwar Causal Chain — From 1919 to September 1939\n• Link 1 — Treaty of Versailles (1919): Assigned Germany 'war guilt' (Article 231), imposed steep reparations, cut German territory and military forces, and left economic and nationalist grievances that extremist parties exploited—yet Weimar Germany briefly stabilized during the mid-1920s with U.S. Dawes Plan loans.\n• Link 2 — Global Great Depression (1929–1933): When U.S. loans halted after 1929, German unemployment soared near 30% (~6 million workers). Nazi Reichstag vote share leaped from 2.6% (1928) to 37.3% (July 1932) as voters deserted moderate democratic parties; President Hindenburg appointed Hitler Chancellor in Jan. 1933.\n• Link 3 — Expansionism & Failed Deterrence (1935–1939): Defying Versailles, Hitler rearmed Germany, remilitarized the Rhineland (1936), annexed Austria (Anschluss, Mar. 1938), and gained the Sudetenland at the Munich Conference (Sept. 1938) under British/French appeasement. After Germany seized the rest of Czechoslovakia (Mar. 1939) and signed the Nazi-Soviet Pact (Aug. 1939), the Sept. 1, 1939 invasion of Poland triggered British and French declarations of war. (In Asia, Japan's 1931 invasion of Manchuria and 1937 invasion of China similarly revealed League of Nations weakness.)",
    teach:
      "The outbreak of World War II in Europe in September 1939 cannot be explained by a single isolated event; it resulted from three interacting historical forces that fed into specific leadership decisions. First, the 1919 Treaty of Versailles created lasting resentment and fragile boundaries—yet Versailles alone did not collapse German democracy, as shown by the Weimar Republic's mid-1920s recovery and the Nazis' tiny 2.6% vote share in 1928. Second, the 1929 Great Depression shattered that fragile stability, driving mass unemployment and propelling the Nazi Party to 37.3% in 1932 and Hitler into power in 1933. Third, Hitler's deliberate expansionist ideology collided with Western appeasement and League of Nations paralysis—from the Rhineland to Munich—convincing Berlin it could invade Poland in September 1939 without facing effective resistance.",
    guided: {
      prompt: "Look at Links 1 and 2 in the interwar causal chain. What specific voting evidence proves that the 1919 Treaty of Versailles alone did not automatically put the Nazi Party in power?",
      choices: [
        "The Nazi Party captured an outright 65% Reichstag majority right after the Treaty of Versailles took effect in 1919.",
        "In 1928—nearly a decade after Versailles—the Nazis won just 2.6%, surging to 37.3% only after the Great Depression.",
        "German voters formally repealed the Treaty of Versailles through a 1924 national referendum endorsed by France and Britain.",
      ],
      correct: 1,
      hint: "Compare the Nazi Party's 1928 Reichstag election percentage during mid-1920s stability with its July 1932 share during mass unemployment.",
    },
    practice: {
      prompt: "Why did Britain and France reverse their policy of appeasement after Germany occupied the rest of Czechoslovakia in March 1939?",
      choices: [
        "The League of Nations had just assembled a permanent European coalition army that expelled German divisions from Vienna.",
        "Hitler formally asked British and French generals to co-administer Polish port cities under the 1919 Versailles framework.",
        "Seizing non-German Czechoslovak lands proved Hitler sought unlimited conquest, prompting Anglo-French pledges to Poland.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Connect each interwar milestone to the causal role it played on the road to World War II.",
      pairs: [
        ["Article 231 war guilt and reparations (1919)", "Long-term political grievance exploited by nationalists"],
        ["Collapse of U.S. loans and 30% German unemployment (1929–1932)", "Economic crisis fueling extremist electoral surge"],
        ["1938 Munich Conference ceding the Sudetenland", "Appeasement attempt that emboldened further expansion"],
        ["August 1939 Nazi-Soviet Non-Aggression Pact", "Removed Germany's immediate fear of a two-front war before invading Poland"],
      ],
    },
    check: {
      prompt: "How did the August 1939 Nazi-Soviet Non-Aggression Pact directly shape Hitler's immediate decision to invade Poland on September 1, 1939?",
      choices: [
        "Securing Soviet neutrality and dividing Eastern Europe freed Germany to invade Poland without an immediate two-front war.",
        "It brought the Soviet Union into a mutual-defense alliance with Britain and France pledging troops to guard Polish borders.",
        "It committed Germany to pay off all remaining 1919 Versailles reparations immediately in exchange for Soviet grain imports.",
      ],
      correct: 0,
    },
    reteach:
      "Think of the path to World War II in Europe as a three-stage fuse rather than one spark: **Conditions (Versailles grievances)** -> **Catalyst (Great Depression collapsing Weimar democracy and enabling Nazi rule)** -> **Decisions (Nazi rearmament and expansionism + Western appeasement + Nazi-Soviet Pact -> invasion of Poland)**. Testing each link against dates prevents monocausal errors: Versailles lasted ten years without producing a Nazi majority, and the Depression mattered because Nazi leaders converted economic despair into an aggressive war policy while democracies hesitated to deter early treaty violations.",
    transfer: {
      setting: "Historical causation essay peer-review",
      prompt: "A classmate's essay thesis states, 'World War II started directly because of the 1919 Treaty of Versailles, with nothing important changing between 1919 and 1939.' Which revision best strengthens the causal argument?",
      choices: [
        "Drop Versailles entirely and begin with September 1939, because earlier economic and diplomatic crises did not shape German politics.",
        "Show how Versailles grievances interacted with Depression-era crisis, Nazi expansionism, appeasement, and the 1939 Pact.",
        "Argue that the 1929 Great Depression drove France and Britain to invade western Germany in 1933 to collect unpaid war debts.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which historical explanation most accurately links the Treaty of Versailles, the Great Depression, and expansionism to the outbreak of World War II in September 1939?",
      choices: [
        "Versailles resentment deepened under the 1929 Depression into Nazi rule, after which expansionism and failed deterrence led to invading Poland.",
        "The 1929 Great Depression occurred prior to World War I, prompting European empires to draft Versailles primarily to curb Japanese trade in Asia.",
        "Because Britain and France immediately deployed armies to stop the 1936 Rhineland remilitarization, war in Europe began three years before Poland.",
      ],
      correct: 0,
      rubric: {
        what: "connecting the Treaty of Versailles, the Great Depression, and expansionist/appeasement decisions to the outbreak of World War II",
        notYet: "Treats one factor (such as Versailles) as the sole direct trigger of 1939 or places major interwar events out of chronological sequence.",
        partly: "Names all three developments accurately, but lists them separately without showing how economic collapse and expansionist choices linked them to 1939.",
        yes: "Builds a clear chronological causal chain linking Versailles grievances, Depression-era political radicalization, and Nazi expansionism alongside failed deterrence to the 1939 outbreak of war.",
      },
    },
  },

  // =========================================================================
  // GRADE 11 SOCIAL STUDIES (14 skills)
  // =========================================================================

  "aivo.social-studies.11.civil-disobedience-compare": {
    materials: "annotated excerpts from Thoreau's 'Resistance to Civil Government' (1849) and King's 'Letter from Birmingham Jail' (1963), and ethical-criteria matrix",
    stimulus:
      "Primary-Source Excerpts — Two Tests for Just Civil Disobedience\n• Henry David Thoreau, 'Resistance to Civil Government' (1849): 'Must the citizen ever for a moment, or in the least degree, resign his conscience to the legislator? ... If [the machine of government] is of such a nature that it requires you to be the agent of injustice to another, then, I say, break the law.' Thoreau refused to pay the Massachusetts poll tax to protest slavery and the Mexican-American War, spending one night in jail rather than lending his support to an unjust state.\n• Dr. Martin Luther King Jr., 'Letter from Birmingham Jail' (1963): 'A just law is a man-made code that squares with the moral law or the law of God. An unjust law is a code that is out of harmony with the moral law... Any law that degrades human personality is unjust... An unjust law is a code inflicted upon a minority which that minority had no part in enacting because they were denied the right to vote.' King insisted civil disobedience must follow four disciplined steps—fact-finding, negotiation, self-purification, and nonviolent direct action—and be practiced 'openly, lovingly, and with a willingness to accept the penalty' to express 'the highest respect for law.'",
    teach:
      "Both Henry David Thoreau and Dr. Martin Luther King Jr. argued that a citizen's moral duty can require openly breaking an unjust law, yet their frameworks draw different lines around how and why resistance is justified. Writing in 1849, Thoreau centered on individual moral conscience: a single person must withdraw cooperation—such as refusing to pay a poll tax—the instant the state demands complicity in slavery or unjust war, even if acting alone. Writing in 1963 to fellow clergy who urged him to wait, King built a collective, public constitutional and moral test: an unjust law either degrades human dignity or binds a minority barred from voting on it, and breaking it requires exhausting negotiation first, maintaining strict nonviolence, and openly accepting legal arrest to awaken the broader community's conscience and reform the legal system.",
    guided: {
      prompt: "Compare Thoreau's 1849 essay and King's 1963 letter in the stimulus. What core ethical commitment do BOTH thinkers require of a citizen who breaks an unjust law?",
      choices: [
        "Openly accepting the legal penalty, such as arrest or jail, rather than hiding in secret to evade accountability.",
        "Using armed force against local courthouses whenever a citizen disagrees with any tax rate or municipal ordinance.",
        "Waiting indefinitely for future legislative elections before questioning a statute that violates human rights.",
      ],
      correct: 0,
      hint: "Notice what Thoreau accepted after refusing the poll tax and what King said about breaking an unjust law 'openly, lovingly, and with a willingness to accept the penalty.'",
    },
    practice: {
      prompt: "Which key feature in Dr. King's 'Letter from Birmingham Jail' sets his test for civil disobedience apart from Thoreau's more individualist withdrawal of cooperation?",
      choices: [
        "King insisted citizens pay every local tax quietly and avoid organizing any marches, sit-ins, or economic boycotts.",
        "King rejected natural or moral law arguments altogether, basing disobedience purely on private individual preference.",
        "King required a collective four-step nonviolent campaign after negotiation aimed at reforming unjust democratic laws.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each argument or criterion according to whether it reflects Thoreau's essay, King's Birmingham letter, or both thinkers.",
      pairs: [
        ["Refusing a personal poll tax to avoid being an instrument of slavery or war", "Thoreau's individual conscience model"],
        ["Four steps: fact-finding, negotiation, self-purification, and direct action", "King's collective campaign discipline"],
        ["Testing whether a statute binds a minority denied voting rights", "King's democratic-representation criterion"],
        ["Refusing unjust statutes openly while accepting arrest to appeal to moral conscience", "Shared principle in both texts"],
      ],
    },
    check: {
      prompt: "Why did Dr. King tell the Birmingham clergy that breaking segregation ordinances openly while accepting jail time actually demonstrated 'the highest respect for law'?",
      choices: [
        "Because he argued municipal police departments lacked legal authority to issue public parade permits anywhere in Alabama.",
        "Openly accepting punishment separates principled moral reform from secret lawlessness and appeals to constitutional justice.",
        "Because volunteering for jail automatically repealed every local segregation statute across the state within twenty-four hours.",
      ],
      correct: 1,
    },
    reteach:
      "Compare Thoreau and King using two clear questions: *Who acts?* and *What test makes breaking a law just?* For Thoreau, the individual acts immediately whenever conscience says a statute makes you an 'agent of injustice'—his priority is refusing personal complicity. For King, a disciplined community acts together only after verifying facts and attempting negotiation, targeting laws that degrade human dignity or bind disenfranchised citizens, and enduring jail peacefully to transform public law. Both draw a sharp line between principled, transparent civil disobedience and covert lawbreaking for self-interest.",
    transfer: {
      setting: "Constitutional ethics mock hearing",
      prompt: "A citizen secretly falsifies business tax records to keep more personal profit, claiming 'Thoreau and King said you can break laws you dislike.' How would BOTH Thoreau and King evaluate that claim?",
      choices: [
        "Both would reject it: covert tax fraud serves private profit rather than moral protest and evades legal penalties.",
        "Thoreau would endorse covert tax falsification because he rejected written contracts, while King required only a later speech.",
        "Both would endorse it because neither thinker separated protesting unjust moral laws from secretly breaking revenue statutes.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparative analysis accurately distinguishes where Thoreau and King each draw the line between obeying a law and resisting it?",
      choices: [
        "Thoreau urged citizens to obey every elected statute until Congress repealed it, whereas King endorsed covert sabotage of local courthouses.",
        "Both thinkers defined civil disobedience identically as a solitary refusal to pay municipal poll taxes without negotiation or public organizing.",
        "Thoreau stressed immediate individual refusal of complicity, while King required collective four-step nonviolent reform and open penalties.",
      ],
      correct: 2,
      rubric: {
        what: "comparing Thoreau's and King's criteria for when and how civil disobedience is justified",
        notYet: "Treats civil disobedience as ignoring any inconvenient law secretly, or merges Thoreau's and King's distinct arguments without textual distinctions.",
        partly: "Identifies shared commitment to conscience and nonviolence, but leaves out King's democratic/four-step framework or Thoreau's individualist focus.",
        yes: "Accurately compares both writers' moral criteria, notes their shared openness to legal penalties, and distinguishes Thoreau's individual conscience from King's collective reform framework.",
      },
    },
  },

  "aivo.social-studies.11.civil-rights-strategies": {
    materials: "1954–1965 civil rights strategy-to-outcome matrix, primary documents (Brown ruling, Montgomery leaflets, Selma voting-rights speeches), and legislative timeline",
    stimulus:
      "Civil Rights Movement Strategy-to-Outcome Record (1954–1965)\n• Strategy 1 — Constitutional Litigation (Court Cases): NAACP Legal Defense Fund attorneys (Thurgood Marshall, Constance Baker Motley) targeted state-mandated segregation under the 14th Amendment -> Outcomes: Brown v. Board of Education (1954) overturned 'separate but equal' in public schools; Browder v. Gayle (1956) ruled Alabama bus segregation unconstitutional.\n• Strategy 2 — Economic Boycotts & Sit-Ins: During the Montgomery Bus Boycott (1955–1956), ~40,000 Black residents sustained a 381-day carpool network cutting transit revenue sharply; in 1960, Greensboro and Nashville student sit-ins disrupted segregated lunch counters -> Outcomes: Sustained local pressure reinforced Browder v. Gayle to desegregate Montgomery buses and forced hundreds of Southern retail counters to integrate.\n• Strategy 3 — Mass Nonviolent Marches & Voter Drives: The 1963 March on Washington, Birmingham Children's Crusade, and 1965 Selma-to-Montgomery marches (after 'Bloody Sunday' aired on national television) dramatized violent denial of constitutional rights -> Outcomes: Built national bipartisan political pressure directly fueling passage of the Civil Rights Act of 1964 (banning public-accommodation and employment discrimination) and the Voting Rights Act of 1965 (banning literacy tests and creating federal preclearance).",
    teach:
      "The classic U.S. Civil Rights Movement achieved legal and political transformation not through one single tactic, but by interlocking three distinct strategies aimed at different pressure points of American power. Court litigation by the NAACP Legal Defense Fund dismantled the constitutional foundation of Jim Crow—winning Brown v. Board of Education (1954) and Browder v. Gayle (1956)—yet judicial decrees alone moved slowly where local officials resisted enforcement. Economic boycotts and sit-ins applied direct financial and community leverage to municipal transit systems and businesses, while mass marches from Birmingham to Selma exposed brutal state resistance on national television, building the public urgency needed for Congress and the President to enact the Civil Rights Act of 1964 and the Voting Rights Act of 1965.",
    guided: {
      prompt: "Look closely at Strategy 1 and Strategy 2 in the record. How did the Montgomery Bus Boycott (1955–1956) and the federal court case Browder v. Gayle (1956) reinforce each other?",
      choices: [
        "The U.S. Supreme Court declined to hear Browder v. Gayle until Congress revised the 14th Amendment nine years later in 1965.",
        "The 381-day boycott applied sustained economic pressure locally while federal litigation invalidated bus segregation statutes.",
        "Montgomery city officials voluntarily ended bus segregation on day one before any carpool boycott or court challenge began.",
      ],
      correct: 1,
      hint: "Notice what economic leverage the 381-day carpool boycott exerted at the same time NAACP attorneys pursued federal court relief in Browder v. Gayle.",
    },
    practice: {
      prompt: "Which documented federal legislative outcome was most directly catalyzed by the 1965 Selma-to-Montgomery marches and televised state-trooper violence on Edmund Pettus Bridge?",
      choices: [
        "The Voting Rights Act of 1965, banning literacy tests and authorizing federal oversight of voter registration.",
        "The Federal-Aid Highway Act of 1956, funding interstate expressways connecting major urban and suburban centers.",
        "The Plessy v. Ferguson ruling, affirming state 'separate but equal' rules across interstate passenger rail cars.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Link each civil rights strategy to the primary institutional target and documented outcome it produced.",
      pairs: [
        ["NAACP federal appellate litigation (Brown v. Board, 1954)", "Struck down state-mandated school segregation under the 14th Amendment"],
        ["381-day Montgomery Bus Boycott and 1960 lunch-counter sit-ins", "Imposed direct economic pressure on segregated transit and retail venues"],
        ["1963 Birmingham campaign and March on Washington", "Mobilized national opinion supporting the Civil Rights Act of 1964"],
        ["1965 Selma-to-Montgomery voting-rights marches", "Triggered congressional passage of the Voting Rights Act of 1965"],
      ],
    },
    check: {
      prompt: "Why did civil rights organizers conclude after 1954 that court victories alone were insufficient to end segregation across the South?",
      choices: [
        "Because federal appellate courts lacked constitutional jurisdiction to review state public-school laws under the 14th Amendment.",
        "Because Brown v. Board of Education applied strictly to privately owned restaurants rather than public K–12 school systems.",
        "Because state 'massive resistance' stalled desegregation for years, requiring boycotts, marches, and federal laws.",
      ],
      correct: 2,
    },
    reteach:
      "Connect each of the three civil rights strategies to the specific branch or lever of power it moved: **Court Cases -> Judicial Branch** (establishing constitutional illegality of Jim Crow, as in *Brown* and *Browder v. Gayle*); **Boycotts & Sit-Ins -> Local Economy & Businesses** (raising the financial cost of maintaining segregated buses and lunch counters); **Mass Marches -> Public Opinion, Congress & Presidency** (making disenfranchisement and violence impossible to ignore nationally, culminating in the 1964 Civil Rights Act and 1965 Voting Rights Act). Seeing how all three worked together explains why the movement achieved structural federal laws rather than isolated rulings.",
    transfer: {
      setting: "Civic museum documentary script",
      prompt: "A documentary editor proposes cutting the 1960 Greensboro sit-ins and the 1965 Selma marches to show only Supreme Court arguments, claiming 'court cases did everything.' Which evidence-based critique should the historical advisor make?",
      choices: [
        "Supreme Court rulings carried zero legal authority anywhere in the South until after the Montgomery Bus Boycott ended in 1956.",
        "Litigation broke Jim Crow doctrine, while boycotts, sit-ins, and marches built the economic and political force behind the 1964–1965 laws.",
        "Mass marches in Birmingham and Selma were organized primarily to overturn Brown v. Board of Education and restore local control.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which concise summary accurately links all three civil rights strategies—court cases, boycotts, and marches—to specific documented results?",
      choices: [
        "Litigation won Brown (1954); boycotts/sit-ins pressured transit and lunch counters; marches drove the 1964 Civil Rights and 1965 Voting Rights Acts.",
        "Boycotts ratified the 14th Amendment in 1954, court filings organized the 381-day Montgomery carpool system, and Selma created 'separate but equal.'",
        "All three strategies focused exclusively on northern manufacturing tariffs and culminated directly in Congress passing the 1935 Social Security Act.",
      ],
      correct: 0,
      rubric: {
        what: "linking civil rights litigation, economic boycotts, and mass marches each to specific documented outcomes",
        notYet: "Mismatches historical outcomes to an unrelated strategy or omits two of the three core civil rights strategies.",
        partly: "Accurately pairs one or two strategies with outcomes, but leaves unclear how boycotts or marches reinforced legal victories.",
        yes: "Accurately links court cases, boycotts/sit-ins, and mass marches each to distinct targets and documented historical outcomes.",
      },
    },
  },

  "aivo.social-studies.11.cold-war-flashpoints": {
    materials: "1948–1949 Berlin Airlift logistics map, October 1962 ExComm crisis timeline, and escalation/de-escalation analysis cards",
    stimulus:
      "Cold War Crisis Dossier — Escalation & De-Escalation in Berlin (1948–1949) and Cuba (1962)\n• Crisis 1 — Berlin Blockade (June 1948–May 1949): After Western Allies introduced a unified Deutsche Mark in western Germany and West Berlin (deep inside the Soviet occupation zone), Stalin cut all rail, road, and canal routes into West Berlin to force Western withdrawal.\n  — How Direct War Was Avoided: Rejecting proposals to push an armed convoy down the autobahn (which risked direct Red Army fire), President Truman and British leaders launched the Berlin Airlift—flying ~277,000 sorties delivering ~2.3 million tons of coal and food. Unwilling to shoot down unarmed supply planes and trigger war, the USSR lifted the blockade in May 1949.\n• Crisis 2 — Cuban Missile Crisis (Oct. 16–28, 1962): After U.S. U-2 reconnaissance photographed Soviet medium-range nuclear missiles installed in Cuba (following the 1961 Bay of Pigs invasion and U.S. Jupiter missiles in Turkey), President Kennedy's ExComm weighed immediate air strikes vs. a naval 'quarantine' (blockade).\n  — How Direct War Was Avoided: Kennedy chose the naval quarantine—buying time for diplomacy—and accepted Khrushchev's back-channel compromise: the USSR dismantled Cuban missiles in exchange for a public U.S. non-invasion pledge for Cuba plus a quiet U.S. pledge to remove aging Jupiter missiles from Turkey. Afterward, both powers established the Moscow–Washington Hotline and signed the 1963 Limited Test Ban Treaty.",
    teach:
      "Two defining Cold War flashpoints—the 1948–1949 Berlin Blockade and the 1962 Cuban Missile Crisis—pushed the United States and the Soviet Union to the brink of direct military conflict, yet both ended short of superpower war because leaders deliberately selected calibrated off-ramps. In Berlin, Stalin's overland blockade threatened starvation in West Berlin; Truman avoided an armed armored breakthrough on the ground by sustaining the massive Berlin Airlift, putting the burden of firing the first shot on Moscow. Fourteen years later, Soviet nuclear missiles in Cuba triggered thirteen days of existential risk; Kennedy rejected an immediate surprise air strike in favor of a naval quarantine that preserved diplomatic breathing room, allowing a face-saving settlement trading Soviet withdrawal from Cuba for a U.S. non-invasion pledge and quiet removal of Jupiter missiles in Turkey.",
    guided: {
      prompt: "Examine Crisis 1 (Berlin Blockade) in the dossier. Why did President Truman's choice of the Berlin Airlift lower the risk of direct superpower war compared with forcing an armed tank convoy through Soviet checkpoints?",
      choices: [
        "Cargo aircraft could transport nuclear warheads straight to Moscow much more reliably than armored vehicles could cross East Germany.",
        "Stalin had already signed a binding 1945 treaty assigning Western armies unrestricted operational control over East German railways.",
        "Air supply sustained West Berlin without ground combat, placing the burden of firing first on Moscow.",
      ],
      correct: 2,
      hint: "Compare what would happen immediately if U.S. tanks tried to break a Soviet roadblock versus flying unarmed food and coal planes into West Berlin airfields.",
    },
    practice: {
      prompt: "During the October 1962 Cuban Missile Crisis, why did choosing a naval 'quarantine' rather than immediate air strikes against Cuban missile sites prove decisive in avoiding nuclear escalation?",
      choices: [
        "The naval quarantine sank every Soviet submarine patrolling the Atlantic Ocean before Khrushchev could review diplomatic messages.",
        "It signaled U.S. resolve without day-one casualties, buying time for back-channel deals trading missiles and non-invasion.",
        "The UN Security Council voted unanimously on October 17 to assume joint naval command over both U.S. and Soviet warships.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Cold War decision or aftermath to its role in escalation or crisis de-escalation.",
      pairs: [
        ["Soviet cutoff of road, rail, and canal access into West Berlin (1948)", "Escalatory step in Berlin Crisis"],
        ["277,000 Allied food and coal flights sustaining West Berlin", "Non-combat response averting ground war"],
        ["Secret U.S.–Soviet agreement linking Cuba non-invasion pledge and Turkey Jupiters", "Face-saving diplomatic off-ramp in 1962"],
        ["Moscow–Washington direct Hotline and 1963 Limited Test Ban Treaty", "Institutional crisis-prevention safeguard after 1962"],
      ],
    },
    check: {
      prompt: "What shared strategic lesson emerges from comparing how both the 1948–1949 Berlin Blockade and the 1962 Cuban Missile Crisis ended without direct U.S.–Soviet war?",
      choices: [
        "Proportional, reversible moves that keep communication open and offer a non-humiliating exit help prevent escalation.",
        "Cutting off all diplomatic channels with a rival power reliably compels unconditional military withdrawal within twenty-four hours.",
        "Once nuclear weapons entered Europe and Cuba, neither superpower ever altered its initial military deployment or crisis posture.",
      ],
      correct: 0,
    },
    reteach:
      "Analyze Cold War flashpoints with a three-step escalation ladder: **Trigger -> Maximum-Risk Option Rejected -> Calibrated Off-Ramp Chosen**. In Berlin (1948), currency reform and Soviet encirclement triggered the blockade; Truman rejected an armed road convoy and chose the Airlift, denying Stalin West Berlin without starting shooting. In Cuba (1962), Soviet missiles triggered the crisis; Kennedy rejected an immediate air strike and chose a naval quarantine plus a back-channel deal (no U.S. invasion of Cuba + quiet removal of U.S. Jupiters in Turkey). Both crises proved that buying time and creating face-saving exits mattered as much as military resolve.",
    transfer: {
      setting: "Diplomatic crisis-management simulation",
      prompt: "In a diplomatic simulation modeled on ExComm, one advisor urges an immediate surprise bombardment of a rival power's outpost while another urges a visible maritime perimeter paired with private talks offering a mutual pullback. Which historical precedent best supports the second advisor's caution?",
      choices: [
        "The 1948 Berlin Airlift collapsed after three weeks of bad weather, proving immediate armed assault outperforms logistics or diplomacy.",
        "The 1962 Cuban Missile Crisis demonstrated that immediate surprise air strikes prevented Moscow from detecting U.S. naval movements.",
        "Both the 1948 Berlin Airlift and 1962 quarantine plus back-channel talks showed non-lethal pressure with an exit averted war.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which historical explanation accurately accounts for how both the Berlin Blockade and the Cuban Missile Crisis escalated and how direct war was avoided?",
      choices: [
        "Both crises ended solely because UN peacekeeping battalions took over military checkpoints in Berlin and Havana before leaders negotiated.",
        "Berlin's land blockade was countered by the non-combat Airlift; Cuba's missile deployment eased via naval quarantine and a missile/non-invasion deal.",
        "Both crises opened with direct naval engagements between U.S. and Soviet warships that convinced both powers to dismantle nuclear arsenals.",
      ],
      correct: 1,
      rubric: {
        what: "explaining escalation triggers and de-escalation choices that avoided direct war in two Cold War flashpoints",
        notYet: "Describes only one crisis or misidentifies the escalation trigger or diplomatic/operational off-ramp that averted direct war.",
        partly: "Identifies both Berlin and Cuba accurately, but omits either the specific escalatory step or the concrete decision that prevented direct combat.",
        yes: "Clearly traces what raised war risk in both Berlin and Cuba and explains the specific calibrated responses and compromises that averted direct superpower war.",
      },
    },
  },

  "aivo.social-studies.11.comparative-advantage-table": {
    materials: "two-country output and opportunity-cost table, trade-gain calculation worksheet, and terms-of-trade number line",
    stimulus:
      "Two-Country Daily Production Possibilities (Identical Resource Hours)\n• Country A (Solara): 40 solar panels OR 20 tons of grain\n  — Opportunity cost of 1 solar panel = 20 / 40 = 0.5 tons of grain\n  — Opportunity cost of 1 ton of grain = 40 / 20 = 2.0 solar panels\n• Country B (Verda): 15 solar panels OR 15 tons of grain\n  — Opportunity cost of 1 solar panel = 15 / 15 = 1.0 ton of grain\n  — Opportunity cost of 1 ton of grain = 15 / 15 = 1.0 solar panel\nKey Distinction: Solara holds ABSOLUTE advantage in BOTH goods (40 > 15 and 20 > 15), yet COMPARATIVE advantage goes to whichever country has the LOWER opportunity cost—Solara in solar panels (0.5 < 1.0) and Verda in grain (1.0 < 2.0).",
    teach:
      "Comparative advantage explains one of economics' most surprising findings: two countries can both gain from specializing and trading even when one country is more productive at making *every* good. Absolute advantage simply asks who produces more total units using the same resources (Solara leads in both solar panels and grain). Comparative advantage, however, compares *opportunity cost*—what a country must give up to produce one extra unit. Solara sacrifices only 0.5 tons of grain per solar panel (versus Verda's 1.0 ton), giving Solara comparative advantage in solar panels; Verda sacrifices only 1.0 solar panel per ton of grain (versus Solara's 2.0 panels), giving Verda comparative advantage in grain. If they trade at a price between their two opportunity costs—such as 1.5 solar panels per ton of grain—both countries end up consuming beyond their solo production limits.",
    guided: {
      prompt: "Using the Solara–Verda production table, why should Verda specialize in grain even though Solara can produce 20 tons of grain per day compared with Verda's 15 tons?",
      choices: [
        "Verda gives up only 1.0 solar panel per ton of grain versus Solara's 2.0 panels, giving Verda the lower opportunity cost.",
        "Verda holds an absolute productivity advantage in both grain and solar panels because its daily output ratio is exactly 1 to 1.",
        "Solara faces an international trade ban against harvesting grain whenever its daily solar-panel output exceeds thirty units.",
      ],
      correct: 0,
      hint: "Compare the opportunity cost of 1 ton of grain in Solara (2.0 solar panels) with the opportunity cost of 1 ton of grain in Verda (1.0 solar panel).",
    },
    practice: {
      prompt: "Country X can produce 60 microchips OR 30 tons of coffee per day. Country Y can produce 24 microchips OR 16 tons of coffee per day. Computing opportunity costs, who has the comparative advantage in each good and should specialize accordingly?",
      choices: [
        "Country X holds comparative advantage in both microchips and coffee because 60 > 24 and 30 > 16, leaving no gain from trade.",
        "Country X specializes in microchips (0.5 vs. 0.67 coffee/chip) and Country Y specializes in coffee (1.5 vs. 2.0 chips/coffee).",
        "Country Y specializes in microchips (1.5 vs. 2.0 coffee/chip) while Country X specializes in coffee (0.5 vs. 0.67 chips/coffee).",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each economic concept from the Solara–Verda table to its exact numerical or analytical meaning.",
      pairs: [
        ["Solara producing 40 panels vs. Verda's 15 panels", "Absolute advantage in solar panels"],
        ["Solara giving up 0.5 tons of grain per solar panel vs. Verda's 1.0 ton", "Comparative advantage in solar panels"],
        ["Verda giving up 1.0 solar panel per ton of grain vs. Solara's 2.0 panels", "Comparative advantage in grain"],
        ["Trading 1 ton of grain for 1.5 solar panels", "Mutually beneficial terms of trade"],
      ],
    },
    check: {
      prompt: "In the Solara–Verda example (where 1 ton of grain costs Verda 1.0 solar panel and costs Solara 2.0 solar panels), which terms of trade would benefit BOTH countries?",
      choices: [
        "1 ton of grain traded for 0.8 solar panels, giving Verda fewer panels per ton than its own domestic opportunity cost.",
        "1 ton of grain traded for 2.5 solar panels, charging Solara more panels per ton than making grain domestically.",
        "1 ton of grain traded for 1.5 solar panels, giving Verda over 1.0 panel while charging Solara under 2.0 panels.",
      ],
      correct: 2,
    },
    reteach:
      "Never guess specialization by eyeballing the biggest output numbers—always compute a mini opportunity-cost ratio using **'Other Over Same'**: to find the opportunity cost of 1 unit of Good A, divide maximum Good B by maximum Good A. For Solara, 1 solar panel costs 20/40 = 0.5 grain, and 1 grain costs 40/20 = 2.0 panels. For Verda, 1 panel costs 15/15 = 1.0 grain, and 1 grain costs 15/15 = 1.0 panel. Circle the SMALLER number in each column—each country specializes where its sacrifice is smallest, even if one nation has absolute advantage across the entire row!",
    transfer: {
      setting: "Small-business task specialization",
      prompt: "A graphic designer can code 4 web pages or design 8 logos per day; her new assistant can code 2 web pages or design 2 logos per day. Using comparative-advantage logic, how should the two specialize to maximize total studio output?",
      choices: [
        "The designer focuses on logos (0.5 vs. 1.0 page/logo) while the assistant codes web pages (1.0 vs. 2.0 logos/page).",
        "The designer should complete every web page and every logo alone because she maintains an absolute productivity lead in both tasks.",
        "The assistant should design all client logos while the designer codes every web page because 8 logos exceeds 4 web pages.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An economics student reviews a table where Country P makes 100 bikes or 50 tents and Country Q makes 40 bikes or 40 tents. Which statement accurately states comparative advantage and why trade still helps Country P?",
      choices: [
        "Country P should make both bikes and tents without trading because 100 > 40 and 50 > 40 eliminates any possible gains from trade.",
        "Country P specializes in bikes (0.5 vs. 1.0 tent/bike) and Q in tents (1.0 vs. 2.0 bikes/tent); trading at 1.5 bikes/tent helps both.",
        "Country Q has comparative advantage in bikes (1.0 tent/bike) while Country P holds comparative advantage in tents (2.0 bikes/tent).",
      ],
      correct: 1,
      rubric: {
        what: "computing opportunity costs from a two-country, two-good table to identify comparative advantage and specialization",
        notYet: "Confuses absolute advantage with comparative advantage or inverts the opportunity-cost ratios.",
        partly: "Computes opportunity costs for one good accurately, but omits the specialization match or why the more productive country still gains from trade.",
        yes: "Accurately calculates opportunity costs for both countries and goods, assigns specialization by lowest opportunity cost, and identifies mutually beneficial trade.",
      },
    },
  },

  "aivo.social-studies.11.depression-new-deal": {
    materials: "1929–1940 U.S. unemployment and banking charts, New Deal program profiles (CCC, WPA, FDIC, Social Security, AAA), and historical evaluation sheet",
    stimulus:
      "Great Depression & New Deal Evidence Table (1929–1939)\n• Documented Structural Causes: Over-leveraged credit & 1929 stock crash; cascading bank failures (1930–1933) that destroyed savings and shrank the U.S. money supply by ~30%; falling farm prices and weak consumer purchasing power; Smoot-Hawley tariffs (1930) worsening global trade contraction.\n• New Deal Program 1 — Works Progress Administration (WPA, 1935–1943): Federal work-relief hiring ~8.5 million unemployed Americans to build roads, schools, bridges, parks, and public murals. Evidence: Provided immediate income and lasting infrastructure, lowering unemployment from 25% (1933) toward ~14% (1937), yet faced criticism for deficit spending, uneven regional wage rates, and exclusion/under-representation of women and Black workers in skilled roles; full employment (~1%–2%) arrived only during WWII.\n• New Deal Program 2 — Social Security Act (1935): Created permanent federal old-age pensions (funded by payroll taxes), unemployment insurance, and aid for dependent children. Evidence: Built an enduring social safety net that dramatically reduced senior poverty over subsequent decades, yet originally excluded agricultural and domestic workers—disproportionately omitting Black and Latino workers in the 1930s until later amendments (1950s).",
    teach:
      "Evaluating the Great Depression and the New Deal requires testing historical claims against measurable outcomes rather than treating Roosevelt's programs as either a total miracle or a total bust. Behind the 1929 crash lay deeper structural faults—especially unregulated bank runs that shrank the U.S. money supply by nearly a third and froze credit across farms and factories. New Deal programs pursued Relief, Recovery, and Reform with real, uneven results: the WPA put 8.5 million people to work building lasting infrastructure and cut unemployment substantially by 1937 without ending the Depression alone, while the Social Security Act transformed long-term retirement security yet initially excluded agricultural and domestic occupations, reflecting Southern congressional compromises that left out a majority of Black workers until later expansions.",
    guided: {
      prompt: "Examine the New Deal evidence table. What documented limitation did the original 1935 Social Security Act share with how several early New Deal programs operated?",
      choices: [
        "It repealed federal deposit insurance across Midwestern farming states in 1936, leaving rural depositors unprotected.",
        "While building a lasting safety net, it initially excluded farm and domestic jobs, disproportionately omitting Black and Latino workers.",
        "It paid higher monthly retirement pensions to unemployed workers under age 25 than to retired seniors over age 65.",
      ],
      correct: 1,
      hint: "Read the 'Evidence' line for Program 2 (Social Security Act) carefully to see which job categories were left out of the 1935 law.",
    },
    practice: {
      prompt: "Economists studying the 1930–1933 collapse point out that more than 9,000 U.S. banks failed, wiping out uninsured deposits and shrinking the money supply by about 30%. How did this banking crisis amplify the 1929 stock market crash into a full depression?",
      choices: [
        "It sparked rapid consumer price inflation that doubled factory wages across northern industrial cities by the end of 1932.",
        "It forced the federal government to suspend the U.S. Post Office and halt all interstate railroad freight shipments nationwide.",
        "Lost savings and collapsed credit choked off business investment and consumer spending, pushing joblessness near 25%.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each New Deal agency or Depression factor to its primary purpose (Relief, Recovery, Reform, or Crisis Cause).",
      pairs: [
        ["Cascading uninsured bank runs shrinking the money supply by ~30%", "Major amplifying cause of the Great Depression"],
        ["Works Progress Administration (WPA) hiring 8.5 million workers for public projects", "Immediate jobs Relief and public infrastructure"],
        ["Agricultural Adjustment Act (AAA) aiming to lift depressed crop prices", "Sectoral Recovery (with tenant-farmer displacement flaws)"],
        ["FDIC deposit insurance and 1935 Social Security Act", "Long-term institutional Reform and safety net"],
      ],
    },
    check: {
      prompt: "Historians note that U.S. unemployment dropped from roughly 25% in 1933 to about 14% in 1937, rose again in the 1937–1938 recession after federal spending was trimmed, and finally fell below 5% in 1942. What balanced judgment does this timeline support about the New Deal?",
      choices: [
        "New Deal programs eased hardship and built lasting reforms, yet full employment returned only under World War II mobilization.",
        "New Deal agencies kept national unemployment locked permanently above 25% in every single year from 1933 through 1950.",
        "New Deal work-relief programs eliminated unemployment completely by 1935 prior to congressional passage of Social Security.",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate the Great Depression and New Deal with a two-part evidence test: First, trace a verified cause beyond 'people lost money in stocks'—such as bank collapses shrinking credit and the money supply, or weak farm demand. Second, judge two specific New Deal programs against *their own goals* using both achievements and documented flaws: e.g., WPA built enduring public works and employed millions (achievement) yet left unemployment in double digits until WWII (limit); Social Security built permanent elder security (achievement) yet originally excluded farm and domestic laborers (limit). That nuanced evaluation separates historical inquiry from slogans.",
    transfer: {
      setting: "U.S. History historiography debate",
      prompt: "During a classroom debate, Speaker A claims 'The New Deal completely ended the Great Depression by 1936,' while Speaker B claims 'The New Deal accomplished nothing lasting.' Which evidence-backed synthesis corrects BOTH exaggerations?",
      choices: [
        "Speaker A fits the evidence completely because national unemployment dropped to 1% right after the 1933 Bank Holiday closed weak banks.",
        "Neither fits: the New Deal did not end joblessness before WWII, yet FDIC, WPA, and Social Security built lasting reforms despite exclusions.",
        "Speaker B fits the evidence completely because Congress repealed the FDIC, SEC, and Social Security Act before World War II began.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which concise historical evaluation best explains one cause of the Great Depression and weighs concrete evidence on two New Deal responses?",
      choices: [
        "High 1928 federal income taxes triggered the Depression, and WPA and Social Security erased unemployment by 1934 with zero occupational exclusions.",
        "U.S. World War I reparations payments caused the Depression, and New Deal laws responded strictly by lowering tariff rates on European steel imports.",
        "Bank failures shrank credit and money supply; WPA gave vital relief short of full employment, while Social Security built lasting pensions with exclusions.",
      ],
      correct: 2,
      rubric: {
        what: "explaining a Depression cause and evaluating documented outcomes and limits of two New Deal programs",
        notYet: "Names no verified structural cause or judges New Deal programs with broad praise or criticism unsupported by outcome evidence.",
        partly: "Explains a valid cause and describes two New Deal programs accurately, but omits measurable results or documented exclusions/limitations.",
        yes: "Supports a verified Depression cause and weighs both documented achievements and concrete limitations of two specific New Deal responses.",
      },
    },
  },

  "aivo.social-studies.11.electoral-college-debate": {
    materials: "Article II Section 1 and 12th Amendment excerpts, historical popular-vs-electoral vote table (1888, 2000, 2016), and state allocation chart",
    stimulus:
      "Constitutional & Empirical Briefing — The U.S. Electoral College\n• Mechanics (Article II, Sec. 1 & 12th Amendment): 538 total electors (each state's House seats + 2 Senators, plus 3 for D.C. under the 23rd Amendment); 270 needed to win. Forty-eight states + D.C. currently use winner-take-all allocation by state statute (Maine and Nebraska split by congressional district plus statewide winner).\n• Empirical Data Points:\n  — Divergent Outcomes: In 5 of 59 U.S. presidential elections (1824, 1876, 1888, 2000, 2016), the Electoral College winner did not win the national popular vote plurality.\n  — Small-State Floor: Because every state receives at least 3 electors (2 Senate + 1 House minimum), Wyoming (~580,000 residents -> 3 electors) has roughly 1 elector per 193,000 residents, whereas California (~39 million -> 54 electors) has roughly 1 elector per 722,000 residents.\n  — Campaign Geography: Nonpartisan campaign-event trackers show over 85% of general-election presidential rallies and ad spending concentrate in 6–10 competitive 'swing' states rather than either the smallest states or the largest safe states.\n• Competing Constitutional Values: Defenders emphasize state-based federalism, broad geographic coalitions, and isolating recounts inside close states rather than running a single nationwide recount. Critics emphasize political equality ('one person, one vote'), preventing popular-vote/electoral splits, and encouraging voter turnout across non-swing states.",
    teach:
      "Debating the Electoral College as a political scientist means distinguishing *constitutional values* from *verifiable election evidence*. Supporters draw on federalism and Article II's design: requiring candidates to build cross-state coalitions, preserving a formal role for states in electing the federal executive, and confining razor-thin recounts to individual states rather than a 150-million-ballot national recount. Critics appeal to democratic equality and empirical trends: pointing out that five elections (including 2000 and 2016) produced a divergence between the national popular vote and the electoral winner, that the two-Senate-seat floor gives small states higher electors-per-resident ratios, and that state-level winner-take-all rules actually funnel general-election campaigning into a small cluster of competitive swing states rather than small rural states broadly.",
    guided: {
      prompt: "Check the empirical data in the briefing against a common claim in Electoral College debates. What does campaign-event tracking show about the claim that the current system forces presidential candidates to campaign heavily in all small states?",
      choices: [
        "Campaign trackers show small non-competitive rural states routinely host over 75% of all general-election presidential rallies.",
        "Campaign trackers show federal election rules prohibit presidential nominees from holding rallies inside states with over 20 electors.",
        "Campaign trackers show over 85% of events concentrate in 6–10 competitive swing states due to winner-take-all rules.",
      ],
      correct: 2,
      hint: "Look under 'Campaign Geography' in the briefing to see where general-election rallies and advertising actually concentrate.",
    },
    practice: {
      prompt: "Which argument best represents a well-grounded constitutional case *in favor* of retaining the Electoral College without misstating empirical facts?",
      choices: [
        "It reinforces state-based federalism through cross-state coalitions and confines close recounts inside individual states.",
        "It guarantees constitutionally that the national popular-vote leader wins the presidency in 100% of U.S. elections without exception.",
        "It requires all fifty states by federal constitutional mandate to award presidential electors proportionally by individual county.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each statement by whether it reflects an evidence-backed pro-Electoral College argument, an evidence-backed critique, or a constitutional/statutory fact.",
      pairs: [
        ["48 states choose winner-take-all allocation by state law rather than Article II text", "Constitutional/statutory rule"],
        ["Isolates tight recounts within specific states and reinforces federalism", "Argument favoring the Electoral College"],
        ["Divergent popular vs. electoral outcomes occurred in 2000 and 2016", "Empirical evidence cited by critics"],
        ["National Popular Vote Interstate Compact or Maine/Nebraska district allocation", "Proposed or existing state-level reform"],
      ],
    },
    check: {
      prompt: "Why does Wyoming have roughly 1 electoral vote per 193,000 residents while California has roughly 1 electoral vote per 722,000 residents?",
      choices: [
        "Because California residents are legally restricted from voting for electors apportioned to House of Representatives districts.",
        "Because every state receives 2 Senate electors regardless of population alongside its population-based House electors.",
        "Because the 23rd Amendment capped coastal states with more than ten million residents at half their congressional total.",
      ],
      correct: 1,
    },
    reteach:
      "To weigh Electoral College arguments rigorously, separate *what each side values most* from *what election data actually show*. Supporters prioritize federalism, state-by-state coalition incentives, and localized recounts; critics prioritize equal individual vote weight ('one person, one vote'), preventing popular-vote/electoral splits, and broader national campaigning beyond swing states. Also remember a vital constitutional detail: the Constitution sets each state's total electors (House + 2 Senate), whereas *state legislatures*—not the Constitution—chose winner-take-all rules, which is why Maine and Nebraska already allocate electors differently.",
    transfer: {
      setting: "State legislature civics testimony",
      prompt: "A state legislator proposes shifting her state from winner-take-all to awarding electors proportionally by statewide vote share, claiming 'the U.S. Constitution requires a federal amendment before our state can change winner-take-all.' How does Article II, Section 1 test her claim?",
      choices: [
        "She is right; the 12th Amendment explicitly mandates statewide winner-take-all allocation across all fifty U.S. states.",
        "Only the U.S. Supreme Court holds authority to alter how an individual state allocates its electors before each census.",
        "Article II lets state legislatures choose how to appoint electors—as Maine and Nebraska do—without a federal amendment.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which balanced two-source evaluation best weighs competing arguments about the Electoral College using constitutional and election evidence?",
      choices: [
        "Defenders value federalism and localized recounts, while critics cite five popular/electoral splits, uneven ratios, and swing-state focus.",
        "Both sources confirm the Electoral College never diverges from the popular vote and assigns identical per-capita voting weight nationwide.",
        "Critics prove the Electoral College violates Article II text, whereas defenders show every small rural state hosts equal campaign visits.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating competing arguments for and against the Electoral College using constitutional rules and election data",
        notYet: "Presents only one side as unquestioned truth or relies on inaccurate claims about Article II rules or election history.",
        partly: "Summarizes one argument for and one argument against accurately, but omits empirical evidence (such as historical divergences or campaign data).",
        yes: "Weighs the core values of both sides accurately and tests competing claims against constitutional rules and verifiable election evidence.",
      },
    },
  },

  "aivo.social-studies.11.gis-layers-policy": {
    materials: "three-layer municipal GIS overlay packet (bus frequency, median household income, urban flood/heat hazard zones) and site-selection matrix",
    stimulus:
      "Municipal GIS Three-Layer Overlay — City of Cedarbrook Resilience Hub Siting\nPolicy Question: Where should Cedarbrook build its first solar-backed Cooling & Emergency Transit Hub to serve residents most vulnerable to summer extreme heat and flash flooding?\n• Layer 1 (Hazard Exposure — Heat & Flood): District Eastside (+8.5°F urban heat island; 100-year floodplain covers 40% of blocks) | District Northridge (+7.0°F heat island; 5% floodplain) | District Westlake (+1.5°F heat island; 2% floodplain).\n• Layer 2 (Socioeconomic Need — Median Household Income & Car Ownership): Eastside ($36,200 median; 34% households without a car) | Northridge ($58,400; 11% without a car) | Westlake ($112,000; 3% without a car).\n• Layer 3 (Transit Network): Eastside has a major east-west bus line (15-min headways) intersecting two neighborhood feeder stops at 4th & Pine, just outside the immediate floodplain rim; Northridge has hourly bus service; Westlake has commuter rail + private vehicle access.",
    teach:
      "A Geographic Information System (GIS) answers local policy questions far more accurately than any single map because it stacks distinct spatial data layers over the exact same geography. Looking only at a hazard layer might flag two hot districts without showing who can afford air conditioning or drive away during a power outage. Stacking Cedarbrook's three layers—hazard exposure, household income/car access, and transit connectivity—reveals sharp spatial intersection: District Eastside combines the highest heat (+8.5°F) and flood exposure with the lowest median income ($36,200) and highest share of car-free households (34%). Checking the transit and floodplain layers together further refines exact siting: placing the hub at 4th & Pine—on frequent 15-minute bus routes yet just outside the active floodplain—maximizes equitable access while keeping the shelter itself dry during storms.",
    guided: {
      prompt: "Stack all three GIS layers from the Cedarbrook overlay. Why does placing the Resilience Hub at 4th & Pine in District Eastside outperform placing it in District Northridge or inside Eastside's lowest-lying floodplain block?",
      choices: [
        "4th & Pine pairs Eastside's highest heat/low-income need with 15-minute bus access just outside the active floodplain.",
        "District Westlake and District Northridge lack paved arterial streets capable of supporting solar backup generators.",
        "Placing the shelter inside the deepest floodplain guarantees uninterrupted bus departures during heavy flash storms.",
      ],
      correct: 0,
      hint: "Check how all three layers—hazard safety, income/car-free need, and 15-minute transit access—align specifically at 4th & Pine.",
    },
    practice: {
      prompt: "A city councilor looks ONLY at Layer 3 (Transit Network) and proposes putting a mobile medical van next to Westlake's commuter rail station because ridership is high. What blind spot does stacking Layer 1 (Hazards) and Layer 2 (Income/Car Access) expose?",
      choices: [
        "Westlake has zero commuter rail connections and experiences Cedarbrook's highest annual flash-flood exposure.",
        "Eastside lacks public bus corridors altogether, making mobile medical outreach physically impossible for car-free residents.",
        "Westlake has low hazard risk, $112k median income, and 97% car ownership—leaving higher-risk Eastside residents underserved.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each GIS spatial layer to the specific policy question it helps planners evaluate.",
      pairs: [
        ["Urban heat-island and 100-year floodplain layer", "Where physical climate risks are highest and where buildings must avoid inundation"],
        ["Median household income and zero-vehicle household layer", "Which residents have the fewest private resources to adapt or evacuate"],
        ["Bus headway frequency and station-buffer layer", "Whether car-free residents can physically reach a public facility"],
        ["Spatial intersection (stacking all three layers)", "Pinpointing high-need, high-risk, transit-accessible priority sites"],
      ],
    },
    check: {
      prompt: "After stacking transit, income, and hazard maps, what important *limitation* of GIS data should analysts check before finalizing a neighborhood policy site?",
      choices: [
        "Municipal GIS software cannot overlay more than two color-coded data layers accurately on standard city screens.",
        "Map layers can lag new construction or miss local barriers like broken sidewalks, requiring field checks and community input.",
        "Digital GIS layers automatically record live resident preferences, eliminating any need for neighborhood meetings.",
      ],
      correct: 1,
    },
    reteach:
      "Think of GIS stacking as putting transparent tracing sheets on a lighted table: Sheet 1 shows **Where the hazard is** (floods, heat, pollution), Sheet 2 shows **Who is most vulnerable** (income, age, car-free households), and Sheet 3 shows **How services connect** (frequent bus lines, clinics, high-ground roads). Where the urgent zones overlap across all three sheets, you find the strongest policy match—and checking for conflicts between sheets (like avoiding building a shelter inside a flood zone) prevents expensive planning mistakes.",
    transfer: {
      setting: "County broadband and library expansion",
      prompt: "A county planning team wants to place free evening Wi-Fi and study kiosks. They overlay (1) census tracts with low home-broadband subscription, (2) high youth/student density, and (3) evening bus routes. Which tract should receive first priority?",
      choices: [
        "Tract C, where 96% of households already subscribe to gigabit fiber internet alongside low student density and express highways.",
        "Tract A, where low home broadband and high youth density sit six miles away from the nearest evening bus route or sidewalk.",
        "Tract B, where low home broadband and high youth density intersect directly on an evening bus route and walkable center.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A city planner must justify siting Cedarbrook's Resilience Hub using all three GIS layers (hazards, income/car access, and transit). Which evidence-backed recommendation best answers the policy question?",
      choices: [
        "Place it at 4th & Pine in Eastside, uniting +8.5°F heat, $36.2k income, 34% car-free need, and 15-min buses above floodwaters.",
        "Place it in Westlake because its +1.5°F heat reading, $112k median income, and rail garages ensure low facility wear and quick parking.",
        "Place it inside Eastside's lowest-elevation floodplain block so neighborhood walkers never cross arterial bus avenues during winter.",
      ],
      correct: 0,
      rubric: {
        what: "stacking transit, income, and hazard GIS layers to evaluate and justify a local policy siting decision",
        notYet: "Relies on a single map layer alone or recommends a site that conflicts with hazard safety or resident need.",
        partly: "Uses two layers (such as hazards and income) accurately, but omits transit access or site-level hazard placement.",
        yes: "Integrates all three spatial layers to identify overlapping need, transit reach, and safe placement, noting where a single-layer choice would miss residents.",
      },
    },
  },

  "aivo.social-studies.11.globalization-evidence": {
    materials: "opposing trade-policy briefing packet (consumer-price study vs. regional manufacturing displacement study), BLS import/wage charts, and source-corroboration grid",
    stimulus:
      "Opposing Evidence Dossier — Trade Liberalization, Consumer Prices, and Regional Jobs\n• Source A (National Consumer Economics Institute): Analyzes 1995–2020 U.S. Bureau of Labor Statistics price indices showing that expanded global supply chains lowered real prices on apparel (-28%), household appliances (-32%), and consumer electronics (-65%), saving the average household an estimated $1,500–$2,000 annually—with the largest percentage budget relief going to lower-income families who spend a greater share of income on basic goods.\n• Source B (Midwest Industrial Labor Research Center): Tracks county-level Census and employment records (2000–2015) in 45 U.S. manufacturing counties heavily exposed to import competition, documenting steep plant closures, an estimated 1.8 million displaced manufacturing jobs nationwide, prolonged wage declines for affected non-college workers, and shrinking local tax bases for schools and hospitals.\n• Analytical Synthesis Note: Both studies rely on verifiable federal datasets—they measure *different economic margins* (broad dispersed consumer gains vs. concentrated regional worker losses).",
    teach:
      "Evaluating globalization claims with economic rigor means resisting false either/or headlines and examining *which exact population and outcome* each credible source measures. Source A uses valid BLS price series to prove that global trade sharply lowered everyday costs for apparel, appliances, and electronics—yielding broad, diffuse gains across millions of households, especially lower-income shoppers. Source B uses equally valid county employment records to prove that import shocks imposed deep, concentrated, long-lasting losses on specific industrial towns and displaced workers whose retraining lagged behind plant closures. Good economic judgment checks each source's scope and data, recognizing that both statements can be empirically true at the same time—and that the real policy debate centers on how to capture consumer and export benefits while mitigating concentrated worker harm.",
    guided: {
      prompt: "Compare Source A and Source B in the opposing evidence dossier. Why do two credible research groups using official federal data reach seemingly opposite conclusions about globalization?",
      choices: [
        "One research institute invented fictional BLS price numbers while the other excluded all U.S. employment records from 2000 to 2015.",
        "Source A measures broad consumer price savings nationwide, while Source B tracks concentrated layoffs in factory counties.",
        "Falling retail apparel and electronics prices mathematically prove that zero U.S. manufacturing plants closed between 2000 and 2015.",
      ],
      correct: 1,
      hint: "Look closely at the populations and indicators each source tracks: national retail prices for all households versus local jobs in 45 manufacturing counties.",
    },
    practice: {
      prompt: "A commentator cites Source A's consumer-price savings to claim, 'Global trade creates zero losers in the American economy.' Which evidence-based critique directly tests that overstatement?",
      choices: [
        "Source A proves broad consumer savings, yet it does not refute Source B's county data showing concentrated factory layoffs.",
        "Source A's BLS index actually shows consumer electronics and appliance prices tripled nationwide between 1995 and 2020.",
        "Because Source B examined 45 import-exposed counties, Source A's nationwide household price indices must be discarded entirely.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each empirical claim by how strongly the opposing evidence dossier supports it.",
      pairs: [
        ["Import competition reduced real household prices for electronics and apparel", "Directly supported by Source A's BLS data"],
        ["Import-exposed factory counties suffered concentrated layoffs and tax-base losses", "Directly supported by Source B's county records"],
        ["Global trade delivers dispersed consumer gains alongside concentrated regional dislocation", "Balanced synthesis supported by both sources"],
        ["Global trade either benefits every worker equally or harms every consumer equally", "Overstated claim contradicted by combined evidence"],
      ],
    },
    check: {
      prompt: "Suppose a town loses its primary furniture plant to overseas imports while residents save $1,200 per year on cheaper imported goods. What does this micro-level example illustrate about the politics of trade?",
      choices: [
        "Annual household savings on imports always exceed a displaced worker's lost $52,000 paycheck inside an affected town.",
        "Local plant closures have no measurable effect on municipal school budgets, hospital revenues, or county property taxes.",
        "Thinly spread consumer savings feel modest per shopper, whereas lost paychecks and shuttered plants hit affected towns visibly.",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating competing globalization claims, run a three-question Source Scope Audit: (1) *What data did each source measure?* (prices vs. regional wages vs. export jobs); (2) *Are the effects dispersed or concentrated?* (small savings for 130 million households vs. severe job loss for 2 million workers in specific counties); (3) *Does Source A actually contradict Source B, or do they capture two halves of the same trade tradeoff?* Seeing both halves lets you evaluate trade adjustments—like wage insurance, retraining, or targeted tariffs—on real tradeoffs instead of slogans.",
    transfer: {
      setting: "Regional chamber of commerce forum",
      prompt: "A speaker proposes a sweeping 40% tariff on all imported consumer goods to restore factory jobs, asserting 'tariffs have no downside for working families.' Using the two-source framework, what tradeoff must the forum weigh?",
      choices: [
        "Tariffs may aid protected plants, yet they risk raising everyday prices on basic goods and imported parts for U.S. firms.",
        "Broad 40% tariffs immediately lower retail prices on imported electronics by 65% while tripling American farm exports abroad.",
        "Import tariffs apply exclusively to luxury yachts and cannot alter retail costs on clothing, appliances, or factory inputs.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which evidence-based evaluation accurately judges both Source A and Source B without erasing either source's documented findings?",
      choices: [
        "Source B proves Source A fabricated federal BLS price indices because domestic factory closures cannot occur while retail prices drop.",
        "Source A validly shows broad household price savings while Source B validly shows concentrated factory losses—both tradeoffs coexist.",
        "Source A proves that manufacturing counties gained 1.8 million new factory jobs precisely because retail apparel prices dropped 28%.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating opposing globalization claims on jobs and prices by weighing the scope and evidence of two credible sources",
        notYet: "Accepts one source's claim wholesale as proving zero tradeoffs or dismisses valid federal data without citing evidence.",
        partly: "Summarizes both sources accurately, but leaves unclear how dispersed consumer gains and concentrated regional job losses coexist.",
        yes: "Evaluates where each source's evidence supports its claim, identifies the scope of each dataset, and synthesizes the real tradeoffs between prices and regional employment.",
      },
    },
  },

  "aivo.social-studies.11.inequality-policy-compare": {
    materials: "quintile income-distribution bar chart, Gini index explanation sheet, and policy cost-and-effect comparison matrix",
    stimulus:
      "Income Distribution Snapshot & Two Policy Approaches (Illustrative U.S. Census-Style Data)\n• Household Income Share by Quintile (Each = 20% of Households): Lowest 20%: 3.1% (income under ~$30,000) | Second 20%: 8.2% | Middle 20%: 14.1% | Fourth 20%: 22.6% | Top 20%: 52.0% (including Top 5% holding 23.5%). Gini Index ≈ 0.49 (0 = complete equality, 1 = complete concentration).\n• Policy Approach 1 — Expanded Refundable Earned Income Tax Credit (EITC): Direct tax credit topping up earnings of low- and moderate-wage working households. Estimated Cost: ~$35 billion/year funded by general revenue or higher top marginal rates. Evidence: Directly raises *after-tax* income in the bottom two quintiles within one year and encourages labor-force participation; does not change underlying pre-tax wage structure and phases out gradually as earnings rise.\n• Policy Approach 2 — Tuition-Free Workforce Credentials & Registered Apprenticeships: Public grants funding high-demand technical degrees, healthcare certifications, and employer-linked apprenticeships. Estimated Cost: ~$25 billion/year. Evidence: Aims to boost *pre-tax* wages and long-run upward mobility across bottom and middle quintiles without ongoing cash transfers; takes 3–8 years to affect aggregate earnings and depends heavily on completion rates and local job openings.",
    teach:
      "Analyzing economic inequality starts with reading distribution data accurately before debating remedies. In the quintile table, the top 20% of households receive 52.0% of aggregate income—more than the bottom 80% combined (48.0%)—while the lowest fifth holds 3.1%, producing a Gini index near 0.49. Economists divide policy responses into *redistribution* (adjusting after-tax income immediately, such as an expanded Earned Income Tax Credit) and *predistribution / human-capital investment* (lifting pre-tax earning capacity over time, such as workforce credentials and apprenticeships). Comparing both approaches on fiscal cost, timing, target groups, and limitations shows why many analysts view them as serving distinct horizons—immediate household relief versus longer-run earnings mobility—each with measurable budget and implementation tradeoffs.",
    guided: {
      prompt: "Read the quintile distribution table in the stimulus. What does comparing the top 20% share (52.0%) against the bottom 60% combined (3.1% + 8.2% + 14.1% = 25.4%) reveal about where the widest income concentration lies?",
      choices: [
        "Each fifth of households receives almost exactly 20% of national aggregate income, producing a Gini coefficient near 0.05.",
        "The middle 20% receives a larger share of total aggregate income than the fourth quintile and top quintile combined.",
        "The top quintile captures over half of total income (52.0%)—more than double the bottom 60% combined (25.4%).",
      ],
      correct: 2,
      hint: "Add the bottom three quintiles (3.1% + 8.2% + 14.1%) and compare that sum with the top 20% share (52.0%).",
    },
    practice: {
      prompt: "Compare Policy Approach 1 (Expanded EITC) and Policy Approach 2 (Workforce Credentials & Apprenticeships) on timing and mechanism. Which comparison is most accurate?",
      choices: [
        "The EITC requires ten years before households see higher after-tax income, while apprenticeships double national median pay in six months.",
        "The EITC lifts after-tax income immediately at recurring cost, while workforce credentials build pre-tax earnings over years.",
        "Both policies require zero public budget appropriations and directly cap corporate executive compensation across private firms.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each measurement or policy feature to its accurate analytical description.",
      pairs: [
        ["Gini coefficient moving from 0.35 toward 0.49", "Increasing concentration of income across households"],
        ["Expanded Earned Income Tax Credit (EITC)", "After-tax redistributive support with rapid household impact"],
        ["Tuition-free technical credentials and apprenticeships", "Human-capital investment targeting long-run pre-tax mobility"],
        ["Low completion rates or regional hiring slumps", "Implementation risk that can limit workforce-training returns"],
      ],
    },
    check: {
      prompt: "Why do economists distinguish between *pre-tax market income* and *post-tax, post-transfer income* when measuring inequality and evaluating public policies?",
      choices: [
        "Taxes and transfers (EITC, SNAP, Social Security) noticeably narrow disposable-income gaps beyond raw market pay.",
        "Pre-tax market income excludes all hourly wages and tallies strictly municipal sales taxes paid on household groceries.",
        "Federal refundable tax credits and social transfers are legally barred from inclusion in economic poverty reports.",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating inequality policies, build a quick 4-row comparison table: **Target Quintile**, **Mechanism (Pre-tax vs. After-tax)**, **Fiscal Cost & Funding**, and **Timeline / Risk**. An expanded EITC reaches the bottom two quintiles immediately via after-tax cash credits ($35B/yr) but requires sustained annual funding and leaves pre-tax wage floors unchanged. Public workforce credentials ($25B/yr) target pre-tax earnings growth across bottom and middle quintiles without permanent transfers, but take years to pay off and underperform if students cannot finish programs or find local openings. Honest policy analysis weighs both benefits and costs side by side.",
    transfer: {
      setting: "State fiscal policy hearing",
      prompt: "A state budget committee has $400 million to address growing gaps between bottom-quintile families and top earners. Half the committee urges expanding a state refundable working-family tax credit; the other half urges community-college allied-health scholarships. Which testimony best compares their tradeoffs?",
      choices: [
        "The working-family credit mandates higher hourly employer wages next month, while allied-health scholarships send cash to retirees.",
        "The tax credit gives fast after-tax relief now, while health scholarships build 3–5 year pre-tax mobility within the $400M cap.",
        "Either policy alone eliminates state income inequality completely inside a single fiscal year without any recurring budget tradeoffs.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the quintile data and two policy profiles, which comparative evaluation best explains the income pattern and weighs two policy approaches on costs and effects?",
      choices: [
        "Aggregate income divides equally across all five quintiles, so neither tax credits nor workforce scholarships shift household budgets.",
        "Because the lowest quintile captures 52% of aggregate income, lawmakers should end both EITC credits and apprenticeships right away.",
        "With the top fifth at 52% vs. bottom fifth at 3.1%, EITC ($35B/yr) aids after-tax pay quickly while training ($25B/yr) builds long-run mobility.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing quintile income data and comparing two inequality policies across fiscal cost, timing, target groups, and tradeoffs",
        notYet: "Misreads quintile shares or promotes one policy without comparing fiscal cost, mechanism, or limitations against a second approach.",
        partly: "Cites income distribution data accurately and describes two policies, but omits fiscal costs, timing differences, or implementation tradeoffs.",
        yes: "Uses quintile/Gini data accurately to locate major gaps and compares two distinct policy approaches across costs, mechanisms, timelines, and limits.",
      },
    },
  },

  "aivo.social-studies.11.interpretation-shifts": {
    materials: "14th Amendment Equal Protection Clause text, side-by-side excerpts from Plessy (1896), Harlan's dissent, and Brown (1954), and NAACP legal-strategy timeline",
    stimulus:
      "Constitutional Shift Dossier — 14th Amendment Equal Protection: Plessy (1896) to Brown (1954)\n• Constitutional Text (14th Amendment, 1868): 'No State shall ... deny to any person within its jurisdiction the equal protection of the laws.'\n• Plessy v. Ferguson (1896, 7–1 Majority, Justice Henry Billings Brown): Upheld Louisiana's Separate Car Act requiring racially segregated railcars, reasoning the 14th Amendment guaranteed political equality rather than 'social' equality and that state-mandated separation did not stamp inferiority unless Black citizens chose to put that construction on it.\n  — Lone Dissent (Justice John Marshall Harlan): 'Our Constitution is color-blind, and neither knows nor tolerates classes among citizens... The thin disguise of \"equal\" accommodations... will not mislead any one.'\n• Bridge of Precedents & Context (1938–1954): NAACP Legal Defense Fund (Charles Hamilton Houston, Thurgood Marshall) won graduate-school cases (Gaines 1938; Sweatt v. Painter & McLaurin 1950) proving segregated schools lacked intangible equality (prestige, networks, academic exchange). Meanwhile, WWII anti-fascism and Cold War international scrutiny heightened national awareness of Jim Crow's contradiction with democratic ideals.\n• Brown v. Board of Education (1954, 9–0 Unanimous, Chief Justice Earl Warren): Refused to 'turn the clock back to 1868' and examined public education in modern civic life alongside psychological/social-science evidence of stigmatizing harm, holding unanimously: 'in the field of public education the doctrine of \"separate but equal\" has no place. Separate educational facilities are inherently unequal.'",
    teach:
      "The wording of the Fourteenth Amendment's Equal Protection Clause did not change by a single letter between 1896 and 1954, yet the Supreme Court's constitutional interpretation reversed completely—offering a landmark case study in how legal reasoning evolves. In *Plessy v. Ferguson* (1896), a 7–1 majority divorced legal equality from social reality, asserting that state-mandated separation was lawful so long as facilities were nominally equal—a fiction only Justice Harlan rejected in dissent. Over the next half-century, the NAACP Legal Defense Fund systematically eroded *Plessy* through incremental graduate-school cases (*Gaines*, *Sweatt*, *McLaurin*) proving that forced separation destroyed intangible educational equality, while post-WWII and Cold War civic shifts raised the stakes of state-sponsored segregation. In *Brown v. Board of Education* (1954), a unanimous Court explicitly evaluated the modern role of public schooling and documented psychological harm to rule that separate educational facilities are inherently unequal.",
    guided: {
      prompt: "Compare the reasoning of Justice Brown's 1896 *Plessy* majority with Chief Justice Warren's 1954 *Brown* opinion in the dossier. What fundamental shift occurred in how the Court judged state-mandated separation?",
      choices: [
        "Plessy called separation neutral on paper, whereas Brown ruled state-mandated school segregation is inherently unequal.",
        "Plessy overturned Jim Crow railroad segregation while Brown restored state legislatures' power to separate elementary schools.",
        "Brown enforced a newly ratified 1953 constitutional amendment that explicitly repealed the Fourteenth Amendment's original text.",
      ],
      correct: 0,
      hint: "Contrast Plessy's claim about whether separation 'stamps inferiority' with Warren's unanimous conclusion in Brown.",
    },
    practice: {
      prompt: "Why did NAACP strategists Charles Hamilton Houston and Thurgood Marshall spend years challenging segregated *law and graduate schools* (such as *Sweatt v. Painter*, 1950) before asking the Court to overturn *Plessy* in elementary and high schools?",
      choices: [
        "Because public elementary and high schools were legally exempt from the Fourteenth Amendment until Congress acted in 1954.",
        "Graduate-school wins proved segregated programs lacked intangible equality like networks and standing, eroding Plessy step by step.",
        "Because Southern governors had signed a binding pledge to integrate all elementary schools if graduate programs stayed segregated.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each judicial landmark or contextual factor to its role in shifting Equal Protection jurisprudence from 1896 to 1954.",
      pairs: [
        ["Plessy v. Ferguson majority (1896)", "Legitimized 'separate but equal' segregation under the 14th Amendment"],
        ["Justice Harlan's 1896 lone dissent", "Argued the Constitution is color-blind and rejected 'equal' disguise"],
        ["Sweatt v. Painter & McLaurin (1950)", "Demonstrated intangible educational inequalities undermining Plessy"],
        ["Brown v. Board of Education unanimous opinion (1954)", "Declared separate public schools inherently unequal using modern civic context and harm evidence"],
      ],
    },
    check: {
      prompt: "Why did Chief Justice Earl Warren work intensely to secure a *9–0 unanimous* opinion in *Brown v. Board of Education* rather than settling for a narrow 5–4 majority?",
      choices: [
        "Because Article III of the Constitution automatically voids any Supreme Court ruling unless all nine justices sign one opinion.",
        "Because Justice Harlan remained active on the Court in 1954 and insisted on rewriting his earlier 1896 dissenting opinion.",
        "Because speaking with one institutional voice lent maximum constitutional weight against anticipated resistance to desegregation.",
      ],
      correct: 2,
    },
    reteach:
      "Trace the shift from *Plessy* (1896) to *Brown* (1954) across three driving forces—remembering that the 14th Amendment's text stayed unchanged: (1) **Litigation Strategy**—NAACP attorneys built stepping-stone precedents (*Gaines*, *Sweatt*, *McLaurin*) proving 'separate' was never truly equal in resources or intangible standing; (2) **Evidence & Interpretive Lens**—instead of freezing public schooling in 1868, the *Brown* Court weighed modern education's civic necessity and social-science evidence of stigmatic harm; (3) **Historical Context**—WWII's fight against racist dictatorship and Cold War global scrutiny made Jim Crow increasingly indefensible, culminating in a unanimous 9–0 reversal.",
    transfer: {
      setting: "Constitutional law appellate seminar",
      prompt: "In a law seminar discussing *stare decisis* (respecting precedent), a student asks: 'If the Supreme Court follows prior rulings, how could it ever overturn a 58-year-old precedent like *Plessy*?' Which answer best explains the Court's constitutional reasoning in *Brown*?",
      choices: [
        "The Court found Plessy's premise contradicted by modern public schooling, intervening graduate precedents, and documented harm.",
        "Supreme Court rules require justices to automatically expire and overturn every constitutional precedent after fifty years.",
        "Congress enacted an executive decree in 1954 instructing the Court to suspend *stare decisis* across all 14th Amendment cases.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which historical and legal explanation most accurately traces how and why the Supreme Court's reading of Equal Protection shifted from *Plessy* (1896) to *Brown* (1954)?",
      choices: [
        "Congress amended the 14th Amendment in 1950 to prohibit rail segregation, forcing federal courts to close all state schools in 1954.",
        "With identical 14th Amendment text, NAACP wins (*Sweatt*, *McLaurin*), postwar context, and harm evidence led a 9–0 Court to reject Plessy.",
        "Because *Plessy* and *Brown* reached the same 7–1 holding, neither decision changed how Equal Protection applied to state segregation.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how and why the Supreme Court's Equal Protection reasoning shifted from Plessy v. Ferguson to Brown v. Board of Education",
        notYet: "Claims the 14th Amendment text itself was amended to overturn Plessy or misstates the holdings of Plessy and Brown.",
        partly: "Contrasts the holdings of Plessy and Brown accurately, but omits the incremental NAACP legal strategy, evidence, or historical context driving the shift.",
        yes: "Contrasts Plessy's and Brown's Equal Protection reasoning accurately and connects the reversal to NAACP litigation precedents, harm/civic evidence, and postwar context.",
      },
    },
  },

  "aivo.social-studies.11.investment-risk-return": {
    materials: "historical asset-class return and volatility table (1926–2023), diversification diagram, and time-horizon matching cards",
    stimulus:
      "Historical U.S. Asset-Class Risk & Return Reference (Long-Run Nominal Averages — Not a Guarantee of Future Performance)\n• 1. FDIC-Insured High-Yield Savings Account: ~0.5%–4.5% nominal (tracks short-term interest rates; real return after inflation often ~0%–1%) | Principal Risk: Very Low (insured up to $250,000 per depositor/bank) | Key Risk: Purchasing-power erosion when inflation exceeds account yield.\n• 2. U.S. Treasury & Investment-Grade Bonds: ~4%–5% historical nominal average | Volatility: Low-to-Moderate (bond prices fall if interest rates jump before maturity; very low default risk on Treasuries).\n• 3. Broad Stock Index Fund (e.g., S&P 500 / Total U.S. Market): ~9%–10% historical nominal average (~6%–7% after inflation over 20–30 year spans) | Volatility: Moderate-to-High (short-term market drops of 20%–50% have occurred, though broad diversification across hundreds of companies eliminates single-firm bankruptcy risk).\n• 4. Single Individual Stock: Extreme dispersion—historically some winners gained >1,000% while many individual companies declined sharply or went bankrupt (100% permanent loss) | Risk: Very High (carries BOTH market risk and concentrated company-specific risk).",
    teach:
      "Comparing ways to save or invest means matching two forces—expected long-run return and risk—to your actual time horizon, while never mistaking historical averages for guaranteed future results. Ordering the four core vehicles from lowest to highest short-term risk runs: FDIC-insured savings accounts -> investment-grade bonds -> broad stock index funds -> single individual stocks. Savings accounts protect principal for emergency funds and near-term goals (0–3 years), yet inflation can quietly erode their real value over decades. Broad stock index funds have historically delivered stronger multi-decade compounding (~9%–10% nominal average) by spreading money across hundreds of companies, reducing company-specific blowup risk compared with holding a single stock—though even broad index funds experience steep short-term downturns that make them unsuitable for money needed next semester.",
    guided: {
      prompt: "Check the historical reference table. Why does a broad stock index fund carry substantially less risk of permanent total loss than holding a single individual company's stock, even though both invest in equities?",
      choices: [
        "Federal deposit insurance (FDIC) insures broad stock index funds up to $250,000 against any negative calendar-year drop.",
        "Spreading across hundreds of firms diversifies away single-company failure risk, leaving mainly broad market swings.",
        "Broad stock index funds invest strictly in short-term Treasury bills and never hold shares of private corporations.",
      ],
      correct: 1,
      hint: "Compare the 'Risk' notes for Item 3 (Broad Stock Index Fund) and Item 4 (Single Individual Stock) regarding company-specific bankruptcy.",
    },
    practice: {
      prompt: "A young adult needs $4,000 in 14 months for a technical-school tuition bill and emergency moving deposit. Ranking the four asset classes by risk and time horizon, which choice best matches that 14-month goal?",
      choices: [
        "Putting 100% into one fast-growing startup stock to try doubling the tuition balance before next fall's registration deadline.",
        "Putting 100% into a broad stock index fund because thirty-year historical U.S. stock returns averaged roughly 9% to 10%.",
        "Keeping the cash in FDIC-insured high-yield savings to shield principal from a sudden downturn right before tuition.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each savings or investment vehicle to its primary risk-and-return profile from historical market data.",
      pairs: [
        ["FDIC-insured savings account", "Lowest principal risk and high liquidity; primary threat is inflation"],
        ["Investment-grade / U.S. Treasury bonds", "Moderate historical income (~4%–5%) with lower swings than stocks"],
        ["Broad diversified stock index fund", "Higher long-run historical return (~9%–10%) with wide diversification across firms"],
        ["Single individual company stock", "Highest concentration risk—potential for outsized gains or total permanent loss"],
      ],
    },
    check: {
      prompt: "An online influencer says, 'The S&P 500 averaged about 10% a year historically, so putting $5,000 in today guarantees you will have $5,500 next year.' What is the critical flaw in that reasoning?",
      choices: [
        "Long-run averages blend boom and crash years; one-year returns fluctuate sharply and past averages never guarantee future results.",
        "Broad stock index funds distribute a fixed 10% interest payment every December only for accounts holding over $10,000.",
        "Historical U.S. broad stock index returns have averaged below FDIC savings accounts across every thirty-year period on record.",
      ],
      correct: 0,
    },
    reteach:
      "Arrange the four vehicles on a clean ladder from **Calmest to Wildest**: (1) Savings Account (insured principal, lowest return, watch out for inflation); (2) Bonds (steady historical interest, smaller dips than stocks); (3) Broad Stock Index Fund (stronger multi-decade growth potential, bumpy ride in the short run, protected against single-company failure through diversification); (4) Single Stock (highest concentration risk—no safety net if that one firm collapses). Always pair the ladder with two golden disclaimers: match risk to *when you need the money*, and remember *historical averages describe past markets, never promises about next year*.",
    transfer: {
      setting: "Workplace retirement plan selection",
      prompt: "At age 23, a worker starts saving for retirement 40 years away. Compare keeping 100% in a low-interest savings account versus allocating primarily to a low-cost broad stock index fund (with some bonds). What tradeoff does historical data highlight?",
      choices: [
        "A savings account guarantees stronger forty-year purchasing power because diversified stock indices never recover from bear markets.",
        "Concentrating 100% into a single individual stock eliminates forty-year volatility while reliably outperforming broad index funds.",
        "Savings risk long-run inflation erosion over 40 years, whereas broad index funds historically grew faster despite interim swings.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which ranking accurately orders savings accounts, bonds, index funds, and single stocks from lowest to highest risk while responsibly citing historical return data?",
      choices: [
        "Single stock -> index fund -> bonds -> FDIC savings, because insured bank accounts experience the steepest annual price swings.",
        "FDIC savings (~0.5%–4.5%) -> bonds (~4%–5%) -> broad index fund (~9%–10% historical avg) -> single stock; past returns aren't guarantees.",
        "Bonds -> single stock -> FDIC savings -> index fund, because broad index funds concentrate all investor capital inside one company.",
      ],
      correct: 1,
      rubric: {
        what: "ranking savings accounts, bonds, index funds, and single stocks by risk and long-run return using historical data and sound disclaimers",
        notYet: "Orders risk levels inaccurately (e.g., ranking single stocks safer than diversified index funds) or treats past return averages as guaranteed future outcomes.",
        partly: "Ranks all four asset classes accurately by risk and return, but omits diversification differences or why past averages do not fix future returns.",
        yes: "Accurately ranks all four vehicles using historical return and risk characteristics, distinguishes diversification from single-stock risk, and states that past performance does not guarantee future results.",
      },
    },
  },

  "aivo.social-studies.11.redlining-lasting-patterns": {
    materials: "1937 HOLC residential security map reproduction (Richmond/Baltimore/Oakland style), present-day urban heat and tree-canopy GIS overlay, and multi-factor causation checklist",
    stimulus:
      "Historical vs. Contemporary Spatial Overlay — City of Metroville (1937 HOLC Map & Present-Day Data)\n• 1937 Home Owners' Loan Corporation (HOLC) Map Grades: Federal appraisers graded neighborhoods from Grade A ('Best' / green) and Grade B ('Still Desirable' / blue) to Grade C ('Definitely Declining' / yellow) and Grade D ('Hazardous' / red—'redlined'). Area descriptions explicitly cited the presence of Black, immigrant, or low-income residents as reasons to assign Grade D, restricting federally backed FHA mortgages and private bank capital.\n• Present-Day Metroville Neighborhood Data (Overlaying Former HOLC Boundaries):\n  — Former Grade A Zones: 44% tree canopy cover | Average summer surface temp 84°F | Homeownership rate 74% | Median household income $108,000.\n  — Former Grade D Zones: 16% tree canopy cover | Average summer surface temp 92°F (+8°F hotter) | Homeownership rate 31% | Median household income $41,000.\n• Compounding Historical Factors: Scholars note HOLC maps interacted with FHA underwriting manuals, racially restrictive property covenants, mid-century urban-renewal highway routing through Grade D districts, and decades of unequal municipal park investment.",
    teach:
      "Comparing a 1930s Home Owners' Loan Corporation (HOLC) redlining map against present-day municipal data reveals how historical housing discrimination left durable spatial footprints across U.S. cities nearly ninety years later. In the 1930s, HOLC maps colored neighborhoods with Black, immigrant, or working-class residents red ('Grade D — Hazardous'), aligning with FHA lending practices that steered long-term, low-interest mortgages toward white suburban Grade A/B areas and starved Grade D districts of credit. Overlaying those 1937 borders onto present-day data in Metroville exposes stark persistence: former Grade D neighborhoods today average 28 percentage points less tree canopy, 8°F hotter summer surfaces, less than half the homeownership rate, and far lower median incomes. Rigorous historical geography also avoids monocausal shortcuts—recognizing that HOLC maps worked alongside restrictive covenants, interstate highway siting, and decades of uneven public and private investment.",
    guided: {
      prompt: "Compare the 1937 HOLC grades with the present-day Metroville neighborhood metrics. Which lasting spatial pattern stands out directly from the paired dataset?",
      choices: [
        "Former Grade D zones now average higher residential homeownership rates and cooler summer surfaces than former Grade A zones.",
        "Former Grade A and Grade D boundaries display virtually identical tree canopy coverage and household incomes in present-day data.",
        "Former Grade D zones still show less tree cover (16% vs. 44%), hotter summers (+8°F), and lower ownership (31% vs. 74%).",
      ],
      correct: 2,
      hint: "Compare every metric listed for Former Grade A Zones side by side against Former Grade D Zones.",
    },
    practice: {
      prompt: "Why do urban geographers and historians caution against claiming that the 1937 HOLC map *alone* caused every modern disparity inside former Grade D neighborhoods?",
      choices: [
        "HOLC maps acted alongside FHA underwriting, racial covenants, mid-century highway siting, and decades of uneven investment.",
        "The 1937 HOLC security maps were strictly random meteorological charts that never mentioned neighborhood demographics or credit risk.",
        "The Fair Housing Act of 1968 immediately equalized municipal tree canopy and family home equity across all U.S. cities by 1970.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each historical policy or present-day spatial indicator to its role in analyzing redlining's lasting urban patterns.",
      pairs: [
        ["1930s HOLC Grade D ('Hazardous') designations & FHA underwriting", "Restricted mortgage credit and home-equity building in redlined neighborhoods"],
        ["Mid-century interstate highways routed through Grade D districts", "Compounding post-1930s infrastructure factor increasing pavement and fragmentation"],
        ["16% vs. 44% tree canopy and +8°F summer surface heat gap today", "Present-day environmental pattern aligning with former HOLC boundaries"],
        ["31% vs. 74% homeownership gap across former Grade D and Grade A zones", "Intergenerational housing-wealth pattern persisting decades after 1968"],
      ],
    },
    check: {
      prompt: "How did restricting federally backed mortgages in Grade D neighborhoods during the 1930s–1960s create multi-generational wealth gaps that outlasted the 1968 Fair Housing Act?",
      choices: [
        "The 1968 Fair Housing Act prohibited former Grade A homeowners from bequeathing appreciated residential real estate to their heirs.",
        "Decades of denied low-cost mortgages blocked Grade D families from building appreciating home equity passed across generations.",
        "Federal banking regulators still enforce 1937 HOLC map grades today to block commercial banks from issuing Grade D mortgages.",
      ],
      correct: 1,
    },
    reteach:
      "When comparing an archived redlining map to modern city data, walk through three disciplined steps: (1) **Observe the Spatial Alignment**—measure concrete differences between former Grade A/B zones and former Grade D zones (tree cover, summer heat, homeownership, asthma, income); (2) **Trace the Historical Mechanism**—explain how denied mortgage credit and underinvestment shaped paved land use, industrial zoning, and family equity; (3) **Acknowledge Compounding Factors**—note how restrictive covenants, FHA policies, highway placement, and post-1968 local policies reinforced the pattern so you explain persistence accurately without claiming a single 1930s map acted alone.",
    transfer: {
      setting: "Municipal urban-forestry equity plan",
      prompt: "A city's Urban Forestry Office maps where to plant 10,000 new shade trees to fight extreme heat. Overlaying its 1937 HOLC map with satellite surface-temperature data reveals the hottest, least-shaded blocks lie overwhelmingly inside former Grade D zones. How should the office use this finding?",
      choices: [
        "Prioritize tree planting, cool-pavement upgrades, and community care in heat-stressed Grade D zones while checking renter needs.",
        "Spread all 10,000 shade trees evenly across already shaded Grade A parks because 1937 maps cannot relate to present land cover.",
        "Cancel urban-forestry planting altogether because once a neighborhood received Grade D in 1937 its summer heat cannot be lowered.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which spatial analysis accurately connects a 1930s redlining map to present-day city data without falling into single-cause oversimplification?",
      choices: [
        "Because racial redlining became illegal in 1968, 1930s HOLC borders show zero statistical overlap with modern heat islands or ownership.",
        "The 1937 HOLC map alone caused every contemporary urban disparity regardless of later highway routes, zoning, or municipal budgets.",
        "Former Grade D zones remain 8°F hotter with less canopy (16% vs. 44%) and ownership—reflecting credit exclusion plus covenants and highways.",
      ],
      correct: 2,
      rubric: {
        what: "comparing a 1930s redlining map with present-day urban data to describe a lasting spatial pattern and its compounding causes",
        notYet: "Claims redlining maps have zero link to present spatial patterns or treats one 1930s map as the sole cause without mentioning later factors.",
        partly: "Describes a concrete modern pattern matching former Grade D zones accurately, but omits either the lending mechanism or compounding post-1930s factors.",
        yes: "Uses specific paired map data to document a lasting spatial pattern (e.g., heat/tree cover/homeownership) and explains both lending exclusion and compounding post-1930s forces.",
      },
    },
  },

  "aivo.social-studies.11.rent-vs-buy": {
    materials: "5-year housing cash-flow ledger, home-equity and transaction-cost worksheet, and break-even scenario cards",
    stimulus:
      "5-Year Housing Comparison Ledger — Oakridge Metro (Stated Assumptions)\n• Option A — Renting Comparable Home (5 Years / 60 Months):\n  — Rent: $1,800/mo x 60 = $108,000 | Renter's insurance: $20/mo x 60 = $1,200 | Refundable security deposit ($1,800) returned at move-out ($0 net cost).\n  — Total 5-Year Net Cost of Renting = $109,200.\n• Option B — Buying $300,000 Home ($30,000 / 10% Down, $270,000 Mortgage, Sold After 5 Years):\n  — Upfront buyer closing costs: $7,500\n  — 60 mortgage P&I payments ($1,700/mo = $102,000 total: $78,000 interest + $24,000 principal paid down)\n  — Property taxes, homeowners insurance & upkeep/repairs: $650/mo x 60 = $39,000\n  — Total cash spent over 5 yrs (including $30,000 down payment) = $178,500\n  — Sale at Year 5 for $315,000 (+5% total appreciation) minus 6% selling/agent fees ($18,900) minus remaining mortgage ($270,000 - $24,000 = $246,000) -> Net equity recovered at sale = $50,100.\n  — Total 5-Year Net Cost of Buying = $178,500 cash in - $50,100 equity back = $128,400 (equivalently: $7,500 closing + $78,000 interest + $39,000 tax/ins/upkeep + $18,900 selling fees - $15,000 appreciation).",
    teach:
      "Comparing renting versus buying a home over five years requires looking far beyond a simplistic comparison of monthly rent ($1,800) against a monthly mortgage principal-and-interest check ($1,700). Renting bundles maintenance, property taxes, and flexibility into one predictable monthly fee—$109,200 net over five years in Oakridge Metro. Buying builds equity through principal repayment ($24,000) and potential appreciation ($15,000), yet it also triggers large non-recoverable costs: upfront closing fees ($7,500), heavy early-year mortgage interest ($78,000), ongoing property taxes, insurance, and repairs ($39,000), and steep selling fees ($18,900) if you move in five years. Subtracting the $50,100 net equity recovered at sale from the $178,500 put in leaves a $128,400 net cost—making buying $19,200 *more* expensive over a short 5-year stay, whereas longer stays (7–15+ years) spread transaction costs over more years and build much more equity.",
    guided: {
      prompt: "Examine the Oakridge Metro 5-year ledger. Why does buying end up costing $19,200 MORE than renting ($128,400 vs. $109,200) even though the $1,700 monthly mortgage P&I payment is $100 lower than the $1,800 monthly rent?",
      choices: [
        "Homeowners automatically forfeit their entire $30,000 down payment to the mortgage lender whenever they sell before Year 30.",
        "Unrecoverable costs—closing/selling fees ($26.4k), interest ($78k), and upkeep/taxes ($39k)—exceeded $15k appreciation.",
        "Renters receive a $19,200 refundable federal home-equity credit at the end of every five-year residential apartment lease.",
      ],
      correct: 1,
      hint: "Compare the non-recoverable costs of ownership (closing, selling, interest, taxes, insurance, upkeep) against the $15,000 value gain over five years.",
    },
    practice: {
      prompt: "In a second 5-year scenario, a buyer purchases a $250,000 condo with $25,000 down ($225,000 loan), pays $6,000 buying closing costs, $62,000 mortgage interest, $20,000 loan principal, and $30,000 in HOA/taxes/upkeep. After 5 years, they sell for $270,000 with $16,000 selling fees. What is their exact 5-year net cost of buying?",
      choices: [
        "$143,000, because cash equity returned after selling a condo never lowers the owner's five-year net cost.",
        "$62,000, because mortgage interest alone measures the true five-year housing cost once principal is excluded.",
        "$94,000, subtracting $49,000 net sale equity ($270k - $205k loan - $16k fees) from $143,000 cash put in.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each housing cash flow according to whether it is a recoverable equity component or a non-recoverable cost in a 5-year buy analysis.",
      pairs: [
        ["Down payment ($30,000) and loan principal repaid ($24,000)", "Builds recoverable owner equity returned at sale"],
        ["Buyer closing fees ($7,500) and 6% seller agent fees ($18,900)", "Non-recoverable transaction cost penalizing short stays"],
        ["Property taxes, homeowners insurance, and roof/HVAC upkeep", "Non-recoverable ongoing ownership cost"],
        ["Monthly mortgage interest paid to the lender ($78,000)", "Non-recoverable cost of borrowing capital"],
      ],
    },
    check: {
      prompt: "Which change in assumptions would be MOST likely to tip the Oakridge Metro comparison in favor of buying over renting?",
      choices: [
        "Staying 12 years instead of 5 so closing/selling fees spread over more years while equity grows and rents rise.",
        "Selling the house after just 18 months while paying 6% real-estate agent fees plus unexpected roof and furnace repairs.",
        "Leaving property taxes, insurance, and repairs off the buyer ledger while double-counting renter's insurance each month.",
      ],
      correct: 0,
    },
    reteach:
      "You can compute the exact 5-year net cost of buying using either of two identical formulas—and using both checks your math! **Method 1 (Cash-In minus Equity-Out)**: Add Down Payment + Closing Costs + Total Mortgage P&I + Taxes/Insurance/Upkeep, then subtract Net Sale Proceeds (Sale Price - Remaining Loan - Selling Fees). **Method 2 (Unrecoverable Costs minus Appreciation)**: Add Closing Costs + Mortgage Interest + Taxes/Insurance/Upkeep + Selling Fees, then subtract Home Value Gain (or add Value Loss). Both methods give $128,400 in Oakridge Metro, showing instantly why 'rent is always throwing money away' is a myth on short timelines.",
    transfer: {
      setting: "Relocation housing decision",
      prompt: "A newly licensed nurse accepts a 3-year hospital contract in a new city and plans to relocate afterward. Friends urge buying a house immediately so she 'stops wasting money on rent.' Using the 5-year cost ledger logic, what is the strongest financial response?",
      choices: [
        "Buying for 3 years reliably beats renting because regular monthly mortgage payments cut loan principal in half within three years.",
        "Over 3 years, closing fees, early interest, upkeep, and ~6% selling costs typically make buying costlier than renting.",
        "Renting remains cheaper than buying across every holding period, even when a household stays in the same home for 25 years.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate compares the Oakridge Metro options ($1,800/mo rent vs. $1,700/mo mortgage P&I) and declares buying saves $6,000 over five years. Which complete ledger response corrects that comparison?",
      choices: [
        "Buying actually saves $50,100 over five years because net equity proceeds received at closing count as pure profit above cash spent.",
        "Renting and buying both cost exactly $108,000 over five years because upkeep and agent fees automatically cancel out appreciation.",
        "Adding closing fees, upkeep/taxes, and selling fees minus $50.1k equity makes buying $128,400 vs. $109,200 rent (+$19,200).",
      ],
      correct: 2,
      rubric: {
        what: "building a complete 5-year rent-versus-buy cost comparison including upkeep, transaction fees, and net sale equity",
        notYet: "Compares only monthly mortgage P&I to monthly rent while omitting closing costs, upkeep, taxes, or remaining loan payoff.",
        partly: "Includes upkeep and closing fees in buying costs, but omits either selling fees or recoverable net equity at Year 5.",
        yes: "Computes total net 5-year costs for both renting and buying accurately—accounting for upkeep, taxes, closing/selling costs, and net equity—and interprets how time horizon affects the decision.",
      },
    },
  },

  "aivo.social-studies.11.start-early-compounding": {
    materials: "compound-growth curve chart (ages 22 vs. 32 to 62), contribution-versus-growth stacked bars, and financial projection calculator",
    stimulus:
      "Hypothetical Retirement Compounding Projection (Retiring at Age 62 — Assuming 7% Annual Return, Compounded Yearly; Illustrative Only, Not Guaranteed)\n• Saver 1 — Sora (Starts at Age 22, Saves $3,000/yr for 40 Years):\n  — Total Out-of-Pocket Contributions: $3,000 x 40 = $120,000\n  — Projected Balance at Age 62: $598,905 (of which $478,905 — 80% — is compound investment growth!)\n• Saver 2 — Devon (Waits Until Age 32, Saves $3,000/yr for 30 Years):\n  — Total Out-of-Pocket Contributions: $3,000 x 30 = $90,000\n  — Projected Balance at Age 62: $283,382 (of which $193,382 — 68% — is compound growth)\n• The 10-Year Delay Gap: Sora contributed only $30,000 more than Devon ($120,000 vs. $90,000), yet finishes $315,523 AHEAD ($598,905 vs. $283,382)!\n• Striking Benchmark (Early-Only Variant): Even if Sora contributed $3,000/yr ONLY from age 22 to 32 ($30,000 total) and stopped completely, letting it compound for 30 more years at 7% reaches $315,523—still beating Devon's $283,382 despite Devon contributing three times as much ($90,000)!",
    teach:
      "Compound growth means your investment returns earn returns of their own year after year, creating an exponential curve that bends sharply upward in the final decade. Comparing Sora (starting at age 22) and Devon (starting at age 32) under identical $3,000 annual contributions and a hypothetical 7% annual return reveals why time is the most powerful multiplier in retirement planning. Waiting ten years saved Devon $30,000 in early contributions, yet it cost Devon $315,523 in ending balance ($598,905 versus $283,382)—more than ten times the missed deposits—because delaying cuts off the steepest final years of exponential compounding. Responsible projections always state their return assumption clearly and note that real-world returns fluctuate and inflation reduces future purchasing power.",
    guided: {
      prompt: "Examine Sora's and Devon's projections in the stimulus. Sora contributed $30,000 more out of pocket than Devon ($120,000 vs. $90,000), yet her ending balance at age 62 is $315,523 larger. Where did the remaining $285,523 of that gap come from?",
      choices: [
        "From compound growth earned over four decades as Sora's early contributions generated returns on top of prior returns.",
        "From a federal rule that pays savers under age 25 double the market return rate paid to savers over age 30.",
        "From Sora depositing $10,000 every year after age 50 while Devon stopped saving at age 42.",
      ],
      correct: 0,
      hint: "Subtract the $30,000 difference in out-of-pocket contributions from the $315,523 total ending gap and compare Sora's growth ($478,905) with Devon's growth ($193,382).",
    },
    practice: {
      prompt: "Under a 6% annual return assumption, saving $2,000/year for 40 years (ages 22–62; $80,000 contributed) grows to $309,524, while saving $2,000/year for 30 years (ages 32–62; $60,000 contributed) grows to $158,116. What does comparing both contributions and balances show?",
      choices: [
        "Starting ten years earlier adds exactly $20,000 to the age-62 balance—matching the extra contributions dollar for dollar.",
        "Adding $20,000 in early deposits nearly doubles the age-62 balance (+$151,408) thanks to an extra compounding decade.",
        "Starting at age 32 produces a higher share of compound growth because portfolio returns accelerate only after age 55.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each component of the age-22 versus age-32 projection to its quantitative meaning.",
      pairs: [
        ["$120,000 (Sora) vs. $90,000 (Devon)", "Total out-of-pocket contributions deposited"],
        ["$478,905 (Sora) vs. $193,382 (Devon)", "Cumulative compound investment growth at 7%"],
        ["Sora saving $30,000 (ages 22–32) reaching $315,523 vs. Devon's $90,000 reaching $283,382", "Power of extra compounding decades outweighing larger later deposits"],
        ["Stating 'hypothetical 7% return before inflation and fees'", "Essential projection assumption transparency"],
      ],
    },
    check: {
      prompt: "Look at the 'Early-Only Variant' in the stimulus: Sora puts in just $30,000 between ages 22 and 32 and then adds $0 for 30 years, yet ends at age 62 with $315,523—ahead of Devon's $283,382 from $90,000 contributed between ages 32 and 62. Why is that mathematically possible?",
      choices: [
        "Federal retirement plans deduct a 50% administrative surcharge on every annual contribution deposited after age 32.",
        "Simple interest earns larger annual payouts during the first decade than compound growth produces in the final decade.",
        "Sora's early dollars got 30–40 years of exponential doubling cycles at 7%, whereas Devon's dollars had fewer cycles.",
      ],
      correct: 2,
    },
    reteach:
      "Use the **Rule of 72** (72 divided by annual return % ≈ years to double) to visualize why ages 22–32 are compounding gold: at a hypothetical 7% return, money doubles roughly every 10.3 years. A dollar invested at age 22 gets almost *four* doubling cycles by age 62 ($1 -> $2 -> $4 -> $8 -> ~$15), whereas a dollar invested at age 32 gets only *three* doubling cycles (~$7.60). That single lost doubling cycle at the end cuts your final balance roughly in half for the same annual deposit—and remembering that projections are *assumptions* (affected by fees, market swings, and inflation) keeps your financial planning grounded and realistic.",
    transfer: {
      setting: "First-job workplace 401(k) enrollment",
      prompt: "At age 22, a new graduate thinks: 'I can only afford $100/month into my retirement plan right now, so I'll wait until age 32 when I can save $300/month.' What insight from compounding projections should inform that decision?",
      choices: [
        "Waiting until age 32 produces an identical ending balance as long as total lifetime contributions add up to the same sum.",
        "Starting $100/month at 22 captures an extra decade of compounding on early dollars and can still be raised later.",
        "Depositing $100/month at age 22 earns zero compound return until an investor's retirement balance exceeds $50,000.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which evidence-based summary best explains how starting retirement savings at age 22 versus age 32 changes both contributions and projected age-62 balances under a stated 7% assumption?",
      choices: [
        "Starting at 22 adds $30k in deposits ($120k vs. $90k) yet widens the 7% balance by $315,523 ($598,905 vs. $283,382), noting real returns vary.",
        "Starting at 22 locks in a guaranteed 7% annual return every calendar year and increases the ending balance strictly by the $30,000 extra deposits.",
        "Waiting until 32 outperforms starting at 22 because compounding generates steeper percentage growth during shorter thirty-year investment spans.",
      ],
      correct: 0,
      rubric: {
        what: "projecting age-22 versus age-32 retirement savings under stated assumptions and separating contribution differences from compounding effects",
        notYet: "Assumes the ending balance gap equals only the difference in contributions or claims projected returns are guaranteed.",
        partly: "Shows that starting at 22 yields a larger ending balance, but omits either the contribution breakdown or the stated return assumption.",
        yes: "Contrasts both total contributions and compound growth across ages 22 and 32 using explicit figures and notes that projections depend on stated return assumptions.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 SOCIAL STUDIES (14 skills)
  // =========================================================================

  "aivo.social-studies.12.benefits-total-comp": {
    materials: "two-offer total compensation spreadsheet, health-plan premium and deductible guide, and retirement-match worksheet",
    stimulus:
      "Total Annual Compensation Comparison — Two Entry-Level Job Offers\n• Offer A (Redwood Logistics):\n  — Base Salary: $58,000\n  — Employer 401(k) Match: 4% of base salary ($2,320/yr; 3-year vesting schedule)\n  — Employee Health Insurance Premium: $350/month ($4,200/yr deducted from pay; $2,500 deductible)\n  — Transit Stipend: $0\n  — Net Annual Compensation Value (Salary + Match + Stipend - Employee Premiums) = $58,000 + $2,320 - $4,200 = $56,120\n• Offer B (Harbor Civic Data):\n  — Base Salary: $55,000\n  — Employer 401(k) Match: 6% of base salary ($3,300/yr; immediate vesting)\n  — Employee Health Insurance Premium: $100/month ($1,200/yr deducted from pay; $1,000 deductible)\n  — Transit Stipend: $1,200/yr\n  — Net Annual Compensation Value = $55,000 + $3,300 + $1,200 - $1,200 = $58,300\nComparison Insight: Offer B pays $3,000 less in headline salary yet delivers $2,180 MORE in net annual compensation plus lower deductible risk and immediate retirement vesting.",
    teach:
      "Evaluating a job offer solely by its headline annual salary can lead young adults to pick the weaker financial package. True total compensation adds employer-funded value—such as retirement 401(k) matching, transit or tuition stipends, and paid time off—while subtracting mandatory employee payroll costs, especially monthly health insurance premiums. In the two offers above, Redwood Logistics advertises $58,000 versus Harbor Civic Data's $55,000, yet Harbor's richer 6% match ($3,300), $1,200 transit stipend, and $3,000-per-year cheaper health premiums lift Harbor's net compensation value to $58,300—beating Redwood ($56,120) by $2,180 per year. Checking *vesting rules* (when employer retirement matches legally become yours to keep if you leave) and health-plan deductibles completes an adult-ready comparison.",
    guided: {
      prompt: "Check the two entry-level offers in the comparison sheet. How does Offer B (Harbor Civic Data) overtake Offer A (Redwood Logistics) by $2,180 per year despite offering a $3,000 lower base salary?",
      choices: [
        "Harbor adds $980 more match, a $1,200 transit stipend, and $3,000 lower annual health premiums (+$5,180 vs. -$3,000 salary).",
        "Harbor exempts entry-level analysts from federal W-2 income taxes whenever base annual pay falls below $56,000.",
        "Redwood Logistics requires employees to return part of their base salary whenever they join the company 401(k) plan.",
      ],
      correct: 0,
      hint: "Add up the three benefit differences: employer match (+$980), transit stipend (+$1,200), and health-premium savings (+$3,000), then subtract the -$3,000 base-salary difference.",
    },
    practice: {
      prompt: "Compare two new offers: Job X pays $64,000 salary, a 3% employer 401(k) match ($1,920), and charges $400/month ($4,800/yr) in employee health premiums. Job Y pays $61,500 salary, a 5% match ($3,075), and charges $150/month ($1,800/yr) in employee health premiums. Which offer yields the higher net annual compensation value and by how much?",
      choices: [
        "Job X delivers $2,500 more per year because base salary is the only guaranteed cash component in a job compensation offer.",
        "Both offers provide identical net annual compensation because higher health premiums and 401(k) matches always cancel out.",
        "Job Y delivers $1,655 more per year ($62,775 vs. $61,120) after adding employer match and subtracting health premiums.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each job-offer benefits term to its financial impact on an employee's total compensation.",
      pairs: [
        ["Employer 401(k) matching contribution", "Extra employer money deposited into retirement if the worker contributes"],
        ["Employee monthly health insurance premium", "Recurring payroll deduction that lowers net take-home compensation"],
        ["3-year cliff vesting schedule on employer match", "Risk of forfeiting employer match dollars if leaving before Year 3"],
        ["Annual health-plan deductible ($1,000 vs. $2,500)", "Out-of-pocket medical threshold paid before plan cost-sharing kicks in"],
      ],
    },
    check: {
      prompt: "Why does Redwood Logistics' 3-year vesting schedule on its 4% 401(k) match matter if a graduate expects to relocate for graduate school after 18 months?",
      choices: [
        "A 3-year vesting schedule prohibits departing workers from withdrawing or rolling over their own personal payroll deposits.",
        "Leaving at 18 months forfeits unvested employer match dollars at Redwood, whereas Harbor's immediate vesting lets you keep 100%.",
        "Employer vesting schedules apply solely to health insurance premiums and never affect company 401(k) retirement accounts.",
      ],
      correct: 1,
    },
    reteach:
      "Turn every job offer into one comparable annual number using a four-line Total Comp Worksheet: **Line 1: Base Salary** (+) **Line 2: Employer Match & Cash Stipends** (confirming you will contribute enough to capture the match and checking the vesting clock) (-) **Line 3: Annual Employee Health Premiums** (monthly premium x 12) = **Net Annual Compensation Value**. Finally, add a qualitative risk check on Line 4: health deductible/out-of-pocket maximum, paid time off, and commute cost. That five-minute calculation prevents trading away thousands in hidden benefits for a slightly flashier headline salary.",
    transfer: {
      setting: "Negotiating a first full-time offer",
      prompt: "An employer offers $52,000 base salary and cannot raise the salary band, yet has flexibility on benefits. Which non-salary adjustment would add the clearest measurable value to the employee's annual compensation?",
      choices: [
        "Adding a $2,000 employer HSA/transit stipend and cutting employee premiums $150/month (+$3,800 yearly value).",
        "Replacing immediate 401(k) vesting with a five-year cliff vesting schedule while keeping the employer match percentage unchanged.",
        "Raising the annual employee health-insurance deductible from $1,000 to $5,000 without reducing monthly paycheck premiums.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A senior must advise a sibling choosing between Offer A ($58,000 salary, 4% match = $2,320, $4,200/yr health premium) and Offer B ($55,000 salary, 6% match = $3,300, $1,200 stipend, $1,200/yr health premium). Which recommendation uses complete total-compensation math?",
      choices: [
        "Choose Offer A strictly because $58,000 sits $3,000 above Offer B's base salary and non-cash benefits rarely alter annual budgets.",
        "Choose Offer A because adding employee health premiums and match onto base pay lifts Offer A's total package to $64,520 per year.",
        "Offer B pays $2,180 more net ($58,300 vs. $56,120) once match, stipend, and lower premiums count—plus lower deductible and immediate vesting.",
      ],
      correct: 2,
      rubric: {
        what: "comparing two job offers' net total compensation across salary, employer retirement match, stipends, and employee health premiums",
        notYet: "Ranks offers strictly by base salary or adds employee health-premium deductions as if they were employer bonuses.",
        partly: "Includes retirement match or health premiums in the comparison, but makes an arithmetic omission or leaves out vesting/deductible factors.",
        yes: "Accurately computes net total compensation for both offers across salary, match, stipends, and health premiums and evaluates vesting or deductible tradeoffs.",
      },
    },
  },

  "aivo.social-studies.12.budget-tradeoffs-sim": {
    materials: "simulated federal fiscal ledger, mandatory-vs-discretionary spending breakdown chart, and revenue/spending option cards",
    stimulus:
      "Simulated National Budget Ledger — Republic of Asteria (Fiscal Year, in $ Billions)\n• Baseline Projected Revenue: $4,200B (Individual income taxes, payroll taxes, corporate taxes, customs)\n• Baseline Projected Outlays: $4,700B total:\n  — Mandatory Programs (Social Insurance, Elder Healthcare): $2,800B (set by statutory eligibility formulas)\n  — Net Interest on Existing National Debt: $500B (legally fixed obligation; non-payment causes sovereign default)\n  — Discretionary Defense Spending: $750B (appropriated annually)\n  — Discretionary Non-Defense (Infrastructure, Education, Research, Courts): $650B (appropriated annually)\n• Baseline Deficit: $4,700B - $4,200B = $500B | Statutory Deficit Limit for Simulation: $300B\n• Required Fiscal Adjustment: Must close at least $200B through spending reductions, revenue increases, or a balanced mix.",
    teach:
      "Allocating a national budget under a strict deficit cap reveals why fiscal policymaking involves hard distributional tradeoffs rather than painless math. In Asteria's $4,700 billion budget, $500 billion in net debt interest is legally untouchable without triggering default, and $2,800 billion in mandatory social insurance follows statutory eligibility formulas that require major legislative reform to alter. Closing the $200 billion gap to meet the $300 billion deficit limit forces lawmakers to weigh concrete consequences across real groups: cutting discretionary education and infrastructure slows long-run productivity and hits state grants; trimming defense reduces procurement jobs and readiness margins; raising marginal or corporate taxes trims private consumption or business investment; and reforming mandatory benefits affects retirees or healthcare providers. Honest fiscal reasoning verifies the arithmetic first and then candidly defends *who bears each tradeoff*.",
    guided: {
      prompt: "Review Asteria's budget ledger. A lawmaker proposes closing the entire $200 billion gap by 'cutting Net Interest on Debt from $500B to $300B so no taxpayers or programs are hurt.' Why is that option fiscally invalid?",
      choices: [
        "Discretionary education alone accounts for $2,800B and must legally be reduced to zero before debt service changes.",
        "Net interest is a binding legal debt obligation; refusing payment triggers sovereign default and spikes borrowing costs.",
        "Reducing net interest payments from $500B to $300B automatically expands the annual baseline deficit to $700B.",
      ],
      correct: 1,
      hint: "Read the note beside 'Net Interest on Existing National Debt: $500B' in the budget ledger.",
    },
    practice: {
      prompt: "Which fiscal package legally closes Asteria's $200 billion gap to reach the $300 billion deficit limit while naming realistic affected groups?",
      choices: [
        "Adding +$110B top/corporate tax revenue, -$45B defense procurement, and -$45B domestic growth—totaling $200B with clear tradeoffs.",
        "Cutting discretionary infrastructure by $50B while lowering federal income tax receipts by $150B to shrink the deficit by $200B.",
        "Reallocating $200B from mandatory social insurance into discretionary defense while keeping total outlays at $4,700B and revenue at $4,200B.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each federal budget category in the Asteria simulation to its defining budgetary rule.",
      pairs: [
        ["Mandatory spending ($2,800B — social insurance & healthcare)", "Driven by statutory eligibility formulas unless Congress amends underlying laws"],
        ["Discretionary spending ($1,400B — defense & domestic agencies)", "Voted on every fiscal year through the congressional appropriations process"],
        ["Net debt interest ($500B)", "Fixed legal debt-service obligation that cannot be cut arbitrarily"],
        ["Annual fiscal deficit ($500B baseline)", "One-year gap when federal outlays exceed federal tax revenues"],
      ],
    },
    check: {
      prompt: "Why does the distinction between the *annual budget deficit* and the *cumulative national debt* matter when evaluating Asteria's $300 billion deficit limit?",
      choices: [
        "Trimming the one-year deficit down to $300B pays off the entire accumulated national debt down to zero within twelve months.",
        "The annual fiscal deficit and total cumulative national debt are interchangeable terms tracking quarterly corporate revenues.",
        "Even after lowering the annual deficit to $300B, Asteria still adds $300B to cumulative national debt and future interest.",
      ],
      correct: 2,
    },
    reteach:
      "Run every simulated national budget decision through a three-point Fiscal Check: (1) **Arithmetic Check**—do your spending cuts PLUS revenue increases actually sum to the required $200B gap? (Remember: cutting taxes *widens* the deficit unless offset elsewhere, and shuffling funds between two spending lines changes the deficit by $0!) (2) **Authority Check**—leave Net Interest intact and note whether your cuts hit annual discretionary lines or require statutory reform of mandatory programs. (3) **Tradeoff Defense**—name explicitly who feels the pinch of two choices (taxpayers, retirees, defense contractors, states/students) and explain why you accepted those tradeoffs over alternatives.",
    transfer: {
      setting: "State balanced-budget commission",
      prompt: "Unlike the federal government, most U.S. states must pass a balanced operating budget each year. Facing a $600 million state revenue shortfall during a mild slowdown, a governor balances the budget with $300M from the rainy-day reserve, $180M in state university/agency reductions, and $120M in closing corporate sales-tax exemptions. What makes this defense transparent?",
      choices: [
        "It promises residents that tapping reserves and trimming campus funding carry zero consequences for students or future downturns.",
        "The math closes the $600M shortfall while candidly naming thinner emergency reserves, tighter campuses, and higher business taxes.",
        "It shifts $600M from state highway maintenance into K–12 grants without altering total state outlays or projected tax revenues.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A budget committee asks you to verify a proposal closing Asteria's $200B deficit gap and defending two tradeoffs. Which proposal satisfies both fiscal math and civic transparency?",
      choices: [
        "Pair +$120B revenue, -$40B defense overhead, and -$40B healthcare rate reforms ($200B total), candidly defending who bears each cost.",
        "Cut $200B from net debt interest and expand highway grants by $100B so neither taxpayers nor public agencies feel any fiscal pinch.",
        "Lower personal income taxes by $100B while raising defense procurement by $100B to eliminate the $200B gap through accounting offsets.",
      ],
      correct: 0,
      rubric: {
        what: "balancing a simulated national budget under a deficit limit and candidly defending two distributional tradeoffs",
        notYet: "Leaves the numerical deficit gap open, proposes cutting fixed net debt interest, or claims choices carry no tradeoffs.",
        partly: "Closes the $200B deficit gap with valid spending/revenue arithmetic, but omits who bears the tradeoffs of two specific choices.",
        yes: "Closes the deficit limit accurately across legitimate budget levers while transparently defending two concrete tradeoffs and the groups affected.",
      },
    },
  },

  "aivo.social-studies.12.civic-action-plan": {
    materials: "civic action strategy canvas, stakeholder-ally mapping template, and SMART measurable-outcome rubric",
    stimulus:
      "Local Civic Action Brief — Pedestrian Safety at Cedar High School & Oak Avenue Transit Stop\n• Documented Problem: Four near-miss collisions and one student injury occurred in 12 months at the unmarked Oak Avenue crosswalk connecting Cedar High School to the Route 14 bus stop; evening visibility is poor after sports and work shifts.\n• Target Decision-Maker: City Council (approves capital safety funds) and City Traffic Engineer / DOT (designs and installs pedestrian beacons and crosswalks).\n• Complementary Allies:\n  1. Cedar High Parent-Teacher-Student Association (PTSA) — supplies student commute survey data and coordinates public testimony from families.\n  2. County Disability & Mobility Access Coalition — brings ADA curb-ramp technical expertise and legal advocacy credibility for accessible audible signals.\n• Proposed Measurable Outcome (12-Month Goal): City Council allocates funds in the May municipal budget for an illuminated HAWK pedestrian beacon, high-visibility crosswalk markings, and ADA curb ramps at Oak Avenue, completed within 12 months and verified by a post-installation City DOT driver-yield audit reaching >=90% yield compliance.",
    teach:
      "Turning a community concern into an effective civic action plan requires moving past vague slogans ('make streets safer') into four interlocking elements: an accurately identified legal decision-maker, at least two strategic allies with complementary assets, concrete public-participation tactics, and a measurable outcome you can actually verify. In the Oak Avenue plan, students direct formal testimony to the City Council and City Traffic Engineer—the officials with actual budget and street authority—rather than petitioning a body that cannot build crosswalks. Partnering with both the PTSA (family turnout and commute data) and the County Disability & Mobility Access Coalition (ADA expertise) broadens credibility across constituencies, while defining a concrete budget-cycle target and a post-installation yield metric ensures everyone can tell objectively whether civic action produced real change.",
    guided: {
      prompt: "Inspect the Oak Avenue Civic Action Brief. Why is pairing the Cedar High PTSA with the County Disability & Mobility Access Coalition a stronger ally strategy than relying solely on one student club?",
      choices: [
        "Municipal charters prohibit public high-school students under age 18 from submitting spoken testimony during open hearings.",
        "Community advocacy coalitions can bypass City Council budget approvals and install pedestrian beacons on city roads directly.",
        "They add complementary strengths—PTSA family turnout and commute data plus the mobility coalition's ADA technical credibility.",
      ],
      correct: 2,
      hint: "Check the specific complementary resources listed under Ally 1 and Ally 2 in the brief.",
    },
    practice: {
      prompt: "Which version of an outcome statement gives a local civic action plan a genuinely *measurable* goal rather than an untestable wish?",
      choices: [
        "Build broad neighborhood awareness so local commuters drive noticeably more respectfully near high schools over the coming years.",
        "Fund a $180k crosswalk beacon in May's capital budget, built by next April and verified by a >=90% City DOT yield audit.",
        "Organize an energetic school-wide social media campaign encouraging drivers and students to think positively about road safety.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each component of a high-school civic action plan to its strategic purpose.",
      pairs: [
        ["Legal decision-maker (e.g., City Council + City DOT)", "Identifies the exact office with authority to enact and fund the remedy"],
        ["Two complementary coalition allies", "Expands technical credibility, evidence gathering, and voter/community reach"],
        ["Budget-hearing testimony + documented near-miss data", "Tactic aligned to the official decision calendar and evidentiary standards"],
        ["Funded beacon installed within 12 months + yield-rate audit", "Measurable benchmark proving whether the policy goal was achieved"],
      ],
    },
    check: {
      prompt: "Why does timing public testimony to the *May municipal budget hearing* matter so much in a local civic action plan?",
      choices: [
        "Once a city adopts its annual capital budget, unfunded street projects usually wait until the following fiscal year.",
        "Municipal council rules legally forbid elected representatives from reviewing written resident petitions outside the month of May.",
        "Open public-comment hearings automatically enact any student street-safety proposal supported by fifty resident signatures in May.",
      ],
      correct: 0,
    },
    reteach:
      "Use the **D-A-T-M Blueprint** to audit any civic action plan before presenting it: **D = Decision-Maker** (Does this exact board or agency own the budget and rule?); **A = Allies** (Do our two allies bring different strengths—such as affected residents, technical experts, or impacted local businesses?); **T = Tactics & Timing** (Are we delivering concrete evidence before the relevant committee or budget deadline?); **M = Measurable Outcome** (Could an outside observer check a budget line, completed installation, or public dataset in 12 months and confirm 'yes' or 'no'?). Every missing letter weakens real-world impact.",
    transfer: {
      setting: "Public library evening-hours campaign",
      prompt: "Teen workers and night-school students want their county library branch to stay open until 8:00 p.m. on weekdays. Which action plan correctly unites decision-maker, two allies, and a measurable outcome?",
      choices: [
        "Mail a petition to the U.S. Department of Education with one student friend encouraging communities nationwide to value evening reading.",
        "Ask the municipal water utility board to unlock public library doors after 5:00 p.m. and tally favorable neighborhood comments online.",
        "Testify to the County Library Board with the Community College Union and Small Business Chamber for an 8 p.m. pilot tracked by gate counts.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A senior civics capstone requires evaluating four draft local action plans. Which draft fully meets high-school C3 civic-action criteria?",
      choices: [
        "Issue: Hot bus shelters; Target: State Supreme Court; Allies: Two neighboring movie theaters; Outcome: Cooler summer city temperatures.",
        "Issue: Unshaded Route 9 stops; Target: Transit Board & Council; Allies: Senior Council & Urban Forestry; Outcome: 12 shaded shelters in 18 months.",
        "Issue: Neighborhood bus stops; Target: General social-media followers; Allies: Two anonymous accounts; Outcome: Stronger public transit awareness.",
      ],
      correct: 1,
      rubric: {
        what: "designing a local civic action plan naming the legal decision-maker, two complementary allies, and a verifiable measurable outcome",
        notYet: "Names an office without authority over the issue, lists fewer than two allies, or uses a vague goal like 'raise awareness' with no metric.",
        partly: "Identifies an accurate decision-maker and two allies, but leaves the target outcome vague or unlinked to a budget/policy timeline.",
        yes: "Matches a concrete local issue to its real decision-maker, pairs two complementary allies, aligns tactics to official calendars, and defines a verifiable measurable outcome.",
      },
    },
  },

  "aivo.social-studies.12.climate-shift-scenarios": {
    materials: "RCP 4.5 vs. RCP 8.5 regional projection maps, agricultural growing-zone overlay, and model-uncertainty evaluation guide",
    stimulus:
      "Mapped Climate Projection Comparison — Western & Plains Agricultural Basins (2050–2070 Horizon)\n• Scenario A (Moderate Emissions — SSP2-4.5): Global emissions peak mid-century; Southwest Irrigated Basin averages +3.5°F warming, -10% snowpack runoff, and +18 days/yr above 95°F. Northern Plains averages +3.8°F warming, +16 extra frost-free growing days, and slight spring precipitation gains.\n• Scenario B (High Emissions — SSP5-8.5): Emissions keep climbing; Southwest Basin averages +6.2°F warming, -25% snowpack runoff, and +45 days/yr above 95°F alongside higher evaporative water loss. Northern Plains averages +6.5°F warming and +28 extra frost-free days, yet higher late-summer drought variability.\n• Documented Model & Planning Limits:\n  1. Pathway Uncertainty: Future warming depends heavily on global energy and policy decisions still unmade (SSP2-4.5 vs. SSP5-8.5).\n  2. Spatial Resolution: Regional grid averages smooth over local elevation valleys, aquifers, and microclimates.\n  3. Human Adaptation Variables: Drip irrigation, drought-tolerant crops, water-rights treaties, and insurance markets can substantially alter whether farming or settlement shifts—or adapts in place.",
    teach:
      "Evaluating mapped climate projections for human geography means balancing two disciplined habits: extracting clear directional patterns across scenarios while respecting what climate models *cannot* predict deterministically. Comparing moderate (SSP2-4.5) and high-emissions (SSP5-8.5) maps for 2050–2070 reveals a robust directional signal: declining mountain snowpack and more extreme heat days will sharply squeeze water-intensive farming in the Southwest Basin, while longer frost-free seasons may shift some staple crop zones northward into the Northern Plains—though late-summer heat spikes still pose drought risks there. Yet rigorous geographers explicitly cite model limits: emissions choices remain open, coarse grid maps mask local aquifer or valley variations, and human adaptation—such as drip irrigation, crop shifts, or zoning—co-determines where people actually farm and settle.",
    guided: {
      prompt: "Compare Scenario A (SSP2-4.5) and Scenario B (SSP5-8.5) in the mapped projection summary. What directional land-use shift do BOTH scenarios point toward, even though they differ in intensity?",
      choices: [
        "Tighter water supplies and heat stress in the Southwest paired with longer frost-free growing seasons moving north in the Plains.",
        "Perpetual freezing across Northern Plains farmland paired with a 50% expansion in Southwest mountain snowpack runoff by 2060.",
        "Identical temperatures, rainfall totals, and irrigation needs in every agricultural basin regardless of global emission levels.",
      ],
      correct: 0,
      hint: "Look for what moves in the same direction under both SSP2-4.5 and SSP5-8.5 in the Southwest Basin and the Northern Plains.",
    },
    practice: {
      prompt: "A real-estate commentator examines the SSP5-8.5 map alone and declares, 'This map proves farming in the Southwest will hit zero by 2055 and every Northern Plains county will become a guaranteed agricultural boom.' Which data-limit critique best tests that overstatement?",
      choices: [
        "Climate projection models have zero skill in estimating regional temperature trends, so planners should ignore both maps altogether.",
        "It ignores emissions uncertainty (SSP5-8.5 is one scenario), Plains late-summer drought risk, and drip-irrigation/crop adaptation.",
        "The commentator overlooks that the moderate SSP2-4.5 map actually projects sharper warming and snowpack losses than SSP5-8.5.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each feature of the climate-scenario dossier to its role in sound geospatial decision-making.",
      pairs: [
        ["Comparing SSP2-4.5 and SSP5-8.5 side by side", "Brackets a range of plausible futures tied to policy and emissions paths"],
        ["-10% to -25% snowpack runoff in the Southwest Basin", "Directional water-stress signal informing irrigation and settlement planning"],
        ["Regional grid cells smoothing over local aquifers and elevation valleys", "Spatial-resolution limit requiring local hydrological follow-up"],
        ["Drip irrigation, heat-tolerant crops, and municipal building codes", "Human adaptation variables not fixed solely by raw climate maps"],
      ],
    },
    check: {
      prompt: "Why do regional water managers and city planners evaluate *multiple* climate scenarios (e.g., moderate and high emissions) rather than betting billions of dollars of infrastructure on a single scenario map?",
      choices: [
        "Federal water regulations require municipalities to average moderate and high maps into one exact rainfall total per street block.",
        "Moderate-emissions maps display only air temperatures while high-emissions maps display only wind speeds across farm basins.",
        "Comparing scenarios helps identify 'no-regrets' investments that perform across plausible futures while flagging tail risks.",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you argue where farming or settlement may shift using climate projection maps, pair **Pattern + Caveat** in every claim. First, state the directional map pattern backed by numbers across scenarios (e.g., declining snowpack and +18 to +45 extra >95°F days pressuring water-heavy Southwest crops; +16 to +28 extra frost-free days extending Northern Plains seasons). Second, name three explicit limits that leave decisions partly uncertain: (1) *Which emissions trajectory humanity follows*, (2) *Coarse regional scale hiding microclimates and groundwater*, and (3) *Human adaptation through technology, water law, and insurance*. That pairing produces college-ready geographic reasoning.",
    transfer: {
      setting: "County agricultural extension workshop",
      prompt: "Northern Plains wheat and corn growers ask whether the mapped projection of +16 to +28 extra frost-free days means they should immediately expand water-hungry crops across every acre. What balanced guidance fits the mapped data and its limits?",
      choices: [
        "Longer seasons widen crop options, yet growers must weigh late-summer drought risk, local aquifer data, and pathway uncertainty.",
        "Extra frost-free growing days guarantee abundant summer rainfall across every Northern Plains county under both emissions pathways.",
        "Because regional climate maps carry uncertainty bands, mid-century warming trends will leave local planting calendars completely unchanged.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which brief geographic argument best evaluates the mapped climate scenarios to explain potential agricultural shifts while honestly citing the data's limits?",
      choices: [
        "Both SSP2-4.5 and SSP5-8.5 lock in identical 25% Southwest snowpack drops, rendering local drip irrigation or water law irrelevant.",
        "Both maps signal Southwest water stress and northward Plains growing-season shifts, while emissions paths, grid scale, and adaptation leave limits.",
        "Because SSP2-4.5 and SSP5-8.5 project different magnitudes of warming, geographers cannot detect any directional trend for either region.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating mapped climate projections to argue potential land-use or settlement shifts while citing data and model limits",
        notYet: "Treats one climate scenario map as a guaranteed fixed prophecy or dismisses consistent multi-scenario directional signals entirely.",
        partly: "Describes plausible crop or settlement shifts from the maps accurately, but omits emissions-pathway uncertainty, scale limits, or human adaptation.",
        yes: "Synthesizes directional shifts across competing climate scenarios accurately and explicitly evaluates model uncertainty, spatial resolution, and adaptation limits.",
      },
    },
  },

  "aivo.social-studies.12.constitutional-question-brief": {
    materials: "First Amendment text card, case-brief excerpts (Tinker 1969, Morse 2007, Mahanoy 2021), and appellate moot-court outline",
    stimulus:
      "Constitutional Brief Packet — Public-School Discipline for Off-Campus Student Digital Speech\n• Constitutional Text (First Amendment, 1791; applied to states via 14th Amendment): 'Congress shall make no law ... abridging the freedom of speech.'\n• Hypothetical Case Before Appellate Panel: On a Saturday evening from her home Wi-Fi, high-school senior Lena posts an angry blog critique accusing her public school's athletic director of unfair team cuts, using harsh sarcasm but making no threats of violence. On Monday, several students argue briefly about the post in the cafeteria before class starts on time. The principal suspends Lena for five days.\n• Key Precedent Favoring Student Speech — Tinker v. Des Moines (1969) & Mahanoy Area School District v. B.L. (2021): Tinker held students do not 'shed their constitutional rights to freedom of speech or expression at the schoolhouse gate' unless speech causes 'material and substantial disruption.' Mahanoy ruled that schools have sharply diminished authority over off-campus speech because schools do not stand in loco parentis 24/7 and must protect 'the marketplace of ideas,' including unpopular criticism.\n• Key Precedent / Limit Favoring School Authority — Tinker Disruption Prong & Mahanoy Carve-Outs (plus Morse v. Frederick, 2007): Courts affirm schools still retain authority over off-campus speech involving serious targeted bullying/harassment, true threats aimed at campus safety, or academic cheating—and over school-sponsored/supervised speech that materially disrupts learning.",
    teach:
      "Writing a persuasive constitutional brief requires far more than quoting one amendment and stating a personal preference; appellate advocates anchor their claim in constitutional text, apply controlling Supreme Court precedents to the specific facts, and candidly address the strongest precedent or carve-out on the opposing side. In Lena's off-campus critique case, the First Amendment (incorporated against public schools via the 14th Amendment) pairs directly with *Tinker* (1969) and *Mahanoy* (2021): Lena spoke off campus on a weekend about a matter of school-community fairness, and a brief cafeteria argument that did not delay classes falls far short of *Tinker*'s 'material and substantial disruption' bar. Yet a rigorous brief also concedes the clear boundary set by *Tinker*'s disruption prong and *Mahanoy*'s carve-outs—recognizing that if Lena's post had crossed into targeted cyberbullying or credible violence threats, school authority would legitimately attach.",
    guided: {
      prompt: "Apply the text and precedents in the brief packet to Lena's Saturday blog post. Which argument best uses *Tinker* and *Mahanoy* to challenge her five-day suspension?",
      choices: [
        "Public high schools possess zero constitutional authority to enforce behavioral rules inside hallways during regular school hours.",
        "Under the First Amendment, *Tinker*, and *Mahanoy*, Lena's off-campus critique caused no material disruption to instruction.",
        "Because Lena posted on a Saturday, schools can never act even if a student publishes explicit violent threats against classmates.",
      ],
      correct: 1,
      hint: "Connect the exact facts—weekend home post, no threats, classes started on time—to *Mahanoy*'s diminished off-campus authority and *Tinker*'s substantial-disruption standard.",
    },
    practice: {
      prompt: "In an appellate brief defending Lena's First Amendment right, why is it strategically essential to address *Tinker*'s disruption standard and *Mahanoy*'s carve-outs for severe harassment or threats?",
      choices: [
        "Engaging opposing precedents enables counsel to propose unwritten constitutional amendments that override Supreme Court rulings.",
        "Appellate procedural rules automatically dismiss any legal brief that cites more than one precedent from the twentieth century.",
        "Distinguishing Lena's critique from cyberbullying or threats shows where school authority legitimately applies—and why Lena falls outside it.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each constitutional source or judicial standard to its role in analyzing off-campus student speech.",
      pairs: [
        ["First Amendment via 14th Amendment incorporation", "Constitutional text binding public school officials as state actors"],
        ["Tinker v. Des Moines (1969) 'material and substantial disruption' test", "Core threshold separating protected dissent from punishable interference"],
        ["Mahanoy Area School District v. B.L. (2021)", "Clarified sharply narrower school control over off-campus weekend expression"],
        ["Mahanoy carve-outs (severe bullying, threats, cheating)", "Limiting principle defining when schools MAY regulate off-campus speech"],
      ],
    },
    check: {
      prompt: "Suppose the facts in Lena's case changed so that her Saturday post falsely accused a classmate of a crime and urged followers to ambush that classmate at Monday's bus loop, forcing the school into lockdown. How would *Tinker* and *Mahanoy* shift the constitutional outcome?",
      choices: [
        "Credible threats, targeted harassment, and a campus lockdown trigger *Mahanoy*'s carve-outs and *Tinker*'s disruption rule.",
        "The legal outcome stays unchanged because *Mahanoy* immunized all off-campus online posts regardless of threats or lockdowns.",
        "The First Amendment covers exclusively printed school newspapers and excludes digital speech whether threatening or peaceful.",
      ],
      correct: 0,
    },
    reteach:
      "Structure every constitutional brief with the four-part **T-P-L-A Frame**: **T = Text** (cite the exact clause—e.g., First Amendment applied to public schools via the 14th); **P = Supporting Precedent** (apply holdings like *Tinker* and *Mahanoy* directly to your facts); **L = Opposing Precedent & Limit** (explain the strongest case or exception on the other side, such as *Tinker*'s disruption prong, *Morse*, or *Mahanoy*'s harassment/threat carve-outs, and show clearly where your argument stops); **A = Application** (distinguish your facts cleanly from that opposing boundary). Conceding realistic limits makes a constitutional argument far stronger, not weaker.",
    transfer: {
      setting: "Moot-court oral argument rebuttal",
      prompt: "During moot court on whether a public school may search every student's phone without individualized suspicion during an assembly, a judge asks counsel defending student privacy to name the strongest precedent limiting their position. Which pairing accurately cites text plus competing Fourth Amendment precedents?",
      choices: [
        "Cite solely the Third Amendment quartering clause and argue no Supreme Court precedent permits school searches on campus.",
        "Cite the Fourth Amendment and *Riley* (digital privacy), while addressing *T.L.O.*'s reasonable-suspicion standard that still bars dragnets.",
        "Concede to the appellate panel that *New Jersey v. T.L.O.* eliminated Fourth Amendment protections inside all public schools.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which closing paragraph for Lena's constitutional brief accurately cites constitutional text, applies supporting precedent, and addresses the limiting precedent on the opposing side?",
      choices: [
        "Lena must win simply because teenagers possess unlimited speech everywhere, and neither *Tinker* nor *Mahanoy* reaches threatening posts.",
        "Under the First Amendment, principals may suspend any student whose weekend blog sparks lunch debate because *Tinker* demands silence.",
        "Under the First/14th Amendments, *Tinker* and *Mahanoy* shield Lena's non-disruptive critique, even though carve-outs rightly cover threats.",
      ],
      correct: 2,
      rubric: {
        what: "defending a constitutional position by citing constitutional text, applying supporting precedent, and addressing an opposing precedent or limit",
        notYet: "States a personal opinion without citing constitutional text or controlling precedent, or ignores the strongest precedent on the opposing side.",
        partly: "Cites the correct amendment and one supporting case accurately, but leaves out the opposing precedent or how it bounds the argument.",
        yes: "Integrates constitutional text, fact-specific application of supporting precedent, and a clear, candid engagement with the opposing precedent and its limits.",
      },
    },
  },

  "aivo.social-studies.12.contested-question-argument": {
    materials: "1985–1991 Cold War primary-source packet (Gorbachev memos, Soviet economic output tables, Solidarity leaflets, Reykjavik/INF summit transcripts), and counterargument organizer",
    stimulus:
      "Contested Historical Question — What Primarily Caused the End of the Cold War (1985–1991)?\n• School 1 (Internal Soviet Crisis & Grassroots Agency): Cites declassified Gosplan data showing stagnant Soviet productivity, unsustainable ~15%–20% GDP defense burdens, and the 1986 Chernobyl disaster. Mikhail Gorbachev launched perestroika (economic restructuring) and glasnost (political openness) to save socialism—and critically refused to send Red Army tanks when Polish Solidarity and 1989 East German/Czechoslovak citizens toppled communist regimes (replacing the Brezhnev Doctrine with the 'Sinatra Doctrine').\n• School 2 (External Western Pressure & Diplomatic Engagement): Cites 1980s U.S. defense modernization (including SDI research), covert aid to Afghan resistance, NATO missile resolve, and Reagan–Gorbachev diplomacy (Geneva, Reykjavik, and the 1987 INF Treaty eliminating an entire class of nuclear missiles), arguing external pressure exposed Moscow's inability to keep up technologically while summit diplomacy assured Gorbachev that retrenchment would not invite Western invasion.",
    teach:
      "Constructing an advanced historical argument on a contested question requires taking a clear, evidence-based stance *without* pretending the competing interpretation has zero merit. Historians still debate whether the Cold War ended primarily because of internal Soviet economic decay, Gorbachev's reforms, and Eastern European civic mobilization—or because of Western military-economic pressure and summit diplomacy. A strong argument weights primary evidence to show why internal structural stagnation and Gorbachev's refusal to crush the 1989 revolutions were the decisive drivers, while honestly conceding where the counterargument earns real weight: Western technological competition tightened Moscow's fiscal vise, and Reagan–Gorbachev diplomatic trust (such as the 1987 INF Treaty) lowered Soviet fears of Western exploitation, making peaceful withdrawal politically survivable in Moscow.",
    guided: {
      prompt: "Examine both schools of evidence in the Cold War dossier. Which piece of documented evidence gives the strongest support to School 1's claim that internal decisions and Eastern European civic action were decisive in 1989?",
      choices: [
        "NATO armored divisions crossed the Berlin Wall in November 1989 and militarily disarmed all Warsaw Pact forces across Central Europe.",
        "The United States enacted the 1987 Intermediate-Range Nuclear Forces Treaty unilaterally without any Soviet diplomatic negotiations.",
        "Facing economic stagnation, Gorbachev refused to send Soviet tanks to crush 1989 democratization movements across Eastern Europe.",
      ],
      correct: 2,
      hint: "Look at how Gorbachev responded when Polish Solidarity and 1989 East German/Czechoslovak citizens challenged communist rule.",
    },
    practice: {
      prompt: "Suppose a student defends School 1 (internal Soviet crisis and Gorbachev's choices) as the primary driver. Which sentence best answers School 2's counterargument with analytical rigor rather than dismissing it?",
      choices: [
        "Western buildup and the 1987 INF Treaty tightened pressure and eased Soviet pullback, yet internal stagnation and 1989 restraint drove collapse.",
        "School 2 lacks any historical records because the United States maintained neither defense spending nor diplomatic talks with Moscow in the 1980s.",
        "Both historical schools carry equal weight on every single point, so historians should refrain from defending any primary causal thesis.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each piece of historical evidence according to the interpretive argument it supports in the End-of-the-Cold-War debate.",
      pairs: [
        ["Stagnant Soviet productivity, ~15%–20% GDP defense burden, and Chernobyl", "Internal Soviet structural crisis (School 1)"],
        ["Polish Solidarity and peaceful 1989 civic revolutions across Eastern Europe", "Grassroots agency inside the Eastern Bloc (School 1)"],
        ["1980s U.S. military-tech buildup and NATO posture raising costs for Moscow", "External Western pressure (School 2)"],
        ["1987 INF Treaty and Reagan–Gorbachev summits building reassurance", "Diplomatic engagement easing peaceful retrenchment (School 2)"],
      ],
    },
    check: {
      prompt: "Why does acknowledging the strongest piece of a counterargument actually *strengthen* an essay on a contested historical question?",
      choices: [
        "It lets the writer omit primary-source citations for their main thesis by focusing solely on rival textbooks instead.",
        "Engaging the rival view's strongest evidence shows the thesis was tested against full complexity rather than cherry-picked.",
        "Professional historians reward essays that dismiss all economic statistics or diplomatic archives as irrelevant bias.",
      ],
      correct: 1,
    },
    reteach:
      "Build an essay on a contested historical question with a three-move blueprint: **Move 1 (Claim + Decisive Evidence)**—state your central causal thesis and back it with concrete primary records (e.g., Soviet Gosplan data, Gorbachev's refusal to intervene in 1989, Eastern European civic movements). **Move 2 (Fair Counterargument)**—present the opposing school's *best* evidence accurately, not a weak caricature (e.g., Western technological pressure and INF Treaty diplomacy). **Move 3 (Rebuttal & Weighting)**—explain why the counterargument acts as a secondary/enabling factor rather than the primary cause, or how the two interacted with clear causal priority.",
    transfer: {
      setting: "Senior capstone seminar defense",
      prompt: "In a seminar debating whether the 1945 atomic bombings of Hiroshima and Nagasaki OR the August 1945 Soviet entry into the Pacific War played the larger role in Japan's surrender, a peer defends the atomic-bombings thesis. Which rebuttal-and-concession statement models mature historical argument?",
      choices: [
        "Omit the August 9 Soviet offensive in Manchuria completely because Japanese Imperial Council diaries never recorded Soviet troop movements.",
        "Concede that atomic weapons played zero role in Tokyo's deliberations and assert Japan surrendered strictly due to European peace treaties.",
        "Argue atomic shock helped Hirohito break military deadlock while conceding Soviet entry shattered mediation hopes—both shocks converged.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which capstone thesis-and-counterargument paragraph best answers the contested question of what ended the Cold War using documented evidence?",
      choices: [
        "Internal stagnation, Gorbachev's reforms, and 1989 restraint proved decisive; Western pressure and INF diplomacy mattered as enabling factors.",
        "The Cold War ended strictly because of one 1987 speech in Berlin, while neither Soviet economic statistics nor Solidarity protests deserve weight.",
        "Archival historians unanimously agree the Soviet economy boomed in 1988 and dissolved solely due to Western restrictions on commercial grain sales.",
      ],
      correct: 0,
      rubric: {
        what: "constructing an evidence-based argument on a contested historical question while fairly addressing a credible counterargument",
        notYet: "Presents a one-sided claim without primary evidence or straw-mans/ignores the strongest opposing historical evidence.",
        partly: "Defends a clear historical claim with evidence and mentions an opposing view, but dismisses the counterargument without evaluating its weight.",
        yes: "Advances a nuanced thesis grounded in specific primary evidence, gives fair weight to the competing interpretation's strongest evidence, and explains causal priority.",
      },
    },
  },

  "aivo.social-studies.12.currency-shift-effects": {
    materials: "exchange-rate conversion table (USD/EUR and USD/JPY), importer-exporter-tourist impact matrix, and currency-shift calculator",
    stimulus:
      "Worked Exchange-Rate Shift — U.S. Dollar Appreciates Against the Euro\n• Baseline Exchange Rate: $1.00 USD = €0.90 EUR (so €1.00 ≈ $1.11 USD)\n• New Exchange Rate (Dollar Strengthens / Appreciates): $1.00 USD = €1.05 EUR (so €1.00 ≈ $0.95 USD)\n• Worked Purchasing Impacts (holding domestic Euro & Dollar sticker prices constant):\n  1. U.S. Importer buying a €900 European precision pump: Before = €900 / 0.90 = $1,000.00 | After = €900 / 1.05 = $857.14 -> European imports become CHEAPER for U.S. buyers.\n  2. U.S. Exporter selling a $1,000 American medical monitor in Europe: Before = $1,000 x 0.90 = €900 | After = $1,000 x 1.05 = €1,050 -> U.S. exports become MORE EXPENSIVE for European buyers (dampening export demand).\n  3. International Tourism: A U.S. tourist converting $2,000 in Lisbon receives €2,100 instead of €1,800 (foreign trips cost less in dollars), while a European tourist visiting Chicago needs more euros to buy each dollar of U.S. hotel nights.",
    teach:
      "Currency exchange-rate shifts act like an across-the-board price change on every cross-border purchase, simultaneously helping some economic groups while squeezing others. When the U.S. dollar *appreciates* (buys more foreign currency—moving from €0.90 to €1.05 per dollar), foreign goods and foreign vacations become cheaper in dollars: a €900 European machine drops from $1,000 to $857.14 for a U.S. importer, and a $2,000 vacation budget stretches from €1,800 to €2,100. Yet the exact same strong dollar acts as a headwind for U.S. exporters and domestic tourist destinations: a $1,000 U.S.-made monitor jumps from €900 to €1,050 in European showrooms, making U.S. exports harder to sell abroad. When a currency *depreciates* (weakens), every single one of those three effects flips in the exact opposite direction—holding domestic prices and other conditions steady.",
    guided: {
      prompt: "Follow the worked USD/EUR shift ($1 = €0.90 -> $1 = €1.05). Why does a stronger dollar create opposite outcomes for a U.S. importer versus a U.S. manufacturing exporter?",
      choices: [
        "Each dollar buys more euros, lowering €900 import costs ($1,000 -> $857.14) while raising $1,000 export prices (€900 -> €1,050).",
        "A stronger dollar reduces both U.S. import bills in dollars and U.S. export prices in euros simultaneously by roughly 15%.",
        "Exchange-rate fluctuations alter strictly airport vacation kiosks while leaving cross-border commercial invoices completely fixed.",
      ],
      correct: 0,
      hint: "Compare Worked Impact 1 (European pump priced in euros for a U.S. buyer) with Worked Impact 2 (U.S. monitor priced in dollars for a European buyer).",
    },
    practice: {
      prompt: "Suppose the U.S. dollar *depreciates* (weakens) against the Japanese yen from $1 = 140 JPY to $1 = 125 JPY. Holding factory sticker prices constant, what happens to a 700,000 JPY Japanese machine imported into the United States and a $2,000 U.S. export sold in Tokyo?",
      choices: [
        "The Japanese machine becomes cheaper in dollars ($5,000 -> $4,464) while the U.S. export gets pricier in yen (280k -> 310k JPY).",
        "Both prices stay fixed at $5,000 and 280,000 JPY because currency shifts affect only commercial savings accounts and bonds.",
        "The Japanese machine gets pricier in dollars ($5,000 -> $5,600) while the U.S. export gets cheaper in yen (280k -> 250k JPY).",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Predict how a *stronger (appreciating) U.S. dollar* affects each economic group, holding local sticker prices constant.",
      pairs: [
        ["U.S. retail importers buying foreign-made inventory", "Lower dollar cost per imported unit (gains purchasing power)"],
        ["U.S. factories and farmers selling goods abroad", "Higher foreign-currency price for U.S. exports (tougher global competition)"],
        ["U.S. residents vacationing overseas", "More foreign currency per dollar spent on hotels and meals"],
        ["U.S. hotels and parks hosting international visitors", "Pricier U.S. trips for foreign tourists (potential dip in inbound bookings)"],
      ],
    },
    check: {
      prompt: "Why do economists add the caveat *'holding domestic prices and contracts constant'* when predicting how an exchange-rate shift alters trade flows?",
      choices: [
        "Floating currency movements produce zero measurable effect on cross-border trade once firm shipments pass one million dollars.",
        "Firms may hedge currencies or trim margins, and differing inflation rates can partly offset nominal exchange-rate moves.",
        "International trade treaties lock major currencies permanently at a fixed $1.00 = €1.00 parity every January first.",
      ],
      correct: 1,
    },
    reteach:
      "Never memorize currency effects blindly—test a single $100 / €100 purchase in ten seconds! Ask: *Does 1 Dollar buy MORE Euros now (Strong/Appreciating Dollar) or FEWER Euros (Weak/Depreciating Dollar)?* If 1 Dollar buys MORE Euros, then **Americans spending dollars abroad win** (cheaper foreign imports + cheaper overseas vacations), while **foreigners needing to buy dollars lose** (pricier U.S. exports + pricier U.S. vacations for foreign tourists). Flip the arrow for a weak dollar: U.S. exporters and inbound tourism gain price competitiveness, while U.S. importers and outbound travelers pay more.",
    transfer: {
      setting: "Export-oriented Midwest farm cooperative",
      prompt: "A Midwest soybean cooperative sells 60% of its harvest to overseas buyers while buying some imported European tractor parts. If the U.S. dollar appreciates sharply by 15% over six months, what net operational pressure should the cooperative anticipate?",
      choices: [
        "U.S. soybean shipments become 15% cheaper for overseas buyers, fueling an immediate wave of additional foreign export orders.",
        "Both international soybean invoice prices and imported European tractor components rise simultaneously in dollar terms by 15%.",
        "Imported European tractor parts cost fewer dollars, yet pricier U.S. soybeans in foreign currencies squeeze export sales harder.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using the worked USD/EUR example ($1 = €0.90 -> $1 = €1.05), which complete economic prediction accurately traces imports, exports, and tourism under stated conditions?",
      choices: [
        "Imports drop ($1,000 -> $857.14) and outbound U.S. travel stretches ($2k -> €2,100), while exports (€900 -> €1,050) and inbound visits get pricier.",
        "Dollar appreciation raises U.S. import bills to $1,050 while cutting U.S. export prices in Europe (€857) and boosting European tourism to Chicago.",
        "Dollar appreciation guarantees a permanent U.S. trade surplus because stronger currencies make American goods cheaper for every foreign household.",
      ],
      correct: 0,
      rubric: {
        what: "predicting how currency appreciation or depreciation affects imports, exports, and tourism with a worked conversion example",
        notYet: "Reverses currency appreciation and depreciation effects on imports or exports, or makes arithmetic conversion errors.",
        partly: "Predicts import and export direction accurately, but omits tourism effects, worked numerical prices, or stated ceteris-paribus conditions.",
        yes: "Uses accurate exchange-rate arithmetic to trace consistent impacts across imports, exports, and both outbound/inbound tourism under clearly stated conditions.",
      },
    },
  },

  "aivo.social-studies.12.current-event-roots": {
    materials: "1960–2025 semiconductor historical chain timeline, primary policy excerpts (1987 TSMC founding context, 2022 CHIPS Act summary), and causal-link verification chart",
    stimulus:
      "Documented Four-Step Historical Chain — Global Semiconductor Supply-Chain Security (2020s)\n• Current Event (2022–Present): Governments in the United States (2022 CHIPS and Science Act, ~$52B in domestic fabrication incentives) and Europe enact major industrial policies to onshore advanced microchip manufacturing after pandemic auto-plant shutdowns and heightened geopolitical tension in the Taiwan Strait.\n• Step 1 (1960s–1970s — U.S. Defense/Space R&D & Silicon Valley): Federal NASA Apollo and defense procurement subsidized early integrated-circuit production in California, establishing U.S. dominance in chip design and semiconductor tooling.\n• Step 2 (1980s–1990s — Taiwan's Pure-Play Foundry Model): Taiwan invested in public engineering research (ITRI) and backed Morris Chang's founding of TSMC (1987), pioneering the 'pure-play foundry' model that manufactured chips designed by outside firms without competing against its own customers.\n• Step 3 (2000s–2010s — Hyper-Specialized Global Outsourcing): U.S. and European chip designers ('fabless' firms) shifted capital-intensive manufacturing overseas to cut costs and maximize scale, shrinking the U.S. share of global semiconductor manufacturing capacity from ~37% (1990) to ~12% (2020) while concentrating >90% of leading-edge logic fabrication in Taiwan.\n• Step 4 (2020–2022 — Shock Exposure -> Industrial Policy Pivot): COVID-19 supply shocks halted global auto assembly lines and exposed single-region geographic concentration, directly catalyzing the 2022 CHIPS Act and allied resilience initiatives.",
    teach:
      "Major current events rarely appear out of thin air; tracing them backward through documented historical links shows *why* present dilemmas look the way they do. Take the 2020s global scramble over semiconductor factories and the 2022 U.S. CHIPS Act. A careless headline might blame everything on a single pandemic year, yet a documented four-step chain reveals deep roots: 1960s–1970s U.S. federal R&D built early chip leadership; Taiwan's 1987 state-backed TSMC foundry model transformed global manufacturing economics; two decades of cost-driven outsourcing cut U.S. fabrication share from ~37% in 1990 to ~12% by 2020 while concentrating cutting-edge logic fabs in East Asia; and 2020–2022 supply shocks plus geopolitical risk turned long-standing efficiency gains into an urgent national-security debate. Testing *why each link mattered* prevents confusing mere chronological coincidence with genuine historical causation.",
    guided: {
      prompt: "Trace Steps 2 and 3 of the documented semiconductor chain. Why was the 1987 founding of Taiwan's 'pure-play foundry' model (TSMC) an essential causal link leading to 2020s chip-supply concentration?",
      choices: [
        "International patent treaties after 1987 legally prohibited American engineers from designing microprocessors inside the United States.",
        "Specializing in contract fabrication without competing with clients let fabless firms outsource at scale, concentrating fabs in Taiwan.",
        "The foundry business model eliminated capital equipment costs and allowed ordinary offices to fabricate advanced chips cheaply.",
      ],
      correct: 1,
      hint: "Read Step 2 and Step 3 together to see how separating chip *design* from contract *manufacturing* changed where factories were built.",
    },
    practice: {
      prompt: "What distinguishes a genuine *historical causal chain* from a simple list of three earlier dates occurring before a current event?",
      choices: [
        "Each documented step shows a concrete mechanism explaining how earlier conditions shaped the next link toward today.",
        "A valid causal chain must span at least three centuries and avoid using economic statistics or technological changes.",
        "A valid causal chain restricts itself strictly to events occurring inside one single municipality without outside links.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sequence and match each historical step in the semiconductor chain to the specific causal role it played.",
      pairs: [
        ["1960s–1970s Apollo/defense procurement in Silicon Valley", "Step 1: Seeded early U.S. integrated-circuit design and tooling ecosystem"],
        ["1987 founding of TSMC pure-play contract foundry in Taiwan", "Step 2: Created scalable manufacturing partner for outside chip designers"],
        ["1990–2020 fabless outsourcing (U.S. share falling ~37% to ~12%)", "Step 3: Maximized cost efficiency while creating geographic concentration"],
        ["2020–2022 auto-chip bottlenecks & strategic tension -> 2022 CHIPS Act", "Step 4: Shock revealed vulnerability and triggered industrial-policy pivot"],
      ],
    },
    check: {
      prompt: "Look at the statistic in Step 3: U.S. share of global chip manufacturing fell from ~37% in 1990 to ~12% by 2020 while U.S. firms kept leading in chip design. Why does that distinction matter when analyzing the 2022 CHIPS Act?",
      choices: [
        "It demonstrates that American technology corporations exited software engineering and microprocessor design completely by 2000.",
        "It shows the 2022 CHIPS Act targets the physical fabrication bottleneck from offshoring rather than a lack of U.S. chip design.",
        "It demonstrates that 2020–2022 auto-plant halts stemmed strictly from domestic retail shortages of desktop computer keyboards.",
      ],
      correct: 1,
    },
    reteach:
      "Test every link in a current-event historical chain with the **'Because-of-This' Bridge**: Start with the current event (2022 CHIPS Act), then walk backward at least three documented steps and verify that each link actually connects to the next: *Step 1* (U.S. defense/space R&D built early chip leadership) -> *Step 2* (Taiwan's 1987 pure-play foundry model enabled outsourced production) -> *Step 3* (30 years of fabless outsourcing cut U.S. manufacturing share from 37% to 12% and concentrated cutting-edge fabs in Taiwan) -> *Step 4* (Pandemic shocks + geopolitical risk exposed that bottleneck and sparked 2022 reshoring subsidies). If you can delete a step without weakening the explanation, replace it with a documented link that truly carries causal weight.",
    transfer: {
      setting: "Current-affairs investigative podcast",
      prompt: "A student podcast traces today's Western U.S. Colorado River water-shortage crisis back through history. Which three-step sequence forms a genuinely documented causal chain?",
      choices: [
        "1922 Compact over-allocated wet-era flows -> mid-century dams/Sunbelt growth built demand -> 21st-century aridification drained reservoirs.",
        "1920 Women's Suffrage ratification -> 1969 Apollo lunar landing -> today's historic reservoir lows across the Colorado River Basin.",
        "2023 municipal lawn-removal rebates -> 1936 Hoover Dam completion -> 1922 Colorado River Compact water-rights apportionment.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which historical brief best traces today's semiconductor industrial-policy debates back through at least three documented causal steps?",
      choices: [
        "Auto-chip shortages originated solely in 2021 with zero historical connection to 1980s foundry models or 1990–2020 global offshoring trends.",
        "1960s U.S. R&D seeded chip design -> 1987 TSMC enabled fabless offshoring (U.S. share 37% -> 12%) -> 2020–2022 shocks drove the CHIPS Act.",
        "Because Taiwan invented integrated circuits in 1958 and closed U.S. plants in 1990, Congress passed the 1960s Apollo program to subsidize fabs.",
      ],
      correct: 1,
      rubric: {
        what: "tracing a current event backward through at least three documented, chronologically sound historical causal links",
        notYet: "Lists unrelated earlier events, places links out of chronological order, or treats a current crisis as having no historical precursors.",
        partly: "Identifies three relevant historical milestones in order, but omits why each step causally shaped the next link leading to the present.",
        yes: "Constructs an accurate, documented causal chain of three or more historical steps and explicitly explains how each link shaped the present event.",
      },
    },
  },

  "aivo.social-studies.12.historiography-shift": {
    materials: "three-era Reconstruction historiography comparison packet (Dunning 1907, Du Bois 1935, Foner 1988), primary archive excerpts, and historiography shift tracker",
    stimulus:
      "Historiography Case Study — Changing Interpretations of Reconstruction (1865–1877)\n• Era 1 — The Dunning School (Early 1900s, e.g., William A. Dunning): Dominated white U.S. universities during the Jim Crow era; framed Reconstruction as a tragic era of 'corrupt' Northern carpetbaggers and 'unfit' Black legislators overthrown by heroic Southern 'Redeemers.' Relied heavily on white Southern elite memoirs while ignoring Black sources and minimizing Ku Klux Klan violence.\n• Era 2 — Pioneering Counter-History (1935, W. E. B. Du Bois, 'Black Reconstruction in America'): Drew on Black state-convention records, Freedmen's Bureau archives, and labor history to reinterpret Reconstruction as a bold, unfinished experiment in multiracial democracy that built the South's first public school systems—destroyed not by Black incompetence, but by coordinated white supremacist violence and Northern economic retreat. Mainstream white journals largely ignored Du Bois for decades.\n• Era 3 — Civil Rights-Era & Modern Revisionism (1960s–Present, e.g., John Hope Franklin, Eric Foner's 'Reconstruction', 1988): Inspired by Civil Rights questions and newly cataloged Freedmen's Bureau records, Black newspapers, and Congressional Klan-hearing testimony, historians overturned the Dunning School, centering formerly enslaved people's agency alongside federal policy limits and violent counter-revolution.",
    teach:
      "Historiography—the study of how historians' interpretations of the same event change across generations—reveals that history is not a frozen list of dates, but an evidence-driven argument shaped by newly examined archives and the evolving questions scholars ask. Few cases illustrate this more powerfully than Reconstruction (1865–1877). Writing at the height of Jim Crow disenfranchisement, the early-1900s Dunning School relied almost exclusively on white Southern planter accounts to portray multiracial governance as corrupt failure—reinforcing segregationist politics. In 1935, W. E. B. Du Bois marshaled neglected Black convention and legislative evidence to challenge that consensus decades ahead of his peers; then, during and after the Civil Rights Movement, scholars such as John Hope Franklin and Eric Foner mined Freedmen's Bureau archives and Congressional Ku Klux Klan hearings to establish today's evidence-based consensus centering Black agency, public-institution building, and violent overthrow.",
    guided: {
      prompt: "Compare Era 1 (Dunning School) with Era 2 (Du Bois, 1935) and Era 3 (Foner, 1988) in the historiography packet. What TWO forces worked together to overturn the Dunning School's interpretation of Reconstruction?",
      choices: [
        "Archaeological excavations proved Reconstruction lasted barely six months in 1865 and never included elected state assemblies.",
        "Federal court orders after 1965 barred university historians from citing any nineteenth-century Southern newspaper archives.",
        "Civil Rights-era civic questions paired with neglected archives—Freedmen's Bureau files, Black conventions, and Klan hearings.",
      ],
      correct: 2,
      hint: "Look under Era 2 and Era 3 for both the new *archival sources* consulted and the new *contemporary questions* driving historians.",
    },
    practice: {
      prompt: "Why did W. E. B. Du Bois's 1935 book *Black Reconstruction in America* fail to immediately displace the Dunning School in mainstream white universities despite using rigorous primary evidence?",
      choices: [
        "Du Bois focused his 1935 monograph strictly on medieval European feudalism and omitted U.S. Southern legislative records.",
        "Jim Crow institutional racism and academic gatekeeping sidelined Black scholarship until mid-century civil rights shifts.",
        "Freedmen's Bureau archives and Black state convention minutes were not created or written down until Congress met in 1964.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each historiographical school or shift to the primary evidence base and historical context that shaped it.",
      pairs: [
        ["Early-1900s Dunning School", "Jim Crow era; centered white elite memoirs and minimized Klan terror"],
        ["W. E. B. Du Bois (1935)", "Pioneering counter-interpretation documenting Black civic agency and public schools"],
        ["Post-1960s Revisionist Consensus (Franklin, Foner)", "Civil Rights questions + Freedmen's Bureau, Black press, and Klan-hearing archives"],
        ["Historiography as a scholarly method", "Explaining how new sources and new questions revise historical interpretations"],
      ],
    },
    check: {
      prompt: "Does the dramatic shift from the Dunning School to modern Reconstruction scholarship prove that 'history is just opinion where any claim is equally valid'?",
      choices: [
        "No—verifiable archives discipline revision; Freedmen's Bureau files and Klan hearings directly refuted Dunning's distortions.",
        "Yes—whenever scholarly consensus shifts across eras, primary documents lose all power to distinguish accurate claims from myth.",
        "Yes—early-1900s scholars automatically hold superior objectivity simply by writing closer in calendar years to the event itself.",
      ],
      correct: 0,
    },
    reteach:
      "Explain any historiographical shift with a three-link lens: **Old Interpretation** (what earlier historians argued and which sources/biases shaped them—e.g., Dunning School during Jim Crow) -> **Catalysts for Change** (what *new evidence* entered view, like Freedmen's Bureau and Klan-hearing archives, AND what *new questions* society began asking, like Civil Rights scrutiny of Black agency) -> **Revised Interpretation** (how newer scholarship like Du Bois and Foner corrected omissions while remaining accountable to documented proof). Remember: changing interpretations reflect sharper evidence and broader questions—not arbitrary guesswork.",
    transfer: {
      setting: "University library archive seminar",
      prompt: "Historians studying the 1962 Cuban Missile Crisis initially relied on U.S. memos portraying a mostly controlled crisis; after 1990s declassification of Soviet archives revealed local Soviet commanders in Cuba held tactical nuclear weapons and a submarine officer nearly authorized a nuclear torpedo, interpretations shifted sharply toward emphasizing near-catastrophic miscalculation. What primarily drove this historiographical shift?",
      choices: [
        "Cold War scholars stopped consulting American ExComm audio recordings and presidential memos entirely after 1990.",
        "Newly declassified Soviet primary records revealed ground-level nuclear facts unknown to earlier historians, revising risk judgments.",
        "Modern historians concluded that every Cold War diplomatic crisis was theatrical posturing without genuine nuclear danger.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which analytical paragraph best explains how historians' interpretation of Reconstruction changed over time and what drove that transformation?",
      choices: [
        "Scholars since 1877 have unanimously agreed Reconstruction was an uncontested triumph, leaving virtually zero historiographical change.",
        "Later historians abandoned the Dunning School purely for stylistic reasons without examining Freedmen's Bureau or Congressional archives.",
        "Dunning's Jim Crow view was challenged by Du Bois (1935) and overturned via Freedmen's Bureau/Klan archives and Civil Rights questions.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how historians' interpretations of an event shifted over time and identifying the new evidence and questions driving change",
        notYet: "Describes only historical events without comparing differing scholarly eras, or claims historiography means any opinion is equally valid.",
        partly: "Contrasts early and later interpretations of Reconstruction accurately, but omits either the new primary archives or the contemporary questions driving the shift.",
        yes: "Clearly contrasts competing historiographical eras (e.g., Dunning, Du Bois, modern revisionists) and links the shift to both newly examined primary sources and changing historical questions.",
      },
    },
  },

  "aivo.social-studies.12.map-policy-brief": {
    materials: "dual-source municipal map brief (pre-1950 lead service-line inventory + pediatric screening & renter-density Census map), and equity-phasing matrix",
    stimulus:
      "Policy Brief Spatial Packet — Accelerating Lead Drinking-Water Pipe Replacement (City of Millbrook)\nPolicy Problem: Millbrook has 18,000 remaining lead water service lines; current funding covers replacing 2,500 lines/year over 7+ years, requiring an evidence-based Phase 1 prioritization policy.\n• Mapped Data Source 1 (Millbrook Water Utility — 2024 Service-Line Material Inventory): Identifies Wards 2 and 5 as holding 64% of confirmed lead pipes (built pre-1950); Ward 7 holds 18% (scattered single-family homes); Wards 1, 3, 4, and 6 hold the remaining 18%.\n• Mapped Data Source 2 (County Public Health & American Community Survey Map): Overlays elevated pediatric blood-lead test rates (>3.5 µg/dL), child population under age 6, and renter-occupied housing share. Ward 2 combines the city's highest pediatric elevated-lead rate (6.8%), dense under-6 population, and 72% renter occupancy (renters cannot unilaterally fund private-side pipe replacement). Ward 5 has 4.9% elevated-lead rate and 61% renters. Ward 7 has 0.9% elevated-lead rate and 86% owner-occupancy.\n• Recommended Policy Choice: Replace BOTH public-side and private-side lead pipes at zero homeowner/tenant charge starting in Wards 2 and 5 (Phase 1), paired with temporary NSF-certified pitcher filters and multilingual landlord-tenant notification.",
    teach:
      "A compelling spatial policy brief integrates at least two independent mapped datasets so decision-makers can see *where physical infrastructure problems intersect with human vulnerability*. Using Millbrook's Water Utility map alone shows where lead pipes sit—Wards 2, 5, and 7—without revealing which blocks house the most infants or low-income renters unable to pay $4,000 for private-side pipe replacement. Pairing that infrastructure layer with the County Public Health and Census renter map makes the policy case unmistakable: Wards 2 and 5 concentrate both 64% of lead pipes AND the highest elevated childhood blood-lead rates (6.8% and 4.9%) alongside high renter shares (72% and 61%). Justifying full public-plus-private replacement starting in Wards 2 and 5—while noting partial-replacement risks and filter bridges—turns raw spatial data into an actionable public-health brief.",
    guided: {
      prompt: "Combine Mapped Data Source 1 (Utility Pipe Inventory) and Mapped Data Source 2 (Public Health & Renter Map). Why does the brief recommend prioritizing Wards 2 and 5 ahead of Ward 7 and funding *both* public-side and private-side replacement?",
      choices: [
        "Wards 2 and 5 hold 64% of lead pipes plus the highest blood-lead rates (6.8%, 4.9%) and renter shares (61%–72%).",
        "Ward 7 contains zero confirmed pre-1950 lead service lines anywhere across its single-family residential blocks.",
        "Federal drinking-water rules forbid municipal utilities from replacing lead lines inside predominantly owner-occupied wards.",
      ],
      correct: 0,
      hint: "Look at how Source 1's pipe concentration reinforces Source 2's elevated pediatric blood-lead rates and renter-occupancy shares in Wards 2 and 5.",
    },
    practice: {
      prompt: "A council member proposes a 'first-come, first-served online application' policy where whichever homeowners pay $3,000 toward their private pipe get priority city replacement first. What inequity do the two mapped sources reveal in that alternative?",
      choices: [
        "A $3,000 homeowner co-pay would automatically steer initial construction crews straight into Ward 2's 72% renter blocks first.",
        "It would steer early work to owner-heavy Ward 7 (0.9% blood-lead) while delaying renter-heavy Wards 2 and 5 (4.9%–6.8%).",
        "Both municipal datasets confirm virtually identical pediatric blood-lead rates and renter occupancy across every ward in Millbrook.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each element of a map-supported policy brief to its function in defending a public decision.",
      pairs: [
        ["Utility Service-Line Inventory Map (Source 1)", "Locates physical infrastructure hazards (64% of lead pipes in Wards 2 & 5)"],
        ["Pediatric Blood-Lead & Renter Census Map (Source 2)", "Quantifies human health impact and barriers to private self-funding"],
        ["Zero-cost full replacement + NSF filter bridge in Phase 1", "Policy design directly answering both health urgency and renter barriers"],
        ["Noting 'unknown-material' service lines requiring field checks", "Data transparency addressing spatial-inventory gaps"],
      ],
    },
    check: {
      prompt: "Why should a high-quality map policy brief explicitly state how the city will handle blocks marked 'service-line material unknown' on Source 1's utility map?",
      choices: [
        "Unknown-material lines can safely be categorized as modern copper without inspection to accelerate city construction schedules.",
        "Municipal utility GIS layers are technically barred from displaying more than two adjacent ward boundaries on one sheet.",
        "Older low-income blocks often have incomplete plumbing records, so unknown lines need targeted field checks instead of skipping.",
      ],
      correct: 2,
    },
    reteach:
      "Every high-school spatial policy brief needs four tight sections: (1) **Decision & Constraint** (e.g., 2,500 lines/year capacity across 18,000 lead pipes); (2) **Evidence from Two Complementary Maps** (Pair a physical/hazard map with a demographic/outcome map—never two copies of the same metric); (3) **Who Is Affected & Tradeoffs** (show clearly why your priority order helps the highest-risk residents first, what interim protection like filters covers Phase 2/3 wards, and why a rival approach like first-come fees misses urgent need); (4) **Data Gaps** (flag missing inspections or outdated census years honestly).",
    transfer: {
      setting: "Global coastal flood-adaptation brief",
      prompt: "An international development agency must prioritize coastal seawall and mangrove-restoration grants across five delta districts. Which pairing of two mapped data sources gives the strongest policy basis?",
      choices: [
        "Two identical satellite elevation grids captured thirty days apart without any resident density, school, or poverty data.",
        "A Storm-Surge Inundation Map paired with a Population Density, Clinic/School, and Poverty Map showing both hazard and need.",
        "A national highway speed-limit map paired with an international commercial aviation route chart across adjacent countries.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which executive summary for Millbrook's policy brief accurately integrates both mapped sources to justify Phase 1 lead-pipe prioritization?",
      choices: [
        "Fund zero-cost full replacements in Wards 2 & 5 (plus filters): Source 1 shows 64% of lead pipes; Source 2 shows top child lead/renter risk.",
        "Prioritize Ward 7 first from Source 1 alone, since 86% owner occupancy guarantees zero infants under age six reside in Wards 2 and 5.",
        "Replace only street-side water mains without private lines, since Utility Source 1 proves partial swaps remove lead exposure immediately.",
      ],
      correct: 0,
      rubric: {
        what: "defending a policy recommendation with two complementary mapped data sources, affected-group analysis, and rationale",
        notYet: "Relies on one map alone, overlooks vulnerable populations documented in the second map, or proposes an action disconnected from the spatial evidence.",
        partly: "Cites figures from both mapped sources accurately, but leaves out why the recommended policy outperforms an alternative or how interim gaps are handled.",
        yes: "Synthesizes two complementary mapped datasets with exact data to identify affected populations, defend a targeted policy design, and acknowledge data/implementation limits.",
      },
    },
  },

  "aivo.social-studies.12.policy-debate-brief": {
    materials: "two-source economic policy debate packet (CBO minimum-wage analysis vs. border-county labor-market studies), empirical comparison sheet, and rebuttal organizer",
    stimulus:
      "Economic Policy Debate Packet — Raising the Federal Minimum Wage ($7.25 -> $15.00/hr Phased Over 5 Years)\n• Source 1 (Congressional Budget Office [CBO] National Simulation): Projects a phased $15 federal floor would raise wages for ~17 million directly affected workers (plus ~10 million spillover earners) and lift an estimated ~900,000 people out of poverty—while estimating a median reduction of ~1.4 million jobs (mostly among younger/less-experienced workers in low-wage regions) and modest consumer price increases in restaurants and retail.\n• Source 2 (Peer-Reviewed Border-County Natural Experiments — e.g., Dube, Lester & Reich; Cengiz et al.): Compare contiguous counties across state lines where one state raised its minimum wage and the neighboring county did not; find substantial earnings gains for low-wage workers alongside very small or statistically near-zero aggregate employment losses—suggesting reduced worker turnover and modest ~2%–4% restaurant menu price pass-through absorb much of the higher payroll cost, though studies caution extreme hikes far above local median wages carry higher job-loss risk.\n• Debate Prompt: Argue one clear policy position using comparable evidence from both sources and directly address a serious rebuttal to your assumptions.",
    teach:
      "Writing a persuasive Grade 12 economic policy brief means arguing a clear recommendation grounded in *comparable empirical evidence* from two credible sources while tackling the sharpest rebuttal head-on rather than dodging it. In the minimum-wage debate, both the nonpartisan CBO model and peer-reviewed border-county studies confirm real earnings gains and poverty reduction for millions of low-wage workers—yet they diverge on employment risk, especially in lower-cost regions where $15 represents a much higher share of local median wages. Whether a writer defends a *regionally indexed* phased increase (balancing CBO's low-cost-region job-loss warning with border-county turnover/wage evidence) or opposes a uniform $15 national floor in favor of an expanded EITC, rigorous economic advocacy checks assumptions explicitly—such as local median-wage ratios, turnover savings, and price pass-through.",
    guided: {
      prompt: "Compare Source 1 (CBO national model) and Source 2 (border-county empirical studies). What key assumption or regional nuance explains why both credible sources highlight real tradeoffs rather than one simple answer?",
      choices: [
        "The CBO simulation predicts zero hourly pay increases for workers while border-county studies find restaurants never adjust menu prices.",
        "Both confirm pay gains, yet job-loss risk depends on local median wages—small in moderate state hikes, higher in low-wage rural areas.",
        "Border-county natural experiments analyzed solely federal aerospace contractors while the CBO modeled strictly teenage babysitters.",
      ],
      correct: 1,
      hint: "Look closely at what both sources agree on (earnings gains) and the caveat noted at the end of Source 2 about hikes far above local median wages.",
    },
    practice: {
      prompt: "Suppose you write a policy brief arguing FOR a phased wage increase indexed to regional living costs (e.g., 55% of local median wage rather than one uniform national number). Which rebuttal-response best answers a critic citing CBO's 1.4-million job-loss projection?",
      choices: [
        "Dismiss the Congressional Budget Office outright by asserting nonpartisan budget analysts never examine empirical labor-market data.",
        "Concede that every statutory minimum-wage increase automatically destroys five million jobs nationwide while menu prices stay frozen.",
        "Accept CBO's concern about low-wage rural counties and show regional indexing captures wage gains while curbing job-loss risk.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each economic concept from the minimum-wage debate packet to its analytical role in a policy brief.",
      pairs: [
        ["~17 million direct raises and ~900,000 lifted from poverty (CBO)", "Documented distributional benefit of raising the wage floor"],
        ["~1.4 million projected median job reduction in low-wage areas (CBO)", "Key labor-demand tradeoff requiring direct rebuttal"],
        ["Reduced employee turnover + modest 2%–4% menu price pass-through", "Adjustment channels documented in border-county empirical studies"],
        ["Indexing minimum wages to regional median pay or pairing with EITC", "Targeted policy design addressing regional cost-of-living assumptions"],
      ],
    },
    check: {
      prompt: "Now test the opposite side of the debate: suppose a student argues AGAINST a uniform $15 federal minimum wage and favors expanding the federal Earned Income Tax Credit (EITC) instead. What is the strongest *rebuttal* their brief must candidly answer?",
      choices: [
        "Critics argue EITC costs public tax dollars and may subsidize low base wages, requiring defense of its budget funding and targeting.",
        "Critics argue expanding the federal EITC violates the Tenth Amendment unless every state legislature passes a $15 minimum wage first.",
        "Critics cite CBO studies proving refundable EITC transfers actually shrink post-tax disposable income for working low-income parents.",
      ],
      correct: 0,
    },
    reteach:
      "Build any high-school economic policy brief in four disciplined moves: (1) **Clear Thesis**—state one specific, testable policy recommendation (e.g., phased regionally indexed wage floor OR expanded EITC instead of a uniform mandate); (2) **Two Credible Sources Compared Fairly**—cite concrete metrics from both a macro/fiscal estimate (like CBO) and empirical field evidence (like border-county studies); (3) **Inspect Assumptions**—ask what changes the outcome (local median wages, consumer price pass-through, fiscal cost); (4) **Direct Rebuttal**—state the strongest challenge to your side in plain terms and answer it with evidence or a design refinement.",
    transfer: {
      setting: "City housing-policy public hearing",
      prompt: "A city debates strict rent-control caps versus zoning reform to allow more apartments. Using the two-source economic brief standard, which argument demonstrates the strongest assumption-aware defense?",
      choices: [
        "Cite one unsigned opinion blog claiming strict rent caps never alter apartment construction while omitting empirical supply studies.",
        "Cite only real-estate developer brochures asserting new luxury apartments cut citywide rents by 60% inside three weeks of opening.",
        "Pair upzoning (evidence that supply slows rent growth over 3–5 years) with vouchers, answering the rebuttal on near-term displacement.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which executive thesis and rebuttal for an economic policy brief best satisfies high-school C3 standards using both credible sources from the packet?",
      choices: [
        "Both the CBO and border-county studies prove raising the minimum wage eliminates unemployment while cutting menu prices by 20%.",
        "Adopt a regionally indexed wage floor: border-county data back wage/turnover gains, while indexing answers CBO's rural job-loss rebuttal.",
        "Keep the federal wage floor permanently at $7.25 because border-county studies proved higher wage floors never raise worker pay.",
      ],
      correct: 1,
      rubric: {
        what: "arguing one side of an economic policy debate with data from two credible sources while answering a serious rebuttal to assumptions",
        notYet: "Cites only one biased opinion without verifiable data or ignores major tradeoffs and counter-evidence.",
        partly: "Uses metrics from two credible sources to defend one side, but leaves out a clear rebuttal answering challenges to the argument's assumptions.",
        yes: "Builds a coherent policy position backed by comparable metrics from two credible sources and directly answers a substantive rebuttal regarding underlying assumptions.",
      },
    },
  },

  "aivo.social-studies.12.post-grad-plan": {
    materials: "post-graduation monthly cash-flow worksheet, debt-avalanche versus snowball payoff table, and milestone feasibility timeline",
    stimulus:
      "First-Year Post-Graduation Financial Plan — Jordan (Entry-Level Technician, Net Take-Home Pay: $3,400/month)\n• Monthly Fixed Essentials: Rent & utilities $1,350 | Groceries $380 | Transit/auto $320 | Phone & internet $110\n• Mandatory Minimum Debt Payments: Credit Card ($2,400 balance @ 22% APR -> $75/mo min) | Federal Student Loan ($12,000 balance @ 5% APR -> $135/mo min) [Total Essentials + Min Debt = $2,370/mo]\n• Modest Discretionary/Personal Budget: $330/month\n• Verified Monthly Cash Surplus for Financial Goals: $3,400 - $2,370 - $330 = $700/month\n• Sequenced Goal Roadmap:\n  — Phase 1 (Months 1–3): Direct $700/mo surplus to FDIC savings -> reaches $2,100 starter emergency fund (prevents putting an unexpected car repair back onto the 22% credit card).\n  — Phase 2 (Months 4–7): Keep paying student-loan minimum ($135/mo) and direct full $700/mo surplus + $75 min ($775/mo total) to eliminate the 22% APR credit card ($2,400 balance cleared in ~4 months, saving hundreds in interest).\n  — Phase 3 (Months 8–12+): Redirect freed $775/mo toward a $3,600 work-tools/relocation savings goal (funded in ~5 months) and gradually expand the emergency fund toward 3 months of essentials (~$7,110).",
    teach:
      "A workable post-graduation financial plan does not rely on wishful thinking—it proves *feasibility* month by month using real after-tax take-home pay. Start by verifying the true monthly surplus after fixed essentials, minimum debt obligations, and a realistic personal allowance ($3,400 - $2,370 - $330 = $700/month for Jordan). Next, sequence priorities deliberately so they reinforce one another: (1) build a starter emergency buffer ($2,100 in 3 months) so one flat tire or medical copay does not force new credit-card borrowing; (2) pay down debt in highest-APR order (the *debt avalanche*—attacking the 22% credit card before the 5% student loan while never missing any minimum payment); and (3) roll freed debt payments directly into a concrete, time-bound savings target ($3,600 in ~5 months) and full 3-month reserve.",
    guided: {
      prompt: "Verify Jordan's monthly cash flow and Phase 1 sequence in the financial plan. Why does Jordan fund a $2,100 starter emergency fund in Months 1–3 *before* throwing the entire $700 surplus at debt?",
      choices: [
        "Federal banking rules forbid recent graduates from paying more than the required minimum on credit cards for ninety days.",
        "Standard FDIC-insured savings accounts consistently pay higher annual interest rates than a 22% APR credit card balance.",
        "Without starter emergency cash, one sudden car or medical bill goes right back onto the 22% card, undoing debt payoff.",
      ],
      correct: 2,
      hint: "Look at the parenthetical explanation inside Phase 1 describing what happens if an unexpected car repair hits with $0 in emergency cash.",
    },
    practice: {
      prompt: "In Phase 2, Jordan has two debts: a $2,400 credit card at 22% APR and a $12,000 federal student loan at 5% APR. Following the *debt-avalanche* payoff order to minimize total interest cost, what should Jordan do?",
      choices: [
        "Pay the $135 student-loan minimum monthly while sending the entire $700 surplus toward the 22% APR credit card first.",
        "Skip federal student-loan minimum payments for four months so every available dollar clears the card without triggering late fees.",
        "Divide the $700 surplus evenly between both debts forever so the 5% student loan shrinks slightly faster than the 22% card.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each phase or rule in Jordan's post-graduation financial plan to the financial risk it solves.",
      pairs: [
        ["Budgeting from $3,400 net take-home pay instead of gross salary", "Prevents overpromising money already withheld for taxes and benefits"],
        ["Phase 1: $2,100 FDIC starter emergency fund (Months 1–3)", "Absorbs surprise bills without triggering new high-APR credit debt"],
        ["Phase 2: Paying 22% APR card before 5% student loan (avalanche)", "Minimizes total interest charges while keeping all accounts current"],
        ["Phase 3: Rolling freed $775/mo into a $3,600 relocation/tools goal", "Converts finished debt payments into measurable wealth-building savings"],
      ],
    },
    check: {
      prompt: "Suppose Jordan's rent rises by $150/month when signing the lease, shrinking the monthly surplus from $700 to $550. How does a workable financial plan adapt cleanly without collapsing?",
      choices: [
        "Stop maintaining a written monthly budget altogether because the original three-month emergency milestone cannot be hit on schedule.",
        "Recalculate timelines (~4 months at $550/mo for $2,100) or modestly trim discretionary spending while keeping minimums current.",
        "Stop paying the $75 credit-card minimum each month so the spreadsheet surplus remains artificially locked at $700 per month.",
      ],
      correct: 1,
    },
    reteach:
      "Test any post-graduation financial plan with the **4-Step Feasibility Ladder**: **Step 1 (Honest Net Cash Flow)**: Take-Home Pay minus Essentials, Minimum Debts, and Realistic Personal Spending = True Monthly Surplus. **Step 2 (Shock Absorber)**: Park 1–3 months of surplus into a starter FDIC emergency fund before aggressive payoff. **Step 3 (Smart Debt Order)**: Stay current on EVERY minimum payment, then attack highest-APR debt first (avalanche saves the most interest; snowball targets smallest balance if motivation is the priority—and here Jordan's 22% card is BOTH highest-APR and smallest!). **Step 4 (Dated Savings Goal)**: Divide your target dollar goal by monthly surplus to prove the exact month it finishes.",
    transfer: {
      setting: "Moving into a first shared apartment",
      prompt: "A graduate earning $2,900 net/month spends $2,150 on essentials and minimums plus $250 personal ($500 surplus). They want a $1,500 emergency fund, to pay off a $1,000 card at 24% APR (min $40), and save $2,000 for a reliable used-car down payment. Which timeline is mathematically feasible?",
      choices: [
        "Months 1–3: $1,500 emergency fund ($500x3); Months 4–5: clear $1,000 24% card ($540/mo); Months 6–9: save $2,000 car fund.",
        "Complete all three milestones simultaneously inside Month 1 ($4,500 combined) directly out of the $500 monthly net surplus.",
        "Leave the 24% APR credit card unpaid in collections until after financing a new vehicle at 15% APR during Month 2.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which summary best demonstrates a workable, mathematically verified post-graduation financial plan for Jordan ($3,400 net pay, $2,370 essentials/minimums, $330 personal, $700 surplus)?",
      choices: [
        "Jordan can spend all $3,400 on rent and dining now and rely on passive market compounding to erase the 22% credit card next year.",
        "Jordan should direct the $700 surplus into the 5% student loan over 18 months while leaving the 22% card unpaid and $0 in reserves.",
        "With $700/mo surplus, Jordan builds $2,100 reserves (Months 1–3), clears the 22% card (~4 mos), then rolls $775/mo into a $3,600 goal.",
      ],
      correct: 2,
      rubric: {
        what: "building a feasible post-graduation financial plan integrating net budget surplus, emergency fund, debt payoff order, and a dated savings goal",
        notYet: "Plans monthly goals exceeding verified net surplus, skips minimum debt payments, or pays low-APR debt ahead of 22% APR debt without rationale.",
        partly: "Includes a balanced monthly budget and emergency fund, but omits debt payoff sequencing or realistic milestone timelines.",
        yes: "Verifies exact net monthly surplus and sequences a starter emergency fund, high-APR debt payoff, and a dated savings goal with transparent feasibility math.",
      },
    },
  },

  "aivo.social-studies.12.sample-1040": {
    materials: "fictional W-2 wage statement, simplified practice Form 1040 worksheet, and single-filer standard-deduction tax table",
    stimulus:
      "Simplified Practice Form 1040 Walkthrough — Fictional Single Filer (Alex Rivera; Never Use Real SSN/Personal Data)\n• Fictional W-2 Inputs: Box 1 (Wages, tips, other comp) = $36,600 | Box 2 (Federal income tax withheld by employer) = $2,800\n• Practice Single-Filer Rules: Standard Deduction = $14,600 | Tax Brackets: 10% on Taxable Income $0–$11,600; 12% on $11,601–$47,150\n• Completed Practice Form 1040 Lines:\n  — Line 1a (Total wages from W-2 Box 1): $36,600\n  — Line 12 (Standard deduction — Single): $14,600\n  — Line 15 (Taxable income = Line 1a - Line 12): $36,600 - $14,600 = $22,000\n  — Line 16 (Calculated federal tax): 10% of $11,600 ($1,160) + 12% of $10,400 ($1,248) = $2,408\n  — Line 25a (Federal income tax already withheld from W-2 Box 2): $2,800\n  — Line 34 (Amount Overpaid / Refund = Line 25a - Line 16): $2,800 - $2,408 = $392 REFUND",
    teach:
      "Filing a basic federal Form 1040 for a single worker with one W-2 and the standard deduction is a straightforward reconciliation between two numbers: *total federal income tax you actually owe for the year* (Line 16) versus *federal income tax already withheld from your paychecks* (Line 25a, copied from W-2 Box 2). Starting with Alex Rivera's fictional W-2, copy Box 1 wages ($36,600) to Line 1a, subtract the single standard deduction ($14,600 on Line 12) to reach $22,000 taxable income (Line 15), and compute progressive bracket tax ($2,408 on Line 16). Comparing Line 25a ($2,800 already withheld) against Line 16 ($2,408 owed) shows Alex overpaid by $392—producing a $392 refund (Line 34), which is a return of Alex's own over-withheld wages rather than a government bonus.",
    guided: {
      prompt: "Trace Lines 16, 25a, and 34 on Alex Rivera's practice Form 1040. Why does Alex receive a $392 refund instead of owing money on April 15?",
      choices: [
        "Single filers earning below $40,000 automatically receive a $392 federal bonus check regardless of paycheck tax withholding.",
        "Alex accidentally entered W-2 Box 2 ($2,800) onto Line 12 instead of applying the $14,600 single standard deduction.",
        "Paycheck withholding on Line 25a ($2,800) exceeded Alex's calculated Line 16 tax ($2,408) by $392.",
      ],
      correct: 2,
      hint: "Compare Line 25a (tax already withheld from paychecks) with Line 16 (total tax calculated from the bracket table).",
    },
    practice: {
      prompt: "Now complete the same practice Form 1040 for fictional single filer Maya Chen: W-2 Box 1 Wages = $44,600; W-2 Box 2 Federal Tax Withheld = $3,100; Standard Deduction = $14,600 (brackets: 10% up to $11,600; 12% on $11,601–$47,150). What are Maya's Line 15 taxable income, Line 16 tax, and final refund or balance due?",
      choices: [
        "Line 15 = $30,000; Line 16 = $3,368 ($1,160 + $2,208); since $3,100 withheld < $3,368 tax, Maya owes $268.",
        "Line 15 = $30,000; Line 16 = $3,600 (multiplying all $30,000 by 12%); Maya owes a $500 balance due on April 15.",
        "Line 15 = $44,600 (skipping Line 12); Line 16 = $3,368; Maya receives a $268 federal income tax refund check.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each simplified Form 1040 line to the exact W-2 source or calculation that populates it.",
      pairs: [
        ["Line 1a (Wages, salaries, tips)", "Copied directly from W-2 Box 1"],
        ["Line 15 (Taxable income)", "Line 1a gross wages minus Line 12 standard deduction"],
        ["Line 25a (Federal income tax withheld)", "Copied directly from W-2 Box 2"],
        ["Line 34 (Refund) vs. Line 37 (Amount You Owe)", "Difference between Line 25a already withheld and Line 16 tax owed"],
      ],
    },
    check: {
      prompt: "A coworker celebrates getting a $2,400 federal tax refund and says, 'I paid way less tax this year than my friend who only got a $100 refund—even though we earned the exact same $42,000 salary and both took the standard deduction.' What misconception is the coworker holding?",
      choices: [
        "The coworker is right; getting a $2,400 tax refund proves a filer paid a lower effective income tax rate on the same wages.",
        "Both owed the exact same Line 16 tax; the larger refund only means $2,300 extra was over-withheld from paychecks all year.",
        "The friend must have omitted W-2 Box 1 wages on Line 1a and received a reduced refund as an IRS filing penalty.",
      ],
      correct: 1,
    },
    reteach:
      "Follow a clean five-box pipeline on a basic Form 1040 (always using fictional names and zero real SSNs in practice!): **Box 1 -> Line 1a** (Gross Wages) -> subtract **Line 12** ($14,600 Standard Deduction) = **Line 15** (Taxable Income) -> slice through brackets = **Line 16** (Actual Tax Owed). Then bring in **W-2 Box 2 -> Line 25a** (Tax Already Paid via Paychecks). Compare Line 25a vs. Line 16: if **Withheld > Tax**, you overpaid and get a **Refund (Line 34)**; if **Withheld < Tax**, you underpaid and pay the **Balance Due (Line 37)** by the filing deadline.",
    transfer: {
      setting: "First-year job W-4 withholding check",
      prompt: "After filing a first-year practice return showing a $900 balance due because too little federal tax was withheld from each paycheck, what proactive adjustment can a worker make with their employer for the upcoming year?",
      choices: [
        "Stop filing an annual Form 1040 return altogether whenever W-2 Box 2 withholding comes out lower than Line 16 tax.",
        "Enter two single standard deductions on Line 12 next April to wipe out the $900 federal balance due automatically.",
        "File an updated Form W-4 with payroll so slightly more tax is withheld per paycheck, aligning Line 25a with Line 16.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A fictional single filer's W-2 shows Box 1 Wages = $32,600 and Box 2 Withheld = $2,150. Using the $14,600 standard deduction and brackets (10% up to $11,600; 12% above $11,600), which completed Form 1040 reconciliation is exact?",
      choices: [
        "Taxable income is $18,000; tax is $1,928 ($1,160 + $768); since $2,150 withheld > $1,928 tax, the refund is $222.",
        "Taxable income is $18,000; tax is $2,160 (flat 12% of $18,000); since $2,150 was withheld, the return shows $10 owed.",
        "Taxable income is $32,600; tax is $1,928; the form shows $1,928 balance due regardless of W-2 Box 2 payroll withholding.",
      ],
      correct: 0,
      rubric: {
        what: "completing a simplified practice Form 1040 from a fictional W-2 with standard deduction, brackets, and refund-or-owed reconciliation",
        notYet: "Confuses W-2 Box 1 wages with Box 2 withholding, skips the standard deduction, or reverses refund versus amount owed.",
        partly: "Computes taxable income and bracket tax accurately, but omits comparing Line 16 tax against W-2 Box 2 withholding.",
        yes: "Transfers fictional W-2 wages and withholding accurately, computes Line 15 taxable income and Line 16 marginal tax, and reconciles the exact refund or balance due.",
      },
    },
  },

  "aivo.social-studies.12.voter-registration-run": {
    materials: "state election-guide checklist, fictionalized voter-registration rehearsal form (no real PII), and nonpartisan practice ballot",
    stimulus:
      "State Voter Registration & Ballot Rehearsal Guide (Illustrative State Rules — Practice with Fictional Data Only; Never Enter Real SSN, License Number, or Home Address)\n• Eligibility Requirements: U.S. citizen; resident of the state/county for required period; age 18 on or before Election Day (many states allow 16- or 17-year-olds to pre-register).\n• Key Procedural Deadlines & Rules (Verify via Official .gov Election Portal):\n  1. Registration Deadline: Online/postmarked 15 days before Election Day (note: some states offer Same-Day Registration at polling sites with proof of residence; others close registration 21–30 days prior).\n  2. Primary Party Rule: In *closed-primary* states, voters must select a party affiliation on registration to vote in that party's primary ballot; in *open-primary* states, voters choose a primary ballot at the polls; nonpartisan general elections are open to all registered voters.\n  3. Ballot Mechanics: A single ballot typically contains partisan federal/state races, nonpartisan judicial and local school-board contests, and ballot measures/propositions (where 'YES' approves a proposed change and 'NO' keeps existing law—read exact fiscal/legal wording carefully).\n  4. Mail-In / Absentee Safeguards: Sign the outer return envelope cleanly matching registration signature, seal inside any required secrecy sleeve, and meet the state's postmark OR receipt deadline.",
    teach:
      "Rehearsing voter registration and reading a practice ballot before turning 18 turns civic participation from an intimidating maze into a confident routine—while protecting your privacy by using *strictly fictional practice details* rather than real personal identification numbers. Because U.S. elections are administered at the state and county levels, verifying your own state's official `.gov` election office is essential: check whether your state allows 16-/17-year-old pre-registration, note the exact registration cutoff or same-day option, learn whether primaries are open or closed, and inspect a nonpartisan sample ballot ahead of time. Practicing how to read down-ballot local offices (school board, city council, judges), decode 'Yes' vs. 'No' legal impacts on ballot initiatives, and follow mail-in envelope signature and deadline rules prevents unintentional ballot errors or disqualification.",
    guided: {
      prompt: "Check Items 1 through 4 in the State Voter Registration & Ballot Rehearsal Guide. Suppose a newly registered 18-year-old lives in a *closed-primary* state and leaves party affiliation blank ('Unaffiliated') on the registration form. What rule will they encounter during the spring primary election?",
      choices: [
        "They are permanently barred from casting a ballot in the November general election and all nonpartisan school-board contests.",
        "They may vote on nonpartisan items and November general races, but need a party affiliation before cutoff for closed primaries.",
        "Election check-in clerks are legally required to assign every unaffiliated first-time voter randomly to a party ballot.",
      ],
      correct: 1,
      hint: "Review Item 2 ('Primary Party Rule') to distinguish how closed primaries work from general elections and nonpartisan contests.",
    },
    practice: {
      prompt: "While rehearsing a practice mail-in ballot using fictional data, which combination of errors most commonly causes an actual mail-in ballot to be rejected or flagged for curing under state election rules?",
      choices: [
        "Leaving a single nonpartisan city-council contest blank because the voter prefers not to endorse either candidate on the sheet.",
        "Consulting a nonpartisan civic voter guide at home to examine candidates and ballot-measure wording before filling out ovals.",
        "Missing or mismatched outer-envelope signatures, omitting a required secrecy sleeve, or missing state postmark/receipt cutoffs.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each election-administration rule or safeguard to what a first-time voter must check on their state's official `.gov` guide.",
      pairs: [
        ["Privacy hygiene on classroom rehearsal forms", "Use fictional placeholder data; never enter real SSN, license, or home address"],
        ["Closed vs. open primary rules", "Determines whether party registration is required for primary-election ballots"],
        ["Ballot measure / proposition summary", "Clarifies whether a 'YES' vote changes statute/constitution or keeps current law"],
        ["Undervoting (leaving a contest blank) vs. overvoting (marking too many)", "Leaving one race blank is valid; marking extra choices voids that specific race"],
      ],
    },
    check: {
      prompt: "On a practice ballot for a city-council race instructing 'Vote for no more than ONE,' a student checks two candidates—and on a separate judge race, the student leaves the bubbles blank because they feel uninformed. How do standard ballot scanners handle those two contests?",
      choices: [
        "The overvoted council race is voided, while the blank judge race records no vote there without spoiling the rest of the ballot.",
        "Both marking errors immediately invalidate the entire ballot sheet, canceling the voter's federal and proposition choices too.",
        "Optical scanners automatically award the city-council vote to whichever candidate's name sits higher on the printed column.",
      ],
      correct: 0,
    },
    reteach:
      "Prepare for your first real election with a safe, privacy-first **5-Point Election Readiness Checklist** (rehearsing with fictional inputs in class): (1) **Verify Official Source**—use your Secretary of State or County Elections `.gov` site, not social-media rumors; (2) **Check Deadlines & ID/Residency Rules**—note pre-registration age, cutoff date (or same-day rule), and acceptable poll ID; (3) **Know Your Primary Type**—open vs. closed party registration rules; (4) **Preview Your Full Ballot**—research local offices and read exact 'Yes/No' effects on ballot measures before voting; (5) **Avoid Technical Disqualification**—never overvote a contest, and for mail ballots follow signature, secrecy-sleeve, and deadline rules carefully.",
    transfer: {
      setting: "Campus nonpartisan voter-info table",
      prompt: "A college freshman who moved to a new county asks two questions at a nonpartisan campus table: 'Do I have to re-register with my new address, and can I bring my handwritten notes about local ballot propositions into the voting booth?' Which answer accurately reflects standard U.S. election procedures?",
      choices: [
        "No address update is ever needed after moving counties, and private handwritten candidate notes are banned inside voting booths.",
        "All fifty states automatically permit Election Day registration everywhere without requiring state deadline checks or residency proof.",
        "Moving counties requires updating registration by your state's deadline, and private handwritten notes or a sample ballot are permitted.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which checklist best demonstrates completing a safe, rule-compliant voter-registration and practice-ballot rehearsal?",
      choices: [
        "Entering your real driver's license number and street address on a public worksheet, skipping cutoffs, and marking two picks per seat.",
        "Registering via an unverified social-media poll link after Election Day and assuming all fifty states share one national registration cutoff.",
        "Using fictional data (no real PII) to check `.gov` deadlines/primary rules, read 'Yes/No' measures, avoid overvotes, and verify mail rules.",
      ],
      correct: 2,
      rubric: {
        what: "rehearsing state voter-registration rules and sample-ballot procedures accurately while protecting personal information",
        notYet: "Shares real personal identification details on a practice form, assumes identical deadlines nationwide, or confuses overvoting/mail-ballot rules.",
        partly: "Checks eligibility and registration deadlines accurately with fictional data, but omits primary rules, ballot-measure reading, or mail-in/overvote rules.",
        yes: "Uses fictional data to protect privacy while accurately applying official state deadlines, primary rules, down-ballot and proposition mechanics, and error-prevention checks.",
      },
    },
  },
};
