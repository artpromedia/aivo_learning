/**
 * Wave 4 lesson sources — Social Studies Grade 9–12 Part A (`social-studies-g9a`, Chrono).
 *
 * Covers 44 Grade 9–12 Social Studies skills spanning world history, comparative civics,
 * microeconomics and macroeconomics, geopolitics, personal finance, and C3 Dimensions 1 & 2
 * (inquiry design, constitutional/civic institutions, and economic systems). Compiles with
 * `social-studies-g9b` into `social-studies-g9-lessons-fall-2026`.
 */

export const lessons = {
  // =========================================================================
  // PART 1: AIVO HIGH-SCHOOL WORLD HISTORY, CIVICS, ECONOMICS, GEOGRAPHY & FINANCE (14 skills)
  // =========================================================================

  "aivo.social-studies.9.border-change-maps": {
    materials: "side-by-side 1914 and 1920 political maps of Central and Eastern Europe, treaty-clause index cards, and a territorial-shift evidence matrix",
    stimulus:
      "Comparative Cartographic Summary — Europe Before (1914) and After (1920) World War I\n• German Empire (1914) -> Weimar Republic (1920): Under the 1919 Treaty of Versailles, Germany ceded West Prussia and Posen to a reconstituted Poland, creating the 'Polish Corridor' to the Baltic Sea and separating East Prussia from the rest of Germany; Danzig became a League-administered Free City.\n• Austro-Hungarian Empire (1914) -> Successor States (1920): The Dual Monarchy dissolved into Austria, Hungary, Czechoslovakia, and territories folded into Yugoslavia, Poland, Romania, and Italy. Under the 1920 Treaty of Trianon, Hungary lost roughly 72% of its prewar territory and its Adriatic sea access.\n• Demographic & Economic Outcome: Newly drawn borders left over 3 million ethnic Germans inside Czechoslovakia's Sudetenland and roughly 3 million ethnic Hungarians outside Hungary's post-1920 frontiers, fueling interwar border revisionism and disrupting prewar imperial rail and customs networks.",
    teach:
      "Reading historical maps across a major conflict requires aligning stable physical anchors—coastlines, rivers, and mountain ranges—so you can pinpoint exactly which sovereign jurisdictions expanded, fractured, or disappeared. Between 1914 and 1920, peace treaties redrew Central and Eastern Europe from four multiethnic land empires into a mosaic of smaller nation-states. A rigorous map analysis moves past simply naming new labels: you trace a specific territorial transfer, such as the cession of West Prussia to create Poland's Baltic corridor or the partition of Austria-Hungary, and link that cartographic shift to a documented political or economic consequence. Because populations across Central Europe were deeply intermingled, post-1919 borders created substantial minority communities inside new states while cutting former industrial hubs off from imperial supply chains.",
    guided: {
      prompt: "Align the 1914 and 1920 map summaries in the stimulus. Which specific jurisdictional change directly resulted from the Treaty of Versailles's territorial clauses along the Baltic coast?",
      choices: [
        "West Prussia was transferred to Poland, giving Poland Baltic access while physically separating East Prussia from mainland Weimar Germany.",
        "Austria absorbed Bohemia and Moravia from the Russian Empire while surrendering the Rhineland directly to neutral Switzerland.",
        "Hungary gained direct Adriatic port sovereignty at Trieste while annexing the German-speaking Sudetenland from the Ottoman Empire.",
      ],
      correct: 0,
      hint: "Look at the first bullet of the stimulus to trace which territory shifted from Germany to Poland and how that affected East Prussia.",
    },
    practice: {
      prompt: "A historian compares prewar 1914 rail maps of the Habsburg lands with 1922 customs maps of Central Europe. Which documented post-WWI outcome best explains why Austrian and Hungarian factories faced severe trade bottlenecks after 1920?",
      choices: [
        "The League of Nations permanently banned overland rail freight across Central Europe until reparations were paid in full.",
        "Dissolving Austria-Hungary turned a unified imperial market into separate nation-states with competing tariffs and severed rail networks.",
        "Germany annexed all Danube river ports in 1920 and redirected every regional shipment exclusively toward North Sea harbors.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each 1914–1920 European border change to its documented political or demographic consequence.",
      pairs: [
        ["Transfer of West Prussia to Poland and Free City status for Danzig", "Separated East Prussia from Weimar Germany and fueled German revisionist grievances"],
        ["Dissolution of Austria-Hungary under the 1920 Treaty of Trianon", "Left Hungary landlocked with roughly 72% less territory and large diaspora communities abroad"],
        ["Incorporation of the German-speaking Sudetenland into Czechoslovakia", "Created a strategic border region with over three million ethnic German citizens inside a new Slavic-led state"],
        ["Collapse of Russian imperial rule along the eastern Baltic coast", "Enabled independent Baltic republics—Estonia, Latvia, and Lithuania—to establish separate national governments"],
      ],
    },
    check: {
      prompt: "Why did applying the principle of national self-determination on 1919–1920 European maps still leave widespread ethnic tension across Central Europe?",
      choices: [
        "Allied cartographers deliberately drew borders along longitude lines without consulting any language censuses or river boundaries.",
        "Every newly independent European state voted to join a single federated customs union that abolished local language schools.",
        "Intermingled populations meant new borders still placed millions of ethnic minorities inside states led by different national majorities.",
      ],
      correct: 2,
    },
    reteach:
      "Use a three-step map-comparison routine whenever you examine two historical periods. First, anchor your eyes on unchanging geography—like the Baltic Sea, the Danube River, or the Alps—so shifting colors do not disorient you. Second, name the exact jurisdiction swap: what belonged to Empire A in 1914 now belongs to State B in 1920. Third, ask 'so what changed on the ground?' and attach one verifiable outcome, such as lost port access, new tariff borders across old trade routes, or newly created minority populations.",
    transfer: {
      setting: "Archival exhibit curation meeting",
      prompt: "A civic archive prepares a wall comparison of 1914 and 1923 maps of the Eastern Mediterranean showing the former Ottoman Levant divided into British and French League mandates. Which caption applies the same historical-map reasoning used for post-WWI Europe?",
      choices: [
        "Partitioning Ottoman provinces into mandate borders replaced imperial administration with European-drawn jurisdictions that split established regional trade and kinship corridors.",
        "Overlaying 1923 mandate boundaries proves that Mediterranean coastal cities shifted eastward due to wartime tectonic movement along the Jordan Valley.",
        "Replacing Ottoman provincial maps with mandate maps ended all cross-border political disputes because every linguistic group received a homogeneous sovereign republic.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An assessment brief asks you to explain one post-World War I European border change and connect it to a documented interwar consequence. Which response meets both historical criteria accurately?",
      choices: [
        "World War I redrew Western Europe so France annexed Bavaria, which immediately eliminated industrial competition along the Rhine for the next thirty years.",
        "The post-1919 breakup of Austria-Hungary and the Treaty of Trianon stripped Hungary of roughly 72% of its prewar territory, stranding millions of ethnic Hungarians in neighboring states and fueling irredentist politics.",
        "The Treaty of Versailles merged Poland and Czechoslovakia into one Baltic kingdom, eliminating all customs barriers between Berlin and Vienna during the 1920s.",
      ],
      correct: 1,
      rubric: {
        what: "aligning pre- and post-World War I maps to explain a border change and its documented consequence",
        notYet: "Names World War I in general terms without specifying a verifiable pre-to-post border shift or links the shift to an unsupported outcome.",
        partly: "Identifies a real 1914-to-1920 territorial change accurately, but omits or only vaguely states a documented political, economic, or demographic consequence.",
        yes: "Pinpoints a specific pre-to-postwar jurisdictional change using map evidence and connects it clearly to a documented interwar political, economic, or demographic outcome.",
      },
    },
  },

  "aivo.social-studies.9.car-vs-transit": {
    materials: "monthly commuter expense worksheet, regional transit fare chart, auto insurance quote sheet, and calculator",
    stimulus:
      "Monthly Commuter Cost Breakdown — 600 Miles/Month (22 Workdays + Local Errands)\n• Option A (Used Compact Car): Loan payment $265 + liability/collision insurance $185 + gasoline (600 mi / 30 mpg x $3.60/gal = $72) + maintenance & tire reserve $65 + garage parking & registration $58 = $645/month ($7,740/year).\n• Option B (Regional Bus/Rail + Backup Rideshare): Unlimited monthly transit pass $96 + four late-shift rideshares at $18 each ($72) + rain gear & bike upkeep reserve $12 = $180/month ($2,160/year).\n• Trade-Off Note: Driving takes 24 minutes door-to-door; bus/rail takes 41 minutes door-to-door and stops running at 11:30 PM.",
    teach:
      "Comparing transportation options accurately means totaling the full ownership cost rather than looking only at the sticker price or gas tank. Many first-time car buyers compare a $72 monthly gas bill against a $96 monthly transit pass and mistakenly conclude driving is cheaper. In reality, owning a vehicle bundles fixed obligations—loan payments, mandatory insurance, registration, and parking—with variable wear items like oil changes, brakes, and tire replacement. Putting both options on the same monthly and annual footing lets you calculate the exact dollar gap—here $645 versus $180, a $465 monthly difference—and weigh those savings honestly against schedule flexibility and commute time.",
    guided: {
      prompt: "Using the stimulus table for a 600-mile commuter, how much more per month does full car ownership cost compared with the transit-plus-rideshare plan?",
      choices: [
        "$265 more per month, reflecting only the monthly auto-loan installment",
        "$465 more per month, comparing $645 in total vehicle costs against $180 for transit and backup rideshares",
        "$169 more per month, subtracting the $96 bus pass from the $265 car loan alone",
      ],
      correct: 1,
      hint: "Add all five vehicle expense lines ($265 + $185 + $72 + $65 + $58) before subtracting the combined $180 transit option.",
    },
    practice: {
      prompt: "A nursing apprentice compares two ways to reach a hospital 15 miles away. Driving requires a $230 loan payment, $175 insurance, $85 fuel, $60 maintenance reserve, and $50 garage permit. Taking commuter rail costs a $115 monthly pass plus $45 for occasional rideshares. What is the full monthly savings of choosing rail?",
      choices: [
        "$280 per month, because insurance and maintenance are excluded from commuter comparisons",
        "$115 per month, matching the difference between the $230 car note and the $115 rail pass",
        "$440 per month, subtracting $160 in rail and rideshare costs from $600 in full car ownership costs",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each commuter expense by whether it is a fixed vehicle ownership cost, a variable driving cost, or a multimodal transit expense.",
      pairs: [
        ["Monthly auto liability and collision insurance premium ($185)", "Fixed vehicle ownership cost"],
        ["Gasoline and brake-pad wear scaling with miles driven", "Variable driving cost"],
        ["Annual vehicle registration and leased apartment parking stall", "Fixed vehicle ownership cost"],
        ["Regional monthly rail pass paired with occasional late-shift rideshares", "Multimodal transit expense"],
      ],
    },
    check: {
      prompt: "Why does omitting a monthly maintenance and tire reserve distort a realistic comparison between owning a used car and riding public transit?",
      choices: [
        "Irregular repairs like tires, batteries, and brake jobs are predictable ownership costs that understate true driving expenses if left at zero.",
        "Auto mechanics charge transit riders the same annual diagnostic fee even when they do not own or register a personal vehicle.",
        "Maintenance reserves are legally refunded by state motor-vehicle agencies whenever a used car stays below 12,000 miles per year.",
      ],
      correct: 0,
    },
    reteach:
      "Treat a car budget like an iceberg: fuel is only the small piece sticking above the waterline. Before comparing driving against transit, list five buckets for the car—payment, insurance, fuel, parking/registration, and a monthly maintenance reserve—then list every transit bucket—pass plus any backup rideshares or bike upkeep. Subtract the two complete monthly totals, multiply by twelve to see the annual cash impact, and finally decide whether saved travel minutes or late-night reliability justify the dollar difference.",
    transfer: {
      setting: "Community college financial advising",
      prompt: "A student inherits a fully paid-off sedan with a $0 loan payment and assumes driving to campus is now cheaper than transit. The car still costs $150/month for insurance, $75 for gas, $70 for maintenance, and $45 for campus parking; a student transit pass plus occasional rideshares totals $100/month. What does a full-cost check show?",
      choices: [
        "Driving is cheaper by $25 per month because the $75 fuel outlay falls below the $100 transit total.",
        "Both options cost the exact same amount because eliminating the loan payment cancels out campus parking fees.",
        "Owning the paid-off car still costs $240 more per month ($340 vs. $100) once insurance, maintenance, fuel, and parking are included.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A peer says driving to an internship is cheaper than buying a $96 bus pass because fuel costs only $72 per month. Which complete financial response best corrects that reasoning using the stimulus data?",
      choices: [
        "Fuel is just one piece of driving; once the loan ($265), insurance ($185), maintenance ($65), and parking ($58) are added, driving totals $645/month versus $180/month for transit plus backup rideshares—a $5,580 annual gap to weigh against commute time.",
        "Driving costs less overall only if the commuter cancels collision insurance during summer months and avoids using garage parking near work.",
        "Comparing fuel directly against the bus pass works accurately as long as the car receives at least 30 miles per gallon on highway commutes.",
      ],
      correct: 0,
      rubric: {
        what: "calculating and comparing full car ownership costs against transit costs for a realistic scenario",
        notYet: "Compares only fuel or car payment against a transit fare while omitting insurance, maintenance, and parking/registration.",
        partly: "Includes some non-fuel vehicle expenses like insurance or parking, but leaves out maintenance reserves or miscalculates the monthly/annual gap.",
        yes: "Totals all vehicle ownership categories (payment, insurance, fuel, maintenance, parking), compares them accurately with full transit costs, and weighs the dollar savings against non-cash commute trade-offs.",
      },
    },
  },

  "aivo.social-studies.9.cost-benefit-decision": {
    materials: "five-year municipal ledger table, cost-benefit worksheet, qualitative impact checklist, and calculator",
    stimulus:
      "Municipal Policy Evaluation — Five-Year Smart LED Streetlight Retrofit\n• Quantified Costs: Fixture hardware & installation = $420,000; crew electrical training & hazardous-bulb disposal = $35,000 -> Total Quantified Costs = $455,000.\n• Quantified Benefits: Five-year municipal electricity savings = $520,000; avoided bulb-replacement labor & bucket-truck upkeep = $95,000 -> Total Quantified Benefits = $615,000.\n• Unquantified Factors Noted in Public Hearings: Improved nighttime pedestrian visibility near bus stops (benefit not priced in dollars) versus harsh blue-spectrum glare affecting migrating birds and bedroom windows (cost not priced in dollars).",
    teach:
      "Cost-benefit analysis puts competing personal or public options on a common measuring stick by translating every measurable outlay and gain into dollars over the same time horizon. In the streetlight retrofit above, summing two explicit costs ($420,000 + $35,000 = $455,000) and two explicit benefits ($520,000 + $95,000 = $615,000) yields a net quantified benefit of +$160,000, or roughly $1.35 in measurable return per dollar spent. Crucially, rigorous economists never pretend dollar totals tell the whole story: after computing net monetary value, you explicitly document unquantified social, ecological, or equity effects—like dark-sky light pollution or pedestrian comfort—so decision-makers see what the spreadsheet misses.",
    guided: {
      prompt: "Examine the five-year streetlight ledger in the stimulus. What is the project's net quantified benefit, and why must council members still review the hearing notes?",
      choices: [
        "Net quantified benefit is +$100,000, and hearing notes exist solely to confirm that electricity rates never fluctuate.",
        "Net quantified benefit is -$65,000, and hearing notes show how federal grants eliminate all installation costs.",
        "Net quantified benefit is +$160,000 ($615,000 minus $455,000), while hearing notes identify unpriced impacts like wildlife glare and pedestrian comfort.",
      ],
      correct: 2,
      hint: "Subtract total quantified costs ($455,000) from total quantified benefits ($615,000), then check the third bullet for impacts not expressed in dollars.",
    },
    practice: {
      prompt: "A city evaluates a three-year protected bike corridor costing $190,000 in concrete barriers and $120,000 in winter plowing upkeep. Projected measurable gains include $255,000 in avoided collision claims and $115,000 in added local retail revenue. Which cost-benefit assessment is accurate?",
      choices: [
        "Quantified benefits ($370,000) exceed quantified costs ($310,000) by $60,000, while unpriced trade-offs like lost delivery-curb convenience and cleaner air still require judgment.",
        "Quantified costs ($310,000) outweigh quantified benefits ($255,000) by $55,000 because local retail revenue cannot be counted in a municipal analysis.",
        "The project breaks even at $0 net benefit because plowing upkeep offsets all avoided collision claims over three years.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Categorize each item from a municipal transit-lane proposal as a quantified cost, a quantified benefit, or an unquantified factor.",
      pairs: [
        ["$420,000 upfront LED fixture purchase and installation contract", "Quantified cost"],
        ["$95,000 reduction in bucket-truck labor and replacement bulbs over five years", "Quantified benefit"],
        ["Disruption to nocturnal bird navigation from bright blue-white lamps", "Unquantified factor"],
        ["Stronger sense of personal safety reported by evening shift workers walking home", "Unquantified factor"],
      ],
    },
    check: {
      prompt: "Why must a valid cost-benefit comparison place both options on the same time horizon before calculating net value?",
      choices: [
        "Shorter time horizons legally prohibit cities from including training or disposal fees inside public budgets.",
        "Comparing upfront one-time costs against multi-year recurring savings over mismatched periods skews net returns and misleads voters.",
        "All municipal benefits occur exclusively during the first twelve months, whereas costs only appear after year five.",
      ],
      correct: 1,
    },
    reteach:
      "Build a two-layer decision grid whenever you evaluate a major choice. Layer 1 is the ledger: pick one shared time window (for example, four or five years), list at least two dollar-measurable costs (including hidden ones like training or foregone earnings), list at least two dollar-measurable gains, and calculate Total Benefits minus Total Costs. Layer 2 is the 'What Numbers Miss' box: write down real non-dollar impacts—health, noise, ecological effects, or daily stress—so your final recommendation weighs both hard math and human trade-offs.",
    transfer: {
      setting: "Post-graduation career planning",
      prompt: "A high-school senior considers a one-year welding certificate costing $6,500 in tuition/gear plus $14,500 in reduced part-time wages during school. Over the next four years, certification yields $36,000 in higher wages plus $3,000 in employer tool and health benefits. Which conclusion follows disciplined cost-benefit reasoning?",
      choices: [
        "Because tuition alone is $6,500, the student's true economic cost ignores the $14,500 in reduced wages while enrolled.",
        "Total measurable gains ($39,000) beat full first-year costs ($21,000) by +$18,000, leaving schedule flexibility and workplace safety to weigh qualitatively.",
        "The certificate produces a -$11,500 net loss because employer health benefits should be subtracted from wage earnings.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Your civic policy team must present a complete cost-benefit brief on the stimulus's LED streetlight proposal to the city council. Which statement accurately quantifies costs and gains while naming what the numbers leave out?",
      choices: [
        "Installation costs $420,000 and electricity savings total $520,000, meaning the city earns exactly $100,000 with zero remaining environmental or neighborhood concerns.",
        "Because wildlife glare cannot be priced in dollars, cost-benefit analysis cannot measure the $455,000 cost or the $615,000 energy and labor savings.",
        "Total quantified costs reach $455,000 ($420,000 hardware plus $35,000 training/disposal) against $615,000 in savings ($520,000 electricity plus $95,000 labor), giving a +$160,000 net monetary gain that must be weighed alongside unpriced pedestrian visibility and glare impacts.",
      ],
      correct: 2,
      rubric: {
        what: "quantifying at least two costs and two benefits on a shared timeline while identifying unquantified factors",
        notYet: "Lists only one cost or benefit, omits net calculation, or treats dollar totals as capturing every relevant impact.",
        partly: "Calculates total quantified costs and benefits accurately, but leaves out either a second cost/benefit line or the unquantified factors.",
        yes: "Quantifies at least two costs and two benefits accurately, computes net benefit, and clearly notes important non-monetary factors missed by the numbers.",
      },
    },
  },

  "aivo.social-studies.9.election-influencers": {
    materials: "state ballot-measure dossier, party platform excerpts, PAC ad disclosure filings, and three media coverage comparisons",
    stimulus:
      "Election Issue Case File — State Referendum 14 (Clean-Grid & Utility Rate Cap)\n• Political Parties: Party A places Referendum 14 in its statewide platform to mobilize suburban clean-energy voters and ties its legislative slate to rate relief; Party B frames the cap as an energy-supply threat in candidate stump speeches and GOTV mailers.\n• Interest Groups: A coalition of investor-owned utilities funds $4.2 million in television ads warning of rolling blackouts; a consumer-and-climate advocacy alliance runs grassroots phone banks, scores incumbent legislators, and publishes neighborhood bill projections.\n• News & Digital Media: A regional investigative paper publishes an audited rate-model fact check; partisan cable panels debate ideological slogans; short-form social feeds amplify viral 30-second outage clips driven by engagement algorithms.",
    teach:
      "An election issue rarely speaks for itself—three distinct sets of actors compete to define what voters notice and how they interpret it. Political parties bundle the issue into broader ideological platforms, nominate aligned candidates, and turn out base coalitions at the ballot box. Interest groups and political action committees focus more narrowly, spending on issue ads, publishing legislator scorecards, and mobilizing single-issue constituencies without running candidates under their own party label. Newsrooms and digital media platforms shape the agenda by deciding which details receive headline space, fact-checking claims, or amplifying emotionally charged frames through algorithmic feeds.",
    guided: {
      prompt: "According to the Referendum 14 case file, how does the strategy of interest groups differ from the role played by political parties?",
      choices: [
        "Interest groups run focused ad campaigns, scorecards, and targeted lobbying around the utility issue without nominating candidates under their own ballot line, whereas parties integrate the issue into broader platforms and candidate slates.",
        "Interest groups are prohibited by state law from purchasing media ads during referendums, leaving all campaign messaging exclusively to political parties.",
        "Political parties audit utility rate models neutrally, whereas interest groups enforce campaign-finance reporting rules on cable networks.",
      ],
      correct: 0,
      hint: "Compare the first two bullets of the stimulus: notice which actor nominates a broader candidate slate versus which focuses solely on issue advocacy and scorecards.",
    },
    practice: {
      prompt: "During a state Senate race centered on rural hospital funding, a state nurses' association releases a voting-record scorecard while a regional newspaper runs a three-part series on emergency-room wait times. How does each actor attempt to shape voter decisions?",
      choices: [
        "Both act as formal political parties attempting to place their own nominees directly onto the general-election ballot.",
        "The newspaper sets campaign contribution caps for candidates, while the nurses' association runs the state's official ballot printing.",
        "The nurses' association acts as an interest group mobilizing voters around a policy stake, while the newspaper exercises media agenda-setting by spotlighting hospital data.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each campaign action around a statewide transit-funding measure to the institutional actor performing it.",
      pairs: [
        ["Incorporating transit expansion into a governor's party platform and statewide voter-turnout drive", "Political party"],
        ["Publishing legislator scorecards and buying targeted radio ads on behalf of a highway-contractors trade group", "Interest group"],
        ["Running an investigative comparison of projected bus speeds versus municipal tax revenue", "Journalistic media outlet"],
        ["Ranking emotionally provocative commuter-gridlock clips to maximize viewer watch time", "Algorithmic digital platform"],
      ],
    },
    check: {
      prompt: "Why do civic analysts examine partisan cable panels, local investigative reporting, and social-media feeds separately when tracing how media shape an election issue?",
      choices: [
        "Federal broadcast statutes force local newspapers to endorse one party while banning cable channels from covering ballot initiatives.",
        "Different media formats operate under distinct editorial standards and incentives—ranging from verified fact-checking to partisan framing and engagement-driven amplification.",
        "Only social-media feeds reach registered voters over age 25, whereas local newspapers report exclusively after election day.",
      ],
      correct: 1,
    },
    reteach:
      "Picture an election issue standing under three spotlights. Spotlight 1 is Political Parties: they ask 'how does this issue unite a broad coalition to win offices?' Spotlight 2 is Interest Groups: they ask 'how do we pressure candidates and sway voters on this specific policy stake using money, endorsements, or grassroots action?' Spotlight 3 is Media Ecosystems: they decide what gets covered, how headlines frame the stakes, and which clips go viral. Checking who paid for a message and what goal they pursue reveals how each spotlight bends public attention.",
    transfer: {
      setting: "Student civic voter guide",
      prompt: "While drafting a nonpartisan voter guide on a local property-tax school bond, you receive a glossy flyer from a realtors' PAC, a party county-committee endorsement list, and a local public-radio budget breakdown. How should your guide categorize these three sources for voters?",
      choices: [
        "Treat all three identically as neutral civic statistics because each mentions the proposed school-district tax rate.",
        "Exclude the public-radio breakdown while republishing the realtors' PAC flyer verbatim as the sole unbiased fiscal projection.",
        "Label the realtors' PAC flyer as interest-group advocacy, the endorsement list as party coalition mobilization, and the public-radio breakdown as journalistic reporting.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civic seminar asks you to analyze how political parties, interest groups, and media each try to shape voter views on Referendum 14. Which explanation accurately captures all three distinct mechanisms?",
      choices: [
        "Parties tie Referendum 14 to wider ideological platforms and candidate turnout; interest groups deploy targeted issue ads, scorecards, and grassroots mobilization for specific stakeholders; and media outlets influence attention through investigative fact-checks, partisan framing, and algorithmic amplification.",
        "Parties write impartial technical rate models for voters; interest groups administer polling-place ballots; and media platforms draft the statutory language of the state referendum.",
        "Interest groups nominate competing governors on the ballot; parties operate algorithmic social-media ranking systems; and newspapers fund $4.2 million utility television campaigns.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how political parties, interest groups, and media each shape an election issue",
        notYet: "Blurs parties, interest groups, and media together or describes only one actor's tactics without distinguishing the others.",
        partly: "Correctly describes the tactics of two of the three actors, or names all three without concrete mechanisms for how each influences voters.",
        yes: "Distinguishes clearly how political parties (platforms/candidates/coalitions), interest groups (targeted ads/scorecards/advocacy), and media (agenda-setting/framing/amplification) each shape the same election issue.",
      },
    },
  },

  "aivo.social-studies.9.first-job-budget": {
    materials: "sample first-job pay stub (gross vs. net), monthly zero-based budget worksheet, and calculator",
    stimulus:
      "First-Job Monthly Pay Stub & Baseline Budget — Entry-Level Dental Office Coordinator\n• Gross Monthly Pay: $2,750 | Federal/State Income Tax & FICA Withholding: $550 -> Net Take-Home Pay: $2,200/month.\n• Required Core Categories: 10% Savings Transfer ($220) + Shared 2BR Apartment Rent & Utilities ($840) + Groceries & Household Food ($360) + Regional Transit Pass ($140) + Phone, Health Copays & Personal Essentials ($290).\n• Allocated Core Subtotal: $220 + $840 + $360 + $140 + $290 = $1,850 -> Remaining Flexible / Irregular-Expense Buffer: $350 (Total Assigned = $2,200; Deficit/Surplus = $0).",
    teach:
      "Building a reliable first-job budget starts with net take-home pay—the cash that actually lands in your account after income taxes and payroll FICA deductions—never your headline gross salary. Budgeting from $2,750 gross when only $2,200 arrives guarantees an immediate $550 monthly shortfall. Next, treat your 10% savings goal ($220) as a scheduled bill alongside core necessities like shared rent, groceries, and commuting rather than hoping leftover money remains on day thirty. Finally, verify that every assigned dollar sums cleanly to net pay ($1,850 in fixed and core items plus a $350 flexible/irregular buffer equals $2,200) so the plan actually balances.",
    guided: {
      prompt: "Review the Dental Office Coordinator's pay stub and baseline budget in the stimulus. Why is the 10% savings line set at $220 instead of $275, and how much remains for flexible or irregular expenses?",
      choices: [
        "Savings is calculated on gross pay minus rent, leaving $550 for flexible expenses each month.",
        "Savings is 10% of the $2,200 net take-home pay ($220), and subtracting all $1,850 in core lines leaves a $350 monthly flexible buffer.",
        "Savings is capped at $220 by federal tax withholding rules, leaving exactly $0 for flexible or irregular costs.",
      ],
      correct: 1,
      hint: "Find the net take-home figure after the $550 withholding, compute 10% of that amount, and subtract the $1,850 core subtotal from $2,200.",
    },
    practice: {
      prompt: "An entry-level IT help-desk technician brings home $1,900 net per month. She sets aside 10% for savings ($190) and budgets $740 for shared rent/utilities, $320 for groceries, $110 for a bus pass, and $240 for phone and essentials. How much remains in her balanced budget for flexible spending or an emergency cushion?",
      choices: [
        "$300 per month, because $190 + $740 + $320 + $110 + $240 totals $1,600 out of $1,900 net pay",
        "$490 per month, because the 10% savings transfer does not count as an assigned budget line",
        "$110 per month, because payroll taxes must still be subtracted from her $1,900 net pay",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each pay-stub or household-budget line into its proper role when building a balanced first-job monthly plan.",
      pairs: [
        ["Federal income tax and FICA payroll deductions ($550)", "Subtracted from gross pay before budgeting net income"],
        ["Scheduled 10% automatic transfer to an emergency savings account ($220)", "Pay-yourself-first savings allocation"],
        ["Shared apartment rent, utilities, groceries, and monthly bus pass", "Core recurring living expenses"],
        ["Unspent margin held for dental copays, clothing replacement, or modest recreation ($350)", "Flexible and irregular-expense buffer"],
      ],
    },
    check: {
      prompt: "A recent graduate earns $2,500 gross per month ($2,000 net) and builds a monthly budget totaling $2,350 across rent, food, car costs, and savings. What error caused this plan to break down immediately?",
      choices: [
        "Setting savings at 10% of income violates standard first-job housing ratios.",
        "Listing groceries and commuting in separate rows double-counts variable expenses.",
        "Budgeting against $2,500 gross pay instead of $2,000 net take-home pay created a $350 monthly cash deficit.",
      ],
      correct: 2,
    },
    reteach:
      "Follow a four-step balance check whenever you build a monthly budget. Step 1: Write your net take-home pay at the very top—ignore gross pay once taxes are withheld. Step 2: Multiply net pay by 0.10 to lock in your 10% savings line immediately. Step 3: Add rent share, groceries, transport, and essential bills, then sum every category. Step 4: Subtract that sum from net take-home pay; if the result is negative, adjust housing or discretionary costs until total outflows equal or stay cleanly within net income.",
    transfer: {
      setting: "Young-adult apartment lease review",
      prompt: "A line cook takes home $2,000 net per month and drafts this plan: $200 savings (10%), $900 solo studio rent, $420 food, $340 car costs, and $260 phone/subscriptions (total $2,120). Which revision balances the budget while keeping the 10% savings target intact?",
      choices: [
        "Cut $120 per month—such as sharing a two-bedroom apartment or trimming food and subscription outlays—so total spending drops from $2,120 to $2,000.",
        "Eliminate the $200 savings transfer completely and raise subscription spending by $80 to use every net dollar.",
        "Recalculate the budget using the cook's $2,450 gross wage so the $2,120 plan appears to have a $330 surplus.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An independent-living workshop asks you to verify whether a first-job monthly budget on $2,200 net take-home pay is complete and balanced. Which plan meets every requirement (rent share, food, transport, 10% savings, and zero deficit)?",
      choices: [
        "Rent share $950, food $450, car $520, phone/essentials $350, savings $100 (total $2,370 against $2,200 net pay).",
        "Savings $220 (10%), shared rent/utilities $840, groceries $360, transit $140, essentials $290, and flexible buffer $350 (total $2,200 against $2,200 net pay).",
        "Savings $275 (10% of gross), rent share $1,100, groceries $400, transit $150, essentials $400 (total $2,325 against $2,200 net pay).",
      ],
      correct: 1,
      rubric: {
        what: "building a balanced monthly first-job budget from net take-home pay including core bills and 10% savings",
        notYet: "Bases allocations on gross pay, omits 10% savings or a core living category, or leaves total spending above net take-home income.",
        partly: "Includes core expenses and savings on net pay, but leaves a minor arithmetic imbalance or omits an irregular/flexible buffer.",
        yes: "Budgets accurately from net take-home pay, funds rent share, food, transport, essentials, and a full 10% savings allocation, and verifies that total outlays balance cleanly.",
      },
    },
  },

  "aivo.social-studies.9.imperialism-two-views": {
    materials: "1853 British colonial railway minute excerpt, Dadabhai Naoroji's 'Drain of Wealth' critique, Dhaka weaver petition, and two-perspective analysis chart",
    stimulus:
      "Primary-Source Pairing — British Imperial Restructuring of 19th-Century India\n• Source A (Lord Dalhousie, Governor-General of India, Railway Minute, 1853): 'Great tracts are teeming with produce they cannot dispose of... Every increase of facilities for trade has been attended with an increased demand for articles of European produce in the most distant markets of India,' arguing rail lines would speed cotton exports to Lancashire mills and troop deployment across British provinces.\n• Source B (Dadabhai Naoroji, Poverty and Un-British Rule in India, 1871–1901, & Bengal Artisan Petitions): Documents how British tariff policies kept raw Indian cotton untaxed while levying steep duties on finished Indian textiles, devastating handloom weavers in Dhaka and draining Indian tax revenues to pay British investors' guaranteed 5% railway dividends and home-office salaries in London.",
    teach:
      "Nineteenth-century imperialism transformed regions across Africa and Asia through specific legal, infrastructural, and tariff policies—not just lines on a map. Analyzing imperial change requires pairing the colonizer's official rationale with the lived economic and political testimony of colonized communities. In British India, colonial officials like Lord Dalhousie framed railways and tariff integration as modernizing progress that connected interior farmland to global markets and strengthened military order. Yet Indian economists like Dadabhai Naoroji and displaced Bengali textile weavers documented the flip side: rail routes prioritized port extraction of raw cotton and grain while asymmetric tariffs hollowed out domestic handloom manufacturing and sent guaranteed railway interest payments back to Britain.",
    guided: {
      prompt: "Read both sources in the stimulus carefully. How did Lord Dalhousie's 1853 railway rationale contrast with Dadabhai Naoroji's critique of the same imperial system?",
      choices: [
        "Dalhousie argued against building rail lines to protect Bengal handloom guilds, while Naoroji demanded higher tariffs on raw Indian cotton exports.",
        "Both writers agreed that Indian taxpayers received all railway dividends and that Dhaka's muslin exports expanded throughout the 1860s.",
        "Dalhousie presented railways as commercial modernization serving British trade and troop movement, whereas Naoroji argued imperial tariffs and guaranteed London dividends drained wealth and harmed Indian artisans.",
      ],
      correct: 2,
      hint: "Compare what Dalhousie celebrates in Source A (raw produce moving out, European goods moving in) with what Naoroji and artisan petitions emphasize in Source B.",
    },
    practice: {
      prompt: "In late-nineteenth-century West Africa, colonial authorities introduced cash-only 'hut taxes' requiring rural households to grow export crops like cocoa or palm oil. How would a colonizer's administrative report and a local farming household's account most plausibly interpret that same policy?",
      choices: [
        "The colonial report opposes cash taxes as harmful to coastal ports, whereas rural farmers petition London to double annual hut-tax rates.",
        "The colonial report praises monetized export integration and administrative revenue, whereas local farmers describe lost food-crop acreage and coercion into volatile export prices.",
        "Both accounts agree that cash-only taxation ended European trade influence and restored precolonial communal land rules untouched.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each historical claim about 19th-century imperial rule in Asia or Africa by the perspective it represents.",
      pairs: [
        ["Railways and telegraph lines bring modern commerce, uniform law, and orderly governance to distant provinces", "Colonizer / imperial administrative view"],
        ["Asymmetric customs duties protect Manchester factories while destroying local handloom livelihoods in Bengal", "Colonized / anti-colonial critique"],
        ["Guaranteed 5% returns paid from Indian land taxes transfer public wealth to shareholders in London", "Colonized / anti-colonial critique"],
        ["Exporting raw rubber, cotton, and timber integrates colonial territories productively into metropolitan industry", "Colonizer / imperial administrative view"],
      ],
    },
    check: {
      prompt: "Why does historical analysis require linking both perspectives to a concrete imperial policy—such as tariff schedules, land charters, or forced quotas—rather than relying on broad generalizations?",
      choices: [
        "Grounding each viewpoint in an actual policy reveals how identical institutions—like railways or tax laws—produced measurable benefits for imperial rulers alongside documented losses for local populations.",
        "Focusing on a single tariff schedule proves that every imperial official held identical economic goals across every continent.",
        "Concrete policy documents automatically eliminate bias so historians no longer need testimony from colonized communities.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you compare colonizer and colonized accounts of imperialism, put the specific policy in the center of a T-chart—for example, '1850s British Railway & Textile Tariff Policy in Bengal.' On the left, record the imperial official's stated goal and who benefited (faster raw-cotton transport to Britain, guaranteed investor dividends, troop mobility). On the right, record the colonized community's documented experience (displaced handloom weavers, tax burdens paying London obligations, reduced local industrial autonomy). Seeing both sides react to the same mechanism turns vague opinion into evidence-backed history.",
    transfer: {
      setting: "World history museum label audit",
      prompt: "A museum display on the Congo Free State (1885–1908) quotes King Leopold II's 1885 Berlin pledge to 'suppress slavery and open central Africa to civilization' alongside no other documents. Which addition best achieves balanced, evidence-based historical interpretation?",
      choices: [
        "Add a second speech from Leopold II repeating his commercial goals for Congo River steamships.",
        "Pair Leopold's pledge with testimonies from Congolese villagers and Roger Casement's 1904 investigative report documenting brutal forced rubber quotas.",
        "Remove all mention of rubber exports so visitors focus solely on European diplomatic borders drawn in Berlin.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Write a concise synthesis explaining how British imperial economic policy reshaped nineteenth-century India from both colonizer and colonized perspectives. Which answer meets high-school historical standards?",
      choices: [
        "British administrators kept precolonial tariff policies intact so Bengali handloom exporters retained full access to London markets, while Indian reformers argued rail lines moved grain too slowly across coastal ports.",
        "Indian artisans welcomed British textile tariffs because guaranteed London railway dividends lowered village land taxes across Bengal, whereas colonial governors worried domestic muslin mills grew too rapidly for Manchester.",
        "British officials like Lord Dalhousie framed railways and raw-cotton trade as modernizing commerce and security, whereas Dadabhai Naoroji and Bengali weavers documented how asymmetric tariffs harmed domestic handlooms and drained tax revenue to London.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a concrete imperial policy reshaped an African or Asian region using both colonizer and colonized perspectives",
        notYet: "Presents only one side's view or describes imperialism abstractly without connecting it to a specific region and policy change.",
        partly: "Describes a concrete regional policy change and mentions two viewpoints, but leaves one perspective vague or unsupported by historical specifics.",
        yes: "Connects a documented imperial policy in a specific African or Asian region to concrete outcomes and clearly contrasts colonizer justifications with colonized experiences.",
      },
    },
  },

  "aivo.social-studies.9.industrial-workers-compare": {
    materials: "1832 Sadler Committee textile-worker testimony, 1845 Lowell Female Labor Reform Association editorial, Meiji Japan silk-mill song/contract excerpt, and comparative Venn organizer",
    stimulus:
      "Primary-Source Worker Accounts Across Industrializing Nations\n• Britain (Elizabeth Bentley, age 23, testifying to Parliament's Sadler Committee, 1832): Recalled starting in a Leeds flax mill at age six, working 5 AM to 8 PM during busy seasons, developing permanent spinal and ankle deformities from dusty standing shifts, and facing strap beatings if she slowed.\n• United States (Sarah Bagley, Lowell textile weaver, The Voice of Industry, 1845): Young New England farm daughters lived in company boardinghouses, worked 12-to-13-hour shifts tending faster power looms after wage cuts, and organized petition drives demanding a Ten-Hour Workday law from the Massachusetts legislature.\n• Meiji Japan (Silk-reeling factory contract & worker testimonies, Nagano, 1890s): Rural farm families signed multi-year advance-wage contracts sending teenage daughters to steam-heated dormitories; workers faced 14-hour boiling-water shifts, strict dormitory curfews, and fines for broken threads, yet remitted cash wages that kept family farms solvent.",
    teach:
      "Industrialization transformed human labor across Britain, the United States, and Meiji Japan along strikingly similar lines—yet local social institutions and political openings shaped how workers experienced and resisted those changes. Across all three countries, factory bells replaced seasonal farm rhythms with rigid 12-to-15-hour shifts, mechanical pace-setting, workplace hazards, and fines for falling behind. Comparing primary accounts also exposes vital contrasts: early British textile mills heavily exploited young children from impoverished urban parishes before Parliament enacted the 1833 Factory Act, whereas Lowell mills recruited literate young rural women who published labor newspapers and petitioned state lawmakers, and Meiji Japan's silk mills relied on rural family debt contracts inside locked company dormitories.",
    guided: {
      prompt: "Compare Elizabeth Bentley's 1832 Leeds testimony with Sarah Bagley's 1845 Lowell account in the stimulus. What shared industrial transformation appears in both accounts, alongside one clear difference?",
      choices: [
        "Both endured long, clock-regulated textile shifts under intense machinery demands, but Bentley entered the mill at age six under physical punishment while Bagley was an adult boardinghouse weaver organizing legislative petitions.",
        "Both worked eight-hour government-regulated shifts with paid medical leave, differing only in whether they spun wool or linen.",
        "Bentley organized Massachusetts legislative petitions from a company dormitory, while Bagley testified to the British Parliament about rural debt contracts.",
      ],
      correct: 0,
      hint: "Look for a common workday pressure across both bullets, then compare the workers' ages, living setups, and avenues of protest.",
    },
    practice: {
      prompt: "How did the labor recruitment system documented in 1890s Meiji Japanese silk mills differ from the Lowell, Massachusetts boardinghouse system of the 1840s?",
      choices: [
        "Meiji silk mills hired exclusively foreign European engineers as floor reelers, whereas Lowell hired urban children under age eight.",
        "Meiji silk mills frequently bound rural daughters through advance-wage family contracts and strict dormitory curfews, whereas Lowell workers could leave jobs more freely and organized public petition campaigns.",
        "Lowell mills prohibited young women from reading newspapers or signing petitions, whereas Meiji silk factories granted workers voting seats on company boards.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each firsthand industrial-era detail to whether it reflects a cross-national shared pattern or a country-specific feature.",
      pairs: [
        ["Long 12-to-15-hour clock-regulated shifts paced by steam or water-powered machines", "Shared industrial pattern across countries"],
        ["Parliamentary Sadler Committee investigation exposing child labor starting at age six in Yorkshire mills", "Britain-specific feature"],
        ["Mill operatives publishing The Voice of Industry and petitioning a state legislature for a Ten-Hour Law", "United States (Lowell) feature"],
        ["Rural farm households receiving advance cash loans tied to daughters' multi-year silk-dormitory contracts", "Meiji Japan feature"],
      ],
    },
    check: {
      prompt: "Why do historians cross-check company recruitment brochures (such as Lowell's corporate prospectuses) against workers' testimonies like Sarah Bagley's editorials or parliamentary transcripts?",
      choices: [
        "Company brochures never contain accurate dates or factory locations, making them unusable for economic timelines.",
        "Worker testimonies always exaggerate shift lengths by exactly double, so historians average both numbers mechanically.",
        "Employers emphasized wages and moral supervision to attract labor, whereas workers' accounts reveal speedups, health toll, fines, and collective grievances missing from corporate publicity.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing industrialization across two countries, avoid treating 'industrial workers' as one identical blur. Build a three-row comparison chart: Row 1 (Workday & Hazards) captures what converged—long clock-timed shifts, dust/heat, fast looms, and wage dependence. Row 2 (Who Worked & Recruitment) captures who entered the mill—urban child laborers in 1830s Britain, New England farm daughters in 1840s Lowell, or rural contract daughters in 1890s Japan. Row 3 (Worker Response) notes how political and social conditions shaped resistance—petitions, strikes, labor newspapers, or folk songs.",
    transfer: {
      setting: "Comparative history seminar debate",
      prompt: "A classmate argues that 'industrialization affected all workers identically worldwide because steam engines operated the same way everywhere.' Which primary-source rebuttal best refutes that claim?",
      choices: [
        "While factory machinery imposed long hours and rigid discipline across Britain, the U.S., and Japan, local labor laws, recruitment contracts, and civic rights produced major differences in worker age, mobility, and union organizing.",
        "Steam engines were never used outside England until 1920, so American and Japanese factories relied solely on hand-powered cottage looms.",
        "Industrial workers in Britain and Japan experienced zero shared hardships because British mills never used shift bells or wage fines.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using primary-source evidence from two industrializing countries in the stimulus, which response accurately synthesizes both a major similarity and a documented difference in workers' experiences?",
      choices: [
        "Workers in Leeds and Lowell both earned high salaried incomes under regulated nine-hour schedules and factory safety inspections, differing primarily in whether employers shipped cloth across the Atlantic or sold locally.",
        "Both Leeds flax-mill workers like Elizabeth Bentley and Lowell weavers like Sarah Bagley faced 12-to-15-hour machine-paced shifts, yet British mills heavily exploited young children while Lowell's adult boardinghouse women published labor journals and petitioned for a Ten-Hour Day.",
        "Meiji Japanese silk reelers and Lowell textile weavers both held parliamentary voting rights and ended company dormitories by 1845, differing mainly in whether their mills processed silk cocoons or raw cotton.",
      ],
      correct: 1,
      rubric: {
        what: "comparing industrialization's effects on workers in two countries using firsthand primary accounts",
        notYet: "Describes industrialization in general terms without citing worker accounts from two countries or omits either similarities or differences.",
        partly: "Cites primary-source worker evidence from two nations to show either shared burdens or a contrast, but leaves the other half undeveloped.",
        yes: "Uses specific firsthand accounts from two countries to establish both shared industrial labor shifts and concrete differences shaped by local recruitment, age, or civic avenues.",
      },
    },
  },

  "aivo.social-studies.9.influence-between-elections": {
    materials: "civic-action case cards (ballot petition, EPA public comment docket, Montgomery Bus Boycott), municipal open-meetings notice, and strategy comparison table",
    stimulus:
      "Three Documented Civic Pathways Between Elections\n• Formal Petition: Under state initiative or city charter rules, residents collect verified signatures to compel a ballot vote or council review (e.g., Michigan's 2018 Voters Not Politicians petition drive gathered over 425,000 signatures to place an independent redistricting commission on the ballot).\n• Official Public Comment: Under federal (Administrative Procedure Act) and state open-meetings laws, residents submit written or spoken testimony on draft rules before agencies or councils vote (e.g., thousands of residents and municipal water engineers submitting technical comments to the EPA's 2023–2024 Lead and Copper Rule Improvements docket, which the agency must legally review and answer in the public record).\n• Peaceful Protest & Boycott: Organized collective demonstrations or economic withdrawals raise public urgency and pressure officials or businesses (e.g., the 1955–1956 Montgomery Bus Boycott sustained 381 days of coordinated carpools, pairing economic pressure with federal litigation to end municipal bus segregation).",
    teach:
      "Democratic citizenship does not hibernate between Election Days; residents hold multiple legal channels to shape policy while officials are in office. A formal petition uses signature thresholds to force a legislative agenda item or place an initiative directly before voters. Public comment inserts residents' facts, lived impacts, and technical critiques straight into the binding legal record of an administrative agency or city board before a rule is finalized. Peaceful protest and economic boycotts build visible public momentum and moral or financial leverage when routine hearings ignore an urgent grievance. Matching the right channel—or combining them—depends on which institution holds decision authority and what leverage reaches it.",
    guided: {
      prompt: "Using the stimulus examples, what legally distinguishes submitting a formal public comment to an agency rule docket from organizing a street protest?",
      choices: [
        "Public comment requires collecting at least 425,000 verified voter signatures before a city council may read a resident's letter.",
        "Administrative agencies must log and formally respond to substantive public comments in the legal rulemaking record before finalizing a rule, whereas protest relies primarily on public visibility and civic pressure.",
        "Street protests immediately amend federal regulations within 24 hours, whereas public comments are never shared with government regulators.",
      ],
      correct: 1,
      hint: "Re-read the middle bullet of the stimulus to see what procedural duty the Administrative Procedure Act places on agencies receiving comments.",
    },
    practice: {
      prompt: "A state transportation department proposes widening a highway beside two public high schools and opens a 45-day environmental-review comment window. Which resident action directly leverages that specific legal stage?",
      choices: [
        "Waiting three years until the next gubernatorial primary while declining to contact the transportation agency.",
        "Filing a federal Supreme Court petition immediately without participating in the state's administrative review process.",
        "Submitting documented air-quality concerns and safer-crossing alternatives to the agency's official public-comment docket before the 45-day deadline closes.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each real-world civic action between elections to the mechanism it uses to reach decision-makers or the public.",
      pairs: [
        ["Gathering 425,000 verified signatures in Michigan to put independent redistricting on the statewide ballot", "Formal petition"],
        ["Filing technical lead-pipe data in the EPA's open regulatory docket during a rulemaking window", "Official public comment"],
        ["Coordinating 381 days of carpools during the Montgomery Bus Boycott to challenge segregation", "Peaceful protest and boycott"],
        ["Testifying for three minutes at a city zoning board hearing before members vote on a warehouse variance", "Official public comment"],
      ],
    },
    check: {
      prompt: "Why do civic coalitions frequently combine a petition drive, public-hearing testimony, and a visible public rally rather than relying on only one tactic?",
      choices: [
        "Each channel exerts a different kind of leverage—formal legal record, ballot/agenda access, and broad public pressure—reinforcing one another when decision-makers hesitate.",
        "State constitutions prohibit residents from filing a petition unless they also hold a simultaneous boycott of municipal utilities.",
        "Public officials are legally barred from listening to constituents who use only one form of non-electoral civic participation.",
      ],
      correct: 0,
    },
    reteach:
      "Think of non-electoral civic action as three specialized tools in a toolkit. Tool 1 (Petition) is your agenda-setter: enough verified signatures can force an ignored question onto a council agenda or state ballot. Tool 2 (Public Comment) is your record-builder: testimony at hearings or in federal dockets goes into the official record that agencies must answer and courts later review. Tool 3 (Protest/Boycott) is your spotlight and lever: organized public action shows officials and the wider public that an issue cannot be brushed aside quietly.",
    transfer: {
      setting: "Neighborhood transit safety campaign",
      prompt: "After a city council repeatedly delays funding a dangerous intersection's crosswalk signal, neighbors gather 1,800 resident signatures to force a council agenda vote, present crash data at the council's public hearing, and hold a Saturday sidewalk vigil. How does this campaign use all three non-electoral mechanisms?",
      choices: [
        "It replaces local elections entirely so the neighborhood no longer needs elected council members.",
        "It relies exclusively on informal social pressure because neither signatures nor hearing testimony reach formal city procedures.",
        "It pairs a formal petition (forcing agenda action), official public comment (entering crash data into the council record), and peaceful protest (building visible public urgency).",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civics roundtable asks you to explain three ways residents influence public policy between elections and pair each with a real example. Which response is complete and accurate?",
      choices: [
        "Residents can use petitions (Michigan's 2018 redistricting drive), official public comment (EPA Lead and Copper Rule docket), and peaceful protest/boycott (1955–1956 Montgomery Bus Boycott), each exerting distinct legal or public leverage.",
        "Residents influence policy mainly by voting every four years, serving on criminal trial juries, and paying state sales taxes, because administrative dockets and signature initiatives operate only during presidential election weeks.",
        "Residents use petitions to enact federal treaties directly, submit public comments to appoint appellate judges, and organize boycotts to rewrite municipal tax assessments without council votes or statutory review.",
      ],
      correct: 0,
      rubric: {
        what: "explaining petition, public comment, and protest with a real example and mechanism for each",
        notYet: "Names fewer than three pathways, confuses them with voting on Election Day, or omits real-world examples.",
        partly: "Explains all three non-electoral pathways accurately, but leaves out concrete real examples or does not clarify how each reaches officials or the public.",
        yes: "Clearly explains petition, public comment, and protest/boycott, pairs each with an accurate real example, and distinguishes how each influences decision-makers or public opinion.",
      },
    },
  },

  "aivo.social-studies.9.insurance-basics": {
    materials: "sample auto and renters insurance declarations page, claim-payout worksheet, and calculator",
    stimulus:
      "Policy Declarations & Worked Claim — Young-Driver Auto Collision Policy\n• Monthly Premium: $145/month ($1,740/year) paid regularly to keep coverage active whether or not an accident happens.\n• Per-Claim Deductible: $750 paid out of pocket by the policyholder first on an approved collision claim.\n• Coverage Limit: $25,000 maximum insurer payout per covered incident.\n• Worked Claim Scenario: A winter slide causes $4,350 in covered repair damage. Policyholder pays the $750 deductible; the insurer pays the remaining $3,600 ($4,350 - $750). Annual premiums already paid ($1,740) do not count toward the deductible.",
    teach:
      "Insurance transfers catastrophic financial risk from one household to a shared pool, and three contract terms dictate who pays what when a loss hits. The premium is your recurring membership fee—$145 per month here—paid simply to keep the policy active. The deductible is the initial slice of an approved claim you pay yourself before the insurer contributes a cent; raising your deductible typically lowers your monthly premium, but means you must hold more emergency cash. The coverage limit is the insurer's ceiling: once covered payouts hit that cap, any remaining damage falls back onto the policyholder.",
    guided: {
      prompt: "Check the worked winter-slide claim in the stimulus ($4,350 covered repair; $145 monthly premium; $750 deductible; $25,000 limit). How is the $4,350 body-shop bill split between the driver and the insurer?",
      choices: [
        "The insurer pays all $4,350 because the driver already paid $1,740 in annual premiums.",
        "The driver pays $895 ($750 deductible plus one month's premium) and the insurer pays $3,455.",
        "The driver pays the $750 deductible out of pocket and the insurer pays $3,600, which sits well under the $25,000 limit.",
      ],
      correct: 2,
      hint: "Monthly premiums keep the policy active and are not subtracted from a repair bill; apply the $750 deductible first, then check against the $25,000 cap.",
    },
    practice: {
      prompt: "A tenant carries renters insurance with a $22 monthly premium, a $500 deductible, and a $15,000 personal-property limit. A burst upstairs pipe ruins $3,200 in covered furniture and electronics. What amounts do the renter and insurer each pay on this approved claim?",
      choices: [
        "The renter pays the $500 deductible and the insurer pays $2,700.",
        "The renter pays $264 (twelve monthly premiums) and the insurer pays $2,936.",
        "The insurer pays $3,200 in full and adds $500 to the tenant's next monthly premium.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each insurance contract term to its exact financial role in a policy and claim.",
      pairs: [
        ["$145 billed every month whether or not any accident or loss occurs", "Premium (cost to keep coverage active)"],
        ["$750 initial portion of an approved repair paid by the policyholder first", "Deductible (initial out-of-pocket share)"],
        ["$25,000 ceiling on what the insurer will disburse for a single covered loss", "Coverage limit (maximum insurer payout)"],
        ["$3,600 sent by the carrier to the repair shop on a $4,350 covered loss with a $750 deductible", "Insurer claim payout"],
      ],
    },
    check: {
      prompt: "A renters policy carries a $500 deductible and a $15,000 personal-property coverage limit. An apartment fire causes $18,500 in covered personal-property losses. How much does the insurer pay, and what total loss remains with the policyholder?",
      choices: [
        "The insurer pays $18,000 because the deductible automatically raises the coverage limit during fire claims.",
        "The insurer pays its $15,000 maximum limit, leaving the policyholder responsible for the $500 deductible plus $3,000 exceeding the limit ($3,500 total).",
        "The insurer pays $14,500 because the $500 deductible is always subtracted from the policy's maximum limit rather than from the $18,500 loss.",
      ],
      correct: 1,
    },
    reteach:
      "Picture an insurance claim as a vertical thermometer of repair dollars. Separate the premium completely to the side—that is your recurring subscription fee to stay covered. Now climb the claim thermometer from $0 upward: from $0 up to the deductible ($750), you pay; above the deductible up to the insurer's coverage limit ($25,000), the insurance company pays; if disaster pushes eligible damage past that ceiling, the excess falls back on you. Checking those three zones prevents costly surprises before you ever sign a policy.",
    transfer: {
      setting: "First-apartment insurance quote comparison",
      prompt: "An entry-level worker compares two auto collision quotes with identical $30,000 limits: Plan X charges a $120/month premium with a $1,500 deductible, while Plan Y charges $155/month with a $500 deductible. If the worker holds only $600 in emergency savings, what trade-off matters most?",
      choices: [
        "Plan X eliminates all out-of-pocket repair exposure because its lower monthly premium automatically waives the deductible.",
        "Plan X saves $35/month ($420/year) in premiums, but a single claim would demand $1,500 upfront—$900 more cash than the worker currently has saved.",
        "Plan Y reduces the $30,000 coverage limit by $1,000 because lower deductibles always cap total claim eligibility.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A roommate asks how premium, deductible, and coverage limit work together during an actual claim. Using the stimulus's auto policy ($145/mo premium, $750 deductible, $25,000 limit) and a $4,350 covered repair, which explanation is completely accurate?",
      choices: [
        "The $145 monthly premium is refunded toward the $4,350 bill, the $750 deductible sets the maximum the insurer ever pays, and the $25,000 limit is the driver's annual fee.",
        "The driver pays $145 at the repair shop, the insurer pays $750, and the $25,000 coverage limit covers the remaining $3,455 without any deductible.",
        "The $145 monthly premium keeps the policy active regardless of claims; on a $4,350 covered loss, the driver pays the $750 deductible first, the insurer pays the remaining $3,600, and the $25,000 coverage limit caps the most the insurer will pay on any single covered incident.",
      ],
      correct: 2,
      rubric: {
        what: "matching premium, deductible, and coverage limit to their roles in a worked insurance claim",
        notYet: "Confuses premium with deductible, applies premiums toward a claim payout, or misidentifies the coverage limit.",
        partly: "Defines two of the three terms accurately in the claim example, but miscalculates the insurer payout or blurs the coverage limit's role.",
        yes: "Distinguishes premium (ongoing fee), deductible (policyholder's initial share), and coverage limit (insurer's payout ceiling) accurately and calculates exact shares on a worked claim.",
      },
    },
  },

  "aivo.social-studies.9.market-structure-sort": {
    materials: "industry concentration data cards (seller counts, 4-firm concentration ratios, entry-barrier briefs), and a three-column market-structure matrix",
    stimulus:
      "Industry Concentration Evidence Sheet — Three Real-World Markets\n• Market 1 (Metro Municipal Tap Water): 1 regulated utility serves 100% of households; duplicating underground water mains across city streets would waste billions in fixed infrastructure.\n• Market 2 (U.S. Nationwide Wireless Telecom Carriers): 3 major carriers hold ~97% of retail mobile lines; new national entrants face tens of billions in federal radio-spectrum auctions and cell-tower networks, and firms closely watch rivals' pricing plans.\n• Market 3 (Regional Saturday Farmers' Market Tomatoes): 34 independent local farms sell nearly identical heirloom and Roma tomatoes side by side; startup booth fees are low, buyers compare prices across tables freely, and no single grower can raise prices far above rivals without losing customers.",
    teach:
      "Economists classify markets not by guesswork or product popularity, but by measurable structural evidence: how many sellers compete, what share of sales the largest firms control, how similar products are, and how steep the barriers to entry are for newcomers. In a highly competitive market like regional produce stalls, many small sellers face low startup barriers and act largely as price takers. In an oligopoly like national wireless telecom or commercial airliner manufacturing, three or four giant firms dominate because massive capital or regulatory barriers block easy entry, creating strategic interdependence among rivals. In a monopoly—especially a natural monopoly like underground city water pipes—a single supplier faces no direct substitute, giving it substantial pricing power unless regulated publicly.",
    guided: {
      prompt: "Using the Industry Concentration Evidence Sheet, why do economists classify U.S. nationwide wireless telecom as an oligopoly rather than a competitive market or a monopoly?",
      choices: [
        "Three large carriers control roughly 97% of retail lines behind steep spectrum and tower entry barriers, matching oligopoly's pattern of a few interdependent dominant firms.",
        "Every household receives wireless service from one single city-owned utility with zero rival providers anywhere in the country.",
        "Hundreds of low-cost local phone cooperatives enter and exit national cellular service every weekend with identical spectrum licenses.",
      ],
      correct: 0,
      hint: "Check Market 2's seller count (3 major carriers), combined market share (~97%), and entry barriers (spectrum auctions and tower networks).",
    },
    practice: {
      prompt: "An economic brief describes the global wide-body commercial jet market: two manufacturers (Boeing and Airbus) build nearly 100% of large passenger airliners, and developing a certified new aircraft costs over $15 billion. Which market classification and evidence defense is strongest?",
      choices: [
        "Competitive market, because millions of airline passengers buy tickets from dozens of travel booking websites every day.",
        "Monopoly, because federal aviation agencies prohibit more than one aerospace corporation from operating anywhere in the world.",
        "Oligopoly, because only two dominant manufacturers control the market behind extreme capital and safety-certification barriers to entry.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each real-world industry profile into competitive market, oligopoly, or monopoly using seller concentration and entry-barrier evidence.",
      pairs: [
        ["One municipal water authority operating the sole network of underground residential water mains", "Monopoly"],
        ["Three national mobile carriers holding 97% of subscriptions behind costly spectrum auctions", "Oligopoly"],
        ["Thirty-four local farms selling comparable seasonal tomatoes at a regional farmers' market", "Competitive market"],
        ["Four dominant breakfast-cereal conglomerates controlling over 80% of supermarket shelf sales", "Oligopoly"],
      ],
    },
    check: {
      prompt: "Why do public utilities like residential electric distribution wires or municipal sewer pipes typically form 'natural monopolies'?",
      choices: [
        "Consumers prefer paying higher rates to one utility rather than choosing among competing neighborhood billing portals.",
        "Enormous fixed infrastructure costs mean a single integrated network delivers service at lower average cost per household than duplicating parallel lines across every street.",
        "Natural monopolies have zero entry barriers, allowing new sewer companies to lay competing pipes profitably each spring.",
      ],
      correct: 1,
    },
    reteach:
      "Test any real market with three quick diagnostic questions. Question 1: How many meaningful sellers operate here—dozens/hundreds, just 2 to 5 giants, or literally 1? Question 2: Could a motivated newcomer open next month without billions in infrastructure, patents, or exclusive licenses? Question 3: Can one seller raise prices noticeably without instantly losing most buyers? Many sellers + low barriers = competitive; a few dominant firms + high barriers = oligopoly; one sole provider + blocked entry = monopoly.",
    transfer: {
      setting: "Antitrust policy briefing",
      prompt: "State regulators review a merger proposal combining two of the three regional health-insurance carriers that together already hold 88% of county enrollees, where new entrants need multi-year hospital-network contracts to operate. How does market-structure evidence inform regulators' concern?",
      choices: [
        "Because regional health insurance has zero entry barriers, dozens of startup insurers will automatically replace any merged carrier within weeks.",
        "Combining two of three carriers would turn the county into a perfectly competitive market with price-taking sellers.",
        "The market is already a tight oligopoly with high network-contract barriers, so shrinking from three carriers to two risks near-monopoly pricing power over premiums.",
      ],
      correct: 2,
    },
    show: {
      prompt: "An economics lab asks you to classify all three markets from the stimulus—municipal tap water, national wireless telecom, and farmers' market tomatoes—and defend each with structural evidence. Which classification is fully supported?",
      choices: [
        "Tap water is a natural monopoly (one provider, prohibitive pipe duplication); national wireless telecom is an oligopoly (three carriers with ~97% share and high spectrum/tower barriers); and farmers' market tomatoes are highly competitive (34 small growers, low booth barriers, price-taking behavior).",
        "Tap water is an oligopoly (shared among multiple neighborhoods); wireless telecom is a competitive market (millions of phone users); and farmers' market tomatoes are a monopoly (sold only on Saturdays).",
        "All three industries are monopolies because each requires either municipal permits, federal spectrum licenses, or local agricultural land.",
      ],
      correct: 0,
      rubric: {
        what: "classifying real markets as competitive, monopoly, or oligopoly and defending each with structural evidence",
        notYet: "Assigns market labels by guessing or confuses the number of buyers with the number of sellers.",
        partly: "Correctly classifies two or three markets, but omits seller concentration or entry-barrier evidence to defend the labels.",
        yes: "Accurately classifies markets as competitive, oligopoly, or monopoly and defends every classification with concrete evidence about seller counts, market share, and barriers to entry.",
      },
    },
  },

  "aivo.social-studies.9.presidential-parliamentary": {
    materials: "U.S. vs. United Kingdom institutional flowchart, executive-removal rule cards, and comparative government chart",
    stimulus:
      "Comparative Executive Authority — Presidential vs. Parliamentary Systems\n• United States (Presidential System): Voters elect the President and Congress in separate ballots for fixed terms (President: 4 years). The President serves as both head of state and head of government, does not sit in Congress, and cannot be removed simply for losing a legislative vote—removal mid-term requires House impeachment and a 2/3 Senate conviction for 'high Crimes and Misdemeanors.'\n• United Kingdom & Canada (Parliamentary Systems): Voters elect members of Parliament (House of Commons); the Prime Minister (head of government) is the leader commanding a parliamentary majority and sits inside the legislature alongside Cabinet ministers. A separate monarch serves as ceremonial head of state, and Parliament can remove the Prime Minister at any time through a majority vote of no confidence.",
    teach:
      "Democracies divide or fuse executive and legislative authority in two main constitutional designs. In a presidential system like the United States or Brazil, citizens elect the chief executive separately from the legislature for a fixed term; this separation of powers lets Congress and the President check one another—even when controlled by opposing parties—while making mid-term removal rare and strictly legalistic via impeachment. In a parliamentary system like the United Kingdom, Canada, or Germany, executive authority grows directly out of the elected legislature: the Prime Minister (or Chancellor) governs only so long as they retain a legislative majority and can be toppled swiftly by a vote of no confidence or party caucus revolt.",
    guided: {
      prompt: "Using the comparative stimulus, how does removing a sitting head of government mid-term differ between the United States and the United Kingdom?",
      choices: [
        "U.S. Congress can dismiss the President immediately whenever a major budget bill fails, whereas British Prime Ministers serve guaranteed four-year terms.",
        "A U.S. President serves a fixed four-year term removable mid-term only through impeachment and a 2/3 Senate conviction, whereas a British Prime Minister can be removed by a simple majority vote of no confidence in the House of Commons.",
        "Both countries require a nationwide popular recall referendum before either a President or a Prime Minister may leave office early.",
      ],
      correct: 1,
      hint: "Compare the removal clauses in both bullets: look for fixed-term impeachment versus legislative confidence.",
    },
    practice: {
      prompt: "After a national election in Country M, voters cast a single ballot for their district representative in Parliament; no party wins an outright majority, so two parties negotiate a coalition agreement to appoint a Prime Minister and Cabinet from inside Parliament. Which system does Country M use, and which real nation shares it?",
      choices: [
        "A parliamentary system, matching real-world constitutional democracies such as Germany, Canada, and the United Kingdom.",
        "A presidential system, matching the United States' separate Electoral College ballot and fixed executive term.",
        "A direct-democracy system, where citizens vote individually on every Cabinet minister without an elected legislature.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each constitutional feature into whether it belongs to a presidential system (such as the U.S.) or a parliamentary system (such as the U.K. or Canada).",
      pairs: [
        ["Voters elect the chief executive and legislature on separate ballots for fixed terms", "Presidential system (e.g., United States)"],
        ["Head of government sits inside the legislature and relies on sustaining a parliamentary majority", "Parliamentary system (e.g., United Kingdom / Canada)"],
        ["Legislature can force a government resignation through a majority vote of no confidence", "Parliamentary system (e.g., United Kingdom / Canada)"],
        ["Divided government can occur when one party controls the executive and a rival party controls Congress", "Presidential system (e.g., United States)"],
      ],
    },
    check: {
      prompt: "Why is legislative gridlock between the executive and legislature generally less common—yet cabinet turnover potentially faster—in a parliamentary system than in a presidential system?",
      choices: [
        "Parliamentary constitutions prohibit opposition political parties from introducing amendments or questioning cabinet ministers during floor debates.",
        "Presidential constitutions require federal appellate judges to draft compromise tax bills whenever rival parties split control of Congress and the presidency.",
        "Because a parliamentary executive relies on holding a legislative majority, bills pass more easily while that coalition holds—yet losing confidence can replace the cabinet mid-term.",
      ],
      correct: 2,
    },
    reteach:
      "Remember the contrast with one visual test: 'Two separate ballots or one fused chain?' In a presidential system (like the United States), voters pull two separate levers—one for President, one for Congress—creating two independent branches with fixed terms and tough legal removal (impeachment). In a parliamentary system (like the United Kingdom or Canada), voters elect Parliament, and Parliament's majority produces and sustains the Prime Minister; if that confidence snaps, the government falls or new elections are called.",
    transfer: {
      setting: "International news broadcast analysis",
      prompt: "A news report announces that Germany's Bundestag has passed a constructive vote of no confidence replacing the Chancellor mid-term without a nationwide presidential election. Which comparative civics principle explains why this is constitutional in Germany but impossible in the United States?",
      choices: [
        "Germany's parliamentary constitution ties the Chancellor's authority directly to Bundestag majority confidence, whereas the U.S. presidential system separates executive tenure from legislative majority control.",
        "Germany has no written constitution, whereas the U.S. Constitution requires a new nationwide election every time the Speaker of the House changes.",
        "The U.S. President is appointed by the Senate majority leader, whereas Germany's Chancellor is elected directly by European Union judges.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A comparative-government brief asks you to contrast presidential and parliamentary democracies using one real country for each and one core structural difference. Which answer is accurate and complete?",
      choices: [
        "Both the United States (presidential) and Canada (parliamentary) elect their chief executive separately from the legislature and remove leaders only through Supreme Court trials.",
        "In a presidential system like the United States, voters elect the President separately from Congress for a fixed four-year term removable only by impeachment, whereas in a parliamentary system like the United Kingdom, the Prime Minister is drawn from and stays in office only with the confidence of a parliamentary majority.",
        "In a parliamentary system like the United States, the Prime Minister appoints members of Congress, whereas in a presidential system like the United Kingdom, the President can dissolve Parliament at will.",
      ],
      correct: 1,
      rubric: {
        what: "comparing presidential and parliamentary systems with real-country examples and core authority/removal differences",
        notYet: "Assigns real countries to a mismatched system or confuses how executive authority is formed and removed.",
        partly: "Names one real country for each system accurately, but states only a superficial contrast or blurs impeachment with a no-confidence vote.",
        yes: "Accurately pairs real countries with each system and clearly contrasts executive-legislative election origins and removal mechanisms (fixed term/impeachment vs. parliamentary confidence).",
      },
    },
  },

  "aivo.social-studies.9.price-controls-effects": {
    materials: "supply-and-demand coordinate grid, rental-housing market schedule, wheat-price support table, and straightedge ruler",
    stimulus:
      "Modeled Rental Market Schedule — Riverview One-Bedroom Apartments\n• At $1,700/month: Quantity Demanded (Qd) = 380 units | Quantity Supplied (Qs) = 760 units\n• At $1,400/month (Market Equilibrium): Qd = 600 units | Qs = 600 units\n• At $1,100/month: Qd = 820 units | Qs = 440 units\n• Policy Rule Under Review: City council evaluates a binding price ceiling capping legal rent at $1,100/month (below the $1,400 equilibrium).",
    teach:
      "A market clears at equilibrium where quantity demanded equals quantity supplied—here $1,400/month and 600 apartments. When a government enforces a binding price ceiling (a legal maximum set below equilibrium, such as $1,100), the lower legal price attracts more prospective renters (Qd climbs to 820) while discouraging landlords from building or keeping units on the market (Qs falls to 440), creating a persistent shortage of 380 unmatched renters (820 minus 440). Conversely, a binding price floor (a legal minimum set above equilibrium, such as an agricultural crop-price support) encourages extra output while reducing purchases, leaving an unsold surplus. Always check first whether the legal rule is binding: a ceiling set above equilibrium or a floor set below equilibrium leaves the market equilibrium untouched.",
    guided: {
      prompt: "Plot the $1,100/month price ceiling on the Riverview apartment schedule in the stimulus. What mismatch occurs at that legal maximum?",
      choices: [
        "A surplus of 380 vacant apartments, because landlords supply 820 units while only 440 renters seek housing.",
        "No mismatch at all, because equilibrium automatically moves down to 600 units whenever a council passes a cap.",
        "A shortage of 380 apartments, because 820 households want units at $1,100 while landlords supply only 440 units.",
      ],
      correct: 2,
      hint: "Read the $1,100 row of the schedule and subtract quantity supplied (440) from quantity demanded (820).",
    },
    practice: {
      prompt: "In a regional wheat market, equilibrium is $6/bushel at 700,000 bushels. Lawmakers enact a binding price floor at $8/bushel, where farmers supply 890,000 bushels and commercial mills demand only 540,000 bushels. What market outcome appears on the graph?",
      choices: [
        "A shortage of 350,000 bushels, because commercial mills cannot locate enough grain at $8/bushel.",
        "A surplus of 350,000 bushels (890,000 supplied minus 540,000 demanded), drawn as a horizontal gap above equilibrium.",
        "A balanced market clearing at 715,000 bushels, halfway between quantity supplied and quantity demanded.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each government price rule by the graph position and market outcome it produces.",
      pairs: [
        ["Legal maximum rent of $1,100 when equilibrium rent is $1,400", "Binding price ceiling -> Shortage (Qd > Qs)"],
        ["Legal minimum crop price of $8/bushel when equilibrium is $6/bushel", "Binding price floor -> Surplus (Qs > Qd)"],
        ["Legal maximum rent of $1,700 when equilibrium rent is $1,400", "Non-binding ceiling -> Market stays at equilibrium"],
        ["Legal minimum wage of $10/hour in a metro market where entry wages already equilibrate at $15/hour", "Non-binding floor -> Market stays at equilibrium"],
      ],
    },
    check: {
      prompt: "Suppose Riverview instead passed a price ceiling of $1,700/month while equilibrium stayed at $1,400/month. What would happen on the market graph?",
      choices: [
        "Nothing changes immediately—the $1,700 ceiling is non-binding because the $1,400 equilibrium is already legally below the cap.",
        "Landlords are legally forced to raise rents to $1,700, producing a 380-unit surplus of empty apartments.",
        "Renters immediately demand 820 units because any price ceiling always generates a housing shortage.",
      ],
      correct: 0,
    },
    reteach:
      "Remember the 'upside-down house' memory trick for binding price controls. A binding ceiling keeps you from rising up to equilibrium, so draw a horizontal line BELOW the crossing point; trace across from Supply to Demand—Demand sticks out further right (Qd > Qs = shortage). A binding floor keeps you from dropping down to equilibrium, so draw a horizontal line ABOVE the crossing point; trace across from Demand to Supply—Supply sticks out further right (Qs > Qd = surplus). If the ceiling sits above the crossing or the floor sits below it, the rule doesn't block equilibrium at all.",
    transfer: {
      setting: "Concert-ticket resale policy hearing",
      prompt: "A city caps arena concert-ticket resale at $60 when market demand and supply equilibrate at $130. At $60, 18,000 fans want tickets while only 10,000 seats exist. Beyond predicting the numerical shortage, what secondary market behavior commonly accompanies this binding ceiling?",
      choices: [
        "8,000 seats go empty every night as promoters struggle to find buyers willing to pay $60.",
        "An 8,000-ticket shortage emerges, commonly leading to long virtual queues, lotteries, or unlicensed off-platform resale above $60.",
        "Arena owners double physical seating capacity overnight to eliminate the 8,000-ticket gap at the $60 cap.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the Riverview apartment schedule (equilibrium $1,400 at 600 units; at $1,100, Qd = 820 and Qs = 440), which explanation correctly shows how to graph a $1,100 price ceiling and predict its outcome?",
      choices: [
        "Draw a vertical line at 600 units and show that setting rent at $1,100 creates a 380-unit surplus of unsold apartments.",
        "Draw a horizontal ceiling at $1,700 above equilibrium to show why landlords leave 380 units empty.",
        "Draw a horizontal ceiling line at $1,100 below the $1,400 equilibrium intersection; reading across to the curves shows Qd (820) exceeds Qs (440), creating a persistent shortage of 380 apartments.",
      ],
      correct: 2,
      rubric: {
        what: "graphing a binding price ceiling or floor and calculating the resulting shortage or surplus",
        notYet: "Confuses ceiling with floor, misplaces the control line relative to equilibrium, or predicts surplus for a binding ceiling.",
        partly: "Predicts shortage or surplus correctly, but omits either the numerical gap (Qd minus Qs) or how it appears on the supply-demand graph.",
        yes: "Places the ceiling or floor accurately relative to equilibrium, distinguishes binding from non-binding rules, and calculates the exact shortage or surplus from Qd and Qs.",
      },
    },
  },

  "aivo.social-studies.9.resource-geopolitics-case": {
    materials: "Nile River Basin hydro-political map, Grand Ethiopian Renaissance Dam (GERD) brief, transboundary treaty timeline, and leverage-dependence organizer",
    stimulus:
      "Geopolitical Resource Case Study — The Nile River Basin & Grand Ethiopian Renaissance Dam (GERD)\n• Upstream Control (Ethiopia): Roughly 85% of the Nile's flow reaching Egypt originates in Ethiopia's Blue Nile highlands. Ethiopia completed the GERD hydroelectric reservoir to double domestic electricity capacity for over 120 million residents and export regional power.\n• Downstream Dependence (Egypt & Sudan): Egypt relies on the Nile for over 90% of its renewable freshwater supply, irrigating densely populated farms along the Nile Delta. Sudan faces both flood-control benefits and dam-coordination risks.\n• Diplomatic Stalemate & Trade-Offs: Colonial-era treaties (1929, 1959) allocated Nile water shares solely to Egypt and Sudan without Ethiopia's signature. Today, governments negotiate reservoir-filling schedules during multi-year droughts, balancing upstream energy sovereignty against downstream water security.",
    teach:
      "Strategic resources—freshwater watersheds, oil chokepoints, and battery minerals—rarely sit neatly inside one nation's borders, turning physical geography into international leverage. Analyzing resource geopolitics means pinpointing exactly where physical control lies versus where acute economic dependence sits. Along the Blue Nile, upstream topography gives Ethiopia control over hydroelectric storage and reservoir filling, while arid geography leaves downstream Egypt overwhelmingly dependent on uninterrupted river flow for agriculture and drinking water. Because historical treaties excluded upstream Ethiopia, both governments confront recurring choices between unilateral action, costly diplomatic escalation, and binding technical agreements on drought-year flow sharing.",
    guided: {
      prompt: "Using the Nile Basin case study in the stimulus, where do physical resource control and acute downstream dependence sit, and what core policy choice do both governments face?",
      choices: [
        "Upstream Ethiopia controls Blue Nile hydroelectric flow while downstream Egypt depends on the river for over 90% of renewable freshwater, forcing negotiations over drought-year reservoir-filling rules.",
        "Egypt controls the Blue Nile headwaters in the highlands while Ethiopia depends on Egyptian desalination plants for 85% of its irrigation.",
        "The 1959 Nile treaty already binds Ethiopia to permanent reservoir schedules, leaving zero unresolved diplomatic tension between Cairo and Addis Ababa.",
      ],
      correct: 0,
      hint: "Look at the first two bullets of the stimulus to identify which country sits upstream with headwater flow and which relies on the Nile for >90% of its freshwater.",
    },
    practice: {
      prompt: "Prior to 2022, several Central European nations imported over 40% of their natural gas via pipelines originating in Russia. When geopolitical conflict disrupted pipeline flows, European governments rapidly built liquefied natural gas (LNG) coastal terminals and accelerated wind and heat-pump deployment. What geopolitical dynamic does that response illustrate?",
      choices: [
        "Upstream pipeline owners permanently lose all revenue whenever coastal importers sign non-binding cultural treaties.",
        "Dependent importing countries diversify suppliers and technologies to reduce strategic vulnerability to an exporting nation's leverage.",
        "Natural gas pipelines operate independently of borders because international maritime law bans any nation from altering energy exports.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each transboundary resource scenario to the geopolitical leverage or dependence dynamic it demonstrates.",
      pairs: [
        ["Ethiopia regulating Blue Nile reservoir-filling speeds at the GERD dam", "Upstream physical control over a shared watershed"],
        ["Egypt relying on Nile inflow for over 90% of its freshwater and Delta agriculture", "Downstream resource dependence"],
        ["European states constructing LNG import terminals and heat-pump incentives after pipeline cutoffs", "Import diversification to reduce single-supplier leverage"],
        ["Global battery makers relying on DR Congo for ~70% of mined cobalt and one refining hub for processing", "Supply-chain chokepoint concentration"],
      ],
    },
    check: {
      prompt: "Why did the 1929 and 1959 Nile water agreements fail to prevent twenty-first-century disputes over Ethiopia's Grand Ethiopian Renaissance Dam?",
      choices: [
        "Those treaties gave 100% of Nile water rights to Ethiopia while prohibiting Egypt from irrigating the Nile Delta.",
        "Both treaties expired automatically in 1975 once satellite rainfall monitoring began across East Africa.",
        "Colonial-era agreements allocated Nile quotas exclusively between Egypt and Sudan without Ethiopia's participation or consent, leaving upstream development legally contested.",
      ],
      correct: 2,
    },
    reteach:
      "Map any resource-geopolitics case with three arrows. Arrow 1 (Location & Chokepoint): Who physically controls the source, river headwaters, mine, or sea strait? Arrow 2 (Dependence): Whose economy, food supply, or power grid stalls if that flow slows down? Arrow 3 (Government Choices): Will the two states negotiate a shared management treaty, build alternative infrastructure (diversification), or risk coercive standoff? Naming all three arrows turns a geography map into sharp foreign-policy analysis.",
    transfer: {
      setting: "Clean-energy supply-chain briefing",
      prompt: "A Senate committee reviews data showing over 70% of mined cobalt comes from the Democratic Republic of the Congo while a single overseas country refines most battery-grade cobalt before U.S. automakers receive it. Applying resource-geopolitics reasoning, which strategic vulnerability should the committee highlight?",
      choices: [
        "Heavy reliance on concentrated mining and single-country refining creates a chokepoint where export curbs or political instability can stall domestic electric-vehicle production, incentivizing battery recycling and allied refining investments.",
        "Cobalt supply chains pose no geopolitical risk because electric-vehicle factories can substitute municipal tap water for battery metals within one week.",
        "Mining countries never exercise trade influence once raw minerals cross an international ocean aboard cargo ships.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate how a shared or traded strategic resource shapes bilateral relations in one concrete case study. Which answer identifies control, dependence, and the diplomatic choices facing both governments?",
      choices: [
        "Shared waterways and minerals rarely affect diplomacy because global commodity prices equalize every nation's physical endowment automatically, removing any upstream leverage over neighboring water or power grids.",
        "Upstream Ethiopia controls Blue Nile hydroelectric storage at the GERD while downstream Egypt relies on the river for over 90% of its freshwater; because colonial treaties excluded Ethiopia, both states negotiate between unilateral filling and drought-sharing rules.",
        "Downstream Egypt controls the Blue Nile highlands and blocks Ethiopian electricity growth through the 1959 treaty, forcing Ethiopia to import 90% of its irrigation water from coastal Mediterranean desalination facilities.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating how a strategic resource shapes relations between two countries by tracing control, dependence, and policy choices",
        notYet: "Names a natural resource without linking it to specific countries, misplaces control/dependence, or omits bilateral government choices.",
        partly: "Describes a real two-country resource case and locates control or dependence, but leaves the resulting diplomatic or economic trade-offs vague.",
        yes: "Uses a specific case study to locate control and dependence accurately and evaluates the concrete diplomatic, legal, or diversification choices both governments face.",
      },
    },
  },

  "aivo.social-studies.9.ww1-causes-ranked": {
    materials: "1870–1914 European naval-tonnage chart, Triple Alliance/Triple Entente treaty map, July Crisis timeline, and causal-ranking rubric",
    stimulus:
      "Long-Term Structural Pressures Behind World War I (1871–1914)\n• Militarism: Between 1898 and 1914, the Anglo-German naval race pushed dreadnought battleship spending upward sharply, while Germany's rigid Schlieffen Plan mobilization timetable required invading neutral Belgium rapidly to avoid a two-front war against France and Russia.\n• Alliances: Secret and formal mutual-defense pacts—the Triple Alliance (Germany, Austria-Hungary, Italy) and the Triple Entente (Britain, France, Russia)—linked regional disputes to continental obligations; Germany's July 1914 'blank check' assured Austria-Hungary unconditional backing.\n• Imperialism: Rival scrambles for colonies and strategic ports sparked the First (1905) and Second (1911) Moroccan Crises, deepening Anglo-French military coordination and mutual suspicion of German expansion.\n• Nationalism: Pan-Slavic independence movements in the Balkans threatened the multiethnic Austro-Hungarian Empire from within, directly motivating the Bosnian-Serb assassination of Archduke Franz Ferdinand in Sarajevo on June 28, 1914.",
    teach:
      "Memorizing the acronym MAIN (Militarism, Alliances, Imperialism, Nationalism) is only the starting line of high-school historical thinking; real historians debate which long-term pressure carried the greatest causal weight and back their ranking with verifiable evidence. For instance, one historian might rank entangling alliances first because they converted a localized Balkans assassination into a five-power European war within five weeks, while another ranks Balkan nationalism first because without Austro-Serbian nationalist conflict the July Crisis would never have ignited. Notice that a defensible ranking does not claim the lower-ranked causes were irrelevant—it explains how each pressure operated with specific pre-1914 evidence and justifies why one factor was more decisive in turning crisis into general war.",
    guided: {
      prompt: "A student ranks 'Alliances' as the #1 long-term cause of World War I. Based on the stimulus dossier, which piece of pre-1914 evidence best supports that specific ranking?",
      choices: [
        "Bosnian-Serb nationalist networks actively resisted Austro-Hungarian annexation of Bosnia-Herzegovina following 1908 and sought South Slavic independence.",
        "Triple Alliance and Triple Entente mutual-defense pacts—backed by Germany's July 1914 'blank check'—escalated a regional Austro-Serbian clash into a five-power continental war.",
        "France and Germany clashed diplomatically over commercial influence and strategic North African ports during the First (1905) and Second (1911) Moroccan Crises.",
      ],
      correct: 1,
      hint: "Choose the evidence directly tied to mutual-defense pacts and escalating diplomatic obligations rather than colonial crises or Balkan nationalism.",
    },
    practice: {
      prompt: "Which historical evidence most directly justifies ranking 'Militarism' above 'Imperialism' when explaining why diplomacy collapsed so quickly during July–August 1914?",
      choices: [
        "European powers had no standing armies prior to 1914 and fought solely with colonial merchant vessels.",
        "The First Moroccan Crisis of 1905 immediately triggered a five-year trench war along the Belgian frontier.",
        "Rigid mobilization timetables like Germany's Schlieffen Plan treated any rival troop mobilization as an act of war, leaving diplomats almost no time to negotiate before Belgium was invaded.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of pre-1914 historical evidence to the long-term cause of World War I it substantiates.",
      pairs: [
        ["Anglo-German dreadnought naval buildup and the rigid Schlieffen Plan mobilization timetable", "Militarism"],
        ["Triple Alliance and Triple Entente pacts paired with Germany's July 1914 'blank check' to Vienna", "Alliances"],
        ["Franco-German rivalry during the 1905 and 1911 Moroccan Crises over North African influence", "Imperialism"],
        ["Pan-Slavic agitation challenging multiethnic Austro-Hungarian rule in Bosnia-Herzegovina", "Nationalism"],
      ],
    },
    check: {
      prompt: "Two AP History essays rank the four MAIN causes differently—Essay A puts Alliances #1 and Nationalism #2, while Essay B puts Nationalism #1 and Militarism #2. How do historians evaluate which essay makes the stronger historical argument?",
      choices: [
        "By judging whether each ranking is defended with accurate, specific pre-1914 evidence and clear causal reasoning showing how the pressures interacted—not by enforcing one single 'correct' order.",
        "By rejecting any essay that places Imperialism fourth, since historians universally agree Moroccan colonial rivalry directly caused the Sarajevo assassination.",
        "By grading strictly on alphabetical order (Alliances, Imperialism, Militarism, Nationalism) so student judgments stay uniform.",
      ],
      correct: 0,
    },
    reteach:
      "Think of ranking WWI causes like explaining a house fire: Nationalism was the volatile fuel in the Balkans, Imperialism dried out diplomatic trust during the Moroccan Crises, Alliances wired every room together with fuses, and Militarism's rigid mobilization schedules prevented anyone from pulling the plug once a match struck in Sarajevo. To build a strong ranking, list all four causes in your chosen order from #1 to #4, attach one concrete pre-1914 fact to each, and add one sentence explaining why your #1 factor turned a regional crisis into a global war.",
    transfer: {
      setting: "Historical historiography panel",
      prompt: "A panelist argues that 'Imperialism belongs #4 on my list—still relevant, not zero—because while colonial rivalries like the 1905 and 1911 Moroccan Crises soured Anglo-German trust, European powers settled those colonial clashes peacefully without declaring war.' What makes this ranking commentary methodologically sound?",
      choices: [
        "It erases imperialism completely from prewar Europe by claiming Britain, France, and Germany held no competing overseas colonies before 1914.",
        "It confuses the peaceful diplomatic resolution of the 1911 Moroccan Crisis with the territorial partition clauses of the 1919 Treaty of Versailles.",
        "It pairs concrete evidence (peaceful settlement of Moroccan Crises) with a comparative criterion showing why imperialism carried less direct escalation weight than alliances.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A DBQ prompt asks you to rank all four long-term causes of World War I and anchor each rank with one verified piece of pre-1914 evidence. Which student outline meets every criterion?",
      choices: [
        "1) Alliances (Triple Entente/Alliance & July 'blank check' widened a Balkan crisis); 2) Militarism (Schlieffen Plan timetables & dreadnought race forced rapid escalation); 3) Nationalism (Pan-Slavic unrest threatened Austria-Hungary); 4) Imperialism (1905/1911 Moroccan Crises hardened blocs).",
        "1) Alliances (NATO competing against the Warsaw Pact across Central Europe); 2) Militarism (deployment of nuclear submarines in 1912); 3) Nationalism (confederation of Canadian provinces); 4) Imperialism (Spanish-American naval conflict over Cuba and the Philippines in 1898).",
        "1) Alliances mattered most overall; 2) Militarism came in second place; 3) Nationalism came in third place; 4) Imperialism came fourth—treating all four textbook factors as a fixed memorized sequence without citing pre-1914 diplomatic crises, military plans, or treaties.",
      ],
      correct: 0,
      rubric: {
        what: "ranking four long-term causes of World War I with concrete pre-1914 evidence for each rank",
        notYet: "Lists fewer than four causes, uses anachronistic events outside 1871–1914, or ranks causes without supporting evidence.",
        partly: "Ranks all four MAIN causes and gives concrete evidence for some, but leaves one or two ranks unsupported or lacks a clear rationale for the top rank.",
        yes: "Ranks all four long-term causes with a logical causal rationale and anchors every single rank in accurate, specific pre-1914 historical evidence.",
      },
    },
  },

  // =========================================================================
  // PART 2: C3 DIMENSION 1 — INQUIRY & QUESTIONING (5 skills)
  // =========================================================================

  "c3.9-12.d1.2": {
    materials: "two scholarly essay abstracts on the New Deal, disciplinary-concept mapping sheet, and compelling-question seminar organizer",
    stimulus:
      "Scholarly Debate Around a Compelling Question: 'Did the New Deal end the Great Depression or primarily reshape American federalism?'\n• Disciplinary Concept in Focus: Fiscal Stimulus & Federal State Capacity\n• Scholar A (Economic Historian Christina Romer's framework): Agrees that New Deal banking reforms (FDIC) and emergency relief (CCC, WPA) halted financial panic and cushioned hardship, yet argues that 1933–1939 domestic fiscal spending remained too small relative to GDP—contending monetary expansion and post-1940 wartime mobilization actually restored full employment.\n• Scholar B (Political Historian Ira Katznelson's framework): Agrees that emergency banking and jobs programs prevented systemic collapse and left permanent institutions like Social Security, yet emphasizes that the New Deal fundamentally transformed American federalism by making Washington—not states or charities—the enduring guarantor of social insurance and labor regulation, even while Southern congressional bargains excluded farm and domestic workers.",
    teach:
      "A compelling social-studies question rarely has one settled textbook answer because experts themselves apply disciplinary concepts differently. Mapping expert scholarship around a broad question starts by locating genuine common ground: here, both historians agree that New Deal emergency institutions stabilized banks, cushioned destitution, and built lasting federal capacity. Next, you pinpoint the exact conceptual fork where they diverge—one tests the New Deal primarily as macroeconomic fiscal stimulus against GDP and unemployment metrics, while the other examines it through institutional federalism and congressional coalition compromises. Tracking both consensus and disagreement equips you to build an inquiry that tests evidence rather than repeating caricatures.",
    guided: {
      prompt: "Read both scholarly frameworks in the stimulus. On which point do Scholar A and Scholar B clearly agree before their interpretations diverge?",
      choices: [
        "Both conclude that domestic WPA spending fully restored pre-1929 employment by 1935 without any later wartime spending.",
        "Both conclude that New Deal statutes transferred all banking and social-insurance authority away from Washington back to state legislatures.",
        "Both agree that New Deal banking reforms and emergency relief halted financial panic and created enduring federal institutions.",
      ],
      correct: 2,
      hint: "Look at the opening clause of both Scholar A's and Scholar B's summaries to spot the shared baseline conclusion.",
    },
    practice: {
      prompt: "Two political scientists examine the compelling question 'Does judicial review strengthen or weaken constitutional democracy?' Both agree courts protect individual Bill of Rights claims against unlawful executive acts, yet Professor Patel emphasizes counter-majoritarian checks on legislative abuse while Professor Gomez warns that unelected lifetime judges can block democratically enacted labor and voting reforms. How does this pair illustrate expert disagreement over a disciplinary concept?",
      choices: [
        "They apply constitutional checks from rival angles—protecting minority rights versus preserving democratic majoritarian accountability—despite agreeing courts enforce explicit rights.",
        "They disagree primarily because Professor Patel examines federal appellate courts while Professor Gomez studies only municipal zoning boards and local property tax appeals.",
        "Their split indicates that constitutional scholars have never established a settled consensus on whether federal courts may review executive actions under the Bill of Rights.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each statement about the New Deal scholarly debate by whether it represents expert consensus, Scholar A's macroeconomic emphasis, or Scholar B's federalism emphasis.",
      pairs: [
        ["FDIC deposit insurance and emergency relief stopped banking panics and alleviated acute hardship", "Point of expert agreement"],
        ["1933–1939 domestic deficit spending was too modest relative to GDP to restore full employment before wartime mobilization", "Macroeconomic stimulus interpretation"],
        ["Washington permanently replaced states and private charities as the core provider of social insurance", "Institutional federalism interpretation"],
        ["Congressional compromises excluded agricultural and domestic workers from early Social Security coverage", "Institutional federalism interpretation"],
      ],
    },
    check: {
      prompt: "Why is identifying where experts agree just as essential as mapping where they disagree when launching a high-school social-studies inquiry?",
      choices: [
        "Expert agreement automatically terminates the investigation so students no longer need to examine primary sources.",
        "Separating settled consensus from active interpretive disputes prevents wasting inquiry time arguing settled facts and focuses research directly on contested causal claims.",
        "If two historians agree on any baseline fact, their remaining disagreement must be an arithmetic error.",
      ],
      correct: 1,
    },
    reteach:
      "Draw two overlapping circles labeled with two scholars' names beneath your compelling question. Inside the shared center overlap, write every historical or civic baseline both experts accept (for example, 'New Deal agencies halted banking collapse and built Social Security'). Outside the overlap—in each scholar's separate wing—write how each expert applies the core disciplinary concept differently (macroeconomic recovery vs. transformation of federal power). Seeing the overlap alongside the split reveals why the compelling question stays genuinely open to evidence.",
    transfer: {
      setting: "AP Seminar literature review",
      prompt: "For a research paper asking 'What drives long-run economic inequality in post-industrial nations?', you read two economists who agree wage dispersion widened after 1980; one stresses skill-biased automation technology while the other stresses declining union coverage and tax-code changes. How should your literature review frame their work?",
      choices: [
        "Discard both studies because reputable economists never disagree about the relative weight of competing causal factors.",
        "Establish their shared factual baseline (post-1980 wage dispersion) and map their competing applications of labor-market versus institutional-policy explanations.",
        "Claim both economists reached identical causal conclusions simply because both analyzed post-1980 wage statistics.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Explain where Scholar A and Scholar B agree and diverge in applying disciplinary concepts to the compelling New Deal question in the stimulus. Which synthesis is thorough and accurate?",
      choices: [
        "Scholar A and Scholar B disagree on every baseline fact about the 1930s, including whether the FDIC stabilized banks or whether federal relief agencies like Social Security endured.",
        "Both scholars agree exclusively that 1941 wartime factories ended unemployment while dismissing federalism changes and Southern congressional exclusions as irrelevant footnotes.",
        "Both agree New Deal reforms stabilized banking, relieved distress, and built lasting federal agencies; they split in emphasis, with Scholar A testing fiscal stimulus against recovery (crediting WWII) while Scholar B stresses transformed federalism and coalition exclusions.",
      ],
      correct: 2,
      rubric: {
        what: "explaining where experts agree and disagree when applying disciplinary concepts to a compelling question",
        notYet: "Summarizes only one scholar's view or misstates the debate as complete factual contradiction without naming the disciplinary concept.",
        partly: "Identifies either the shared consensus or the divergent interpretive emphasis accurately, but omits the other half of the comparison.",
        yes: "Accurately identifies the factual/conceptual ground experts share and explains precisely how they apply disciplinary concepts differently to answer the compelling question.",
      },
    },
  },

  "c3.9-12.d1.3": {
    materials: "Metro County housing-affordability methodology cards, Census rent-to-income chart, and supporting-question concept matrix",
    stimulus:
      "Competing Expert Definitions Around a Supporting Question: 'How should housing affordability be measured for service workers in Metro County (2015–2025)?'\n• Narrower Piece of Broader Compelling Inquiry: 'Can regional zoning reform keep Metro County accessible to working families?'\n• Expert 1 (Urban Housing Economist): Applies the HUD 30%-of-gross-income rent benchmark—finding outer-ring suburbs remain 'affordable' because median apartment rent sits at 27% of a full-time service worker's gross paycheck.\n• Expert 2 (Regional Transportation Geographer): Applies the Housing-plus-Transportation (H+T) residual-income index—finding those same outer-ring suburbs consume 51% of income once mandatory car payments, fuel, and insurance for a 44-mile daily commute are added, whereas transit-rich inner neighborhoods actually leave higher net cash after housing and commuting.",
    teach:
      "Even a narrow supporting question inside a broader investigation often hinges on how experts define and operationalize a single disciplinary concept. Both the urban economist and the regional geographer agree on the raw wage and rent figures in Metro County between 2015 and 2025, yet their conclusions about which neighborhoods are 'affordable' flip completely depending on whether transportation costs sit inside the metric. Recognizing where experts split on a supporting concept—such as the 30%-rent rule versus the combined H+T index—keeps an entire larger inquiry honest, because choosing one definition automatically steers zoning and transit policy recommendations toward completely different parts of the county.",
    guided: {
      prompt: "Examine how Expert 1 and Expert 2 answer the supporting question in the stimulus. Why do their findings about outer-ring Metro County suburbs diverge even though both examine the same service-worker wages?",
      choices: [
        "Expert 1 measures rent alone against gross income (27%), while Expert 2 includes mandatory car-commuting costs via an H+T index (51%), reversing whether outer suburbs count as affordable.",
        "Expert 1 studies 1950s rural farmland leases while Expert 2 studies international airline cargo rates.",
        "Expert 2 refuses to include monthly apartment rent inside the H+T calculation, counting only highway tolls.",
      ],
      correct: 0,
      hint: "Compare the two metrics named in the stimulus bullets: HUD's 30% rent-only threshold versus the combined Housing-plus-Transportation (H+T) index.",
    },
    practice: {
      prompt: "Inside a wider investigation of U.S. labor recovery, a supporting question asks: 'How healthy was job recovery for young adults in 2024?' One labor analyst cites the headline U-3 unemployment rate (low), while another cites the broader U-6 underemployment rate including involuntary part-time and discouraged workers (noticeably higher). Why does understanding this narrower split matter to the overall inquiry?",
      choices: [
        "It demonstrates that Bureau of Labor Statistics surveys never collect data on part-time employees.",
        "It shows that U-3 and U-6 are completely unrelated to employment and cannot both appear in the same report.",
        "Because U-3 excludes discouraged and involuntary part-time workers, the two experts' definitions of 'labor slack' yield sharply different diagnoses of whether young workers truly recovered.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Metro County analytical finding to whether it reflects shared empirical ground, the HUD rent-only metric, or the H+T combined metric.",
      pairs: [
        ["Nominal apartment rents across Metro County climbed faster than entry-level service wages between 2015 and 2025", "Shared empirical finding across experts"],
        ["Classifying outer-ring apartments at 27% of gross pay as affordable without counting auto expenses", "HUD 30%-rent benchmark"],
        ["Flagging outer-ring suburbs at 51% combined burden once 44-mile daily vehicle costs are included", "Housing-plus-Transportation (H+T) index"],
        ["Showing transit-adjacent inner neighborhoods can leave service households more residual cash despite slightly higher rent", "Housing-plus-Transportation (H+T) index"],
      ],
    },
    check: {
      prompt: "How does resolving—or explicitly comparing—expert definitions on a supporting question strengthen your final answer to the broader compelling question on regional zoning?",
      choices: [
        "It guarantees that city planners only build single-family homes along outer suburban highways.",
        "Clarifying whether 'affordability' includes commuting costs determines whether zoning reform should prioritize denser transit-corridor housing or outer-suburban sprawl.",
        "It allows researchers to skip gathering actual neighborhood rent and wage figures altogether.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a supporting question as a precision gauge inside a larger dashboard. If two mechanics read different gauges for 'engine safety'—one checking only coolant temperature, the other checking coolant plus oil pressure—they can agree on every raw sensor number yet disagree on whether the car is safe to drive. On a supporting social-studies question, always name the exact metric or definition each expert chooses, note the baseline facts they both accept, and trace how their definitional split changes the larger policy conclusion.",
    transfer: {
      setting: "School-district equity task force",
      prompt: "While investigating 'Does our state fund public high schools equitably?', a supporting question asks how to measure 'district poverty.' One education finance scholar uses free-and-reduced-lunch sign-ups while another uses Census neighborhood income plus housing-cost indices. What is the smartest way for the task force to handle this expert split?",
      choices: [
        "Pick whichever formula produces the smallest funding figure without explaining what it leaves out.",
        "Ignore both metrics and divide all state education money equally per square mile of district territory.",
        "Note where both indices flag high-need districts, explain why lunch sign-ups can undercount eligible high-schoolers, and test how each definition shifts funding formulas.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using the Metro County housing stimulus, explain where the urban economist and regional geographer agree and disagree on the supporting question—and why that split matters for the larger zoning inquiry.",
      choices: [
        "Both agree rents outpaced service wages, but split between HUD's rent-only benchmark (27% in outer suburbs) and the H+T commuting index (51%)—flipping whether zoning should target outer suburbs or transit-served corridors.",
        "Both experts agree outer-ring suburbs consume 51% of service pay in apartment rent alone and jointly recommend shifting all county zoning funds away from transit corridors into outer highway construction.",
        "The urban economist and regional geographer disagree primarily because they pulled raw rent statistics from different decades rather than applying competing operational definitions of housing affordability.",
      ],
      correct: 0,
      rubric: {
        what: "explaining expert agreement and disagreement on applying a disciplinary concept to a supporting question",
        notYet: "Treats both experts as arguing over unrelated topics or misses how their competing definitions affect the broader inquiry.",
        partly: "Accurately states both experts' metrics on the supporting question, but omits either their shared baseline or why the split alters the wider investigation.",
        yes: "Clearly identifies shared evidence, contrasts each expert's operational definition on the supporting question, and traces how that narrower split redirects the broader compelling inquiry.",
      },
    },
  },

  "c3.9-12.d1.4": {
    materials: "1965 Voting Rights Act registration table, 1966 DOJ civil-rights field memo excerpt, and iterative inquiry-revision map",
    stimulus:
      "Iterative Inquiry Packet — The 1965 Voting Rights Act in Practice\n• Compelling Question: 'How effectively did the 1965 Voting Rights Act secure equal ballot access across the American South?'\n• Initial Supporting Questions: (1) Which state barriers (literacy tests, vouchers) did the Act suspend? (2) How rapidly did Black voter registration climb between 1964 and 1967 in states like Mississippi and Alabama?\n• New Primary Source Encountered (1966 Justice Department Field Memo, Mississippi Delta): Reports that while Black registration jumped sharply in counties with federal examiners—rising statewide in Mississippi from ~6.7% in 1964 to over 59% by 1967—rural sharecroppers and domestic workers in several Delta counties faced eviction notices, cut off store credit, and job termination immediately after registering to vote.",
    teach:
      "Strong social-studies inquiries evolve as you read real evidence—they are never frozen on day one. Supporting questions advance your compelling question by breaking a big debate into testable factual steps, such as tracking legal rules suspended by the 1965 Voting Rights Act and measuring registration surges. Yet when a primary source uncovers an unexpected complication—like the 1966 Justice Department memo documenting economic retaliation against newly registered Delta sharecroppers—effective researchers revise their inquiry by generating fresh supporting questions (for example, 'How did economic dependence limit voting after legal literacy tests fell?') or refining the compelling question itself.",
    guided: {
      prompt: "Review the 1966 DOJ field memo in the stimulus. Which new supporting question naturally grows out of that source to deepen the original inquiry?",
      choices: [
        "Which constitutional amendment originally lowered the nationwide voting age from twenty-one to eighteen across all fifty states during the Vietnam War era?",
        "How did landlord evictions, credit cutoffs, and employer retaliation constrain rural Black voters even after federal examiners removed legal literacy tests?",
        "What percentage of eligible voters in Northern industrial cities cast ballots in the 1964 presidential race compared with the 1968 presidential election?",
      ],
      correct: 1,
      hint: "Look at the unexpected barrier reported at the end of the 1966 DOJ memo—economic retaliation after registration—and pick the question built to investigate it.",
    },
    practice: {
      prompt: "A student investigating 'Why did urban air quality improve in U.S. cities after 1970?' starts with supporting questions on catalytic converters and Clean Air Act smokestack caps. After reading a 1995 county health archive showing diesel particulate levels remained twice as high near highway-adjacent low-income neighborhoods, how should she revise her inquiry?",
      choices: [
        "Add a new supporting question investigating why freight-corridor siting and industrial zoning left air-quality gains unevenly distributed across neighborhoods.",
        "Delete the 1995 county health archive from her bibliography so her original supporting questions stay simple and untouched.",
        "Switch her entire project to researching nineteenth-century steamboat boiler explosions instead.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each step in the Voting Rights Act investigation to its inquiry function.",
      pairs: [
        ["'How effectively did the 1965 Voting Rights Act secure equal ballot access across the American South?'", "Compelling question"],
        ["'Which pre-1965 state barriers did Section 4 and Section 5 of the Act suspend?'", "Initial supporting question"],
        ["'How did local economic retaliation affect rural turnout after registration rose in 1966?'", "New supporting question sparked by source evidence"],
        ["1966 DOJ field memo reporting sharecropper evictions and lost store credit after registration", "Primary evidence prompting inquiry revision"],
      ],
    },
    check: {
      prompt: "How do well-crafted supporting questions advance a compelling social-studies inquiry before a student drafts a final argument?",
      choices: [
        "They narrow the essay down to a single yes-or-no opinion so students can skip examining quantitative or archival records.",
        "They replace the compelling question completely so researchers never have to synthesize across different kinds of evidence.",
        "They sequence focused factual, legal, and causal sub-investigations whose answers supply the verified building blocks needed to judge the larger compelling question.",
      ],
      correct: 2,
    },
    reteach:
      "Treat inquiry like investigative journalism rather than a rigid checklist. Start with your big compelling question, break it into 2–3 supporting questions to gather core facts and trends, and then watch closely for 'friction' in the sources—a surprise exception, a missing group, or a contradiction like high registration paired with landlord retaliation. That friction is gold: turn it immediately into a sharpened supporting question so your final conclusion reflects historical reality instead of your first assumption.",
    transfer: {
      setting: "Local history capstone research",
      prompt: "While researching 'How did interstate highway construction transform our city after 1956?', your initial supporting questions track suburban commute times and downtown retail sales. You then uncover 1961 city-council minutes showing federal planners routed the expressway directly through a thriving historic neighborhood after rejecting a route through a wealthier park district. Which inquiry revision applies C3 source-driven questioning?",
      choices: [
        "Generate a new supporting question asking which neighborhoods bore displacement costs and who held decision power over expressway route selection.",
        "Ignore the 1961 council minutes because commute-time tables already answer the economic portion of the question.",
        "Rewrite the compelling question to ask solely what concrete thickness federal highway engineers specified in 1956.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Explain how the stimulus's initial supporting questions advance the Voting Rights Act inquiry AND how reading the 1966 DOJ memo reshapes the investigation. Which response captures both stages accurately?",
      choices: [
        "The initial supporting questions already answered the entire compelling inquiry using 1964–1967 registration totals, so the 1966 DOJ field memo merely repeats known statewide percentage figures without opening new lines of research.",
        "Initial supporting questions map legal barriers removed and registration gains (6.7% to >59% in Mississippi), while the 1966 DOJ memo exposes economic retaliation—sparking new questions on informal coercion beyond legal registration.",
        "Encountering the 1966 DOJ memo forces researchers to discard the 1965 Voting Rights Act inquiry completely because archival complications invalidate original supporting questions rather than generating sharper follow-up questions.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how supporting questions build toward a compelling inquiry and using new source evidence to generate revised questions",
        notYet: "Treats supporting questions as unrelated trivia or ignores unexpected complications introduced by a new primary source.",
        partly: "Explains how initial supporting questions build background facts OR proposes a follow-up question from the source, but leaves the other link unclear.",
        yes: "Shows clearly how supporting questions construct evidence for the compelling question and demonstrates how a concrete source complication generates sharper follow-up questions.",
      },
    },
  },

  "c3.9-12.d1.5": {
    materials: "1930s Dust Bowl source-type catalog cards (USDA soil surveys, FSA photographs, migrant oral histories, grower newsletters, county relief ledgers), and source-evaluation matrix",
    stimulus:
      "Inquiry Source Menu — The 1930s Dust Bowl Migration (Oklahoma to California)\n• Source Type 1 (USDA Soil Erosion Service County Surveys, 1934–1937): Quantitative acreage maps of topsoil loss, rainfall anomalies, and tractor-plowed wheat expansion.\n• Source Type 2 (Farm Security Administration Photographs & Captions, e.g., Dorothea Lange, 1936): Visual documentation commissioned by a federal relief agency to build public support for New Deal migrant camps.\n• Source Type 3 (San Joaquin Valley Migrant Oral Histories & Camp Newspapers, 1938–1940): Firsthand family memories of eviction, wage disputes, and camp community life.\n• Source Type 4 (California Associated Farmers Trade Bulletins & County Relief Ledgers, 1937–1939): Agribusiness arguments defending seasonal piece-rate wages alongside county budgets tracking emergency welfare spending.",
    teach:
      "No single source type can answer every dimension of a complex historical or civic question—every record has both distinctive strengths and structural blind spots. If you want to verify how severely drought and deep-plowing stripped Great Plains topsoil, USDA quantitative soil surveys deliver hard ecological evidence that photographs cannot measure; yet those soil tables say nothing about how displaced families endured eviction or organized in California camps, which requires migrant oral histories. Equally important, weighing point of view reveals why an FSA photo series commissioned to rally New Deal funding frames migrants differently than a California growers' trade bulletin defending farm-labor costs. Matching questions to complementary source types lets you corroborate findings across perspectives.",
    guided: {
      prompt: "Consult the Dust Bowl source menu in the stimulus. If your supporting question asks 'Why did California commercial growers resist wage hikes and county relief spending for newly arrived Dust Bowl migrants?', which source pairing is most helpful—and what viewpoint check is needed?",
      choices: [
        "USDA Oklahoma rainfall tables alone, because rainfall inches explain every California county welfare vote directly.",
        "FSA photographs alone, because posed portraits reveal exact county tax budgets and agribusiness balance sheets.",
        "California Associated Farmers bulletins paired with county relief ledgers—recognizing that grower bulletins represent employers' financial interest and must be cross-checked against migrant worker testimony.",
      ],
      correct: 2,
      hint: "Find which source type captures California agribusiness arguments and county welfare spending, and note whose perspective it leaves out.",
    },
    practice: {
      prompt: "A research team investigates 'How did smartphone-location apps affect small-business foot traffic after a downtown street became car-free?' They currently have only a chamber-of-commerce press release opposing the car-free zone. Which additional source types best fill the evidentiary gaps?",
      choices: [
        "A second opinion column written by the same chamber-of-commerce spokesperson repeating the press release.",
        "Municipal sales-tax receipts by corridor, anonymized pedestrian-count data, and interviews with both supportive and skeptical shopkeepers and shoppers.",
        "A nineteenth-century streetcar timetable showing horse-drawn carriage routes from 1892.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific Dust Bowl supporting question to the source type best suited to answer it.",
      pairs: [
        ["How many acres of Oklahoma wheat land lost severe topsoil between 1934 and 1937?", "USDA Soil Erosion Service quantitative surveys"],
        ["How did federal agencies visually frame migrant hardship to persuade Congress to fund relief camps?", "Farm Security Administration (FSA) photographs and captions"],
        ["How did displaced families describe daily camp life, schooling, and wage bargaining in California?", "San Joaquin Valley migrant oral histories and camp newspapers"],
        ["How did California commercial farm employers justify seasonal wages and oppose local welfare outlays?", "Associated Farmers trade bulletins and county relief ledgers"],
      ],
    },
    check: {
      prompt: "What important limitation should a high-school historian note when relying on Farm Security Administration photographs like Dorothea Lange's 1936 portraits?",
      choices: [
        "FSA photos were government-commissioned to highlight distress and build New Deal support, so they cannot alone verify county-wide wages or agribusiness views.",
        "Photographs created during the 1930s are treated strictly as secondary sources by historians because visual media cannot document primary historical settings.",
        "FSA photographers staged fictional scenes outside California agricultural valleys, making federal New Deal photography inadmissible in social-history research.",
      ],
      correct: 0,
    },
    reteach:
      "Before gathering documents, run a 'Fit + Blind-Spot Check' on each source category. Ask two paired questions: (1) 'What specific question can this kind of record actually answer—numbers, lived voice, visual framing, or official policy?' and (2) 'Whose voice or what kind of data does this record structurally miss?' Pairing quantitative records (surveys, budgets) with competing human perspectives (workers, officials, employers) ensures your inquiry rests on triangulated evidence rather than one narrow vantage point.",
    transfer: {
      setting: "Civic environmental-impact audit",
      prompt: "A city youth commission asks 'Did converting an abandoned rail line into a greenway raise neighborhood home values and displace longtime renters?' They obtain a real-estate developer's promotional brochure praising rising property prices. Which source plan best remedies what that brochure misses?",
      choices: [
        "Rely solely on the developer's brochure because rising property values automatically prove no renters were displaced.",
        "Add multi-year county tax-assessment & eviction-filing datasets alongside interviews with longtime tenants, landlords, and neighborhood housing clinics.",
        "Replace the brochure exclusively with an architectural blueprint of the trail's concrete benches.",
      ],
      correct: 1,
    },
    show: {
      prompt: "An inquiry design panel asks you to select useful source types for studying the Dust Bowl migration and explain what each captures and misses. Which response reflects strong C3 source selection?",
      choices: [
        "Use migrant oral histories exclusively for every sub-question—including regional rainfall totals and county tax ledgers—because firsthand family testimony avoids all evidentiary blind spots.",
        "Rely strictly on California grower newsletters and USDA acreage maps while excluding migrant oral histories and FSA photos because personal accounts lack objective historical value.",
        "Pair USDA soil surveys (ecological scale), FSA photos (federal visual framing), migrant oral histories (lived camp voice), and grower bulletins/relief ledgers (employer and fiscal stances), weighing each source's blind spots.",
      ],
      correct: 2,
      rubric: {
        what: "selecting fitting source types for specific inquiry questions while weighing points of view and limitations",
        notYet: "Picks one source type for all questions or accepts a single stakeholder's account without noting what viewpoints or evidence it omits.",
        partly: "Matches several source types to fitting sub-questions accurately, but omits an analysis of viewpoint bias or missing evidence.",
        yes: "Matches distinct source types precisely to specific inquiry questions and clearly evaluates both the unique evidence each provides and the perspectives or data it leaves out.",
      },
    },
  },

  "c3.9-12.d1.q1.enduring-issue": {
    materials: "civic case-study brief on transit facial recognition, constitutional timeline cards (1761 Writs of Assistance, 4th Amendment, 2001 Patriot Act, 2018 Carpenter v. U.S.), and enduring-issue concept map",
    stimulus:
      "Linking a Specific Case Question to an Enduring Issue\n• Specific Case Question: 'Should Metro Transit Police deploy automated facial-recognition cameras at subway turnstiles to locate felony suspects?'\n• Enduring Civic & Constitutional Issue: 'How should a democratic society balance collective public security against individual privacy and protection from warrantless surveillance?'\n• Historical Continuity Across Eras: 1761 colonial opposition to British general 'writs of assistance' -> 1791 Fourth Amendment protection against unreasonable searches -> 1967 Katz v. United States (wiretapping a public phone booth requires a warrant) -> 2018 Carpenter v. United States (police generally need a warrant for historical cell-site location records).",
    teach:
      "An enduring issue is a recurring challenge or tension that societies confront across centuries, even as the technology or political setting transforms. A sharply framed question about today's subway facial-recognition cameras is not just a fleeting gadget debate—it is the newest chapter in a 250-year constitutional tension between collective security and individual privacy from warrantless state surveillance. Connecting a localized case question to an enduring disciplinary issue elevates your inquiry: instead of reacting only to one headline, you can draw analytical standards, legal precedents (like *Katz* and *Carpenter*), and comparative lessons from earlier eras that wrestled with the exact same underlying dilemma.",
    guided: {
      prompt: "Using the stimulus timeline, why does the debate over subway facial-recognition cameras reflect an enduring civic issue rather than a purely new twenty-first-century technical problem?",
      choices: [
        "It resurfaces the recurring constitutional tension between public safety enforcement and individual protection against warrantless surveillance seen from 1761 writs of assistance through Fourth Amendment rulings like Katz and Carpenter.",
        "Subway turnstiles and facial-recognition algorithms were first invented during the 1791 ratification debates over the Bill of Rights.",
        "Once the Supreme Court decided Katz v. United States in 1967, all privacy debates ended permanently across every technology.",
      ],
      correct: 0,
      hint: "Look at the enduring issue stated in the second bullet and trace how the four historical precedents in the third bullet revisit that same balance.",
    },
    practice: {
      prompt: "A student asks: 'Should the Federal Trade Commission break up an online marketplace that owns both the dominant e-commerce platform and its own private-label brands competing against independent sellers?' Which enduring economic and civic issue does this question reflect?",
      choices: [
        "Whether municipal zoning boards should permit neighborhood coffee shops to stay open past midnight on federal holiday weekends.",
        "How democracies regulate concentrated market power to preserve open competition and protect smaller sellers—spanning 1890s railroad trusts to modern digital platforms.",
        "Whether individual state treasurers should issue separate commemorative coins alongside U.S. Mint currency during fiscal downturns.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific contemporary inquiry question to the broader enduring issue in social studies it illustrates.",
      pairs: [
        ["Should transit police run real-time facial-recognition scans on subway commuters?", "Balancing collective security against individual privacy and civil liberties"],
        ["Should Congress require large online platforms to separate marketplace hosting from selling rival house brands?", "Regulating concentrated market power versus preserving open competition"],
        ["Should upstream Colorado River states cut agricultural irrigation to preserve drinking water for downstream cities?", "Allocating scarce shared resources across competing jurisdictions"],
        ["Should a state legislature require social-media companies to verify users' ages before accessing public forums?", "Weighing youth safety regulations against free-expression rights"],
      ],
    },
    check: {
      prompt: "What makes an issue genuinely 'enduring' in history, civics, geography, or economics?",
      choices: [
        "It occurred once in a single decade, was solved completely by one statute, and never appeared in another country.",
        "It can be answered permanently by looking up one date or population statistic in an almanac.",
        "It persists across different historical periods and places because competing human values, scarce resources, or power relationships continually recreate the underlying dilemma.",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Zoom-Out Ladder' to test any case-specific inquiry question. On the bottom rung, write your concrete, dated question ('Should Metro Transit use facial-recognition cameras at subway gates?'). Now strip away the specific gadget, city name, and year, and climb one rung higher to ask: 'What permanent tug-of-war of values or power sits underneath this dispute?' Here it is public security versus protection from warrantless surveillance. Confirm it is truly enduring by naming at least two earlier historical eras—like 1761 writs of assistance and 1967 phone wiretaps—where people fought over that exact same tug-of-war.",
    transfer: {
      setting: "Model Congress bill drafting",
      prompt: "In Model Congress, your committee debates a bill restricting foreign-owned agricultural firms from buying farmland near U.S. aquifers and military installations. To frame your opening speech around an enduring issue, which historical connection is strongest?",
      choices: [
        "Link the bill to the enduring tension between open global capital investment and national resource sovereignty—echoing earlier debates over foreign stakes in U.S. railroads, broadcast stations, and ports.",
        "Argue that cross-border farmland investment began strictly after 2020, meaning lawmakers should evaluate it as a unique modern dispute unrelated to earlier sovereignty debates.",
        "Focus the entire committee debate on comparing specific drip-irrigation hardware models rather than examining foreign ownership or resource-security precedents.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Show how the specific question on Metro Transit facial-recognition cameras reflects an enduring issue in civics and constitutional law, grounding your answer in historical continuity.",
      choices: [
        "Facial recognition is strictly a software accuracy problem disconnected from constitutional history because the Fourth Amendment applies only to paper letters and wooden homes.",
        "Transit facial recognition reflects the enduring tension between public security and protection from warrantless surveillance—continuing a constitutional arc from 1761 writs of assistance and the Fourth Amendment through Katz (1967) and Carpenter (2018).",
        "Enduring civic issues apply solely to national defense treaties and congressional taxation, so municipal transit surveillance disputes cannot link to historical constitutional principles.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how a specific case inquiry question connects to an enduring disciplinary issue across time",
        notYet: "Treats the specific question as an isolated current event or names a vague theme without explaining the recurring tension.",
        partly: "Names a fitting enduring issue for the case question, but omits historical continuity or does not explain why the tension recurs.",
        yes: "Clearly articulates the enduring underlying tension reflected in the specific case and demonstrates its persistence using concrete precedents across historical periods.",
      },
    },
  },

  // =========================================================================
  // PART 3: C3 DIMENSION 2 — CIVICS & CONSTITUTIONAL INSTITUTIONS (13 skills; skills 20–25 in Batch 2)
  // =========================================================================

  "c3.9-12.d2.civ.1": {
    materials: "Pacific Northwest multi-jurisdiction watershed map, federal/state/tribal/local/international authority matrix, and U.S. v. Washington (Boldt Decision) brief",
    stimulus:
      "Multi-Level Institutional Jurisdiction — Columbia River & Puget Sound Salmon Watershed\n• Local Municipal Government: Enforces city stormwater-runoff ordinances, residential setback zoning, and neighborhood culvert repairs.\n• State Government: Issues state water-quality permits, operates state highway culverts, and manages sport-fishing licenses within state borders.\n• Sovereign Tribal Nations: Exercise inherent sovereign authority and federal treaty-reserved fishing rights (upheld in United States v. Washington, 1974), co-managing salmon harvests and habitat restoration on equal footing with states.\n• National Federal Government: Army Corps of Engineers operates major hydroelectric dams; NOAA Fisheries enforces the federal Endangered Species Act across interstate rivers.\n• International Institution: The U.S.–Canada Pacific Salmon Commission coordinates cross-border ocean harvest ceilings under the 1985 Pacific Salmon Treaty.",
    teach:
      "Public problems rarely respect neat jurisdictional fences, so civic competence requires knowing which public body holds legal authority—and why complex issues require multi-level coordination. Under U.S. federalism and international law, authority is distributed across five distinct tiers: local municipalities handle neighborhood land use and stormwater, states regulate intrastate licensing and state highways, sovereign Tribal nations hold inherent self-governance and binding federal treaty rights rather than acting as subdivisions of states, the federal government regulates interstate rivers and endangered species, and international treaty bodies manage cross-border resources like migrating Pacific salmon. Misidentifying the right jurisdiction sends citizens lobbying an office that lacks legal power to act.",
    guided: {
      prompt: "Using the Pacific Northwest watershed stimulus, why must state fishery agencies co-manage salmon harvests with sovereign Tribal nations rather than setting all rules unilaterally?",
      choices: [
        "Municipal city councils delegated their neighborhood stormwater zoning directly to international treaty commissions.",
        "Tribal nations hold inherent sovereignty and binding federal treaty-reserved fishing rights—upheld in United States v. Washington (1974)—making them co-equal sovereign partners rather than state subdivisions.",
        "State governments have zero legal jurisdiction over state highways or sport-fishing permits inside their own borders.",
      ],
      correct: 1,
      hint: "Read the third bullet carefully to distinguish sovereign Tribal treaty authority from municipal or state agency authority.",
    },
    practice: {
      prompt: "Residents notice polluted stormwater draining off a newly paved suburban shopping-center lot into a creek feeding an interstate salmon river. Which sequence accurately directs action across the appropriate public bodies?",
      choices: [
        "Petition the United Nations Security Council and the U.S.–Canada Salmon Commission to rewrite the municipality's private shopping-center parking ordinance.",
        "Request that the U.S. Army Corps of Engineers revoke retail store business licenses inside the plaza and take over local municipal road paving.",
        "Engage city planners on local stormwater zoning, state regulators on discharge permits, and—if federally listed salmon habitat is harmed—NOAA Fisheries and Tribal co-managers.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each public authority or action in the Pacific Northwest salmon watershed to the correct level of civic and political institution.",
      pairs: [
        ["Requiring permeable pavement and stormwater retention on local shopping-center lots", "Local municipal government"],
        ["Exercising treaty-reserved fishing rights and co-managing harvests under United States v. Washington", "Sovereign Tribal nation"],
        ["Enforcing the Endangered Species Act and operating interstate federal hydroelectric dams", "National federal government"],
        ["Negotiating ocean salmon catch allocations between Seattle and British Columbia fleets under the 1985 treaty", "International institution"],
      ],
    },
    check: {
      prompt: "Why do major environmental and infrastructure disputes—like salmon migration, wildfire smoke, or interstate bridges—frequently involve multiple overlapping governments simultaneously?",
      choices: [
        "Ecosystems and economies cross legal borders while federalism and treaties divide zoning, state permits, Tribal rights, interstate commerce, and international diplomacy across separate bodies.",
        "The U.S. Constitution grants every municipal mayor identical legal authority to sign binding foreign treaties and operate federal interstate hydroelectric dams.",
        "State environmental agencies lose all jurisdiction over intrastate waterways whenever a city builds a municipal stormwater pipe or issues local land-use permits.",
      ],
      correct: 0,
    },
    reteach:
      "Picture public authority as five nested and interlocking rings: Local (streets, schools, zoning), State (highways, state licenses, intrastate law), Tribal (inherent sovereign nations with federal treaty standing, parallel to states rather than beneath them), National (interstate commerce, federal agencies, military, treaties), and International (bilateral commissions and multilateral agreements). Before proposing a civic solution, ask: 'Which ring holds legal authority over this lever—and do two or more rings need to coordinate?'",
    transfer: {
      setting: "Regional pandemic-response review",
      prompt: "During an infectious-disease outbreak crossing the U.S.–Mexico border, a local school board decides mask/ventilation protocols, a state health department runs licensing and hospital surge transfers, the CDC issues national quarantine guidance, and the World Health Organization shares global genomic alerts. What institutional principle does this illustrate?",
      choices: [
        "The World Health Organization directly operates every American local school-ventilation system.",
        "Local school boards hold exclusive authority to close international border crossings and negotiate cross-border customs treaties.",
        "Distinct local, state, national, and international institutions carry specialized legal powers and responsibilities that must coordinate when a public-health problem crosses borders.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civic briefing asks you to distinguish powers across local, state, tribal, national, and international bodies using the Pacific Northwest salmon case and explain why more than one institution must act. Which response is accurate?",
      choices: [
        "Cities handle local stormwater zoning, states issue water permits, sovereign Tribal nations co-manage via federal treaties, federal agencies run dams/ESA rules, and the U.S.–Canada Commission sets ocean quotas—requiring multi-level coordination across migrating salmon habitat.",
        "The U.S.–Canada Pacific Salmon Commission directly manages city stormwater paving, state sport-fishing licenses, federal hydroelectric dam turbines, and sovereign Tribal elections under one unified international municipal charter.",
        "Only local city councils hold legal jurisdiction over Pacific salmon populations because riverbeds run alongside municipal streets, leaving state agencies, Tribal treaty bodies, and federal regulators with purely advisory roles.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing powers of local, state, tribal, national, and international institutions and explaining multi-body coordination",
        notYet: "Assigns powers to a mismatched level of government, treats Tribal nations as state subdivisions, or assumes one body holds total authority.",
        partly: "Correctly distinguishes three or four institutional tiers, but omits Tribal sovereignty or does not explain why cross-boundary problems require multiple bodies.",
        yes: "Accurately distinguishes powers across all five tiers—including Tribal sovereignty—and clearly explains why complex public issues involve coordinated multi-level action.",
      },
    },
  },

  "c3.9-12.d2.civ.10": {
    materials: "city short-term rental hearing transcript excerpts, stakeholder-interest disclosure sheet, and constitutional rights-test checklist",
    stimulus:
      "City Council Hearing Dossier — Proposed Ordinance Restricting Short-Term Vacation Rentals\n• Homeowner Maya (owns a home with a basement apartment listed 180 nights/year): Earns $16,000/year in short-term rental income to offset her mortgage; urges the council to reject any limits to protect her property revenue.\n• Tenant Devon (rents a two-bedroom apartment in the same neighborhood): Faces a 28% lease increase after six neighboring duplexes converted to tourist rentals; urges an immediate total ban on all short-term rentals without grandfathering or notice.\n• Small-Business Owner Rosa (runs a neighborhood bakery near the historic district): Relies on weekend tourist foot traffic; proposes capping investor-owned whole-house conversions while permitting owner-occupied basement units after a public notice-and-hearing period.",
    teach:
      "Personal interests are not automatically unethical in a democracy—having a direct material stake in rent, mortgage payments, or a neighborhood business is often what motivates residents to participate and brings vital ground-level facts into public debate. The civic challenge is recognizing when your own self-interest starts crowding out impartial democratic principles like equal protection, due process, and fairness to neighbors whose stakes differ from yours. Applying civic virtue means disclosing your stake transparently, listening to competing perspectives, and testing any proposed policy with a reversibility check: does this rule follow fair, transparent procedures and respect others' legitimate rights even when it does not hand me 100% of my private preference?",
    guided: {
      prompt: "Analyze the three stakeholders in the stimulus hearing dossier. Why is Rosa's proposal stronger under democratic principles of fairness and due process than either Maya's total rejection of rules or Devon's instant no-notice ban?",
      choices: [
        "Rosa owns zero property or business in the neighborhood, proving that residents with personal economic stakes should be barred from testifying at city council meetings.",
        "Rosa's proposal bans all long-term residential leases so every neighborhood block converts into seasonal tourist hotels.",
        "While acknowledging her bakery's stake in visitors, Rosa distinguishes commercial whole-house conversions driving displacement from owner-occupied units and includes procedural notice and a public hearing.",
      ],
      correct: 2,
      hint: "Compare how each speaker handles competing neighbors' stakes and due-process notice—not simply who benefits financially.",
    },
    practice: {
      prompt: "A high-school student serves on a municipal youth advisory board reviewing a proposed 10 PM curfew for city skateparks. She lives across the street from a noisy skatepark and personally wants silence by 8 PM, while teen skaters who work after-school shifts rely on lighted 8–10 PM hours. How should she apply civic virtues and democratic principles responsibly?",
      choices: [
        "Disclose her stake as an adjacent resident, weigh both neighbors' quiet-enjoyment interest and working teens' equal public-park access, and explore balanced options like sound barriers or a 9:30 PM lighting cutoff.",
        "Hide the fact that she lives across the street and push through an immediate 7 PM closure without allowing skatepark users to speak.",
        "Resign from all civic participation permanently because citizens are never allowed to care about policies affecting their own neighborhood.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each civic behavior during a contentious public debate as constructive disclosure and rights-balancing, or narrow self-interest overriding democratic principles.",
      pairs: [
        ["Stating one's financial stake openly at a hearing before proposing a rule with fair notice and appeals for all parties", "Constructive disclosure and rights-balancing"],
        ["Demanding an immediate ban without prior notice or hearing solely because it maximizes one's own side's short-term gain", "Self-interest overriding due process"],
        ["Testing whether a speech or zoning rule would still feel just if applied equally to groups one disagrees with", "Constructive disclosure and rights-balancing"],
        ["Blocking rival neighborhood residents from speaking at an open public forum to protect one's commercial advantage", "Self-interest overriding democratic rights"],
      ],
    },
    check: {
      prompt: "What is the proper role of personal interests and lived perspectives inside a healthy constitutional democracy?",
      choices: [
        "Personal interests must be eliminated entirely by forbidding anyone affected by a law from voting or commenting on it.",
        "Personal interests legitimately surface real-world stakes and perspectives, provided participants disclose conflicts honestly and test proposed rules against equal rights and impartial procedures.",
        "Personal interests should dictate policy directly to whichever group holds the largest financial stake, regardless of constitutional rights.",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Mirror & Rulebook Check' whenever you have a personal stake in a public debate. First, look in the mirror and name your own interest honestly ('I earn rental income here' or 'My rent jumped 28%'). Second, open the democratic rulebook and ask two questions: (1) Would this rule give everyone fair notice, equal voice, and due process? (2) Would I still defend this procedure if my personal position were reversed? Naming your stake keeps you honest; applying the rulebook keeps public law fair to everyone.",
    transfer: {
      setting: "School newspaper editorial policy board",
      prompt: "You edit the school newspaper and want the principal to approve unlimited student editorial autonomy; meanwhile, a peer club whose fundraising mistakes your paper criticized asks the board to let clubs veto critical articles before publication. Applying impartial democratic principles, which editorial standard best separates private preference from fair rights?",
      choices: [
        "Let the newspaper publish unverified rumors about rival clubs while forbidding rival clubs from submitting letters to the editor.",
        "Establish a uniform written standard protecting independent reporting on public school affairs while guaranteeing every criticized party advance right-of-reply and prompt factual corrections.",
        "Grant every club president unilateral censorship power over any article mentioning their group.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A civic ethics seminar asks you to analyze how personal interests should—and should not—operate in the stimulus's short-term rental hearing. Which analysis is most balanced and rigorous?",
      choices: [
        "Because Maya, Devon, and Rosa all hold financial stakes in the neighborhood, the city council should disqualify all three from testifying and draft the zoning ordinance strictly through non-resident consultants.",
        "Devon's immediate no-notice ban is automatically fairest under democratic majority rule because renters outnumber homeowners in the district, eliminating any due-process claim for existing property owners.",
        "Personal stakes surface vital facts on mortgages, rent displacement, and local commerce, yet democratic principles require disclosing conflicts and crafting fair-notice rules—distinguishing investor conversions from owner-occupied units—that protect everyone's due process.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how personal interests legitimately inform civic debate while checking proposed rules against democratic principles and others' rights",
        notYet: "Treats personal interest as either totally disqualifying or as sole justification to ignore fairness and others' rights.",
        partly: "Identifies stakeholders' personal interests clearly, but only loosely connects them to procedural fairness, disclosure, or equal rights.",
        yes: "Recognizes how lived personal stakes supply vital civic information while demonstrating how disclosure, impartiality, and due-process/equal-rights checks prevent self-interest from harming others.",
      },
    },
  },

  "c3.9-12.d2.civ.11": {
    materials: "three-procedure comparison table (agency notice-and-comment, emergency executive order, bicameral committee markup), Administrative Procedure Act summary, and civic-purpose evaluation rubric",
    stimulus:
      "Comparative Governmental Decision Procedures & Their Civic Purposes\n• Procedure A — Federal/State Notice-and-Comment Rulemaking: An expert agency publishes a proposed regulation (e.g., drinking-water arsenic limit), opens a 60-day public docket for technical and citizen input, must publish written responses to significant objections, and faces judicial review if it acts arbitrarily. (Strength: expertise + documented public access; Trade-off: takes 1–3 years.)\n• Procedure B — Emergency Executive Order: A governor or president issues immediate operational directives during a hurricane or chemical spill without prior legislative hearings; bounded by statutory emergency powers, sunset deadlines, and subsequent legislative or court review. (Strength: rapid crisis response; Trade-off: minimal upfront deliberation.)\n• Procedure C — Bicameral Legislative Committee Markup & Floor Vote: Elected representatives from diverse districts hold hearings, negotiate amendments across two chambers, and pass public statutes by recorded roll-call votes. (Strength: broad democratic legitimacy and accountability at the ballot box; Trade-off: slow compromise and potential gridlock.)",
    teach:
      "Governments do not rely on one single decision-making procedure because different civic purposes—speed in an emergency, technical precision, broad public participation, and electoral accountability—pull in competing directions. Evaluating a procedure means asking what civic purpose it is designed to achieve and testing whether its actual rules deliver on that promise. Notice-and-comment rulemaking prioritizes technical soundness and transparent public access over speed; emergency executive orders prioritize rapid crisis protection while relying on sunset limits and judicial checks for accountability; and bicameral legislative markup prioritizes broad geographic representation and recorded electoral accountability even at the cost of slower bargaining.",
    guided: {
      prompt: "Compare Procedures A, B, and C in the stimulus. Which civic purpose does notice-and-comment rulemaking (Procedure A) achieve better than an emergency executive order (Procedure B), and at what trade-off?",
      choices: [
        "Notice-and-comment rulemaking delivers documented public access, expert vetting, and written agency accountability before a rule takes effect, trading away the immediate speed needed during an active disaster.",
        "Notice-and-comment rulemaking executes within two hours of a hurricane landfall without needing public dockets or judicial review.",
        "Notice-and-comment rulemaking lets voters elect individual chemical engineers directly onto the Supreme Court.",
      ],
      correct: 0,
      hint: "Compare the stated strengths and trade-offs of Procedure A (60-day public docket, written responses, 1–3 years) with Procedure B (immediate crisis action, minimal upfront deliberation).",
    },
    practice: {
      prompt: "A state governor uses an emergency executive order—designed for 30-day natural-disaster relief—to permanently rewrite statewide public-school graduation requirements for the next ten years without legislative hearings or public comment. Evaluating this procedure by its civic purpose, what critique is sharpest?",
      choices: [
        "Executive orders are always constitutional for permanent curriculum changes because speed matters more than representation in education policy.",
        "Bicameral legislatures are legally prohibited from debating high-school graduation standards under state constitutions.",
        "Applying an emergency-speed procedure to a long-term non-emergency policy bypasses legislative representation, public notice, and transparent stakeholder vetting—violating the accountability purpose of permanent rulemaking.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each public decision scenario to the governmental procedure best aligned with its primary civic purpose.",
      pairs: [
        ["Ordering mandatory highway evacuations and National Guard shelter setup six hours before a Category 4 hurricane", "Emergency executive order (rapid crisis protection)"],
        ["Setting nationwide industrial limits on PFAS chemicals in municipal tap water using toxicology input and public testimony", "Notice-and-comment agency rulemaking (technical vetting + public access)"],
        ["Enacting a ten-year state income-tax overhaul and statewide infrastructure bond package", "Bicameral legislative markup and recorded vote (broad democratic legitimacy)"],
        ["Auditing whether an agency ignored thousands of documented scientific objections before finalizing a pollution rule", "Judicial review under administrative law (procedural accountability)"],
      ],
    },
    check: {
      prompt: "A city school board schedules its sole public hearing on closing three neighborhood high schools for 10:00 AM on a Tuesday with 18 hours' advance notice and limits speakers to 30 seconds each. Judging this procedure by its civic purpose, why does it fall short?",
      choices: [
        "Open-meeting hearings are intended strictly for board staff rather than parents, students, or neighborhood taxpayers.",
        "Although a meeting technically occurred, short notice and weekday work-hour timing obstruct meaningful public access and accountability for working families affected by the closure.",
        "State open-meeting laws require every school-closure vote to occur exclusively through secret unsigned ballots.",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any government procedure using a four-point civic scorecard: Access (can ordinary affected people realistically participate?), Transparency (are reasons and votes on the public record?), Expertise/Fit (does it match crisis urgency versus long-term technical complexity?), and Accountability (can voters, legislatures, or courts correct abuse?). When a body uses a crisis tool for permanent law—or hides a public hearing behind 18 hours' notice—the procedure undermines the very civic purpose it claims to serve.",
    transfer: {
      setting: "Municipal charter reform commission",
      prompt: "A city charter commission debates two ways to revise residential zoning maps: Option 1 lets the planning director issue immediate map changes by memo; Option 2 requires 45 days of multilingual neighborhood mailers, evening hearings, written impact replies, and a recorded city-council vote. Which civic evaluation best guides the commission?",
      choices: [
        "Option 1 maximizes public participation and accountability because memos avoid slow neighborhood feedback.",
        "Both options provide identical democratic accountability because planning directors are elected in citywide races every six months.",
        "Because zoning permanently reshapes housing access and property rights with no emergency deadline, Option 2 far better serves transparency, equitable access, and electoral accountability.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two governmental decision procedures from the stimulus and evaluate how effectively each fulfills its intended civic purpose. Which response demonstrates high-school civic analysis?",
      choices: [
        "Notice-and-comment rulemaking delivers expert vetting and public access via open dockets, written agency replies, and court review (trading away speed), whereas emergency executive orders deliver rapid crisis action bounded by sunset deadlines and subsequent oversight.",
        "Emergency executive orders and bicameral legislative committees operate identically in practice because both mandate 60-day scientific comment windows, agency impact logs, and two-chamber roll-call votes prior to taking effect.",
        "Bicameral legislative markup exists primarily to execute immediate hurricane evacuations during severe weather, while federal notice-and-comment rulemaking replaces elected congressional statutes across all domestic policy.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating governmental decision-making procedures across levels by the civic purposes and trade-offs they achieve",
        notYet: "Describes government branches generally without comparing decision procedures or evaluating access, speed, and accountability.",
        partly: "Compares two procedures accurately, but states only steps without judging which civic purposes each advances or trades off.",
        yes: "Compares multiple governmental procedures with concrete mechanisms and evaluates clearly how well each achieves civic purposes such as access, accountability, expertise, or crisis responsiveness.",
      },
    },
  },

  "c3.9-12.d2.civ.12": {
    materials: "legal-strategy case cards (municipal housing-code enforcement, Brown v. Board of Education 1954, state occupational-licensing repeal), statutory vs. constitutional pathway diagram",
    stimulus:
      "Using Laws vs. Challenging Laws to Address Public Issues\n• Pathway 1 — Enforcing Existing Law: Tenants in a neglected apartment complex document chronic heat shutoffs and mold, then invoke the city's existing Warranty of Habitability ordinance in housing court to compel repairs and rent escrow.\n• Pathway 2 — Challenging an Unconstitutional Law Through Courts: In Brown v. Board of Education (1954), NAACP Legal Defense Fund attorneys and Black families challenged state-mandated school-segregation statutes under the Fourteenth Amendment's Equal Protection Clause, winning a Supreme Court ruling invalidating 'separate but equal' in public schools.\n• Pathway 3 — Repealing or Amending Law Through Legislatures & Ballots: Barbering apprentices and small-salon owners lobby state legislators and testify with interstate safety comparisons to reduce an outdated 2,100-hour state licensing statute to 1,000 hours, lowering job-entry barriers lawfully without claiming the old law violated the U.S. Constitution.",
    teach:
      "Citizens engage with the law in two fundamentally different ways—sometimes enforcing a good law already on the books, and sometimes challenging a harmful, outdated, or unconstitutional law so the rule itself changes. When a municipal landlord ignores heating standards, tenants use existing legal tools (code inspections, housing court, civil enforcement) rather than trying to rewrite the Constitution. When a statute violates fundamental constitutional guarantees, litigants like the plaintiffs in *Brown v. Board of Education* challenge the law in court through judicial review. And when a law is constitutional yet unwise or outdated—like excessive occupational licensing hours—citizens pursue statutory amendment or repeal through legislatures or state ballot initiatives.",
    guided: {
      prompt: "Compare the three legal pathways in the stimulus. Why did the barbering apprentices pursue legislative amendment (Pathway 3) rather than filing a federal Fourteenth Amendment challenge like Brown v. Board (Pathway 2)?",
      choices: [
        "State legislators have no authority to modify state licensing hours unless the U.S. Supreme Court first strikes down the statute.",
        "Excessive licensing hours were an outdated policy choice rather than a violation of constitutional equal protection, making legislative amendment—not constitutional invalidation—the appropriate lever to change the law.",
        "Occupational licenses are enforced exclusively by neighborhood housing courts under municipal habitability ordinances.",
      ],
      correct: 1,
      hint: "Contrast an unconstitutional law (violating the Fourteenth Amendment) with a constitutional yet outdated state policy statute.",
    },
    practice: {
      prompt: "Workers at a regional warehouse discover their employer has systematically withheld legally mandated overtime pay already required by the federal Fair Labor Standards Act (FLSA). Which legal pathway directly fits their situation?",
      choices: [
        "Use and enforce the existing federal statute by filing a Department of Labor wage-and-hour complaint or civil back-pay suit.",
        "Campaign for a constitutional amendment repealing the Fair Labor Standards Act so overtime rules vanish.",
        "Ask the Supreme Court to declare overtime pay unconstitutional under the First Amendment.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each citizen action by whether it uses an existing law, challenges a law in court as unconstitutional, or seeks legislative/ballot statutory change.",
      pairs: [
        ["Tenants invoking a municipal Warranty of Habitability ordinance in housing court to force boiler repairs", "Using and enforcing an existing law"],
        ["NAACP attorneys and families challenging segregated-school statutes under the Fourteenth Amendment in Brown v. Board", "Challenging a law's constitutionality in court"],
        ["Small-business apprentices lobbying state lawmakers to cut an outdated 2,100-hour licensing mandate to 1,000 hours", "Amending or repealing a statute through legislative action"],
        ["Disabled transit riders filing an ADA accessibility enforcement complaint when a city installs stairs without an elevator", "Using and enforcing an existing law"],
      ],
    },
    check: {
      prompt: "Why did civil-rights activists in the 1950s and 1960s pair court challenges like Brown v. Board of Education with sustained federal legislative campaigns (the Civil Rights Act of 1964 and Voting Rights Act of 1965)?",
      choices: [
        "Supreme Court constitutional decisions bind only federal buildings in Washington, D.C., leaving state public schools legally exempt until Congress passes a second amendment.",
        "Congress cannot introduce federal civil-rights legislation unless every state governor first enacts an identical county desegregation ordinance through local courts.",
        "Court rulings struck down unconstitutional state segregation laws, while federal statutes supplied nationwide enforcement tools, funding conditions, and remedies against resistance.",
      ],
      correct: 2,
    },
    reteach:
      "When someone wants a public problem solved through law, run a quick three-question triage. Question 1: 'Is there already a solid law on the books that just isn't being enforced?' -> Use and enforce it (agency complaint, court order, legal aid). Question 2: 'Does the law itself violate constitutional rights?' -> Challenge it through judicial review (often backed by organized civil resistance). Question 3: 'Is the law legally permissible under the Constitution, just bad or outdated policy?' -> Change it through legislative lobbying, testimony, or a voter ballot initiative.",
    transfer: {
      setting: "State youth-rights legal clinic",
      prompt: "A state passes a statute barring teenagers aged 16–17 from peacefully gathering in groups larger than three on public sidewalks outside city hall to protest climate policy. Legal advocates believe the rule violates the First Amendment's right to peaceably assemble. Which strategy best targets that specific legal defect?",
      choices: [
        "Challenge the statute's constitutionality in state or federal court under the First and Fourteenth Amendments while also lobbying state lawmakers to repeal it.",
        "Enforce the anti-gathering statute more strictly against city-hall employees so teenagers gain equal treatment.",
        "File a municipal housing-code inspection request to repair city hall's heating system.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Trace how citizens both use existing laws and challenge laws to resolve public problems, citing concrete examples from the stimulus. Which explanation accurately distinguishes all three legal routes?",
      choices: [
        "Citizens use laws solely through passive compliance with municipal ordinances, while altering outdated state rules requires waiting for federal courts to rewrite every local housing and licensing statute automatically.",
        "Citizens enforce existing laws where rights already apply (tenants invoking city habitability ordinances), challenge unconstitutional laws in court (Brown v. Board under the 14th Amendment), and amend outdated policy statutes via legislatures (revising state licensing hours).",
        "Tenants in housing court invoke the Fourteenth Amendment to strike down habitability ordinances, whereas NAACP attorneys in Brown v. Board lobbied state licensing boards to adjust commercial barbering training hours.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how citizens both enforce existing laws and challenge unconstitutional or outdated laws across levels",
        notYet: "Blurs enforcing an existing law with overturning one, or leaves out the distinction between judicial constitutional challenges and legislative statutory change.",
        partly: "Explains two of the three pathways accurately with examples, but leaves out either enforcement, constitutional litigation, or legislative amendment.",
        yes: "Distinguishes enforcing existing law, challenging unconstitutional law via courts, and amending/repealing policy statutes via legislatures/ballots, supported by concrete examples.",
      },
    },
  },

  "c3.9-12.d2.civ.14": {
    materials: "three-era civic-change timeline (1910s Women's Suffrage, 1990 ADA Capitol Crawl, contemporary civic open-data/air-sensor coalitions), strategy-comparison chart",
    stimulus:
      "Historical, Contemporary, and Emerging Routes to Lasting Civic Change\n• Historical Route (1910s Women's Suffrage Movement): Combined state-by-state voting-rights victories (Western states first), mass parades, White House picketing (National Woman's Party), and disciplined congressional lobbying (NAWSA) to ratify the Nineteenth Amendment (1920)—though many Black, Indigenous, and Asian American women still faced racial disfranchisement requiring later struggles.\n• Contemporary Route (1990 Americans with Disabilities Act): Cross-disability coalitions blended years of bipartisan legislative drafting with dramatic nonviolent direct action—the March 1990 'Capitol Crawl,' where dozens of activists left wheelchairs to climb the U.S. Capitol steps—securing enforceable federal civil-rights standards for transit, workplaces, and public spaces.\n• Emerging Route (21st-Century Civic Data & Participatory Transparency): Neighborhood environmental-justice coalitions deploy low-cost calibrated air-quality sensors, publish open-source pollution maps, file digital public-records (FOIA) requests, and pair data portals with participatory municipal budgeting to redirect city clean-air investments.",
    teach:
      "Societies rarely change through one isolated viral moment; durable protection of rights and the common good almost always blends institutional strategy with sustained public pressure—and those repertoires evolve across eras. Comparing the 1910s suffrage movement, the 1990 Americans with Disabilities Act coalition, and twenty-first-century civic open-data movements reveals both continuity and innovation. Every era required coalition-building, public visibility, and concrete legal or budgetary mechanisms to lock gains into lasting rules; yet emerging digital tools—open municipal budget portals, crowdsourced environmental sensors, and coordinated online FOIA requests—now let local residents generate independently verifiable evidence faster, even as real institutional follow-through remains essential to turn online attention into enduring rights.",
    guided: {
      prompt: "Compare the 1910s suffrage campaign and the 1990 ADA movement in the stimulus. What shared strategic combination helped both campaigns secure lasting nationwide legal protections?",
      choices: [
        "Both relied strictly on private legal briefs submitted to appellate judges while intentionally avoiding public visibility or congressional coalition-building.",
        "Both rejected binding federal statutes altogether and sought voluntary corporate charity pledges from state chambers of commerce instead.",
        "Both combined sustained legislative organizing with visible nonviolent direct action (picketing and parades; the Capitol Crawl) to secure binding federal law.",
      ],
      correct: 2,
      hint: "Look across the first two bullets to spot the two tactics—inside institutional lawmaking and outside public action—that both movements combined.",
    },
    practice: {
      prompt: "A neighborhood environmental coalition deploys 40 calibrated particulate-matter sensors along a diesel truck corridor and publishes real-time air-quality maps online. Based on the emerging civic-change model in the stimulus, what additional step turns that crowdsourced data into lasting public-policy change?",
      choices: [
        "Stopping all activity once the sensor dashboard receives 5,000 social-media likes, assuming city truck routes will change automatically.",
        "Presenting the verified sensor dataset alongside FOIA freight-permit records at city council and state environmental hearings to secure binding truck-rerouting rules and funded clean-air retrofits.",
        "Keeping the sensor readings private so municipal officials and port regulators never learn where diesel spikes occur.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each civic-change tactic to its era and primary mechanism for protecting rights or advancing the common good.",
      pairs: [
        ["State-by-state suffrage wins paired with White House picketing to win the 1920 Nineteenth Amendment", "Historical constitutional-amendment coalition"],
        ["Cross-disability legislative drafting paired with the 1990 Capitol Crawl direct action", "Contemporary federal civil-rights statutory coalition"],
        ["Neighborhood air-quality sensor networks combined with open-data portals and digital FOIA filings", "Emerging civic-data and transparency advocacy"],
        ["Municipal participatory budgeting platforms letting residents propose and vote on neighborhood capital projects", "Emerging participatory-governance mechanism"],
      ],
    },
    check: {
      prompt: "Why does the stimulus note that the 1920 Nineteenth Amendment still left many Black, Indigenous, and Asian American women barred from voting until later reforms (such as the 1924 Indian Citizenship Act, 1952 naturalization changes, and the 1965 Voting Rights Act)?",
      choices: [
        "Lasting civic change often unfolds across cumulative legal battles—showing why evaluating any historical reform requires checking whose rights were actually secured in practice and who remained excluded.",
        "The Nineteenth Amendment applied exclusively to elections inside Western territories and had no effect in Eastern states.",
        "Ratifying a constitutional amendment automatically repeals all previous state citizenship and registration statutes overnight.",
      ],
      correct: 0,
    },
    reteach:
      "Compare routes to civic change across eras using a two-column lens: 'Spark & Evidence' (how people make a problem impossible to ignore—suffrage parades, the ADA Capitol Crawl, or neighborhood air-sensor maps) and 'Institutional Lock-In' (how people turn pressure into durable rights—constitutional amendments, enforceable statutes like the ADA, or municipal budget mandates). Digital tools have revolutionized the first column, but durable progress still depends on connecting public pressure to binding legal or budgetary change.",
    transfer: {
      setting: "Youth civic-innovation forum",
      prompt: "A student group argues that launching a viral hashtag campaign is a complete replacement for attending city-council hearings or drafting policy ordinances. Drawing on historical, contemporary, and emerging civic-change evidence, how should you evaluate that claim?",
      choices: [
        "Agree completely—historically, neither the suffrage movement nor the ADA campaign ever engaged legislators or formal rulemaking bodies.",
        "Explain that digital campaigns accelerate awareness and mobilization rapidly, yet lasting rights and resource shifts still require pairing public pressure with enforceable institutional action like ordinances, statutes, or budgets.",
        "Reject all online tools as useless because digital open-data portals have never influenced municipal environmental or transit policy.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare one historical, one contemporary, and one emerging route to civic change from the stimulus, judging how each advanced rights or a shared community need. Which synthesis is strongest?",
      choices: [
        "Historical campaigns relied purely on armed revolts without legislative work, contemporary movements rely strictly on federal lawsuits, and emerging groups rely solely on anonymous web polls without municipal engagement.",
        "The Nineteenth Amendment, the 1990 Americans with Disabilities Act, and neighborhood air-quality sensor networks all generated public headlines without achieving binding statutory rights or altered city infrastructure spending.",
        "1910s suffragists paired picketing and lobbying to win the Nineteenth Amendment (though racial barriers persisted); 1990 ADA coalitions joined drafting with the Capitol Crawl for binding disability rights; and emerging groups link air sensors and FOIA portals to local budgets.",
      ],
      correct: 2,
      rubric: {
        what: "comparing historical, contemporary, and emerging routes to civic change and judging their impact on rights and the common good",
        notYet: "Describes only one era of civic action or ignores how strategies connect public action to enduring legal or community outcomes.",
        partly: "Compares examples across two or three eras accurately, but omits either a concrete evaluation of impact/limits or the emerging digital-civic dimension.",
        yes: "Accurately compares historical, contemporary, and emerging civic-change repertoires and evaluates how each affected rights, inclusion, and durable public outcomes.",
      },
    },
  },

  "c3.9-12.d2.civ.2": {
    materials: "U.S. Census voter-turnout chart by election type and age/income, comparative democracy table (U.S., Australia, Switzerland), and democratic-theory comparison cards",
    stimulus:
      "Civic Participation Data & Democratic Theory Models\n• U.S. Participation Patterns: Voting-eligible turnout averaged ~66% in the 2020 presidential election and ~46% in the 2022 congressional midterm (dropping below 25% in many off-year municipal elections). Citizens aged 65+ and households in the top income quintile vote and donate at significantly higher rates than voters aged 18–29 or lower-income renters.\n• Comparative Models: Australia enforces compulsory voting with Saturday polling and modest non-voting fines (~90% federal turnout); Switzerland pairs representative parliament with frequent citizen-initiated national referendums on constitutional and tax measures.\n• Three Theories of Democracy: (1) Participatory democracy emphasizes broad, direct, ongoing citizen involvement; (2) Pluralist democracy stresses competition among organized interest groups representing diverse constituencies; (3) Elite democracy warns that concentrated wealth, specialized credentials, and unequal turnout concentrate policy influence among a small advantaged stratum.",
    teach:
      "Evaluating citizens' role in the United States requires testing competing theories of democracy against real participation data and international benchmarks. Participatory theorists look at sub-25% municipal turnout and see an urgent democratic deficit; pluralist theorists argue that even when individual voting dips, labor unions, environmental groups, trade associations, and neighborhood coalitions still channel competing public voices into policymaking; and elite theorists point to sharp income and age turnout gaps alongside major campaign fundraising to argue that policy disproportionately reflects wealthier, older constituencies. Comparing the U.S. with Australia's ~90% compulsory Saturday turnout or Switzerland's direct referendums shows that participation rates are not fixed human nature—they respond strongly to institutional design.",
    guided: {
      prompt: "Test the three democratic theories in the stimulus against the U.S. turnout and income-gap data. Which theoretical lens directly predicts that high-income, older voters' disproportionate turnout and donations will tilt policy priorities toward their interests?",
      choices: [
        "Elite theory of democracy, which argues that unequal resources and participation patterns concentrate political responsiveness among an advantaged minority.",
        "Participatory theory of democracy, which asserts that off-year elections with 20% turnout represent ideal direct self-government.",
        "Compulsory-voting theory, which states that U.S. federal law currently fines every non-voter on Saturday election days.",
      ],
      correct: 0,
      hint: "Review the third bullet of the stimulus to see which theory specifically links concentrated wealth and unequal turnout to disproportionate influence.",
    },
    practice: {
      prompt: "Why do political scientists cite Australia's ~90% federal voter turnout alongside U.S. midterm turnout (~46%) when analyzing low youth and low-income participation?",
      choices: [
        "To prove that Australian voters care twice as much about politics genetically as American citizens.",
        "To demonstrate that institutional design choices—such as compulsory voting, automatic registration, and weekend polling—dramatically narrow socioeconomic turnout gaps.",
        "To argue that Switzerland abolished representative legislatures in favor of mandatory daily voting.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each real-world civic trend or cross-national institutional feature to the democratic theory or comparative model it best illustrates.",
      pairs: [
        ["Rival coalitions of teachers' unions, small-business federations, and parent groups lobbying a state budget committee", "Pluralist democracy"],
        ["Swiss citizens voting directly several times a year on national constitutional and transit referendums", "Participatory / direct-democracy model"],
        ["Wealthy donors and highest-income precincts receiving markedly stronger legislative responsiveness than low-turnout renters", "Elite theory critique"],
        ["Australia combining automatic voter rolls, Saturday elections, and modest non-voting fines to sustain ~90% turnout", "Compulsory-voting institutional model"],
      ],
    },
    check: {
      prompt: "A pluralist political scientist responds to an elite theorist's critique of U.S. politics. Which piece of real-world evidence would best support the pluralist counterargument?",
      choices: [
        "Federal ethics statutes cap legislative testimony so that only wealthy corporate executives may submit written policy briefs to congressional committees.",
        "Off-year municipal council races routinely attract under 25% of eligible local voters, concentrated heavily among longtime property owners.",
        "Organized grassroots coalitions—including labor unions, tenant alliances, and civil-rights nonprofits—repeatedly win state wage and consumer laws against corporate lobbying.",
      ],
      correct: 2,
    },
    reteach:
      "Keep the three democratic theories sharp by asking 'Who actually steers the ship?' Participatory democracy says: 'Everyone grabs an oar directly' (town halls, Swiss referendums, broad high turnout). Pluralist democracy says: 'Many organized crews tug from different sides so no single group hogs the wheel' (competing unions, civic groups, business chambers). Elite democracy warns: 'A small well-funded circle holds the helm while uneven turnout leaves others ashore.' Testing U.S. data and foreign models against all three reveals both where American participation thrives and where institutional barriers skew it.",
    transfer: {
      setting: "State election-administration hearing",
      prompt: "A state task force notices municipal school-board turnout sits at 19% in odd-numbered spring elections, with homeowners aged 60+ casting over 65% of ballots. Moving school-board races onto November general-election ballots raises turnout to 58% across all age and renter groups. How do participatory and elite lenses interpret that reform?",
      choices: [
        "Consolidating elections onto November ballots narrows the elite-skewed participation gap by lowering voting friction, moving local governance closer to participatory democratic ideals.",
        "Moving elections to November proves pluralist interest groups no longer exist in state politics.",
        "Raising turnout from 19% to 58% violates the U.S. Constitution because local boards are required to hold odd-year spring ballots.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Analyze citizens' role in the U.S. political system by connecting real participation trends, at least two theories of democracy, and one comparative model from another country. Which synthesis is thorough and accurate?",
      choices: [
        "U.S. presidential, midterm, and local elections sustain equal ~90% turnout across every age and income bracket, matching Australia's compulsory model automatically without institutional voting reforms.",
        "U.S. turnout drops from ~66% (presidential) to ~46% (midterm) and <25% (local) with sharp age/income gaps—echoing elite theory even as pluralists cite rival groups; Australia's ~90% compulsory voting and Swiss referendums show institutional rules strongly shape participatory reach.",
        "Participatory democratic theory explicitly favors turnout below 25% in congressional midterms and local races so specialized policy elites can negotiate legislation without competing interest groups or citizen referendums.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing U.S. civic participation using democratic theories, empirical turnout trends, and comparative international models",
        notYet: "Names one voting fact without connecting it to democratic theories or comparative international models.",
        partly: "Applies U.S. turnout trends to democratic theories OR cites an international model, but does not integrate all three elements.",
        yes: "Integrates empirical U.S. participation patterns, at least two democratic theories (participatory, pluralist, elite), and a comparative international model to evaluate citizens' role rigorously.",
      },
    },
  },

  "c3.9-12.d2.civ.3": {
    materials: "U.S. Constitution Article VI Supremacy Clause card, 1987 Montreal Protocol & Clean Air Act Title VI brief, and legal-hierarchy flowchart",
    stimulus:
      "Legal Hierarchy & International Order — Domestic and Treaty Authority\n• U.S. Constitutional Supremacy (Article VI, Clause 2): The U.S. Constitution, valid federal statutes, and ratified federal treaties are the 'supreme Law of the Land.' State constitutions, state statutes, and municipal ordinances remain valid only where they do not conflict with higher constitutional or federal law.\n• Binding Treaty + Implementing Statute (1987 Montreal Protocol on Substances That Deplete the Ozone Layer): Negotiated internationally, ratified by a 2/3 U.S. Senate vote, and enforced domestically via Congress's 1990 Clean Air Act Amendments phasing out CFC refrigerants across U.S. factories and trade partners.\n• Non-Binding International Declaration (1948 Universal Declaration of Human Rights): Establishes influential global moral standards and diplomatic norms, yet carries no automatic domestic courtroom enforcement unless embodied in ratified treaties or national legislation.",
    teach:
      "Political order inside nations and across borders rests on an ordered hierarchy of governing documents—constitutions, statutes, ratified treaties, and non-binding accords—each carrying distinct legal force. Inside the United States, the Supremacy Clause resolves vertical legal clashes: a municipal ordinance cannot contradict state law, and neither a city nor a state may enforce a statute that conflicts with federal law or the U.S. Constitution. Internationally, because no single world parliament exists, order depends on sovereign consent through ratified treaties—like the 1987 Montreal Protocol, whose Senate ratification and 1990 Clean Air Act implementing rules phased out ozone-destroying CFCs worldwide—contrasted with non-binding declarations that shape diplomatic norms without direct courtroom enforcement.",
    guided: {
      prompt: "Using the stimulus hierarchy, what happens legally if a state passes a statute permitting local chemical plants to keep manufacturing banned CFC refrigerants after Congress enacted the 1990 Clean Air Act Amendments enforcing the ratified Montreal Protocol?",
      choices: [
        "The state statute automatically overrides both the Clean Air Act and the ratified Montreal Protocol inside state borders.",
        "Under the Supremacy Clause (Article VI), valid federal statutes and ratified treaties preempt the conflicting state statute, so the federal CFC phaseout controls.",
        "Neither law applies until the United Nations General Assembly passes a non-binding declaration on chemical manufacturing.",
      ],
      correct: 1,
      hint: "Check Article VI in the first bullet: which level of law prevails when a state statute directly clashes with a valid federal law and ratified treaty?",
    },
    practice: {
      prompt: "A city passes a municipal zoning ordinance prohibiting all political campaign yard signs for one specific party while allowing identical signs for a rival party. When challenged in federal court, how does the hierarchy of governing documents resolve the dispute?",
      choices: [
        "Municipal ordinances sit above the U.S. Constitution whenever a city council passes them unanimously.",
        "Only international treaties ratified by the U.S. Senate may review local yard-sign regulations.",
        "The First Amendment of the U.S. Constitution (applied to states and cities through the Fourteenth Amendment) invalidates the conflicting local viewpoint-discriminatory ordinance.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each governing instrument to its binding legal authority and role in maintaining domestic or international order.",
      pairs: [
        ["U.S. Constitution (including Article VI Supremacy Clause and Bill of Rights)", "Highest domestic legal authority overriding conflicting federal, state, and local laws"],
        ["1987 Montreal Protocol ratified by 2/3 of the U.S. Senate and implemented via the Clean Air Act", "Binding international treaty enforced through domestic statute and trade rules"],
        ["1948 Universal Declaration of Human Rights adopted by the UN General Assembly", "Non-binding global normative framework shaping diplomacy without automatic domestic court force"],
        ["Municipal building-fire code enacted under powers granted by a state charter", "Local ordinance valid only where consistent with state law and higher constitutional limits"],
      ],
    },
    check: {
      prompt: "Why do ratified international treaties such as the 1987 Montreal Protocol frequently require domestic implementing legislation—like Congress's 1990 Clean Air Act Amendments—to operate effectively inside the United States?",
      choices: [
        "Implementing statutes translate broad international commitments into concrete domestic agency enforcement rules, inspection standards, and penalties that U.S. courts and businesses must follow.",
        "The U.S. Senate is constitutionally barred from voting on environmental agreements unless state city councils ratify them first.",
        "Domestic legislation cancels a treaty's global obligations so American factories remain exempt from international phaseouts.",
      ],
      correct: 0,
    },
    reteach:
      "Picture governing documents as a vertical legal ladder on the domestic side and a consent bridge on the international side. On the domestic ladder, start at the bottom (city ordinance), climb to state statute, state constitution, federal statute/treaty, and stop at the top rung: the U.S. Constitution. Whenever two rungs contradict each other, the higher rung wins. On the international bridge, distinguish binding treaties (ratified + backed by domestic implementing law and trade enforcement, like the Montreal Protocol) from non-binding declarations (moral benchmarks like the 1948 UDHR that persuade without automatic court penalties).",
    transfer: {
      setting: "Model United Nations legal committee",
      prompt: "A Model UN delegate claims that passing a non-binding General Assembly resolution condemning ocean plastics will legally force U.S. coastal states to shut down plastics factories next month. How should the committee's legal advisor clarify the distinction?",
      choices: [
        "Confirm that General Assembly resolutions automatically supersede the U.S. Constitution and state statutes within thirty days.",
        "Advise the delegate that only municipal city mayors hold authority to negotiate multilateral ocean-pollution treaties.",
        "Explain that General Assembly resolutions are non-binding diplomatic norms; creating enforceable domestic rules requires a negotiated, Senate-ratified treaty or national implementing legislation.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Trace how governing documents maintain domestic and international order—and explain what occurs when documents conflict—citing specific instruments from the stimulus.",
      choices: [
        "Domestically, Article VI places the U.S. Constitution above conflicting state or city rules; internationally, Senate-ratified treaties plus implementing laws (Montreal Protocol + Clean Air Act) enforce binding order, whereas declarations (1948 UDHR) set non-binding norms.",
        "Municipal ordinances, state laws, non-binding UN declarations, and the U.S. Constitution all hold equal legal rank under Article VI, so federal judges settle clashes strictly by enforcing whichever document was ratified most recently.",
        "Non-binding international declarations automatically preempt federal statutes and state constitutions whenever two countries disagree on environmental manufacturing targets, removing any need for Senate ratification or domestic legislation.",
      ],
      correct: 0,
      rubric: {
        what: "tracing legal authority across constitutions, laws, ratified treaties, and non-binding international accords and resolving conflicts",
        notYet: "Treats all governing documents as carrying identical legal weight or misstates which rule prevails during a vertical conflict.",
        partly: "Accurately traces domestic constitutional supremacy OR distinguishes treaties from non-binding declarations, but omits one half of the framework.",
        yes: "Clearly traces authority from local ordinances through constitutional supremacy and accurately contrasts binding ratified/implemented treaties with non-binding international norms.",
      },
    },
  },

  "c3.9-12.d2.civ.4": {
    materials: "Article I Section 8 Commerce Clause text, landmark Supreme Court timeline cards (Gibbons 1824, Wickard 1942, Heart of Atlanta 1964, Lopez 1995, NFIB 2012), and constitutional-interpretation tracker",
    stimulus:
      "Evolution of a Contested Constitutional Power — The Interstate Commerce Clause (Article I, Section 8, Clause 3)\n• Constitutional Text (1787): Congress holds power 'To regulate Commerce with foreign Nations, and among the several States, and with the Indian Tribes.'\n• Expansion Across Changing Conditions: Gibbons v. Ogden (1824) defined interstate commerce broadly to include interstate steamboat navigation; Wickard v. Filburn (1942) allowed Congress to regulate even homegrown wheat whose aggregate effect moved interstate grain markets; Heart of Atlanta Motel v. United States (1964) upheld the Civil Rights Act's ban on racial discrimination in public accommodations serving interstate travelers.\n• Reasserted Constitutional Limits: United States v. Lopez (1995) struck down the federal Gun-Free School Zones Act, holding that carrying a firearm near a school was non-economic local conduct outside interstate commerce; NFIB v. Sebelius (2012) held Congress could not use the Commerce Clause to compel uninsured individuals to buy health insurance (though upholding the penalty under Congress's separate taxing power).",
    teach:
      "The U.S. Constitution establishes enumerated national powers alongside structural limits—yet the exact boundary of those powers has never stood still since 1787. Tracing a single text clause like Article I's Interstate Commerce Clause reveals how constitutional meaning evolves through economic change, legislation, and Supreme Court contestation. As steamboats, railroads, national agriculture markets, and interstate highways knitted states together, rulings from *Gibbons* (1824) through *Wickard* (1942) and *Heart of Atlanta Motel* (1964) recognized broad congressional power to regulate economic activity substantially affecting interstate commerce. Yet later rulings like *United States v. Lopez* (1995) and *NFIB v. Sebelius* (2012) drew firm outer boundaries, emphasizing that if Congress could regulate any local non-economic conduct or force commercial purchases, federalism's division of state and national powers would vanish.",
    guided: {
      prompt: "Trace the five Supreme Court rulings in the stimulus. What pivotal constitutional shift occurred between Heart of Atlanta Motel (1964) and United States v. Lopez (1995)?",
      choices: [
        "Lopez permanently repealed the Commerce Clause from Article I so Congress could no longer regulate interstate railroads or shipping.",
        "Heart of Atlanta Motel barred Congress from enforcing federal civil-rights statutes, whereas Lopez expanded federal authority over local school districts.",
        "Whereas mid-20th-century rulings like Heart of Atlanta Motel upheld broad congressional Commerce Clause reach over economic activity affecting interstate travel, Lopez reasserted an outer limit by striking down federal regulation of non-economic local conduct.",
      ],
      correct: 2,
      hint: "Contrast the middle bullet (broad expansion through 1964) with the third bullet (reasserted limits beginning in 1995).",
    },
    practice: {
      prompt: "In NFIB v. Sebelius (2012), five justices agreed that the Commerce Clause did not authorize Congress to compel uninsured residents to purchase health insurance, while a different five-justice majority upheld the shared-responsibility payment under Congress's taxing power. What does this decision reveal about constitutional limits?",
      choices: [
        "Constitutional boundaries remain contested: courts distinguish regulating existing interstate commerce from compelling individuals into buying products, even when Congress's taxing power still permits a modified law.",
        "The Supreme Court confirmed that Congress exercises unlimited general police power identical to state legislatures whenever national healthcare spending rises sharply across states.",
        "The ruling established that the twenty-seventh constitutional amendment removed both taxation and interstate-commerce regulatory authority from Congress on individual insurance markets.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each landmark Commerce Clause decision to how it expanded or bounded congressional authority.",
      pairs: [
        ["Gibbons v. Ogden (1824)", "Defined interstate commerce broadly to encompass interstate steamboat navigation over state monopolies"],
        ["Heart of Atlanta Motel v. United States (1964)", "Upheld federal civil-rights bans on racial discrimination in motels serving interstate travelers"],
        ["United States v. Lopez (1995)", "Reasserted federalism limits by striking down federal criminalization of non-economic gun possession near schools"],
        ["NFIB v. Sebelius (2012)", "Held the Commerce Clause cannot compel commercial inactivity into buying insurance, while upholding the levy as a tax"],
      ],
    },
    check: {
      prompt: "Why have Americans continually disagreed over the scope of Article I's Interstate Commerce Clause for more than two centuries?",
      choices: [
        "The original 1787 constitutional text omitted any mention of interstate trade until Congress added the Commerce Clause during World War II.",
        "Its broad text ('regulate Commerce... among the several States') must be applied to evolving national markets while still preserving federalism's state authority.",
        "Every Supreme Court majority since Gibbons v. Ogden (1824) has enforced one single static boundary without ever revising federal regulatory reach.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a contested constitutional power like a rubber band anchored between two fixed posts: Post A is effective national governance (Article I's Commerce Clause), and Post B is limited federal power preserving state sovereignty (the Tenth Amendment and federalism). In 1824, 1942, and 1964, courts stretched the band wider as the U.S. economy became deeply interconnected across state lines. In 1995 (*Lopez*) and 2012 (*NFIB*), courts snapped the band back to insist an outer boundary still exists. Tracing both the original text and the back-and-forth court rulings explains why constitutional boundaries stay alive and contested.",
    transfer: {
      setting: "Moot-court constitutional argument",
      prompt: "In high-school moot court, Congress passes a statute setting nationwide minimum cybersecurity standards for cloud data centers handling out-of-state users' financial records. One side invokes Gibbons and Wickard; the other invokes Lopez. How do both sides use Commerce Clause precedent?",
      choices: [
        "Neither precedent applies because Article I regulates only physical steamboats and grain crops produced before modern digital banking emerged.",
        "Supporters argue interstate financial data is commercial activity crossing state lines (like Gibbons/Wickard), while challengers test whether purely local non-economic records fall outside federal reach under Lopez.",
        "Challengers rely on Heart of Atlanta Motel to claim Congress may mandate local school curriculums whenever states host interstate travelers.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Trace one U.S. constitutional power from the text of the Constitution through changing interpretations and explain why its boundaries remain contested today. Which response demonstrates strong constitutional reasoning?",
      choices: [
        "Article I's Commerce Clause delegated foreign treaty negotiations directly to state governors in 1787, and federal courts have declined to review congressional commerce statutes since the early nineteenth century.",
        "After Wickard v. Filburn (1942), the Supreme Court permanently dissolved Tenth Amendment state authority and upheld every subsequent congressional regulation without exception through the twenty-first century.",
        "Article I, Section 8 empowers Congress to regulate interstate commerce; courts broadened it in Gibbons (1824), Wickard (1942), and Heart of Atlanta Motel (1964), yet Lopez (1995) and NFIB (2012) reasserted federalism limits against regulating non-economic conduct or compelling purchases.",
      ],
      correct: 2,
      rubric: {
        what: "tracing a constitutional power back to the U.S. Constitution and analyzing how its scope and limits changed and remain contested",
        notYet: "Describes a government policy without citing its constitutional source or treats constitutional powers as static and uncontested.",
        partly: "Cites the constitutional clause and one historical shift accurately, but omits either expansion or reasserted limits explaining ongoing contestation.",
        yes: "Anchors the power in exact constitutional text, traces both historical expansion and reasserted boundaries with specific rulings, and explains why limits stay contested.",
      },
    },
  },

  "c3.9-12.d2.civ.5": {
    materials: "municipal drinking-water lead-abatement audit report, resident coalition timeline, federal/state/city performance metrics table, and effectiveness evaluation rubric",
    stimulus:
      "Multi-Level Problem-Solving Case — Lead Service Line Replacement in Millbrook (2019–2025)\n• Problem Identified: Elevated lead levels (>15 ppb) appeared in older rental homes built before 1950.\n• Citizen Action (2019–2021): Neighborhood parents and university chemists ran 400 independent tap tests, published an open block-by-block map, and packed city utility hearings after initial state-agency samples missed peak tap readings.\n• Institutional Responses & Measurable Outcomes (2021–2025): Millbrook Water Authority used $38M in federal IIJA drinking-water grants plus municipal bonds to replace 78% of identified lead service lines (up from 9% in 2020), cutting pediatric elevated-blood-lead screenings citywide by 61%—yet 22% of lines remain in low-income rental buildings where absentee landlords delayed consent forms, and state audit logs still lag by nine months.",
    teach:
      "Evaluating how effectively citizens and institutions solve a real public problem requires concrete outcome indicators rather than praise or cynicism alone. In Millbrook's drinking-water crisis, an honest assessment credits measurable breakthroughs—independent citizen testing forced transparency, and federal grant funding plus municipal engineering replaced 78% of lead lines and cut pediatric elevated blood-lead screenings by 61%—while also pinpointing persistent institutional gaps: landlord-consent bottlenecks leaving 22% of lower-income renters exposed and slow state audit reporting. High-school civic evaluation weighs both verified gains and unfinished inequities across every level involved.",
    guided: {
      prompt: "Using the Millbrook audit data in the stimulus, which evaluation most accurately assesses the effectiveness of citizens and public institutions between 2019 and 2025?",
      choices: [
        "Citizen testing and federal-municipal coordination achieved major progress (78% lines replaced, 61% drop in elevated screenings), yet landlord consent barriers (22% left) and nine-month state audit lags remain.",
        "State and municipal water agencies resolved 100% of Millbrook's lead-pipe contamination rapidly in 2019 on their own without independent resident sampling or federal infrastructure funds.",
        "Because 22% of rental lead lines remain unreplaced in 2025, the $38 million federal-municipal replacement program produced zero verifiable public-health improvement for Millbrook children.",
      ],
      correct: 0,
      hint: "Balance both columns of evidence in the stimulus: strong measurable reductions alongside the specific unresolved bottlenecks.",
    },
    practice: {
      prompt: "A city expands free youth summer-transit passes to reduce chronic summer-job absenteeism among teens. After two summers, transit ridership among ages 15–19 rose 44% and on-time internship attendance increased 19% along dense rail lines, while teens in three outer bus-desert neighborhoods saw only a 3% gain because buses ran hourly. How should an evaluator judge this program?",
      choices: [
        "Declare the transit pass ineffective across the entire metro area and terminate all youth fare subsidies immediately next summer.",
        "Report that free youth passes achieved equal commute improvements across every zip code since average citywide ridership grew 44%.",
        "Conclude the pass worked strongly along frequent rail (+44% ridership, +19% attendance) yet underperformed in bus deserts (+3%), showing fare relief must pair with higher bus frequency.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Categorize each piece of Millbrook drinking-water evidence by what it reveals about civic and institutional effectiveness.",
      pairs: [
        ["Parents and university chemists publishing 400 independent tap tests after agency averages missed spikes", "Effective citizen oversight and public accountability"],
        ["Replacing 78% of lead pipes with federal/local funding and cutting elevated pediatric screenings by 61%", "Measurable institutional success"],
        ["Leaving 22% of lead lines in low-income rental units due to absentee-landlord consent delays", "Equity and enforcement bottleneck"],
        ["State environmental audit logs publishing tap-test compliance reports nine months behind schedule", "State transparency and oversight gap"],
      ],
    },
    check: {
      prompt: "Why is relying solely on 'dollars spent' ($38 million allocated) insufficient for evaluating whether a public institution effectively solved a social problem?",
      choices: [
        "Federal infrastructure grants are legally shielded from municipal performance reviews once transferred to a local water utility.",
        "Dollars spent track inputs rather than outcomes; evaluators must verify results (pipes replaced, blood-lead drops) and check who was still missed.",
        "Higher capital spending consistently worsens public-health results across municipal drinking-water and bridge replacement projects.",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any citizen or government response using three diagnostic lenses: (1) Trigger & Accountability—did citizen action or oversight bring hidden evidence to light? (2) Verified Outcomes—did actual human indicators improve (not just speeches or budgets spent)? (3) Equity & Gaps—who still got left behind, and what procedural bottleneck blocked full success? Balancing verified wins with documented gaps produces nuanced, trustworthy civic judgment.",
    transfer: {
      setting: "County homelessness-response audit",
      prompt: "A county audit reviews a joint nonprofit-and-county eviction-prevention fund: 1,400 families kept housing over 18 months (74% still stably housed a year later), yet average aid approval took 52 days—after court eviction hearings had already occurred for 310 applicants. Which recommendation reflects sound effectiveness evaluation?",
      choices: [
        "Shut down the fund entirely because 100% of applicants did not receive checks within 24 hours.",
        "Ignore the 52-day processing delay because 1,400 stabilized households prove no procedural reforms are needed.",
        "Recognize the strong 74% one-year housing-stability outcome while streamlining intake verification and emergency court stays so processing speed beats eviction-docket timelines.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using concrete evidence from the Millbrook case in the stimulus, evaluate how effectively citizens and local, state, and federal institutions addressed lead-contaminated drinking water.",
      choices: [
        "Citizen testing forced transparency and federal-municipal coordination achieved major gains (78% pipes replaced; 61% fewer elevated pediatric screenings), yet full effectiveness lags while landlord-consent hurdles leave 22% unreplaced and state audits trail by nine months.",
        "State environmental regulators resolved Millbrook's entire drinking-water hazard independently in 2019 through routine sampling, proving neighborhood tap testing and $38 million in federal IIJA funding added no measurable benefit.",
        "Neither resident water-testing coalitions nor federal-local replacement grants achieved measurable public-health improvements between 2019 and 2025, because lead-line totals stayed frozen at 9% across every Millbrook neighborhood.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating citizen and multi-level institutional effectiveness using measurable outcomes and remaining gaps",
        notYet: "Offers an all-good or all-bad verdict without citing concrete outcome metrics or distinguishing citizen, local, state, and federal roles.",
        partly: "Cites measurable successes OR unresolved institutional gaps accurately, but leaves out either multi-level roles or a balanced evidence-based critique.",
        yes: "Weighs verified outcome metrics against documented equity and oversight bottlenecks across citizen coalitions and local, state, and federal institutions.",
      },
    },
  },

  "c3.9-12.d2.civ.6": {
    materials: "prescription-insulin stakeholder triangle (government, civil society, market), FDA/Medicare policy brief, and institutional-interdependence critique chart",
    stimulus:
      "Tri-Sector Public Outcome — Prescription Insulin Pricing & Access in the United States\n• Government Institutions: The FDA enforces clinical safety trials and patent/biosimilar approval rules; Medicare and state Medicaid programs negotiate or cap out-of-pocket insulin costs (such as the 2022 federal $35/month Medicare cap) and fund foundational NIH biomedical research.\n• Economic Market Actors: Three major pharmaceutical manufacturers control roughly 90% of U.S. insulin supply and set list prices to recoup R&D and earn shareholder returns; Pharmacy Benefit Managers (PBMs) negotiate confidential rebates and insurance formularies.\n• Civil Society Organizations: Patient-advocacy nonprofits (e.g., T1International), medical associations, and investigative health journalists document rationing deaths, mobilize congressional testimony, and launch nonprofit generic-insulin partnerships (like Civica Rx) to pressure manufacturers and lawmakers.",
    teach:
      "Major social outcomes—like whether a diabetic teenager can afford insulin—are never shaped by government alone or markets alone; they emerge from the dynamic triangle connecting governments, economic markets, and civil society. Markets mobilize capital and commercial manufacturing scale, yet concentrated sellers and opaque middlemen can push list prices far beyond vulnerable patients' reach. Governments establish safety standards, patent monopolies, research grants, and price caps, yet can lag behind crises or face intense industry lobbying. Civil society—independent nonprofits, patient coalitions, unions, and investigative media—fills accountability gaps by exposing human harm, pressuring both corporations and lawmakers, and occasionally pioneering nonprofit market alternatives.",
    guided: {
      prompt: "Examine the insulin tri-sector case in the stimulus. How did civil society actors influence both market firms and government institutions rather than replacing them?",
      choices: [
        "Civil society organizations seized federal FDA regulatory authority and banned all private pharmaceutical manufacturing across the United States.",
        "Patient nonprofits, medical groups, and journalists exposed rationing harm, pushed lawmakers toward Medicare price caps, and launched nonprofit generic-insulin alternatives that pressured commercial makers to lower list prices.",
        "Civil society groups negotiated secret insurance rebates with PBMs to raise retail insulin list prices for higher shareholder returns.",
      ],
      correct: 1,
      hint: "Read the third bullet carefully to see how patient nonprofits and medical groups exerted pressure on both legislators and commercial producers.",
    },
    practice: {
      prompt: "A state considers regulating algorithmic hiring software used by major employers. Tech companies lobby for voluntary self-audits; civil-rights nonprofits publish testing audits showing racial and disability screening disparities; and the state legislature debates mandatory bias-audit disclosures. Which critique captures the interplay among all three sectors?",
      choices: [
        "Market firms resist compliance costs, civil-society watchdogs supply independent harm audits, and lawmakers decide whether statutory disclosures replace voluntary pledges.",
        "Voluntary corporate self-audits resolve all algorithmic hiring disparities transparently, eliminating any oversight role for nonprofits or state civil-rights agencies.",
        "State legislatures build commercial hiring algorithms directly inside agency offices while private tech firms adjudicate federal civil-rights employment complaints.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each institutional actor in the prescription-drug ecosystem by sector and core leverage.",
      pairs: [
        ["FDA clinical-approval authority and Medicare's statutory $35/month insulin copay cap", "Government institution (regulation and public purchasing)"],
        ["Three dominant manufacturers setting list prices and PBMs negotiating formulary rebates", "Economic market actors (production and pricing power)"],
        ["Patient-advocacy networks documenting insulin rationing and backing nonprofit generic production", "Civil society (accountability advocacy and civic innovation)"],
        ["National Institutes of Health funding foundational biomedical discoveries with public tax revenue", "Government institution (public R&D investment)"],
      ],
    },
    check: {
      prompt: "Why do political economists critique overly simplified slogans claiming either 'markets alone solve every public need' or 'government alone shapes economic outcomes'?",
      choices: [
        "Both slogans ignore the U.S. Constitution's requirement that civil society organizations collect federal payroll taxes.",
        "Economic markets never operate alongside patent laws, court contracts, or public infrastructure in any country.",
        "Real markets depend on government-enforced patents, safety approvals, and public R&D, while government responsiveness often depends on civil society surfacing harms that concentrated market power overlooks.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a triangle labeled Government (rules, taxes, courts, public funding), Markets (capital, firms, prices, supply), and Civil Society (nonprofits, unions, press, community coalitions) around any public issue. Trace arrows along all three sides: how do government rules shape market power (like patents or safety checks)? How do market actors influence government (lobbying, investment)? How does civil society hold both accountable (audits, public pressure, nonprofit alternatives)? Seeing all three sides lets you critique power imbalances honestly.",
    transfer: {
      setting: "Local food-desert policy summit",
      prompt: "In a town where national supermarket chains closed their last local grocery store due to thin profit margins, a neighborhood food cooperative (civil society) partners with city cold-storage grants (government) and regional farm wholesalers (market) to reopen a full-service grocery. How does this critique pure single-sector reliance?",
      choices: [
        "When private margins alone left residents without fresh produce, pairing municipal grants, cooperative civil governance, and wholesale market supply bridged a gap no single sector closed.",
        "It demonstrates that commercial supermarket chains are barred by state municipal law from operating grocery stores inside low-margin rural or urban counties.",
        "It confirms that nonprofit neighborhood cooperatives operate outside economic markets without purchasing inventory from regional agricultural wholesalers or using public utilities.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Critique how government institutions, economic markets, and civil society jointly shape insulin affordability and access using the stimulus evidence. Which analysis is most complete?",
      choices: [
        "Insulin prices reflect pure retail supply and demand at neighborhood pharmacies with minimal influence from FDA patent approvals, PBM formulary rebates, Medicare price caps, or patient-advocacy groups.",
        "Markets supply scale yet three dominant makers and opaque PBMs kept list prices high; government regulates FDA safety, patents, NIH research, and Medicare $35 caps (with private-plan gaps); and civil society exposes rationing and backs nonprofit generics to push broader access.",
        "Civil society nonprofits run federal FDA clinical safety trials directly while private pharmaceutical manufacturers draft Medicare statutory copay caps and manage NIH public biomedical research grants.",
      ],
      correct: 1,
      rubric: {
        what: "critiquing interactive power and limits among governments, civil society, and economic markets on a shared public outcome",
        notYet: "Describes only one sector in isolation or confuses nonprofit civil society with government agencies or for-profit market firms.",
        partly: "Identifies roles for government, markets, and civil society accurately, but describes them side by side without critiquing how they interact or limit one another.",
        yes: "Critiques concrete interactions, strengths, and blind spots across government, economic markets, and civil society to explain a shared public outcome.",
      },
    },
  },

  "c3.9-12.d2.civ.7": {
    materials: "Student Equity & Budget Advisory Council agenda ($18,000 allocation packet), democratic group-norms checklist, and peer facilitation log",
    stimulus:
      "Collaborative Governance Scenario — High School Student Equity & Budget Advisory Council ($18,000 Annual Grant)\n• Proposals Submitted: Varsity Athletics requests $12,000 for new travel warmups; Robotics Club requests $5,500 for competition sensors; Multicultural Arts & Theater requests $4,500 for stage microphones; Multilingual Peer Tutoring & Debate requests $4,000 for evening transit stipends and reference materials (Total requested: $26,000 vs. $18,000 available).\n• Early Meeting Friction: The two largest clubs dominate the first fifteen minutes, proposing a quick closed voice vote that would fund only Athletics and Robotics while cutting off smaller clubs' presentations.\n• Democratic Intervention: Council representatives pause to adopt transparent criteria (student reach, unmet need, prior-year funding), guarantee equal speaking turns (including AAC/written submissions), and negotiate a revised scaled package funding core needs across all four programs.",
    teach:
      "Civic virtues—reciprocity, open-minded listening, transparent procedures, respect for minority viewpoints, and shared accountability—are not abstract slogans printed in a textbook; they are habits practiced whenever diverse people must make binding group decisions over scarce resources. When larger or louder cliques push a rushed closed vote to claim the lion's share of an $18,000 budget, majority muscle eclipses genuine democratic fairness. Applying democratic principles in collaborative work means setting transparent criteria before picking winners, guaranteeing equitable speaking access (across spoken, written, or AAC communication), engaging opposing reasons respectfully, and honoring final shared decisions even when your own group compromises.",
    guided: {
      prompt: "Examine the Budget Council scenario in the stimulus. Which democratic principle was directly threatened by the early proposal to hold a quick closed voice vote before smaller clubs presented?",
      choices: [
        "Constitutional judicial supremacy over municipal school-district property tax formulas and state bond elections.",
        "Executive separation of powers between state educational agencies and high-school athletic booster committees.",
        "Procedural fairness, transparency, and equal opportunity for minority viewpoints to be heard before a binding vote.",
      ],
      correct: 2,
      hint: "Look at what the two largest clubs tried to skip—open criteria, public accountability, and equal speaking time for smaller student groups.",
    },
    practice: {
      prompt: "During a senior-project team meeting designing a community civic fair, two outgoing members talk continuously while a quieter peer who communicates using text-to-speech notes sits uncalled on with a strong accessibility layout plan. How does a teammate best put democratic civic virtues into action?",
      choices: [
        "Vote immediately on the first idea spoken aloud so the group avoids slowing down for written or text-to-speech input.",
        "Pause the discussion, establish a structured turn-taking norm that honors spoken, written, and AAC contributions equally, and invite the peer's accessibility layout onto the shared decision board.",
        "Assign the quieter teammate solely to folding chairs after the rest of the group finalizes every policy decision.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each collaborative group action to the civic virtue or democratic principle it enacts in practice.",
      pairs: [
        ["Agreeing on written funding criteria (student reach, need, prior funding) before reviewing any club's request", "Transparency and impartial rule of law"],
        ["Guaranteeing smaller clubs and non-speaking/AAC members equal structured time to present proposals", "Inclusive participation and minority-voice protection"],
        ["Adjusting one's own club's budget ask downward after hearing evidence of another program's urgent student need", "Reciprocity and commitment to the common good"],
        ["Publishing the final $18,000 allocation vote and rationale to the entire student body", "Public accountability"],
      ],
    },
    check: {
      prompt: "Why does democratic collaboration require distinguishing between 'winning a bare majority vote' and 'practicing civic virtue in group decision-making'?",
      choices: [
        "A bare majority can still silence minority groups or pass biased closed-door rules unless members uphold fair deliberation, transparent criteria, and equitable participation.",
        "Majority votes are never permitted in any student council, city council, or national legislature.",
        "Civic virtue requires every group member to abandon their own evidence and never disagree with anyone else.",
      ],
      correct: 0,
    },
    reteach:
      "When working on a real group decision, practice the four-part Democratic Check-In: (1) Fair Rules First—agree on criteria before debating pet favorites; (2) Every Voice In—create turn-taking that respects spoken, written, and AAC input so volume never wins over merit; (3) Reason-Giving—defend proposals using shared community standards rather than personal cliques; (4) Shared Accountability—publish the decision clearly and honor compromises you helped craft.",
    transfer: {
      setting: "Neighborhood youth mural committee",
      prompt: "Twelve neighborhood teens receive a $6,000 arts grant to design a community mural, but split sharply between celebrating local labor history or neighborhood ecological restoration. How should the committee apply democratic principles to move forward together?",
      choices: [
        "Let whichever three members arrive earliest paint their preferred sketch without informing the rest of the committee.",
        "Establish respectful listening rounds where both sides present community input, test hybrid designs integrating labor and river ecology, and vote openly under agreed criteria.",
        "Cancel the mural grant entirely because healthy democratic groups never experience competing artistic priorities.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A leadership seminar asks how you would apply civic virtues and democratic principles to resolve the $18,000 Student Budget Council dispute in the stimulus. Which action plan models genuine democratic collaboration?",
      choices: [
        "Hold an unannounced closed voice vote among the two largest clubs' officers to allocate all $18,000 immediately, skipping smaller clubs' presentations to keep the meeting short.",
        "Divide the $18,000 randomly by drawing two club names out of a box without reviewing student reach, prior-year budgets, or unmet accessibility needs across programs.",
        "Adopt shared funding criteria up front, guarantee equal presentation turns across spoken and AAC/written formats for all four clubs, negotiate scaled compromises, and publish the final vote and reasons.",
      ],
      correct: 2,
      rubric: {
        what: "applying civic virtues and democratic principles (transparency, inclusive voice, reciprocity, accountability) inside group decision-making",
        notYet: "Relies on clique dominance, closed votes, or random choice without building inclusive, transparent group procedures.",
        partly: "Suggests a fair outcome like splitting funds, but omits explicit procedural habits (agreed criteria, equitable turn-taking, public accountability).",
        yes: "Designs a fair, transparent collaborative process that protects minority and multimodal participation, applies shared criteria, and models reciprocity and accountability.",
      },
    },
  },

  "c3.9-12.d2.civ.8.institutions": {
    materials: "comparative democratic-institutions dossier (South African Constitutional Court, Porto Alegre participatory budgeting, independent electoral commissions vs. partisan redistricting), institutional-evaluation rubric",
    stimulus:
      "Comparative Institutional Safeguards — Enacting Democratic Principles Across Contexts\n• Post-1996 South African Constitutional Court: Created after apartheid with explicit constitutional protection for both political rights (voting, assembly) and socio-economic rights (housing, healthcare), empowering an independent judiciary to check executive and parliamentary overreach.\n• Porto Alegre, Brazil — Participatory Budgeting (launched 1989): Neighborhood assemblies across lower-income wards directly debated local priorities and allocated a verified portion of the city's capital-works budget, shifting paved streets, sanitation, and clinics toward historically underserved districts.\n• Independent Electoral & Redistricting Commissions (e.g., Canada's Elections Canada; Michigan & California citizen redistricting commissions): Remove district-line drawing and ballot administration from incumbent party lawmakers to curb gerrymandering and strengthen electoral fairness and voter trust.",
    teach:
      "Democratic principles like fairness, inclusion, and accountability do not survive on good intentions alone—they depend on concrete social and political institutions engineered to sustain them under real-world pressure. Comparing institutions across times and places shows how design choices translate ideals into daily practice. Post-apartheid South Africa built an independent Constitutional Court explicitly empowered to enforce equal rights after decades of state repression; Porto Alegre innovated neighborhood participatory budgeting to redirect municipal infrastructure toward marginalized wards; and independent electoral commissions in Canada and several U.S. states curb partisan self-dealing by separating incumbent legislators from drawing their own district lines. Checking how institutions perform on the ground—not just on paper—reveals what truly makes democratic virtues work.",
    guided: {
      prompt: "Compare the three institutional designs in the stimulus. What common democratic vulnerability do independent electoral commissions (like Elections Canada or state citizen commissions) directly address?",
      choices: [
        "The conflict of interest arising when incumbent partisan lawmakers control ballot rules or draw their own district maps to weaken voter accountability.",
        "The administrative expense of organizing neighborhood capital-budget assemblies to schedule local street paving and clinic repairs.",
        "The constitutional gap created when national parliaments lack written supreme courts to review socio-economic rights claims.",
      ],
      correct: 0,
      hint: "Look closely at the third bullet: what specific self-serving practice does removing map-drawing from incumbent party legislators prevent?",
    },
    practice: {
      prompt: "Comparing Classical New England town meetings with Porto Alegre's participatory budgeting reveals how institutional design shapes inclusion. Why did Porto Alegre hold weighted regional neighborhood assemblies in lower-income districts rather than one single downtown meeting on a weekday morning?",
      choices: [
        "Brazil's national constitution prohibited downtown municipal halls from hosting public budget discussions during daytime business hours.",
        "Decentralized neighborhood assemblies lowered travel and work barriers for low-income residents, shifting real sanitation, transit, and clinic funding into underserved wards.",
        "Holding neighborhood capital-budget assemblies replaced the elected mayor and city council with direct neighborhood governance across all city laws.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each cross-national or historical political institution to the democratic principle or civic virtue it was specifically designed to enact.",
      pairs: [
        ["South Africa's post-1996 Constitutional Court reviewing legislation against an entrenched Bill of Rights", "Rule of law and constitutional protection of fundamental rights"],
        ["Porto Alegre neighborhood assemblies allocating municipal capital-works funds to underserved wards", "Equitable grassroots participation and distributive accountability"],
        ["Canada's nonpartisan Elections Canada and U.S. citizen redistricting commissions", "Electoral impartiality and checking incumbent self-dealing"],
        ["Independent inspectors general and open public-audit offices publishing agency spending online", "Institutional transparency and anti-corruption oversight"],
      ],
    },
    check: {
      prompt: "Why do political scientists evaluate an institution's actual operational independence—such as how judges or election commissioners are appointed, funded, and shielded from arbitrary firing—rather than reading its official title alone?",
      choices: [
        "Official titles frequently shift meaning when translated between English, Portuguese, and French constitutional drafts across federal systems.",
        "Public commissions exist primarily to publish ceremonial annual reports and rarely exercise authority over district boundaries or spending.",
        "A court or commission labeled 'independent' protects fairness in practice only if partisan rulers cannot pack, defund, or fire its members at will.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing institutions across countries or eras, apply the 'Paper vs. Practice Test.' First, identify the civic value at stake (equal voting access, fair district maps, rights enforcement, or equitable city budgets). Second, inspect the concrete institutional mechanism built to guard it (independent court, citizen map commission, decentralized neighborhood budget assemblies). Third, check real-world practice: did the mechanism genuinely widen participation, limit self-dealing, or direct resources fairly—or did capture and barriers undercut it?",
    transfer: {
      setting: "State civic-reform symposium",
      prompt: "A state currently lets the legislative majority party redraw congressional and state-house maps behind closed doors every ten years, resulting in only 4 competitive races out of 100 seats. Drawing on comparative institutional models, which reform best institutionalizes fairness and accountability?",
      choices: [
        "Establish a balanced, transparent independent citizen redistricting commission bound by public hearings, strict compactness/community criteria, and prohibition on partisan data manipulation.",
        "Let whichever party wins the governor's race draw maps secretly without publishing draft boundaries before the election.",
        "Freeze 1970 district lines permanently even though urban and rural populations have shifted dramatically.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate two real political institutions from different times or places (using the stimulus dossier) to show how concrete institutional design enables participation, fairness, or accountability in practice.",
      choices: [
        "Democratic principles protect themselves automatically once printed in a constitution's preamble, so structural safeguards like independent courts, citizen map commissions, and participatory budgets add minimal practical value.",
        "Porto Alegre's participatory budgeting enabled equitable participation by empowering lower-income neighborhood assemblies to steer infrastructure to underserved wards, while Elections Canada and citizen redistricting commissions enact fairness by removing map-drawing from incumbent legislators.",
        "South Africa's post-1996 Constitutional Court and Canada's Elections Canada both replaced elected representative parliaments with lottery-selected municipal committees to oversee national legislation and local taxes.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating how diverse social and political institutions across contexts enact democratic principles and civic virtues in practice",
        notYet: "Names democratic ideals generally without linking them to specific comparative institutions or operational safeguards.",
        partly: "Describes two real comparative institutions accurately, but states only what they are without evaluating how their design promotes fairness, participation, or accountability in practice.",
        yes: "Compares concrete institutions across contexts/places and rigorously evaluates how their structural safeguards enable participation, fairness, or accountability in practice.",
      },
    },
  },

  "c3.9-12.d2.civ.9": {
    materials: "deliberative-format decision matrix (consensus circle, parliamentary Roberts Rules, structured citizen jury, mediated caucus), four institutional setting briefs",
    stimulus:
      "Matching Deliberative Processes to Setting, Group Size, and Stakes\n• Consensus-Building Circle (Best for 6–15 participants with ongoing working ties, e.g., a 10-person neighborhood community-garden board): Prioritizes shared ownership and creative compromise until everyone can live with the plan; breaks down if scaled to hundreds of strangers or rigid hard deadlines.\n• Parliamentary Procedure / Roberts Rules (Best for 25–100+ formal voting delegates, e.g., a 45-member city council or state student senate): Uses formal motions, seconds, germane amendments, timed debate, and recorded majority votes to keep large agendas orderly and protect minority procedural rights.\n• Structured Citizen Jury / Deliberative Poll (Best for complex, high-stakes community trade-offs with 200+ affected residents, e.g., regional transit-corridor zoning): Randomly or broadly sampled residents hear competing experts, deliberate in facilitated small tables, and issue informed public recommendations.\n• Facilitated Mediated Caucus (Best for deadlocked bilateral disputes with low trust, e.g., a school-district labor contract impasse): A neutral mediator meets jointly and separately with each side to surface underlying interests and broker durable terms.",
    teach:
      "Deliberation is not one-size-fits-all—using the wrong format can derail even well-intentioned people. Asking 200 residents debating transit zoning to reach unanimous consensus in 90 minutes guarantees paralysis, while forcing a 9-person community-garden committee to shout formal parliamentary points of order over compost bins breeds needless rigidity. Skilled civic facilitators match the deliberative process to three concrete variables: group size, level of trust or polarization, and time/decision stakes. Choosing the right format—consensus circle, Roberts Rules, structured citizen jury, or mediated caucus—keeps debate fair, focused, and capable of producing legitimate outcomes.",
    guided: {
      prompt: "Consult the deliberative-format matrix in the stimulus. A 48-member county youth advisory council must vote on twelve budget amendments in a two-hour public session while ensuring every district delegate gets fair debate rights and a clear public vote record. Which process fits best?",
      choices: [
        "An informal unanimous consensus circle operating without speaking time limits, formal amendments, or recorded roll-call tallies.",
        "Parliamentary procedure (Roberts Rules), using formal motions, amendments, timed debate, and recorded votes suited to a large assembly on a fixed clock.",
        "A private bilateral mediated caucus limiting negotiations strictly to two officers while excluding the other forty-six elected district delegates.",
      ],
      correct: 1,
      hint: "Match the group size (48 formal delegates), time limit (two hours), and need for amendments and recorded votes to the matrix.",
    },
    practice: {
      prompt: "A city faces deep public confusion and competing neighborhood concerns over whether to convert a six-lane boulevard into dedicated bus lanes with reduced parking. Planners want informed citizen judgment representing diverse ages, renters, shopkeepers, and commuters—not just the loudest ten people at a microphone. Which deliberative process best fits that goal?",
      choices: [
        "Canceling public deliberation altogether and delegating the permanent street redesign privately to one highway paving contractor.",
        "Holding a brief unmoderated open-mic session where only the earliest ten attendees speak for ninety seconds without reviewing transit data.",
        "Convening a structured citizen jury of broadly sampled residents who weigh competing transit and retail data in facilitated tables before recommending options.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each real-world civic setting to the deliberative process best suited to its size, conflict level, and decision stakes.",
      pairs: [
        ["Ten neighbors dividing plot rules and tool-shed duties for a shared community garden", "Consensus-building circle"],
        ["Fifty elected state student-government delegates debating ten bylaws amendments in ninety minutes", "Parliamentary procedure (Roberts Rules)"],
        ["Two hundred diverse residents weighing complex trade-offs on a twenty-year municipal clean-energy plan", "Structured citizen jury / deliberative tables"],
        ["A city transit agency and bus-drivers' union deadlocked over overtime schedules with low mutual trust", "Facilitated mediated caucus"],
      ],
    },
    check: {
      prompt: "Why does a consensus-building circle often backfire when applied to a deeply polarized 150-person municipal hearing on a strict two-hour statutory deadline?",
      choices: [
        "Requiring near-unanimous agreement among 150 conflicting stakeholders inside two hours lets a tiny faction stall indefinitely and prevents the body from reaching any timely decision.",
        "Consensus circles are legally banned for all local neighborhood organizations under federal administrative law.",
        "Consensus circles prohibit participants from expressing alternative ideas or seeking compromises.",
      ],
      correct: 0,
    },
    reteach:
      "Before starting any public discussion, check three dials: Size (small team vs. large assembly), Trust (collaborative neighbors vs. deadlocked rivals), and Clock/Complexity (tight vote deadline vs. deep technical trade-offs). Small + collaborative -> Consensus Circle. Large formal delegates + tight clock -> Roberts Rules. Broad diverse public + complex policy trade-offs -> Structured Citizen Jury. Polarized two-sided impasse -> Mediated Caucus. Setting the right process up front prevents half of civic meltdowns before debate even opens.",
    transfer: {
      setting: "High school restorative & policy summit",
      prompt: "After a bitter dispute between two student clubs over shared auditorium rehearsal hours leaves both presidents refusing to speak directly, the activities director needs a binding semester schedule by Friday. Which deliberative format fits this specific high-conflict bilateral setting?",
      choices: [
        "A 300-student auditorium parliamentary assembly debating thirty unrelated student-government bylaws under timed floor rules.",
        "An unfacilitated open consensus circle inviting both angry club boards to negotiate simultaneously with zero neutral ground rules.",
        "A facilitated mediated caucus where a neutral advisor meets separately and jointly with both club leaders to draft a signed shared-calendar deal.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civic facilitation manual asks you to match two contrasting settings from the stimulus to appropriate deliberative processes and justify why each process fits its setting better than the other. Which response is strongest?",
      choices: [
        "A 10-person community-garden board with ongoing ties fits a consensus circle building shared ownership, whereas a 45-member city council on a packed agenda needs Roberts Rules to manage motions, amendments, debate rights, and recorded votes cleanly.",
        "Every civic group—from a ten-person neighborhood garden board to a 200-resident clean-energy forum—should rely solely on formal parliamentary motions so participants never spend time exploring collaborative compromises.",
        "Bilateral mediated caucuses fit friendly ten-person garden committees best, while informal unanimous consensus circles fit large polarized city councils facing tight statutory voting deadlines and dozens of amendments.",
      ],
      correct: 0,
      rubric: {
        what: "selecting and justifying appropriate deliberative processes across distinct civic settings, sizes, and stakes",
        notYet: "Recommends one single discussion format for every setting or picks a process mismatched to group size, conflict level, or deadline.",
        partly: "Matches two settings to suitable processes accurately, but omits why each format succeeds or breaks down under different group sizes or stakes.",
        yes: "Selects fitting deliberative formats for distinct settings and explains clearly how group size, trust/conflict level, complexity, and time constraints justify each choice.",
      },
    },
  },

  // =========================================================================
  // PART 4: C3 DIMENSION 2 — ECONOMICS (12 skills; skills 33–35 in Batch 3)
  // =========================================================================

  "c3.9-12.d2.eco.1.distribution": {
    materials: "Metro Core Congestion-Pricing impact report, commuter behavioral-elasticity chart, stakeholder cost-benefit distribution grid",
    stimulus:
      "Policy Incentive & Distributional Analysis — Downtown Congestion Pricing ($9 Peak-Hour Toll)\n• Policy Mechanism: Drivers entering the central business district between 7 AM and 7 PM pay a $9 electronic toll; net revenues ($420M/year) are dedicated exclusively to upgrading regional commuter rail and express bus service.\n• Behavioral Incentive Shift: Within six months, peak private-car entries drop 17% as flexible commuters shift to off-peak travel, carpooling, or express buses; downtown bus speeds rise 22% and commercial delivery trucks cut idle time by 28%.\n• Uneven Group Effects: Express-bus riders, delivery firms, and downtown asthma-prone residents gain faster commutes, lower fuel waste, and cleaner air; however, lower-wage night-to-morning hospital and warehouse shift workers living in outer suburbs without early-morning rail connections absorb $180/month in uncompensated tolls unless targeted low-income exemptions or off-peak discounts are enacted.",
    teach:
      "Economic policies change human behavior by altering incentives—the prices, rewards, and penalties people face—yet those shifted incentives rarely distribute costs and benefits evenly across every group. A $9 peak-hour congestion toll successfully nudges flexible drivers toward off-peak hours and express buses, producing real citywide gains: faster public transit, quicker freight deliveries, and lower tailpipe pollution. At the same time, tracing distributional incidence shows who pays disproportionately: lower-income commuters from transit-poor outer suburbs who cannot shift work hours face a heavy regressive burden unless lawmakers build complementary cushions—like low-income toll credits or expanded outer-ring express buses—right into the policy.",
    guided: {
      prompt: "Trace the stimulus's $9 downtown congestion toll across affected groups. Why do transit riders and outer-ring shift workers experience sharply different distributional outcomes from the exact same price incentive?",
      choices: [
        "Express-bus commuters must pay the $9 electronic vehicle toll individually on top of their regular monthly transit passes every morning.",
        "Outer-ring hospital and warehouse workers receive the entire $420 million in annual toll revenue as automatic cash payroll rebates.",
        "Bus riders gain 22% faster commutes and funded transit upgrades without paying tolls, while transit-poor outer-ring shift workers face $180/month tolls unless exempted.",
      ],
      correct: 2,
      hint: "Compare the third bullet's outcomes for downtown express-bus riders and delivery trucks against lower-wage outer-suburban shift workers.",
    },
    practice: {
      prompt: "A state offers a $7,500 nonrefundable income-tax credit for buying a new $48,000 electric vehicle to accelerate clean-car adoption. How do incentives and distributional effects interact under this specific design?",
      choices: [
        "The credit incentivizes EV buying, yet requiring a $48,000 purchase and $7,500 tax liability concentrates immediate gains among higher-income buyers rather than lower-income used-car commuters.",
        "Every lower-income renter automatically receives a $7,500 cash rebate check from the state treasury regardless of whether they buy an electric vehicle or pay income taxes.",
        "A $7,500 tax credit lowers retail EV demand by adding $7,500 directly onto dealership sticker prices and discouraging manufacturers from assembling clean-energy passenger models.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each consequence of the $9 downtown congestion toll by the group affected and whether it represents a net gain, a behavioral shift, or an uneven cost burden.",
      pairs: [
        ["Flexible suburban commuters switching to off-peak hours or express rail, cutting peak cars by 17%", "Incentive-driven behavioral shift"],
        ["Downtown bus riders gaining 22% faster trips and $420M/year in dedicated transit upgrades", "Group experiencing concentrated net benefits"],
        ["Outer-suburb hospital shift workers lacking early rail service paying $180/month out of modest pay", "Group bearing a regressive cost burden"],
        ["Commercial delivery fleets reducing fuel-wasting gridlock idle time by 28%", "Group experiencing concentrated net benefits"],
      ],
    },
    check: {
      prompt: "How can policymakers preserve a congestion toll's traffic-reducing incentive while softening its disproportionate burden on lower-income outer-suburb shift workers?",
      choices: [
        "Abolish all downtown bus lanes so buses travel at the same congested speed as private cars.",
        "Pair the toll with targeted low-income toll rebates, off-peak overnight exemptions, and early-morning express-bus routes funded directly by toll revenue.",
        "Double the peak toll strictly for compact economy cars while exempting luxury SUVs.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you analyze a policy incentive—like a toll, tax credit, or subsidy—trace a three-step chain: (1) What price or reward changed? (2) How do people with choices alter their behavior? (3) Who lacks easy substitutes and ends up bearing the cost, versus who captures the gain? That third step—checking who has alternatives and who does not—explains why a single well-intended policy can produce clear winners and burdened groups simultaneously.",
    transfer: {
      setting: "State plastic-bag fee evaluation",
      prompt: "A state replaces free single-use grocery bags with a $0.15-per-bag fee (waived for SNAP/WIC nutrition-assistance shoppers) to cut litter. Store bag usage drops 72%, municipal storm-drain cleanup costs fall, and reusable-bag sales rise. How does tracing incentives and group incidence explain why lawmakers added the SNAP/WIC exemption?",
      choices: [
        "Lawmakers wanted SNAP/WIC shoppers to throw away ten times more plastic bags than other residents.",
        "The $0.15 fee changes behavior broadly to reduce litter, while the SNAP/WIC waiver prevents the flat per-bag fee from acting as a regressive financial burden on food-insecure households.",
        "Fee exemptions legally eliminate all environmental effects of plastic-bag reduction among non-exempt shoppers.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the downtown congestion-pricing case in the stimulus, trace how the $9 peak toll alters incentives and explain why it yields unequal costs and benefits across groups.",
      choices: [
        "The $9 downtown toll delivers identical net savings and zero out-of-pocket costs across all metro neighborhoods because outer-suburb shift workers enjoy equal access to 24-hour express rail stations.",
        "Because peak downtown automobile entries dropped 17%, the toll raised urban respiratory pollution, slowed delivery-truck routes by 28%, and cut dedicated funding for regional express buses.",
        "The $9 toll shifts flexible drivers to off-peak hours and transit—cutting peak cars 17%, speeding buses 22%, and funding $420M/year in transit upgrades—helping bus riders and couriers while burdening transit-poor outer shift workers ($180/month) unless exemptions are added.",
      ],
      correct: 2,
      rubric: {
        what: "tracing how policy incentives alter choices and explaining why costs and benefits fall unevenly across different groups",
        notYet: "Describes a policy as purely beneficial or purely harmful without tracing behavioral incentives or naming distinct affected groups.",
        partly: "Traces the behavioral incentive shift accurately OR identifies winning and burdened groups, but does not connect how access to alternatives drives the uneven distribution.",
        yes: "Clearly traces how changed incentives alter choices and explains with concrete evidence why distinct groups experience unequal gains and burdens—plus how policy design can mitigate inequities.",
      },
    },
  },

  "c3.9-12.d2.eco.10": {
    materials: "four-quarter macroeconomic dataset (M2 money supply growth, real retail spending, industrial capacity utilization, CPI inflation, real GDP, unemployment), macro-linkages diagram",
    stimulus:
      "Four-Quarter Macroeconomic Series — Fictionalized Real-World Pattern (Quarters 1–4)\n• Q1 -> Q2 (Expansion & Overheating): Broad money supply (M2) annual growth accelerates from +2.1% to +7.8%; real household retail spending climbs +4.5%; factory capacity utilization hits 84% (near full capacity); unemployment dips from 4.4% to 3.6%; CPI inflation climbs from 2.2% to 4.9%.\n• Q3 -> Q4 (Tightening & Cooling): Central-bank rate hikes slow M2 growth sharply to +0.5%; borrowing costs rise; business equipment orders fall -2.4%; real GDP growth slows from +3.4% to +1.1%; unemployment edges up to 4.3%; CPI inflation eases down toward 2.8%.",
    teach:
      "Macroeconomic conditions move through connected chains linking money supply, household and business spending, and real productive capacity—never as isolated random numbers. When rapid money-supply growth (+7.8% M2) fuels surging retail spending (+4.5%) while factories are already running near full capacity (84% utilization), extra spending outruns what producers can physically output in the short run, pulling unemployment down to 3.6% while pushing CPI inflation up from 2.2% to 4.9%. Conversely, when tighter credit slows M2 growth to +0.5% and cools business equipment orders (-2.4%), aggregate demand eases, cooling both real GDP growth (+1.1%) and inflation (2.8%) while nudging unemployment modestly higher.",
    guided: {
      prompt: "Analyze the Q1-to-Q2 data shift in the stimulus table. Why did surging household spending (+4.5%) and fast M2 money growth (+7.8%) push CPI inflation from 2.2% up to 4.9%?",
      choices: [
        "Faster money growth (+7.8%) and spending (+4.5%) hit near-full factory capacity (84%) and tight labor (3.6% unemployment), bidding prices upward faster than real output.",
        "Rising factory capacity utilization toward 84% forced retail department stores to discount consumer goods sharply across every quarter despite stronger household spending.",
        "Household retail spending and M2 money-supply growth move independently of factory capacity constraints and never influence CPI inflation or short-run unemployment.",
      ],
      correct: 0,
      hint: "Connect all three Q1->Q2 indicators together: +7.8% M2 money growth, +4.5% spending surge, and factories already at 84% capacity utilization.",
    },
    practice: {
      prompt: "In Quarter 3 to Quarter 4 of the stimulus series, M2 money growth slows from +7.8% down to +0.5% and business equipment orders fall -2.4%. Which macroeconomic linkage best explains why CPI inflation eased toward 2.8% while real GDP growth cooled from 3.4% to 1.1%?",
      choices: [
        "Slower money growth immediately doubled factory output overnight, flooding retail shelves with free goods.",
        "Falling business equipment orders forced unemployment down to 1.0% while pushing retail spending up 9%.",
        "Tighter money growth and higher borrowing costs dampened business investment and household spending, relieving upward price pressure while slowing overall production growth.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each shift in spending, production, or money supply from recent macroeconomic data to its likely economic condition.",
      pairs: [
        ["Rapid M2 money growth (+7.8%) plus +4.5% retail spending when factories run at 84% capacity", "Rising demand-pull inflation and tight labor markets"],
        ["M2 growth slowing to +0.5% alongside higher borrowing rates and -2.4% equipment orders", "Cooling GDP growth and easing inflation pressure"],
        ["Deep drop in consumer spending and business orders while factory utilization sits low at 68%", "Recessionary slack with rising unemployment and minimal inflation"],
        ["Multi-year surge in factory automation and renewable power capacity expanding potential output", "Higher real production capacity supporting growth with contained inflation"],
      ],
    },
    check: {
      prompt: "Why might a +4% increase in household spending trigger much less inflation when factories are operating at 68% capacity and unemployment is 7.5% than when factories are already at 84% capacity and unemployment is 3.6%?",
      choices: [
        "Consumer price indices stop tracking grocery and rent prices whenever factory utilization drops below 70%.",
        "With substantial idle machines and available workers, businesses can meet stronger spending mostly by expanding real output and hiring rather than raising prices rapidly.",
        "Unemployed workers cannot purchase retail goods, so +4% spending disappears from national income accounts.",
      ],
      correct: 1,
    },
    reteach:
      "Picture the economy as a concert hall with a fixed number of seats (real productive capacity) and fans waving dollars at the box office (money supply + spending). If half the hall is empty (low capacity utilization, high unemployment), extra spending simply fills empty seats—production and jobs climb without huge price jumps. Once the hall is nearly packed (84% utilization, 3.6% unemployment), flooding the lobby with rapid M2 money growth and +4.5% spending mostly bids ticket prices higher (inflation climbs toward 4.9%). Cooling money growth calms the bidding war, easing inflation while slowing overall growth.",
    transfer: {
      setting: "Regional Federal Reserve youth brief",
      prompt: "A recent quarterly report shows consumer spending stalled (-0.8%), homebuilding permits fell 14%, factory output declined two straight quarters, and M2 money supply contracted -1.2% year over year while inflation dropped to 1.6%. Which macroeconomic diagnosis connects all four data series accurately?",
      choices: [
        "The economy is overheating from excessive money growth and requires immediate steep interest-rate hikes.",
        "Contracting money supply and falling consumer spending have reduced aggregate demand below productive capacity, slowing output and cooling inflation while raising recession risk.",
        "Falling factory output and contracting M2 prove household retail spending grew rapidly over the last two quarters.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the four-quarter data series in the stimulus, explain how shifts in money supply, household/business spending, and productive capacity drove both the Q1–Q2 inflation rise and the Q3–Q4 economic cooling.",
      choices: [
        "In Q1–Q2, fast M2 growth (+7.8%) and +4.5% retail spending hit 84% factory capacity and 3.6% unemployment, lifting CPI to 4.9%; in Q3–Q4, slower M2 (+0.5%) and falling equipment orders (-2.4%) cooled real GDP to 1.1% and CPI to 2.8%.",
        "In Q1–Q2, contracting M2 money supply pushed unemployment up to 8.4% while cutting consumer prices sharply, and in Q3–Q4 stronger business equipment orders eliminated inflation by raising factory utilization to 99%.",
        "Broad money supply, household retail purchases, and factory capacity utilization shifted randomly across all four quarters without exerting any systematic influence on quarterly real GDP growth or CPI inflation trends.",
      ],
      correct: 0,
      rubric: {
        what: "using current macroeconomic series to connect changes in spending, production capacity, and money supply to inflation and growth conditions",
        notYet: "Reads single numbers in isolation without linking money growth, spending, productive capacity, and price/output outcomes.",
        partly: "Connects Q1–Q2 overheating OR Q3–Q4 cooling accurately using data, but leaves out one leg (capacity constraints, spending, or money growth).",
        yes: "Synthesizes specific M2, spending, capacity-utilization, GDP, and CPI figures to explain clearly why overheating accelerated inflation and tighter money/orders cooled growth and prices.",
      },
    },
  },

  "c3.9-12.d2.eco.11": {
    materials: "mixed economic-indicator dashboard (leading, coincident, lagging indicators), Treasury yield-curve chart, and forecast-comparison organizer",
    stimulus:
      "Mixed Macroeconomic Dashboard — Late-Expansion Inflection Point\n• Coincident Indicators (Current Conditions Now): Real GDP growing at +2.3% annualized; monthly payroll jobs averaging +185,000; industrial production steady at +0.2%.\n• Lagging Indicators (Past Momentum): Headline unemployment rate still low at 3.8%; average duration of unemployment flat; prime commercial-loan rates still elevated.\n• Leading Indicators (Forward 6–12 Month Signals): New manufacturing durable-goods orders down three consecutive months (-3.1%); residential building permits down -11% year over year; 10-year minus 2-year U.S. Treasury yield curve inverted at -0.45%.",
    teach:
      "Reading the economy responsibly means never relying on a single headline number, because economic indicators move on three different clocks. Coincident indicators—like real GDP (+2.3%) and monthly payroll gains (+185,000)—describe how the economy is performing right now. Lagging indicators—like the unemployment rate (3.8%)—typically turn only after a slowdown is already underway, because employers hesitate to lay off trained staff until orders slump persistently. Leading indicators—like residential building permits (-11%), new factory orders (-3.1%), and an inverted Treasury yield curve (-0.45%)—often signal weakening demand six to twelve months ahead. When coincident numbers look healthy while leading signals flash yellow, reputable forecasters legitimately split between predicting a 'soft landing' or an upcoming recession.",
    guided: {
      prompt: "Examine the Mixed Macroeconomic Dashboard in the stimulus. Why can Analyst A point to solid current health while Analyst B warns of an economic slowdown over the next nine months—even though both read the exact same table?",
      choices: [
        "Analyst A misread the quarterly GDP release because real GDP and residential building permits are mechanically required to move in the same direction every month.",
        "Analyst A weights solid coincident and lagging data (GDP +2.3%, +185k payrolls, 3.8% unemployment), while Analyst B weights falling leading signals (orders, -11% permits, inverted yield curve).",
        "Analyst B discards forward-looking building permits and bond yields entirely, relying solely on lagging headline unemployment rates to predict a downturn twelve months out.",
      ],
      correct: 1,
      hint: "Compare which row of the dashboard looks solid right now (Coincident/Lagging) versus which row points downward over the coming 6–12 months (Leading).",
    },
    practice: {
      prompt: "Six months after a recession officially ends and real GDP has turned positive for two consecutive quarters, the headline unemployment rate remains stubbornly high at 7.4%. Which indicator classification explains this delay?",
      choices: [
        "Unemployment is a lagging indicator: firms typically increase existing workers' hours and confirm durable sales before committing to major new hiring.",
        "Unemployment is a leading indicator that forecasts upcoming expansions five years before durable factory orders or housing permits turn upward.",
        "Real GDP cannot legally report two consecutive positive quarters until the national unemployment rate falls back below 4.0%.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each economic indicator by whether it primarily measures forward outlook (leading), current activity (coincident), or past momentum (lagging).",
      pairs: [
        ["Residential building permits (-11% YoY) and new manufacturing orders (-3.1%)", "Leading indicator (signals future direction)"],
        ["Inverted 10-year minus 2-year U.S. Treasury yield curve (-0.45%)", "Leading indicator (signals future direction)"],
        ["Quarterly real GDP growth (+2.3%) and monthly nonfarm payroll additions (+185,000)", "Coincident indicator (measures current state)"],
        ["Headline unemployment rate (3.8%) and average duration of unemployment", "Lagging indicator (confirms past momentum)"],
      ],
    },
    check: {
      prompt: "Why is treating an inverted Treasury yield curve (-0.45%) as a 100% mechanical guarantee of a recession next Tuesday an error in economic reasoning?",
      choices: [
        "U.S. Treasury bond yields track strictly historical inflation from prior decades and reflect zero investor expectations about future interest rates.",
        "Yield-curve inversions measure agricultural tariff volatility across European ports rather than domestic borrowing and credit conditions.",
        "Leading signals show rising probabilistic risk over a 6-to-18-month horizon with variable lags and occasional false alarms, requiring corroboration with payrolls and spending.",
      ],
      correct: 2,
    },
    reteach:
      "Think of driving a car along a mountain road using three windows. The side window is Coincident indicators (GDP, payrolls, industrial output)—what the road looks like right alongside you today. The rearview mirror is Lagging indicators (unemployment rate, duration of joblessness)—confirming where the road just curved behind you. The windshield is Leading indicators (building permits, new factory orders, yield curve)—showing bends approaching six to twelve months ahead. Reading all three windows together explains why today's smooth pavement can sit right ahead of a sharp curve.",
    transfer: {
      setting: "State revenue-forecasting committee",
      prompt: "State budget analysts must project next year's sales- and income-tax revenue. Current unemployment sits at a low 3.7% and last quarter's retail sales grew +2.1%, yet statewide housing permits plunged 16%, regional factory orders slipped four straight months, and small-business loan delinquencies started climbing. How should the committee use these mixed signals?",
      choices: [
        "Keep a conservative revenue reserve instead of assuming current 3.7% unemployment guarantees booming tax collections next year, because declining leading permits and factory orders signal rising slowdown risk.",
        "Spend 100% of projected boom revenues immediately because low lagging unemployment guarantees zero economic slowdown for the next five years.",
        "Ignore both current retail sales and leading permits and base the state budget purely on ten-year-old population counts.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using the stimulus's Mixed Macroeconomic Dashboard, distinguish what the indicators say about the economy right now versus what they signal ahead—and explain why experts diverge on the forecast.",
      choices: [
        "Because current real GDP sits at +2.3% and headline unemployment holds at 3.8%, every indicator in the dashboard points uniformly toward accelerating growth and tighter hiring across the next twelve months.",
        "Coincident GDP (+2.3%), +185k payrolls, and lagging 3.8% unemployment show solid current momentum, whereas leading signals (falling orders, -11% permits, -0.45% inverted yield curve) flash cooling risk 6–12 months ahead—explaining divergent soft-landing vs. downturn forecasts.",
        "Lagging indicators such as residential building permits and inverted yield curves confirm past factory expansion, whereas leading indicators like headline unemployment confirm that quarterly real GDP has already turned negative today.",
      ],
      correct: 1,
      rubric: {
        what: "reading leading, coincident, and lagging indicators together to analyze current conditions, future risk, and divergent economic outlooks",
        notYet: "Confuses leading with lagging indicators or cherry-picks one figure to make an absolute prediction while ignoring conflicting signals.",
        partly: "Categorizes current versus forward indicators accurately, but does not explain why conflicting clocks generate divergent expert forecasts.",
        yes: "Accurately distinguishes coincident/lagging current momentum from leading forward signals and explains clearly how conflicting indicators produce competing, evidence-based forecasts.",
      },
    },
  },

  "c3.9-12.d2.eco.12": {
    materials: "Federal Reserve monetary-policy toolkit card, Congressional fiscal-policy toolkit card, and two-scenario macro policy matrix (demand-pull inflation vs. deep recession)",
    stimulus:
      "Monetary vs. Fiscal Policy Choices Under Contrasting Macroeconomic Conditions\n• Central Bank Monetary Policy (Federal Reserve): Adjusts the federal funds target rate and open-market bond holdings to tighten or ease credit conditions. Acts rapidly (FOMC meets every 6 weeks), yet interest-rate changes take 6–18 months to ripple fully through borrowing, housing, and hiring.\n• Government Fiscal Policy (Congress & President): Adjusts federal spending (infrastructure, unemployment benefits) and tax rates. Can target distressed households or regions directly, yet faces legislative bargaining delays and expands public deficits when expansionary.\n• Scenario A (Overheating Demand-Pull Inflation): CPI inflation at 6.4%, unemployment at 3.5%, surging borrowing and consumer demand.\n• Scenario B (Deep Recession): Unemployment at 8.6%, CPI inflation at 0.9%, idle factories, and collapsing business investment.",
    teach:
      "Stabilizing a modern economy depends on matching the right macroeconomic tool—monetary policy from an independent central bank or fiscal policy from elected lawmakers—to the actual condition at hand. During Scenario A's demand-pull inflation (6.4% CPI, 3.5% unemployment), contractionary policy cools excessive aggregate demand: the Federal Reserve raises interest rates to restrain borrowing quickly without waiting on partisan tax bills, while fiscal restraint avoids pouring extra deficit spending onto hot prices. During Scenario B's deep recession (8.6% unemployment, 0.9% inflation), expansionary monetary policy lowers borrowing costs—yet if fearful businesses still hesitate to borrow, targeted expansionary fiscal policy (automatic unemployment benefits, direct infrastructure investment) injects immediate demand directly into depressed households and regions. Both tools carry real trade-offs, timing lags, and painful dilemmas during stagflation (simultaneous high inflation and high unemployment).",
    guided: {
      prompt: "Match the stimulus's Scenario A (6.4% demand-pull inflation, 3.5% unemployment) and Scenario B (8.6% unemployment, 0.9% inflation) to the appropriate policy stance. Which response pairs each economic condition accurately?",
      choices: [
        "Use expansionary rate cuts and large stimulus checks in Scenario A to raise prices further, and raise taxes sharply in Scenario B to cool idle factories.",
        "Use identical zero-percent interest rates and massive deficit spending in both scenarios regardless of inflation or unemployment levels.",
        "Use contractionary policy (raising interest rates and curbing deficit stimulus) in Scenario A to cool overheating demand, and expansionary policy (rate cuts plus targeted fiscal relief/investment) in Scenario B to revive hiring and output.",
      ],
      correct: 2,
      hint: "Check which policy slows excessive aggregate demand during 6.4% inflation versus which boosts spending and jobs during 8.6% unemployment.",
    },
    practice: {
      prompt: "Why do macroeconomists often prefer Federal Reserve interest-rate hikes over congressional tax increases when fighting sudden demand-pull inflation, yet emphasize fiscal policy alongside low rates during a severe financial recession?",
      choices: [
        "Congress is constitutionally prohibited from enacting temporary tax rebates or extended unemployment aid whenever quarterly GDP turns negative.",
        "The Fed can hike rates swiftly without partisan tax fights to cool inflation, whereas fearful households and firms may not borrow even at low rates in a deep recession—making targeted fiscal spending vital.",
        "Federal Reserve interest-rate reductions deposit direct emergency unemployment checks into laid-off workers' bank accounts within twenty-four hours.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific macroeconomic policy action to its category (monetary vs. fiscal) and directional stance (expansionary vs. contractionary).",
      pairs: [
        ["Federal Reserve raising the federal funds target rate to cool 6.4% inflation", "Contractionary monetary policy"],
        ["Congress enacting extended unemployment benefits and bridge-repair funding during an 8.6% unemployment recession", "Expansionary fiscal policy"],
        ["Federal Reserve lowering interest rates and purchasing Treasury securities to ease tight credit", "Expansionary monetary policy"],
        ["Congress raising top income-tax brackets and trimming discretionary outlays to rein in overheating demand", "Contractionary fiscal policy"],
      ],
    },
    check: {
      prompt: "Suppose an oil-supply shock triggers 'stagflation'—simultaneous 7.2% inflation and 7.8% unemployment. Why does stagflation pose an unusually tough policy dilemma for both the Federal Reserve and Congress?",
      choices: [
        "Contractionary rate hikes or spending cuts help tame 7.2% inflation at the risk of worsening 7.8% unemployment, whereas expansionary stimulus supports jobs at the risk of entrenching higher inflation.",
        "Stagflation automatically disappears within one week whenever the central bank prints extra physical currency notes.",
        "Federal law forbids both Congress and the Federal Reserve from holding meetings whenever inflation and unemployment both exceed 5%.",
      ],
      correct: 0,
    },
    reteach:
      "Picture macroeconomic stabilization as two pedals controlled by two drivers: the Federal Reserve steers the credit/interest-rate pedal (Monetary Policy—fast decision, broad ripple across borrowing), while Congress and the President steer the tax-and-spending pedal (Fiscal Policy—targeted to specific regions/households, slower to pass, affects the federal deficit). When the economy overheats with high inflation, tap the brake (higher rates / fiscal restraint). When deep recession stalls jobs and demand, press the gas (lower rates + targeted fiscal relief). And always check timing lags and budget trade-offs before picking.",
    transfer: {
      setting: "National economic-advisors briefing",
      prompt: "Inflation has dropped to 1.4%, factory closures pushed unemployment to 7.9%, and the Federal Reserve already cut short-term interest rates near 0.25%—yet small businesses still delay borrowing because customer sales remain weak. Which policy evaluation fits these conditions?",
      choices: [
        "Raise short-term federal interest rates sharply toward 8% so hesitant small businesses face tighter monthly credit costs and reduced inventories.",
        "With rates near 0.25% leaving limited monetary room, targeted expansionary fiscal policy (unemployment aid and public infrastructure) is needed to revive customer demand.",
        "Cut federal highway repairs and hike broad payroll taxes immediately to contract household spending while unemployment remains elevated at 7.9%.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare monetary policy and fiscal policy under both Scenario A (6.4% inflation, 3.5% unemployment) and Scenario B (8.6% unemployment, 0.9% inflation) from the stimulus, including one operational trade-off of each tool.",
      choices: [
        "Both monetary and fiscal policy operate jointly through the Federal Reserve's Open Market Committee, allowing immediate uniform changes in tax brackets and interest rates without legislative lags or federal deficit effects.",
        "Lawmakers should use contractionary tax hikes and spending cuts during Scenario B's 8.6% unemployment recession, while central banks should slash interest rates to zero during Scenario A's 6.4% demand-pull inflation.",
        "In Scenario A's inflation, contractionary Fed rate hikes cool borrowing rapidly without congressional delays (trading off 6–18 month transmission lags); in Scenario B's deep recession, low rates plus targeted fiscal relief inject direct demand (trading off legislative delays and larger deficits).",
      ],
      correct: 2,
      rubric: {
        what: "evaluating monetary and fiscal policy choices and operational trade-offs across contrasting inflation and recession conditions",
        notYet: "Confuses monetary with fiscal tools or applies expansionary/contractionary stances backward relative to inflation and unemployment.",
        partly: "Assigns appropriate monetary and fiscal stances for inflation and recession, but omits timing lags, deficit trade-offs, or institutional differences.",
        yes: "Accurately pairs monetary and fiscal tools with distinct macroeconomic conditions and evaluates operational trade-offs (decision/transmission lags, targeting, deficits, stagflation limits).",
      },
    },
  },

  "c3.9-12.d2.eco.13": {
    materials: "Precision Medical-Valves Plant productivity ledger, physical-capital/human-capital/technology classification cards, and living-standards growth chart",
    stimulus:
      "Productivity & Living-Standards Upgrade — Midwest Precision Medical-Valves Plant (20 Technicians)\n• Baseline Year (Manual Operations): 20 workers on manual lathes produce 1,600 certified valves/week -> Output per worker = 80 valves/week; defect rate = 4.5%; average real hourly wage = $24/hour.\n• Three Coordinated Investments: (1) Physical Capital — purchasing automated CNC machining lathes; (2) Technology — deploying CAD/CAM precision-cutting optimization software; (3) Human Capital — sponsoring 120-hour community-college CNC programming and metrology certificates for all 20 technicians.\n• Post-Investment Results (Year 3): The same 20 workers produce 2,600 certified valves/week -> Output per worker = 130 valves/week (+62.5% labor productivity); defect rate drops to 0.8%; unit production cost falls, enabling average real wages to rise from $24 to $31/hour.",
    teach:
      "Over decades, why can households today afford medical care, communication, and household goods far beyond what a worker in 1900 could buy? Short-run spending swings come and go, but sustained growth in living standards comes from rising labor productivity—how much real value each worker produces per hour. Three reinforcing engines expand an economy's productive capacity: physical capital (better tools, machines, and infrastructure like CNC lathes), human capital (education, apprenticeships, and health that deepen worker skills), and technological advances (smarter processes and software like CAD/CAM optimization). When those three investments lift output from 80 to 130 precision valves per worker while slashing defects, firms can lower unit costs and sustainably pay higher real wages without fueling runaway inflation.",
    guided: {
      prompt: "Examine the Midwest Medical-Valves Plant ledger in the stimulus. By how much did weekly output per worker rise after investing in CNC machines, CAD software, and technician training—and how does that shift support higher living standards?",
      choices: [
        "Output per worker climbed by 50 valves/week (from 80 to 130, a +62.5% productivity gain), cutting defects and unit costs so real wages could rise sustainably from $24 to $31/hour.",
        "Output per worker stayed unchanged at 80 valves/week because training workers never alters machinery performance.",
        "Total plant output dropped to 1,000 valves/week because automated lathes eliminated all twenty technicians' wages.",
      ],
      correct: 0,
      hint: "Compare baseline productivity (1,600 / 20 = 80 valves/worker) with Year 3 productivity (2,600 / 20 = 130 valves/worker) and trace the wage outcome.",
    },
    practice: {
      prompt: "A regional solar-panel manufacturer employs 25 workers who assemble 1,500 panels per week (60 panels per worker). After investing in precision robotic soldering arms and training all 25 staff in optical fault diagnostics, weekly output rises to 2,250 panels (90 panels per worker). Which economic explanation best accounts for this +50% jump in productive capacity?",
      choices: [
        "Printing more paper money doubled the number of hours in a workweek without altering equipment or skills.",
        "Combining physical capital (robotic soldering arms) with human capital (optical diagnostics training) expanded real output per worker, shifting productive capacity outward.",
        "Cutting product quality to zero defects prevented workers from receiving any real wage improvements.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each growth-driving investment from the medical-parts plant and wider economy as physical capital, human capital, or technological advance.",
      pairs: [
        ["Automated CNC machining lathes and upgraded fiber-optic factory power grids", "Physical capital (capital goods)"],
        ["120-hour community-college metrology certificates and paid electrical apprenticeships", "Human capital (worker skills and training)"],
        ["CAD/CAM toolpath optimization algorithms and breakthroughs in solid-state battery chemistry", "Technological advance (new processes and knowledge)"],
        ["Public vocational nursing labs and preventive maternal-child health clinics raising lifelong worker capability", "Human capital (worker skills and health)"],
      ],
    },
    check: {
      prompt: "Why does raising real GDP per capita through capital goods, human capital, and technology improve long-run living standards in a way that simply printing extra money cannot?",
      choices: [
        "Expanding the supply of printed banknotes physically constructs additional hospital clinics and trains new certified CNC machinists overnight.",
        "Higher output per worker reduces a country's long-run production capacity, forcing households to buy fewer goods and services each decade.",
        "Printing money chases the same pile of goods and fuels inflation, whereas capital, skills, and technology expand the real goods and services available per person.",
      ],
      correct: 2,
    },
    reteach:
      "Think of an economy's living standards like a bakery feeding a town. Handing everyone extra coupons (printing money) without baking more loaves just bids loaf prices higher. To genuinely feed people better, invest in three pillars: Physical Capital (bigger convection ovens = capital goods), Human Capital (skilled trained bakers), and Technology (smarter fermentation recipes and scheduling software). Together, those three pillars raise loaves baked per hour—expanding real productive capacity and allowing real worker incomes to grow over time.",
    transfer: {
      setting: "State rural-development grant review",
      prompt: "A state economic-development board must allocate $40 million to raise long-run household incomes in rural counties over the next fifteen years. Which package targets all three engines of real productive capacity?",
      choices: [
        "Fund high-speed broadband & modern cold-storage hubs (physical capital), tuition-free community-college technical apprenticeships (human capital), and university agricultural precision-irrigation software (technology).",
        "Distribute a single one-time $150 restaurant coupon per county while closing rural community colleges and leaving bridge infrastructure unrepaired.",
        "Impose strict bans on modern grain harvesters and digital inventory tracking so farms return exclusively to manual hand tools.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using concrete evidence from the Precision Medical-Valves Plant in the stimulus, explain how physical capital, human capital, and technology jointly expand productive capacity and household living standards.",
      choices: [
        "Installing automated CNC lathes alone doubled technicians' real hourly wages overnight even while untrained operators tripled defect rates and software bottlenecks cut weekly valve output.",
        "Coordinated investments in physical capital (CNC lathes), technology (CAD/CAM software), and human capital (120-hour metrology certificates) boosted output from 80 to 130 valves/worker (+62.5%) and cut defects to 0.8%, enabling real wages to rise from $24 to $31/hour.",
        "Long-run real living standards rise most reliably by freezing manual 1950s machining equipment in place, blocking CAD software upgrades, and diverting vocational training budgets into short-term price subsidies.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how technology, physical capital, and human capital jointly boost labor productivity, economic growth, and living standards",
        notYet: "Confuses real productive growth with printing money or names only one factor without linking it to output per worker and real incomes.",
        partly: "Identifies physical capital, human capital, and technology accurately, but omits the quantitative productivity link to real wages and living standards.",
        yes: "Distinguishes physical capital, human capital, and technology clearly, traces how they raise real output per worker, and explains why higher productivity underpins sustainable real-income gains.",
      },
    },
  },

  "c3.9-12.d2.eco.14": {
    materials: "two-country production-possibilities table (Veridia vs. Kestrelia), opportunity-cost calculation sheet, terms-of-trade number line, and calculator",
    stimulus:
      "Comparative Advantage & Gains from Trade — Identical Daily Labor Hours\n• Veridia Daily Maximum Output: 80 solar panels OR 40 medical sensors.\n  -> Veridia Opportunity Costs: 1 solar panel costs 0.5 medical sensors (40/80); 1 medical sensor costs 2.0 solar panels (80/40).\n• Kestrelia Daily Maximum Output: 30 solar panels OR 30 medical sensors.\n  -> Kestrelia Opportunity Costs: 1 solar panel costs 1.0 medical sensor (30/30); 1 medical sensor costs 1.0 solar panel (30/30).\n• No-Trade Baseline (50/50 labor split): Veridia makes/consumes 40 panels & 20 sensors; Kestrelia makes/consumes 15 panels & 15 sensors.\n• Specialization & Trade (at 1.5 panels per 1 sensor): Veridia makes 60 panels & 10 sensors, trades 18 panels for 12 sensors -> consumes 42 panels & 22 sensors (+2 panels, +2 sensors!). Kestrelia specializes in 0 panels & 30 sensors, trades 12 sensors for 18 panels -> consumes 18 panels & 18 sensors (+3 panels, +3 sensors!).",
    teach:
      "Many people mistakenly assume that if one country can make every single product in larger volume—as Veridia does here, holding an absolute advantage in both solar panels (80 vs. 30) and medical sensors (40 vs. 30)—it has nothing to gain from trading with a smaller partner. David Ricardo's principle of comparative advantage proves the opposite: mutually beneficial trade depends on lowest opportunity cost, not absolute output. Veridia gives up only 0.5 sensors per solar panel (beating Kestrelia's 1.0), whereas Kestrelia gives up only 1.0 solar panel per sensor (beating Veridia's 2.0). When each economy leans toward its comparative advantage and exchanges at terms between their opportunity costs—here 1.5 panels per sensor—both countries end up consuming strictly more of BOTH goods than either could ever produce alone.",
    guided: {
      prompt: "Check the opportunity costs in the stimulus table for Veridia and Kestrelia. Even though Veridia holds an absolute advantage in both products, which country holds the comparative advantage in medical sensors—and why?",
      choices: [
        "Veridia holds comparative advantage in medical sensors because 40 sensors is larger than 30 sensors.",
        "Kestrelia holds comparative advantage in medical sensors because producing 1 sensor costs Kestrelia only 1.0 solar panel, whereas it costs Veridia 2.0 solar panels.",
        "Neither country holds comparative advantage in either product because both countries can produce solar panels.",
      ],
      correct: 1,
      hint: "Compare the opportunity cost of 1 medical sensor in both countries: 2.0 solar panels (Veridia) versus 1.0 solar panel (Kestrelia)—lowest opportunity cost wins comparative advantage.",
    },
    practice: {
      prompt: "With equal labor hours, Country P can produce 60 tons of coffee OR 20 tons of microchips, while Country Q can produce 40 tons of coffee OR 40 tons of microchips. Which specialization and terms of trade benefit both countries?",
      choices: [
        "Country P specializes in microchips (OC = 3 tons coffee) and Country Q specializes in coffee (OC = 1 microchip), trading at 0.5 tons of coffee per microchip.",
        "Neither country can gain from trade because Country Q produces more microchips while Country P produces more coffee.",
        "Country P specializes in coffee (OC = 1/3 microchip < 1), Country Q specializes in microchips (OC = 1 ton coffee < 3), and they trade at 2 tons of coffee per 1 ton of microchips (strictly between 1 and 3).",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each economic concept or calculation from the Veridia–Kestrelia model to its exact value or meaning.",
      pairs: [
        ["Veridia's ability to produce more solar panels (80 vs. 30) AND more sensors (40 vs. 30)", "Absolute advantage in both goods"],
        ["Veridia giving up 0.5 sensors per panel versus Kestrelia giving up 1.0 sensor per panel", "Veridia's comparative advantage in solar panels"],
        ["Kestrelia giving up 1.0 panel per sensor versus Veridia giving up 2.0 panels per sensor", "Kestrelia's comparative advantage in medical sensors"],
        ["Exchange price of 1.5 solar panels per 1 medical sensor (between 1.0 and 2.0)", "Mutually beneficial terms of trade"],
      ],
    },
    check: {
      prompt: "In the Veridia–Kestrelia example (where 1 sensor costs Kestrelia 1.0 panel and costs Veridia 2.0 panels), why would an exchange rate of 2.5 solar panels per 1 medical sensor NOT produce voluntary mutual trade?",
      choices: [
        "Veridia would reject paying 2.5 panels per sensor because it can already manufacture sensors domestically at an opportunity cost of just 2.0 panels each.",
        "Kestrelia would reject receiving 2.5 panels per sensor because 2.5 panels is lower than its domestic 1.0-panel cost.",
        "Terms of trade must always equal exactly 0.0 panels per sensor for international exchange to occur.",
      ],
      correct: 0,
    },
    reteach:
      "Follow a four-step recipe for every comparative-advantage problem. Step 1: Compute opportunity cost as a ratio ('What you give up / What you gain') for both countries on both goods. Step 2: Circle the SMALLER opportunity cost for Good A—that country exports Good A; circle the SMALLER opportunity cost for Good B—that country exports Good B. Step 3: Pick terms of trade strictly BETWEEN the two countries' opportunity costs for the traded good (here 1.5 sits right between 1.0 and 2.0). Step 4: Verify both nations finish with more of both goods after trading than they could reach alone.",
    transfer: {
      setting: "International trade-policy debate",
      prompt: "A speaker argues that an advanced manufacturing nation should never import textile garments from a smaller developing country because the advanced nation's automated mills can produce both semiconductors and garments faster per worker. How does comparative-advantage analysis evaluate that claim?",
      choices: [
        "The speaker is correct—when one economy holds an absolute output lead in every good, international specialization can never expand combined consumption for both partners.",
        "Both economies should halt cross-border trade permanently so each preserves self-sufficient production of both semiconductors and basic textile garments.",
        "Even with absolute advantage in both, specializing toward semiconductors (widest opportunity-cost edge) and importing garments expands both countries' combined output—while pairing trade with worker retraining.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using the Veridia and Kestrelia table in the stimulus, prove through opportunity costs and terms of trade how both economies gain from specialization and exchange.",
      choices: [
        "Veridia's OC is 0.5 sensors/panel (vs. 1.0) and Kestrelia's OC is 1.0 panel/sensor (vs. 2.0); trading 18 panels for 12 sensors (1.5 panels/sensor) lifts Veridia to (42, 22) vs. (40, 20) alone and Kestrelia to (18, 18) vs. (15, 15) alone.",
        "Because Veridia's workers produce up to 80 solar panels and 40 medical sensors daily, Veridia holds comparative advantage in both goods simultaneously and must export both products to Kestrelia at 3.0 panels per sensor.",
        "Specializing in medical sensors allows Kestrelia to raise its consumption to (18 panels, 18 sensors) solely by forcing Veridia down to (30 panels, 15 sensors), proving trade transfers output rather than creating gains.",
      ],
      correct: 0,
      rubric: {
        what: "calculating opportunity costs to determine comparative advantage, valid terms of trade, and verified mutual gains from exchange",
        notYet: "Confuses absolute advantage with comparative advantage or claims one nation can hold comparative advantage in both goods simultaneously.",
        partly: "Identifies each country's comparative advantage correctly, but omits either exact opportunity-cost ratios or a valid mutually beneficial terms-of-trade verification.",
        yes: "Computes exact opportunity costs for both economies, distinguishes comparative from absolute advantage, selects valid terms of trade between both costs, and verifies strict consumption gains for both partners.",
      },
    },
  },

  "c3.9-12.d2.eco.15.local-impacts": {
    materials: "global apparel-and-electronics supply-chain case map (Midwest legacy factory town vs. coastal Vietnam/Bangladesh export zone), trade-tariff ledger, and multi-impact synthesis chart",
    stimulus:
      "Globalization Linkages — Apparel & Electronics Supply-Chain Integration (1995–2025)\n• Consumer & Macro Growth Effects: Containerized shipping and lower tariff barriers expanded global trade, lowering U.S. retail apparel and consumer-electronics prices by 20–45% in real terms and enabling multinational firms to scale production across specialized regional hubs.\n• Legacy Industrial Town (Midwest U.S.): Closure of two unionized appliance-and-apparel plants displaced 1,800 middle-wage workers; local school property-tax bases shrank and displaced mid-career workers faced prolonged earnings drops without strong retraining investment.\n• Coastal Export Processing Zone (South/Southeast Asia): New export factories lifted millions of rural migrants above subsistence farm incomes and expanded women's paid employment—yet intense buyer price competition also triggered workplace safety lapses, downward pressure on union organizing, heavy textile dye-water runoff into local rivers, and rising maritime bunker-fuel emissions.",
    teach:
      "Globalization is neither an unmixed miracle nor a simple disaster—a single trade agreement or supply-chain shift ripples unevenly across growth, household budgets, worker rights, local tax bases, and ecosystems in different places simultaneously. Lowering tariffs and shipping costs genuinely stretches everyday household budgets through cheaper electronics and clothing while lifting millions of export-zone workers out of extreme rural poverty. At the exact same moment, that same global link can hollow out unionized factory towns in older industrial regions, reward factories that cut corners on building safety or collective bargaining to win low-cost contracts, and externalize textile wastewater and shipping carbon onto coastal communities and the global climate.",
    guided: {
      prompt: "Trace the stimulus's supply-chain link across both regions. What contrasting combination of gains and harms appeared inside the coastal export processing zone itself?",
      choices: [
        "Export factories brought zero employment gains while forcing all U.S. retail electronics prices upward by 45%.",
        "Export factories eliminated all coastal river pollution and automatically established high-wage independent unions across every plant.",
        "Export jobs lifted workers' incomes above rural subsistence and widened women's cash earnings, while razor-thin buyer pricing also pressured labor rights, workplace safety, and local river quality from textile dye runoff.",
      ],
      correct: 2,
      hint: "Look closely at the third bullet: notice both the income/employment opportunities AND the labor-rights and ecological costs inside the export zone.",
    },
    practice: {
      prompt: "After a trade treaty lowers tariffs on imported electric-bicycle parts, domestic bike shops sell affordable commuter e-bikes 28% cheaper and hire more repair technicians, while a domestic aluminum-frame plant lays off 420 workers and overseas bauxite refining expands coal-powered smelting. Which assessment reflects rigorous globalization analysis?",
      choices: [
        "The tariff cut brings dispersed buyer savings and bike-repair jobs alongside concentrated frame-plant layoffs and cross-border smelting emissions—an uneven multi-place impact.",
        "Because domestic riders save 28% on commuter e-bikes, the 420 displaced aluminum-frame workers and expanded coal-powered smelting carry negligible economic or ecological significance.",
        "Reducing import tariffs shrinks total international exchange while eliminating both domestic repair-shop employment and lower retail e-bike prices across the metro economy.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each documented outcome of globalized apparel and electronics supply chains to the dimension of globalization impact it illustrates.",
      pairs: [
        ["20–45% real retail price drops on everyday clothing and electronics expanding household purchasing power", "Consumer living standards and growth impact"],
        ["1,800 displaced unionized plant workers and shrinking school tax revenue in a legacy Midwest town", "Uneven domestic labor and income distribution"],
        ["Workplace safety shortcuts and suppressed union organizing in fiercely price-competing export factories", "Labor-rights pressure in global supply chains"],
        ["Untreated textile dye runoff into coastal rivers alongside higher transoceanic cargo-ship emissions", "Environmental externality across borders"],
      ],
    },
    check: {
      prompt: "Why do many economists and civic leaders argue that the stark choice between 'unregulated globalization' and 'total isolationist autarky' misses practical policy options?",
      choices: [
        "International shipping containers cannot legally cross oceans whenever countries enforce workplace-safety laws.",
        "Governments and coalitions can preserve genuine trade gains while pairing trade rules with enforceable labor/environmental standards, supply-chain audits, and robust domestic worker retraining and regional transition aid.",
        "Trade agreements automatically include automatic full-wage replacement for every displaced worker worldwide without legislation.",
      ],
      correct: 1,
    },
    reteach:
      "Follow any global trade link with a five-compass scan: (1) Growth & Prices—what became cheaper or scaled up? (2) Domestic Workers & Communities—who gained jobs versus who lost concentrated industrial livelihoods? (3) Overseas Workers & Rights—did incomes rise, and were safety and organizing rights protected? (4) Income & Resource Distribution—who captured profits versus bore adjustment costs? (5) Environment—where did factory runoff, extraction, or shipping emissions land? Checking all five points prevents one-sided slogans.",
    transfer: {
      setting: "Corporate & civic supply-chain forum",
      prompt: "A global electronics brand shifts smartphone assembly from Country A to Country B seeking 22% lower labor costs. Consumers keep steady phone prices and Country B's export city gains 15,000 entry-level assembly jobs, while Country A's hub loses contracts and independent monitors flag excessive unpaid overtime and improper solvent disposal in Country B. How should civic analysts diagnose this shift?",
      choices: [
        "Treat the relocation as uniformly successful because global smartphone prices held steady and Country B added 15,000 urban assembly jobs.",
        "Conclude that cross-border outsourcing leaves overseas factory hours, chemical disposal practices, and Country A's regional employment unaffected.",
        "Map the uneven trade-offs explicitly: steady prices and new Country B jobs sit beside Country A contract losses plus labor-rights and solvent harms needing supplier enforcement.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Trace one global trade or production link from the stimulus across growth/prices, labor and rights, income distribution, and the environment in different locations. Which synthesis captures all dimensions accurately?",
      choices: [
        "Global apparel and electronics links cut retail prices 20–45% and raised export-zone earnings above farm subsistence, yet displaced 1,800 Midwest union workers (eroding school taxes), pressured factory safety and unions, and increased coastal dye runoff and shipping emissions.",
        "Globalized supply chains expanded unionized Midwest appliance employment by 1,800 jobs while eliminating untreated coastal textile runoff and pushing U.S. retail apparel and electronics prices upward by 45%.",
        "Globalization shifts affect equity markets and corporate headquarters exclusively, generating negligible changes in household retail budgets, Midwest property-tax bases, coastal workplace safety, or local river quality.",
      ],
      correct: 0,
      rubric: {
        what: "explaining how globalization trends and policies unevenly affect growth, labor, rights, distribution, and the environment across places",
        notYet: "Describes globalization as purely positive or purely negative without tracing concrete multi-location effects across labor, distribution, or the environment.",
        partly: "Traces effects on consumers and workers in two locations accurately, but omits either labor-rights dynamics or environmental externalities.",
        yes: "Traces a concrete global production or trade link across growth/prices, domestic and overseas labor/rights, income distribution, and environmental impacts across multiple places.",
      },
    },
  },

  "c3.9-12.d2.eco.2": {
    materials: "Municipal Library Extended-Hours marginal schedule, Wastewater Filtration marginal-cost/benefit table, and marginal-decision graph paper",
    stimulus:
      "Marginal Analysis Schedule — Municipal Public Library Extended Evening Hours (Past 6:00 PM)\n• Extra Hour 1 (6–7 PM): Marginal Benefit (MB) = $340 | Marginal Cost (MC) = $180 -> Marginal Net = +$160 (Cumulative Net = $160)\n• Extra Hour 2 (7–8 PM): MB = $260 | MC = $190 -> Marginal Net = +$70 (Cumulative Net = $230)\n• Extra Hour 3 (8–9 PM): MB = $220 | MC = $210 -> Marginal Net = +$10 (Cumulative Net = $240)\n• Extra Hour 4 (9–10 PM): MB = $115 | MC = $240 (late-shift overtime) -> Marginal Net = -$125 (Cumulative Net = $115)",
    teach:
      "Many public debates get stuck on all-or-nothing arguments—'stay open all night' versus 'close early'—when real economic decisions happen at the margin: is ONE MORE unit worth taking? Marginal analysis compares the marginal benefit (MB, the added value of the next unit) strictly against the marginal cost (MC, the added expense of that next unit). As long as MB equals or exceeds MC, adding one more unit expands total net benefit—here Hours 1, 2, and 3 add +$160, +$70, and +$10, pushing cumulative net benefit to its $240 peak at 9 PM. Even though cumulative net benefit at Hour 4 is still positive (+$115), adding that fourth hour destroys $125 of value ($115 MB minus $240 MC), so disciplined marginal thinking stops at three extra hours.",
    guided: {
      prompt: "Examine the library extended-hours schedule in the stimulus. How many extra evening hours maximize total net community benefit, and why should the library board stop before Extra Hour 4 (9–10 PM)?",
      choices: [
        "Keep the library open 3 extra hours (until 9 PM), because MB exceeds MC through Hour 3 (peaking cumulative net benefit at $240), whereas Hour 4's marginal cost ($240) exceeds its marginal benefit ($115) by $125.",
        "Keep the library open all 4 extra hours (until 10 PM), because cumulative net benefit ($115) is still above zero.",
        "Keep the library open only 1 extra hour (until 7 PM), because Hour 1 has the single largest marginal net gain (+$160).",
      ],
      correct: 0,
      hint: "Keep adding units while MB >= MC (even when marginal gain is small like +$10), and stop the moment MC rises above MB.",
    },
    practice: {
      prompt: "A city evaluates adding successive wastewater-filtration stages to clean river runoff: Stage 1 (MB $500k, MC $200k), Stage 2 (MB $340k, MC $250k), Stage 3 (MB $210k, MC $310k), Stage 4 (MB $90k, MC $420k). Using marginal benefits and costs, which filtration level should you argue for?",
      choices: [
        "Stop at Stage 1 alone because Stage 2 yields $90k in net value, which is smaller than Stage 1's initial +$300k surplus.",
        "Build all four stages together because Stage 1's +$300k surplus absorbs part of the negative marginal losses incurred on Stages 3 and 4.",
        "Fund through Stage 2 ($390k cumulative net), because Stage 2's MB ($340k) beats its MC ($250k) by +$90k while Stage 3's MC ($310k) exceeds MB ($210k).",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each marginal decision point by whether adding the next unit increases net value, breaks even at the optimum, or reduces net value.",
      pairs: [
        ["Library Hour 2: Marginal Benefit $260 vs. Marginal Cost $190", "Add this unit (MB > MC; net value rises +$70)"],
        ["Library Hour 3: Marginal Benefit $220 vs. Marginal Cost $210", "Add this unit (MB > MC; reaches peak net value)"],
        ["Library Hour 4: Marginal Benefit $115 vs. Marginal Cost $240", "Do not add (MC > MB; net value falls -$125)"],
        ["Tutoring Hour 3: Marginal Benefit $50 vs. Marginal Cost $50", "Stopping threshold (MB = MC; net value maximized)"],
      ],
    },
    check: {
      prompt: "Why does stopping after Extra Hour 1 (6–7 PM) leave community value on the table even though Hour 1 has the highest single-hour surplus (+$160)?",
      choices: [
        "Marginal analysis requires always spending 100% of a city's library budget regardless of patron demand.",
        "Hours 2 and 3 still generate more additional benefit than they cost (+$70 and +$10), raising total net benefit from $160 up to $240.",
        "Because marginal cost drops to $0 after 7 PM, all remaining evening hours are completely free.",
      ],
      correct: 1,
    },
    reteach:
      "Picture marginal analysis as climbing a hill one step at a time. Before every single step, look ONLY at that next step—not the average of previous steps: does that step's extra benefit (MB) beat or match its extra cost (MC)? If yes, step up! The moment the next step costs more than it adds (MC > MB), stop right there—you are standing on the summit of maximum total net benefit, and one more step actually walks downhill.",
    transfer: {
      setting: "School tutoring-center staffing plan",
      prompt: "A high-school writing center schedules weekend peer tutors: Hour 1 yields $95 in measured student-value benefit at $40 staffing cost; Hour 2 yields $70 benefit at $45 cost; Hour 3 yields $50 benefit at $50 cost; Hour 4 yields $30 benefit at $65 overtime cost. Applying marginal analysis, how many weekend hours should the center staff?",
      choices: [
        "Staff only 1 hour so average tutoring cost stays at $40 per hour and Hour 1 delivers the widest single-hour gap.",
        "Staff all 4 hours because cumulative student value ($245) remains above cumulative four-hour staffing cost ($200).",
        "Staff 3 hours (where MB = MC = $50), because Hours 1–2 add +$80 net, Hour 3 reaches the peak, and Hour 4 loses $35 net.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Build a marginal-analysis argument for or against extending the stimulus's library hours from 9 PM to 10 PM (Extra Hour 4). Which economic argument is completely accurate?",
      choices: [
        "Argue against adding Hour 4 (9–10 PM): even though four-hour cumulative net benefit stays positive ($115), Hour 4 brings $115 MB against $240 MC—reducing community net value by $125 compared with stopping at 9 PM ($240 peak).",
        "Argue for adding Hour 4 (9–10 PM) because cumulative benefit across all four evening hours ($935) still exceeds cumulative cost ($820), demonstrating that every scheduled evening hour contributes positive net value.",
        "Argue against adding Hours 2, 3, and 4 because marginal benefit declines steadily after 7 PM, meaning Hour 1 is the sole evening hour where added library value exceeds added staffing expense.",
      ],
      correct: 0,
      rubric: {
        what: "using marginal benefit and marginal cost comparisons to argue for or against an incremental economic policy step",
        notYet: "Uses only total/cumulative benefit versus total cost or stops as soon as marginal benefit begins declining even while MB > MC.",
        partly: "Identifies the optimal stopping unit accurately, but omits explicit MB versus MC dollar comparisons explaining why the next unit is or is not worth adding.",
        yes: "Compares exact marginal benefits and marginal costs step by step, distinguishes total surplus from marginal change, and argues clearly for the exact point maximizing net benefit.",
      },
    },
  },

  "c3.9-12.d2.eco.3": {
    materials: "EV & battery-storage production-incentive dossier, automaker profit-margin chart, and market-allocation flowchart ('What gets produced?' and 'Who gets access?')",
    stimulus:
      "Market Incentives Steering Output & Access — Electric Vehicles and Grid Batteries (2021–2025)\n• Profit & Policy Signals: Automakers earn roughly $11,000 gross profit margin on a $62,000 electric SUV versus $2,200 on a $27,000 compact electric hatchback; meanwhile, federal manufacturing tax credits reward domestic battery-pack gigawatt-hours scaled rapidly.\n• Production Response ('What Gets Made'): Capital, lithium supply, and electrical engineers flow heavily toward luxury electric SUVs, pickup trucks, and utility-scale grid storage—leaving entry-level $25,000 compact EVs scarce in early model years.\n• Access & Evolution ('Who Gets Output'): Higher-income households and commercial utilities secure the earliest output because they can pay higher sticker prices and claim upfront credits; only as battery pack costs drop (~60% over a decade) and used EVs enter resale markets does broader middle-income access widen.",
    teach:
      "In a market economy, prices and expected profits act as decentralized steering signals answering two core economic questions: *what* firms choose to produce and *who* gets access to that output. When electric SUVs generate five times the profit margin of compact hatchbacks ($11,000 vs. $2,200), rational firms allocate factories, engineers, and scarce battery minerals toward larger high-margin models first—meaning early output flows primarily to higher-income buyers willing and able to pay $62,000. Tracing incentives does not stop at criticizing luxury models: it also shows how policymakers or scale economies can reshape those signals—for instance, capping tax-credit vehicle prices or subsidizing used-EV buyers—to steer production and access toward lower-income commuters sooner.",
    guided: {
      prompt: "Using the EV market dossier in the stimulus, why did automakers launch far more $62,000 electric SUVs than $27,000 compact electric hatchbacks during early production years?",
      choices: [
        "Federal crash-testing agencies prohibited compact electric hatchbacks from using lithium-ion packs inside standard passenger frames.",
        "Higher margins ($11,000 vs. $2,200) steered scarce factories, engineers, and battery supplies into pricier SUVs aimed at affluent buyers first.",
        "Compact electric hatchbacks require five times more raw lithium per battery pack than heavy full-size electric pickup trucks.",
      ],
      correct: 1,
      hint: "Compare the two gross profit margins in the first bullet and trace how profit incentives direct scarce capital and engineering talent.",
    },
    practice: {
      prompt: "In a growing metro area, private real-estate developers earn a 19% return building luxury one-bedroom apartments ($2,800/month rent) compared with a 4% return building modest three-bedroom workforce family apartments ($1,450/month rent). What does market-incentive analysis predict about new construction and who gets access?",
      choices: [
        "Without altered incentives (density bonuses or targeted credits), private capital flows into luxury one-bedrooms, serving affluent renters first while underserving workforce families.",
        "Real-estate developers voluntarily forego the 19% return and construct exclusively $1,450 three-bedroom family buildings to match citywide demographic ratios.",
        "Expected profit margins rarely influence residential construction mix because developers set building layouts purely from architectural tradition rather than rental returns.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each economic signal or market response to whether it illustrates a reward incentive, a production-mix shift, or a distribution-of-access outcome.",
      pairs: [
        ["$11,000 profit margin on electric SUVs versus $2,200 on compact hatchbacks", "Market reward / profit incentive"],
        ["Automakers channeling engineers and lithium contracts into large SUVs and utility storage first", "Production-mix response ('what gets made')"],
        ["Higher-income buyers capturing early EV models until battery costs fall and used vehicles emerge", "Distribution-of-access outcome ('who gets it')"],
        ["Capping EV tax credits at vehicles priced under $35,000 and adding point-of-sale used-EV rebates", "Policy modification redirecting production and access"],
      ],
    },
    check: {
      prompt: "Why do pharmaceutical companies historically invest far more private R&D capital into chronic-condition medications for wealthy-nation markets than into vaccines for tropical diseases affecting primarily low-income regions?",
      choices: [
        "Tropical pathogens cannot be cultured safely inside modern university or private biomedical research facilities anywhere in the world.",
        "International trade treaties legally prohibit pharmaceutical corporations from marketing preventative vaccines outside North America and Europe.",
        "Private R&D follows expected purchasing power and revenue returns, so low-income diseases draw less investment unless grants or purchase guarantees alter rewards.",
      ],
      correct: 2,
    },
    reteach:
      "Follow the money arrow inside any market system with two paired questions: (1) 'Where is the steepest reward or profit margin?' -> That tells you WHAT producers will build first and fastest. (2) 'Who holds the purchasing power to pay that price?' -> That tells you WHO gets first access. If society wants different output or wider access—like affordable workforce housing, budget EVs, or neglected-disease vaccines—you must change the underlying reward signal rather than wishing firms ignored profits.",
    transfer: {
      setting: "State clean-heating rebate redesign",
      prompt: "A state wants HVAC contractors to install energy-efficient heat pumps in older multi-family rental buildings, yet contractors currently focus almost entirely on affluent single-family suburban homes where margins and simple installations pay better. Which reform directly uses market incentives to redirect output and access?",
      choices: [
        "Offer higher per-unit rebates and streamlined bulk permits for multi-family rental retrofits so serving lower-income buildings becomes financially competitive for contractors.",
        "Distribute a voluntary trade newsletter urging private HVAC contractors to install complex multi-family heat pumps at an operating loss out of civic duty.",
        "Eliminate statewide heat-pump installation rebates while imposing slower municipal permitting reviews strictly on older multi-family apartment buildings.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using the EV and battery case in the stimulus, explain how market incentives determine both what gets produced and who gains access—and note one way policy or scale can widen access over time.",
      choices: [
        "Automakers prioritize electric SUVs purely because compact cars have zero buyer demand, while a 60% drop in battery-pack costs and used resale fleets rarely expand middle-income vehicle access.",
        "Higher SUV margins ($11,000 vs. $2,200) steer factories and engineers toward upscale models bought first by affluent households; broader access widens as scale cuts battery costs (~60%), used EVs enter resale, or policies cap credit prices for affordable models.",
        "Stronger profit margins on $62,000 electric SUVs require automakers and battery suppliers to halt utility-scale grid storage projects permanently regardless of federal manufacturing tax credits.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how profit and policy incentives steer both production mix and buyer access in a market system",
        notYet: "Describes a product market without connecting price/profit incentives to what firms produce or who gains access.",
        partly: "Explains how incentives shape what firms produce OR who gains access, but omits the other side or leaves out how changing incentives shifts outcomes.",
        yes: "Clearly traces how price and profit signals determine both production mix and unequal initial access, and shows how scale economies or redesigned incentives reshape who gets output.",
      },
    },
  },

  "c3.9-12.d2.eco.4": {
    materials: "two-sided market concentration cards (rural hospital nurse-employment monopsony, regional grain elevator, metro hospital network, online athletic-shoe marketplace), seller-vs-buyer power matrix",
    stimulus:
      "Measuring Competition on BOTH Sides of a Market (Seller Power & Buyer Power)\n• Market A (Rural County Registered-Nurse Labor Market): 320 licensed nurses live in the county, yet ONE consolidated regional hospital system employs 84% of all nurses within a 60-mile radius -> Many sellers of labor, one dominant buyer (high buyer concentration = monopsony power to hold down wages and set shift schedules).\n• Market B (Metro-Area Registered-Nurse Labor Market): 12 independent competing hospital systems and 40 outpatient clinics compete actively for nurses -> Broad options on both sides limit any single employer's wage-setting leverage.\n• Market C (Regional Farm Grain Elevator): 280 independent wheat farmers must haul grain to ONE rail-connected grain elevator within 50 miles -> High buyer concentration gives the elevator leverage over grading fees and purchase prices.\n• Market D (Online Running-Shoe Retail): 400+ competing shoe retailers sell to millions of comparison-shopping consumers -> High competition on both seller and buyer sides.",
    teach:
      "Evaluating market competition requires inspecting BOTH sides of the exchange—not just counting sellers, but also counting buyers. When one seller dominates many buyers (monopoly), that firm sets high prices; symmetrically, when one dominant buyer faces many scattered sellers—a structure economists call **monopsony**—that single buyer holds strong power to push prices or wages downward and dictate contract terms. In Market A, 320 rural nurses have little bargaining leverage when a single regional hospital system buys 84% of local nursing labor, just as 280 wheat farmers face tight terms when only one rail-connected grain elevator serves their county. Checking outside options on both sides shows who truly sets the terms.",
    guided: {
      prompt: "Compare Market A (rural hospital nursing) and Market B (metro hospital nursing) in the stimulus. Why do nurses in Market A hold far weaker wage and scheduling leverage than nurses in Market B?",
      choices: [
        "Rural registered nurses hold strong monopoly seller power because 320 licensed nurses live inside the same county border.",
        "Metropolitan hospitals are mandated by federal labor law to pay double rural salaries regardless of local competing hospital networks.",
        "One regional hospital employs 84% of local nurses (monopsony buyer power), leaving few local employer alternatives compared with 12 competing metro systems.",
      ],
      correct: 2,
      hint: "Look at the buyer (employer) side of the labor market: 1 system controlling 84% of local jobs versus 12 independent hospital systems.",
    },
    practice: {
      prompt: "In a midwestern agricultural valley, 280 independent wheat growers sell their harvest to the single rail-connected grain elevator within 50 miles because trucking grain farther erases all profit. Which side of this market faces weak competition, and what is the likely result?",
      choices: [
        "The 280 wheat growers hold concentrated monopoly seller power and dictate purchase prices directly to the single grain elevator.",
        "The buyer side is concentrated (monopsony), giving the lone rail elevator strong leverage over purchase prices, storage fees, and grading terms.",
        "Both buyers and sellers face balanced two-sided competition because 280 farms represent a large number of local agricultural producers.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each real-world market profile by where market power—or broad two-sided competition—is located.",
      pairs: [
        ["One regional hospital system hiring 84% of registered nurses across a rural county", "Concentrated buyer power (monopsony)"],
        ["One rail-connected grain elevator buying wheat from 280 independent local farms", "Concentrated buyer power (monopsony)"],
        ["One patented pharmaceutical firm selling the sole approved therapy for a rare disorder to thousands of clinics", "Concentrated seller power (monopoly)"],
        ["400+ online athletic-shoe retailers competing for millions of comparison-shopping consumers", "High competition on both seller and buyer sides"],
      ],
    },
    check: {
      prompt: "A town's largest warehouse employer adds a 'non-compete clause' forbidding hourly logistics workers from joining rival regional warehouses for twelve months after quitting. How does this contract rule alter competition in the local labor market?",
      choices: [
        "It reduces competition among labor buyers by cutting off workers' outside job options, strengthening the incumbent employer's leverage over wages and terms.",
        "It increases two-sided labor competition by guaranteeing departing warehouse workers automatic offers from twelve rival regional logistics centers.",
        "It shifts the warehouse from acting as an employer of logistics labor into operating as a price-taking agricultural commodity seller.",
      ],
      correct: 0,
    },
    reteach:
      "Always draw a two-column scale when judging competition: Left Column = Sellers' Choices (how many buyers can they sell to?), Right Column = Buyers' Choices (how many sellers can they buy from?). If buyers have only 1–3 sellers, sellers hold the power (monopoly/oligopoly). If sellers—like rural nurses or wheat farmers—have only 1 realistic buyer, that buyer holds the power (monopsony). True robust competition exists only when BOTH sides have genuine, accessible alternatives.",
    transfer: {
      setting: "Antitrust hospital-merger hearing",
      prompt: "Two of the three hospital networks in a mid-sized metropolitan county propose merging into one system employing 79% of local surgical technicians and operating 81% of county hospital beds. Why might antitrust investigators evaluate BOTH the patient-billing side and the technician-hiring side?",
      choices: [
        "Federal antitrust enforcement reviews only retail grocery mergers and never inspects regional hospital consolidations or staff labor markets.",
        "Consolidating three regional hospital networks down to two automatically strengthens two-sided competition for both patients and surgical staff.",
        "Controlling 81% of beds grants near-monopoly seller leverage over patient/insurer billing, while employing 79% of technicians grants monopsony buyer leverage over wages.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate the extent of competition on BOTH the buyer and seller sides across two contrasting markets from the stimulus, showing clearly when one side can dictate terms.",
      choices: [
        "Market competition depends strictly on how many workers or farmers exist; whenever hundreds of nurses or growers participate, both sides hold equal bargaining leverage regardless of buyer concentration.",
        "Online running-shoe retail (400+ sellers, millions of shoppers) has broad competition on both sides, whereas rural nursing (84% single-hospital share) and regional grain hauling (one rail elevator) leave hundreds of sellers facing monopsony buyer power over pay and terms.",
        "In rural nursing (Market A), 320 licensed nurses exercise monopoly seller control over the sole hospital, whereas in online running shoes (Market D), 400 independent retailers operate as one unified natural monopoly.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating competition on both seller and buyer sides of specific markets and identifying monopoly versus monopsony leverage",
        notYet: "Evaluates only seller counts while overlooking buyer/employer concentration or mislabels monopsony as monopoly.",
        partly: "Accurately compares seller options across two markets, but only partially analyzes buyer-side concentration and term-setting leverage.",
        yes: "Evaluates outside alternatives on both seller and buyer sides accurately, distinguishing monopoly from monopsony and tracing how concentration shifts price, wage, or contract power.",
      },
    },
  },

  "c3.9-12.d2.eco.5.competition": {
    materials: "Cedar Heights broadband before-and-after comparison table (2021 vs. 2024), regional airline entry case brief, and market-outcomes evaluation sheet",
    stimulus:
      "Before-and-After Market Entry — Residential Broadband in Cedar Heights (2021 vs. 2024)\n• 2021 (Single Incumbent Cable ISP): Monthly price = $88/month for 100 Mbps download / 10 Mbps upload; strict 1 TB monthly data cap with overage fees; average repair wait = 5 business days; 24-month contract with $180 cancellation penalty; incumbent operating margin = 42%.\n• 2024 (After Two Rival Fiber Providers Enter): Incumbent and fiber rivals offer $55/month for 500 Mbps symmetrical speeds (-37.5% price drop, 5x faster download); data caps eliminated; average repair wait cut to 24 hours; month-to-month cancellation; incumbent operating margin narrows to 19%, and one small legacy DSL reseller exits the market.",
    teach:
      "Competition is not just an abstract chart label—comparing a market before and after genuine rivals enter reveals concrete shifts in price, quality, innovation, and firm profitability. When Cedar Heights went from one incumbent cable provider in 2021 to three competing broadband networks in 2024, consumers saw monthly bills fall 37.5% ($88 to $55), speeds jump fivefold (100 to 500 Mbps), data caps disappear, and repair wait times shrink from five days to twenty-four hours. A complete high-school economic picture also notes the producer side: fierce rivalry compresses incumbent profit margins (42% down to 19%) and pushes higher-cost legacy firms (like small DSL resellers) to innovate, merge, or exit.",
    guided: {
      prompt: "Compare Cedar Heights's 2021 and 2024 broadband data in the stimulus. Which concrete package of consumer and producer changes resulted from two rival fiber networks entering the market?",
      choices: [
        "Consumer prices fell 37.5% ($88 to $55), speeds jumped fivefold with no data caps and 24-hour repairs, while incumbent profit margins compressed from 42% to 19% and a slower DSL reseller exited.",
        "Monthly prices rose from $55 to $88 while download speeds dropped by half because rivalry forced every provider to cut service quality.",
        "Incumbent profit margins doubled to 84% while repair wait times lengthened from 24 hours to five business days.",
      ],
      correct: 0,
      hint: "Track all four indicators between 2021 and 2024: monthly bill, speed/service terms, incumbent operating margin, and exit of the legacy DSL firm.",
    },
    practice: {
      prompt: "For six years, a single legacy airline flew nonstop between MidCity and CoastPort at an average round-trip fare of $490 with strict bag and change fees. After two low-cost carriers enter the route, average fares drop to $265, flight frequencies double, and the legacy carrier waives basic change fees—while cutting unprofitable overnight cargo hops. What broader economic pattern does this confirm?",
      choices: [
        "Adding rival airlines always drives average passenger fares upward because airports double landing taxes automatically.",
        "Legacy carriers never respond to new entrants because passengers ignore $225 fare savings.",
        "Increased seller competition pressures incumbents to cut prices, improve service flexibility, and streamline inefficient operations to retain customers.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each before-and-after outcome in Cedar Heights's broadband market to the economic consequence of competition it represents.",
      pairs: [
        ["Monthly bill dropping from $88 to $55 (-37.5%) while data-cap overage fees vanish", "Lower consumer prices"],
        ["Download speeds rising from 100 to 500 Mbps and repair waits shrinking from 5 days to 24 hours", "Higher service quality and innovation"],
        ["Incumbent operating profit margin tightening from 42% down to 19%", "Compressed incumbent profit margins"],
        ["A higher-cost legacy DSL reseller shutting down when unable to match fiber speeds and prices", "Market exit of less-efficient legacy firms"],
      ],
    },
    check: {
      prompt: "Why can intense competition in an industry with huge fixed upfront costs—like laying redundant fiber cables or building duplicate passenger rail lines—eventually lead to fewer competitors again if unchecked?",
      choices: [
        "Consumers prefer paying $88 per month over $55 per month whenever speeds reach 500 Mbps.",
        "Thin profit margins against heavy fixed infrastructure debt can push weaker rivals to exit or merge, reminding regulators to monitor post-entry consolidation.",
        "Federal telecommunications statutes require every suburb to ban fiber networks after three years of service.",
      ],
      correct: 1,
    },
    reteach:
      "Measure competition's effects with a four-box Before-and-After scorecard: Box 1 (Price—did bills fall?), Box 2 (Quality & Choice—did speeds, reliability, or contract terms improve?), Box 3 (Innovation—did incumbents finally upgrade outdated gear?), and Box 4 (Producer Impact—did profit margins tighten or outdated firms exit?). Tracing all four boxes shows both why consumers love healthy competition and why firms constantly lobby for barriers or mergers to escape it.",
    transfer: {
      setting: "Generic prescription-drug market review",
      prompt: "When a brand-name asthma inhaler's twenty-year patent expires, four FDA-approved generic manufacturers enter within eighteen months. Retail prices fall 68%, pharmacy stockouts decline, and the original brand firm launches an improved digital dose-counter inhaler while its legacy profit margin drops sharply. Which explanation aligns with competitive-market outcomes?",
      choices: [
        "Post-patent entry drove steep price reductions (-68%), wider supply reliability, and defensive product innovation by the incumbent while compressing monopoly-era margins.",
        "Patent expiration raised retail inhaler prices by 68% because four rival makers coordinated higher patient copays.",
        "Generic entry had zero effect on the original manufacturer's profit margin or product-improvement decisions.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using concrete before-and-after metrics from Cedar Heights in the stimulus, describe the consequences of increased competition for prices, product quality/choice, and sellers.",
      choices: [
        "New fiber entrants left Cedar Heights household service largely unchanged because the incumbent cable company retained its $88 rate, 1 TB monthly cap, 24-month contract, and 5-day repair window.",
        "Added rivalry prompted the incumbent cable firm to lift monthly bills to $110 and lengthen two-year cancellation penalties so it could defend its 42% operating margin while DSL resellers expanded.",
        "Two fiber entrants cut broadband prices 37.5% ($88 to $55), raised speeds fivefold (100 to 500 Mbps), removed data caps and cancellation fees, and cut repair waits to 24 hours—compressing incumbent margins from 42% to 19% and pushing a legacy DSL reseller out.",
      ],
      correct: 2,
      rubric: {
        what: "describing concrete before-and-after consequences of market competition on prices, quality/choice, and producer margins/exit",
        notYet: "States generally that 'competition is good' without citing before-and-after changes in price, quality, choice, or producer outcomes.",
        partly: "Traces consumer price and quality improvements accurately using evidence, but omits how competition affects incumbent margins, innovation, or firm exit.",
        yes: "Uses concrete before-and-after market evidence to explain competition's effects on prices, quality, choice, and producer margins or exit accurately.",
      },
    },
  },

  "c3.9-12.d2.eco.6": {
    materials: "market-failure diagnostic cards (negative externality, public good/free rider, asymmetric information), government-failure critique sheet, and policy-response evaluation table",
    stimulus:
      "Market Inefficiencies Inviting Public Involvement — Plus Limits of Public Intervention\n• Case 1 (Negative Externality): A riverside chemical dye plant cuts internal costs by discharging untreated wastewater downstream, inflicting $4.8M/year in municipal water-treatment expenses and ruined fisheries not reflected in the plant's dye price.\n• Case 2 (Public Good & Free-Rider Problem): A coastal floodwall and storm-siren network protects every town resident whether or not they pay (non-excludable, non-rival); private insurers cannot profitably charge individual neighbors voluntarily because free riders still receive protection.\n• Case 3 (Asymmetric Information): Used-car wholesalers know which vehicles suffered hidden saltwater flood corrosion while retail buyers cannot inspect internal wiring easily—driving honest sellers out unless state flood-title disclosure laws apply.\n• Possible Public-Response Shortfalls ('Government Failure'): Agencies may face regulatory capture by regulated firms, slow outdated standards, or high compliance paperwork that burdens small ethical businesses disproportionately.",
    teach:
      "Why do market economies still invite government rules, taxes, and public infrastructure? Economists point to documented **market failures**—situations where voluntary private prices miss real social costs or cannot fund vital shared goods. Untreated factory runoff imposes unpriced harm on downstream towns (negative externality); coastal floodwalls and storm sirens cannot exclude non-payers so private markets underprovide them (public goods); and hidden flood damage lets dishonest sellers exploit uninformed buyers (asymmetric information). Yet rigorous economic thinking never stops at naming a market failure: it also asks where a government response might itself fall short—through regulatory capture, sluggish enforcement, or rigid compliance costs—so public interventions stay accountable and well-targeted.",
    guided: {
      prompt: "Analyze Cases 1, 2, and 3 in the stimulus. Why will private market competition alone typically underprovide Case 2's coastal floodwall and storm-siren network?",
      choices: [
        "Coastal municipalities lack licensed private civil-engineering contractors capable of constructing concrete seawalls or electronic sirens.",
        "Because floodwalls and sirens protect non-payers too (non-excludable, non-rival), free-riding blocks profitable private billing—inviting public tax funding.",
        "Coastal floodwalls suffer mainly from asymmetric information because homeowners cannot tell whether seawalls are constructed from stone or timber.",
      ],
      correct: 1,
      hint: "Look at Case 2's two economic traits (non-excludable, non-rival) and the resulting free-rider dilemma.",
    },
    practice: {
      prompt: "A state environmental agency levies a per-ton pollution charge on Case 1's riverside chemical plant equal to downstream treatment damages, yet five years later an audit reveals the agency exempted the two largest politically connected plants while imposing heavy paperwork on tiny family laundries. Which economic analysis captures BOTH sides of this story?",
      choices: [
        "Downstream runoff is a negative externality justifying public action, while exempting politically connected plants illustrates 'government failure' (regulatory capture) requiring oversight.",
        "The compliance audit confirms that downstream river wastewater imposes negligible treatment costs on cities and should be deregulated entirely.",
        "Regulatory capture occurs exclusively among competing farmers' market stalls and cannot arise inside state environmental enforcement agencies.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each real-world economic inefficiency—or public-intervention limit—to the correct economic concept.",
      pairs: [
        ["Chemical dye factory dumping untreated wastewater onto downstream cities without paying cleanup costs", "Negative externality"],
        ["Coastal storm-warning sirens and municipal floodwalls protecting paying and non-paying residents alike", "Public good (free-rider problem)"],
        ["Used-car dealers concealing hidden saltwater flood corrosion from retail shoppers", "Asymmetric information"],
        ["Regulators granting quiet exemptions to influential corporate lobbyists while delaying safety updates", "Government failure (regulatory capture)"],
      ],
    },
    check: {
      prompt: "How do mandatory state flood-title disclosures and FDA clinical drug-safety testing address the specific market failure of asymmetric information?",
      choices: [
        "They convert private automobiles and prescription medicines into non-excludable public goods supplied free via municipal property taxes.",
        "They prohibit retail consumers from buying used vehicles or new brand-name medications inside private commercial dealerships and pharmacies.",
        "They mandate verified disclosure of hidden quality or safety risks buyers cannot observe alone, restoring trust so honest high-quality sellers survive.",
      ],
      correct: 2,
    },
    reteach:
      "Use a two-step diagnostic whenever someone asks 'Should government step into this market?' Step 1 (Name the Exact Market Failure): Is an uninvolved bystander getting hurt without compensation (negative externality)? Can non-payers enjoy a shared asset for free (public good)? Does one side hide critical safety flaws (asymmetric information)? Or does one seller dominate (monopoly)? Step 2 (Check for Government Failure): Before cheering a public fix, ask how the rule could misfire—capture by lobbyists, outdated red tape, or weak enforcement—and design transparency safeguards alongside the fix.",
    transfer: {
      setting: "Municipal cybersecurity & power-grid hearing",
      prompt: "A regional electric utility skips expensive cyber-defense upgrades because a major blackout would inflict $600 million in hospital, transit, and small-business losses across the whole state—far larger than the utility's own lost meter revenue. Which market-failure explanation best explains why federal and state regulators step in with mandatory grid-security standards?",
      choices: [
        "Regional electric transmission grids operate as perfectly competitive commodity markets with low startup costs and dozens of overlapping neighborhood wiring networks.",
        "Mandatory electric grid-security standards exist primarily to fix asymmetric information in retail used-vehicle flood disclosures rather than utility spillovers.",
        "A catastrophic blackout imposes massive unpriced spillover losses (negative externality) across hospitals and firms beyond the utility's ledger—though rules must avoid rigid bureaucratic lag.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using evidence from the stimulus, explain two distinct market inefficiencies that invite government involvement AND identify one way a public response can still fall short.",
      choices: [
        "Public involvement addresses negative externalities ($4.8M/year unpriced dye runoff), public-good free-riding (coastal floodwalls/sirens), and asymmetric information (hidden flood cars), yet can still fall short via regulatory capture, slow updates, or heavy small-firm compliance costs.",
        "Private markets rarely suffer from unpriced downstream pollution, free-rider underprovision, or hidden vehicle-quality gaps, meaning government agencies intervene primarily to expand administrative paperwork and raise consumer prices.",
        "Once a legislature identifies a documented market failure such as river pollution or flood-car fraud, regulatory enforcement eliminates lobbyist capture, outdated rules, and unequal small-business compliance burdens automatically.",
      ],
      correct: 0,
      rubric: {
        what: "explaining market failures that invite public involvement alongside realistic limits of government intervention",
        notYet: "Argues government should always or never intervene without diagnosing concrete market failures or acknowledging public-response limitations.",
        partly: "Diagnoses two distinct market failures accurately with examples, but omits how a public intervention itself can fall short (capture, lags, compliance costs).",
        yes: "Accurately explains multiple concrete market failures (externality, public good, asymmetric information) inviting public action and balances them with realistic limits of government responses.",
      },
    },
  },
};
