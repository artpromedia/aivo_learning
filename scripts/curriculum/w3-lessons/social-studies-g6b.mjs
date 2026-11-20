/**
 * Wave 3 lesson sources — Social Studies Grade 6 Part B (`social-studies-g6b`, Chrono).
 *
 * Covers 43 Grade 6 C3 Social Studies skills across economics (5), geography in
 * social studies (12), history (15), and inquiry & sources (11). Compiles with
 * `social-studies-g6a` into `social-studies-g6-lessons-fall-2026`. Authored with
 * authentic middle-school primary-source dossiers, spatial datasets, economic models,
 * civic deliberation cases, balanced 0/1/2 keys, and full R11–R15 compliance.
 */

export const lessons = {
  // =========================================================================
  // ECONOMICS (5 skills)
  // =========================================================================

  "c3.6.d2.eco.5": {
    materials: "barter-vs-currency trade simulation cards, Lydian coin reference card, and a transaction-cost comparison organizer",
    stimulus:
      "Market Ledger — Riverford Artisans' Fair (Barter vs. Coinage)\n• Without money: Tariq the potter has 6 glazed bowls and needs 2 yards of linen. Maya the weaver has linen but wants cedar firewood, not pottery. Ben the woodcutter has cedar firewood and wants copper fishhooks, while Lila the smith has fishhooks and finally wants Tariq's bowls.\n• With silver trade coins: Each artisan sells goods for coins priced in standard units (1 bowl = 2 coins; 1 yard linen = 3 coins; 1 bundle firewood = 6 coins; 1 set fishhooks = 6 coins) and buys directly from any stall.",
    teach:
      "In a pure barter market, every trade requires a double coincidence of wants: both people must happen to want exactly what the other is offering at that moment. In the Riverford Artisans' Fair ledger, Tariq cannot get linen from Maya without first hunting down Lila, trading bowls for fishhooks, then finding Ben to swap fishhooks for firewood, and finally returning to Maya—four exhausting negotiations that burn hours and risk spoiled or broken goods. Economists call the search time, haggling effort, and transport friction of arranging a trade transaction costs. Money sharply lowers those transaction costs by acting as a widely accepted medium of exchange, a shared unit of account for comparing prices, and a store of value you can hold between sales. With standardized coins, Tariq sells three bowls to Lila for 6 coins and immediately pays Maya 6 coins for two yards of linen, completing in two simple steps what barter turned into a four-person puzzle.",
    guided: {
      prompt: "Using the Riverford Artisans' Fair ledger, why did introducing standardized silver coins cut Tariq's transaction costs compared with pure barter?",
      choices: [
        "Coins ended multi-step barter chains so Tariq could sell bowls once and buy linen directly",
        "Coins raised clay bowl prices so artisans had to bring twice as much raw pottery to every stall",
        "Coins guaranteed Maya would weave extra linen yards even when nobody requested cloth that week",
      ],
      correct: 0,
      hint: "Count how many separate trades Tariq had to arrange to get linen without money, then compare that with buying linen using coins.",
    },
    practice: {
      prompt: "In ancient Lydia around 600 BCE, stamped electrum coins replaced unweighed lumps of raw metal in regional markets. Which transaction cost did standardized, government-stamped coins most directly reduce for visiting merchants?",
      choices: [
        "The autumn rainfall and mud delays that slowed wool caravans along Anatolian mountain passes",
        "The haggling and time spent weighing and verifying metal purity at every stall before a sale",
        "The overland distance separating coastal Aegean trading harbors from inland Anatolian grain farms",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday exchange problem to the economic function of money that lowers its transaction cost.",
      pairs: [
        ["A carpenter cannot find a dentist who wants a wooden bookcase in return for a filling", "Medium of exchange ends double coincidence of wants"],
        ["Shoppers struggle to compare whether 14 apples or 3 notebooks represent greater value", "Unit of account provides one common price scale"],
        ["A peach grower wants to save summer harvest earnings to buy winter coats in November", "Store of value holds purchasing power across seasons"],
        ["A bicycle repair shop posts clear repair rates instead of listing swap ratios for 20 different goods", "Unit of account provides one common price scale"],
      ],
    },
    check: {
      prompt: "A town holds a neighborhood tool-and-craft swap where only direct item-for-item trades are allowed, and half the attendees leave empty-handed despite bringing useful items. What explains this breakdown?",
      choices: [
        "Residents brought durable tools, leaving too much neighborhood surplus for any fair exchanges to occur",
        "Direct swaps require municipal officials to set fixed craft quotas for every participating household",
        "High search friction kept many traders from finding a partner who wanted what they brought and held what they sought",
      ],
      correct: 2,
    },
    reteach:
      "Picture transaction costs as the hidden friction wrapped around every trade: time spent searching for a willing partner, trouble measuring value, and risk that perishable goods spoil before you trade them. Barter multiplies that friction because you need a double coincidence of wants—I must want your item while you simultaneously want mine. Money removes that bottleneck by splitting one complicated swap into two clean halves: sell what you produce to anyone who wants it for money, then spend that money at any vendor selling what you need. Even digital balances and school cafeteria accounts work on the exact same principle, turning complex matching chains into simple exchanges.",
    transfer: {
      setting: "Middle school club carnival",
      prompt: "At a school heritage fair, five student clubs initially agree to barter craft kits, snacks, and bookmarks directly with one another, causing long bottlenecks at every table. How would issuing uniform $1 fair tickets change exchange across the gym?",
      choices: [
        "Clubs accept tickets from any buyer and spend them at any booth without item-to-item matching",
        "Every club table must charge an identical single-ticket rate for both bookmarks and full meals",
        "Student treasurers stop tracking sales totals because uniform tickets cannot act as a unit of account",
      ],
      correct: 0,
    },
    show: {
      prompt: "A coastal fishing village switches from bartering dried mackerel for grain, rope, and salt to using standardized bronze tokens backed by the harbor guild. Which explanation best captures how this shift transforms local exchange?",
      choices: [
        "Bronze tokens increase seasonal mackerel catches across coastal waters regardless of storm patterns",
        "Bronze tokens cut search, pricing, and storage friction so fishers sell catches and buy supplies anytime",
        "Bronze tokens require local fishers to buy rope and salt strictly from the harbor guild's own warehouse",
      ],
      correct: 1,
      rubric: {
        what: "explaining how money lowers transaction costs compared with direct barter",
        notYet: "Treats money only as a way to create extra goods or claims coins control weather and production without mentioning exchange friction.",
        partly: "Notes that money makes trading easier than barter but leaves out specific transaction costs such as search time, double coincidence of wants, or common pricing.",
        yes: "Clearly explains how money eliminates double coincidence of wants and cuts search, pricing, and storage costs in exchange.",
      },
    },
  },

  "c3.6.d2.eco.6.supply-demand-shifts": {
    materials: "supply-and-demand shift arrow cards, five-market brief (goods, services, labor, credit, currency), and a two-axis equilibrium diagram",
    stimulus:
      "Five-Market Snapshot — Cedar Bay Economic Bulletin\n1. Goods (Fresh Blueberries): Late May hail destroys 40% of regional berry bushes right before harvest.\n2. Services (Bike Tune-Ups): A new protected bike lane opens across town, doubling the number of daily commuters seeking shop tune-ups.\n3. Labor (Lifeguards): Three new community pools open simultaneously in June while the pool of certified teen lifeguards stays fixed.\n4. Credit (Small-Business Loans): Regional banks receive a wave of new savings deposits, expanding the supply of loanable funds.\n5. Currency (Solarian Pesos): International travelers surge to Solaria for a summer festival, raising demand for Solarian pesos on foreign-exchange desks.",
    teach:
      "Market prices and quantities move predictably whenever an outside shock shifts either the supply curve or the demand curve, and that same logic governs goods, services, labor wages, loan interest rates, and currency exchange rates. When supply drops—as in Snapshot 1, where hail wipes out 40% of blueberry bushes—berries become scarcer at every price, so equilibrium price rises while the quantity bought and sold falls. When demand rises—as in Snapshot 2 for bike tune-ups or Snapshot 5 for Solarian pesos—more buyers compete for what is available, pushing both equilibrium price (or the peso's exchange value) and quantity upward. In labor markets, wages are the price of labor: three new pools bidding for the same pool of certified lifeguards raise demand for labor, lifting hourly wages and hours worked. In credit markets, the interest rate is the price of borrowing: an expanded supply of loanable funds lowers interest rates and increases the total volume of loans issued.",
    guided: {
      prompt: "Look at Snapshot 1 (Blueberries) and Snapshot 4 (Small-Business Loans) in the Cedar Bay Economic Bulletin. What happens to equilibrium price and quantity in those two markets?",
      choices: [
        "Blueberry prices drop as sales double, while bank loan rates climb and fewer local businesses borrow",
        "Both markets record higher prices and smaller volumes because supply shifts always raise prices",
        "Blueberry prices rise as quantity falls, while added loan funds lower interest rates and lift loan volume",
      ],
      correct: 2,
      hint: "Identify whether each event shifts supply left (scarcity: price up, quantity down) or supply right (abundance: price down, quantity up).",
    },
    practice: {
      prompt: "In Snapshot 3, three new community pools open in June while the number of certified lifeguards in Cedar Bay stays unchanged. How will this shift in the labor market affect lifeguard wages and hours hired?",
      choices: [
        "Higher pool demand for lifeguards lifts hourly wages and increases total shifts filled",
        "Higher pool demand lowers hourly wages because managers divide payroll across three buildings",
        "More community pools cut lifeguard wages while reducing total guard shifts scheduled across town",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each market shift with its accurate effect on equilibrium price (or wage, interest rate, exchange rate) and equilibrium quantity.",
      pairs: [
        ["Hail ruins 40% of blueberry bushes (supply decreases)", "Price rises and quantity falls"],
        ["New bike lane doubles commuters seeking tune-ups (demand increases)", "Price rises and quantity rises"],
        ["Banks gain far more loanable deposits (supply of credit increases)", "Interest rate falls and loan volume rises"],
        ["Tourists cancel trips to Solaria, buying fewer pesos (demand for currency falls)", "Exchange value falls and currency traded falls"],
      ],
    },
    check: {
      prompt: "A severe software outage temporarily prevents half of a region's commercial tutoring platforms from operating right before midterms, reducing the supply of online tutoring sessions. Which outcome follows in the tutoring services market?",
      choices: [
        "Tutoring session fees drop sharply while completed midterm study hours climb to a seasonal peak",
        "Session fees rise among operating platforms while total tutoring sessions delivered fall",
        "Both hourly fees and total sessions stay unchanged because student demand remains fixed before exams",
      ],
      correct: 1,
    },
    reteach:
      "Use a two-step Shift Compass whenever a market headline appears. Step 1 asks WHO changed—buyers (demand) or sellers/producers (supply)—and WHICH way (more = right, less = left). Step 2 reads the price and quantity move straight off the compass: a demand shift moves price and quantity in the SAME direction (demand up → price up, quantity up; demand down → price down, quantity down), while a supply shift moves price and quantity in OPPOSITE directions (supply up → price down, quantity up; supply down → price up, quantity down). Finally, remember the special name for 'price' in each market: wage in labor, interest rate in credit, and exchange rate in foreign currency.",
    transfer: {
      setting: "International currency exchange counter",
      prompt: "After a country's electronics exports boom, foreign buyers need far more of that nation's currency—the crown—to pay factories for shipments. How does this surge in demand move the crown's exchange rate and trading volume?",
      choices: [
        "The crown drops in exchange value while currency desks process fewer daily crown orders",
        "The crown holds an identical exchange rate while foreign importers settle invoices in warehouse slips",
        "The crown rises to a higher exchange rate and a greater volume of crowns trades on desks",
      ],
      correct: 2,
    },
    show: {
      prompt: "A sudden frost damages citrus groves (reducing orange supply) in the same month that a popular cooking show sparks a surge in families buying cast-iron skillets (increasing skillet demand). Which comparison correctly traces both markets?",
      choices: [
        "Orange prices rise as quantity falls, whereas skillet prices and quantity both rise",
        "Both oranges and cast-iron skillets fall in price as households stretch weekly grocery budgets",
        "Orange volume climbs alongside higher prices, whereas skillet prices fall to clear extra store stock",
      ],
      correct: 0,
      rubric: {
        what: "predicting equilibrium price and quantity changes from supply and demand shifts across markets",
        notYet: "Moves prices and quantities in the same direction for a supply shock or treats supply shifts and demand shifts as producing identical outcomes.",
        partly: "Predicts either the price change or the quantity change accurately for one market but reverses the direction in the second market.",
        yes: "Accurately predicts both price and quantity directions for supply decreases and demand increases across goods, services, labor, credit, or currencies.",
      },
    },
  },

  "c3.6.d2.eco.7": {
    materials: "entrepreneurship case dossier, cost-and-value comparison table, and market-response flow cards",
    stimulus:
      "Case File — SolarCrate Cold Storage (Rural Produce Market)\nFor years, hillside tomato farmers near Valleyview lost nearly 30% of each harvest to afternoon heat before refrigerated trucks arrived. Mechanical engineer Elena Ortiz and cooperative organizer Devon Brooks invested their savings and a small-business loan to build SolarCrate: modular solar-powered cooling lockers rented by the crate near farm roads. Within two years, participating farmers cut spoilage to 6%, delivered fresher tomatoes to distant city grocers, and earned higher net income. Seeing SolarCrate's traction, two older ice-delivery firms began offering insulated nighttime pickups and lower crate fees to keep customers.",
    teach:
      "In a market economy, innovation creates a better product, service, or production method, while entrepreneurship is the act of spotting an unmet need, combining resources, and taking the financial risk to bring that idea to customers. In the SolarCrate case, Ortiz and Brooks did not wait for spoilage to disappear on its own; they risked personal savings and borrowed funds to solve a costly bottleneck—post-harvest heat loss. When an innovation genuinely creates value, it reshapes the wider market in three ways: it expands what buyers can access (fresher tomatoes in city stores), lowers wasted resources or unit costs for users, and pushes existing competitors—like the ice-delivery firms—to upgrade their own service and pricing. Entrepreneurship also carries real risk: if farmers had found the rental fee higher than their spoilage savings, SolarCrate could have folded and its founders would have absorbed the loss.",
    guided: {
      prompt: "Based on the SolarCrate Cold Storage case file, how did Ortiz and Brooks's innovation change behavior beyond their own new company?",
      choices: [
        "It led city grocers to cut fresh tomato orders so valley growers would need fewer cooling lockers",
        "It cut farm spoilage and pushed older ice firms to add insulated pickups and lower fees",
        "It ensured Ortiz and Brooks faced zero financial risk regardless of how many crates farmers rented",
      ],
      correct: 1,
      hint: "Read the final two sentences of the case file to see how both farmers and established ice-delivery competitors reacted.",
    },
    practice: {
      prompt: "A neighborhood startup invents a compact countertop water filter that uses replaceable charcoal cartridges costing half as much as competing pitchers. If shoppers adopt the filter widely, what market effect is most likely to follow?",
      choices: [
        "Rival pitcher makers drop product testing because startups eliminate safety standards across an industry",
        "Municipal water plants scale back treatment operations as soon as residents buy home filter pitchers",
        "Competing filter brands feel pressure to cut cartridge prices or upgrade designs to keep buyers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each feature of a new business launch as either entrepreneurial risk-taking, productivity innovation, or competitive market spillover.",
      pairs: [
        ["Founders invest personal savings with no guarantee buyers will adopt the service", "Entrepreneurial risk-taking"],
        ["A bakery adopts a steam-recovery oven that cuts fuel use per loaf by 25%", "Productivity innovation"],
        ["Older taxi dispatchers launch a clearer fare-tracking app after a ride service enters town", "Competitive market spillover"],
        ["A packaging designer creates compostable berry trays that trim shipping damage", "Productivity innovation"],
      ],
    },
    check: {
      prompt: "An entrepreneur opens a bike-repair van that services commuters' bicycles in office parking lots during work hours, saving riders a separate weekend shop trip. Which economic role does this business best illustrate?",
      choices: [
        "Spotting an unmet convenience gap and reorganizing a service to expand consumer choice",
        "Removing local competition by barring traditional bike shops from repairing commuter frames",
        "Standardizing citywide repair fees so every cyclist pays an identical rate regardless of damage",
      ],
      correct: 0,
    },
    reteach:
      "Think of a market economy as a busy workshop where tools improve only when someone tests a new blueprint. An innovator dreams up a sharper method—like solar-powered field coolers or mobile bike repair—and an entrepreneur puts money, time, and reputation on the line to build it and persuade customers to try it. If customers reject the idea, the entrepreneur bears the loss; if customers welcome it, the whole market upgrades as rivals copy the improvement, trim prices, or invent something even better. That cycle of risk, invention, and competitive response is how new goods and cheaper processes enter everyday life.",
    transfer: {
      setting: "Local artisan coffee roastery",
      prompt: "After a small roaster develops a zero-waste returnable tin program that saves shoppers $2 per refill and cuts packaging costs, nearby roasters lose weekend foot traffic. How does this scenario reflect innovation in a market economy?",
      choices: [
        "The roaster showed that lower packaging expenses quickly shrink overall neighborhood coffee demand",
        "A process innovation trimmed buyer costs and pressured rival roasters to upgrade value",
        "The roaster avoided entrepreneurial risk because returnable steel tins require no upfront capital",
      ],
      correct: 1,
    },
    show: {
      prompt: "In the 1950s, shipping entrepreneur Malcom McLean introduced standardized steel cargo containers that lifted directly from trucks onto ships without hand-unpacking every crate. Which analysis best captures the market impact of this entrepreneurship?",
      choices: [
        "Standardized containers required extra dock loaders per ship while lengthening port unloading times worldwide",
        "Standardized containers succeeded without financial risk because ports paid upfront to retrofit all ships and cranes",
        "Risking capital on modular containers slashed port costs, widened goods variety, and pushed rivals to adapt",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how innovation and entrepreneurship reshape market offerings, costs, and competition",
        notYet: "Describes entrepreneurship as risk-free or claims innovations shrink consumer options without connecting to costs or competition.",
        partly: "Identifies either the new product/process benefit or the founder's risk, but does not explain how rivals or wider markets respond.",
        yes: "Analyzes how risking capital on an innovation lowers costs or meets a need, expands offerings, and spurs competitors to adapt.",
      },
    },
  },

  "c3.6.d2.eco.8": {
    materials: "externality spillover diagram, buyer-seller-bystander cards, and policy-response matrix",
    stimulus:
      "Two Town Cases — Oakridge River Valley\n• Case A (External Cost): ClearDye Textile Mill sells low-priced dyed cotton to apparel brands. To keep factory costs down, the mill releases untreated warm dye wastewater into Oakridge River. Neither the mill nor the clothing buyers pay for the damaged downstream trout fishery or the extra water-treatment chemicals needed by Riverbend Town three miles south.\n• Case B (External Benefit): Maple Street Apiary raises honeybees to sell jarred honey. As the bees forage across a two-mile radius, they pollinate neighboring apple orchards free of charge, boosting orchard yields by 20%—yet orchard owners do not pay the beekeeper when honey buyers set the jar price.",
    teach:
      "In many transactions, the buyer and seller are not the only ones affected; third parties who never agreed to the deal experience side effects called externalities. An external cost (negative externality) happens when production or consumption imposes unpaid harm on outsiders, as in Case A: because ClearDye's cloth price ignores downstream water-cleanup and fishery losses, the cloth looks artificially cheap and the market over-produces dyed fabric relative to what is best for the whole community. An external benefit (positive externality) works in reverse, as in Case B: Maple Street Apiary's bees raise neighboring apple harvests, yet because the beekeeper receives payment only for honey jars, the market tends to under-produce beekeeping relative to its full social value. Understanding externalities explains why communities sometimes use pollution fees, clean-water standards, or pollination subsidies to align private prices with full community costs and benefits.",
    guided: {
      prompt: "Looking at Case A (ClearDye Textile Mill) in the Oakridge River Valley brief, why does an unregulated market over-produce the mill's dyed cotton?",
      choices: [
        "Apparel brands demand lower quality cotton unless mills voluntarily double their waste-cleanup budgets",
        "Cloth prices omit unpaid river-cleanup and fishery costs, making output look cheaper than its true cost",
        "Riverbend Town reimburses ClearDye directly for every gallon of warm dye water discharged into the river",
      ],
      correct: 1,
      hint: "Ask which costs appear on ClearDye's price tag and which real costs are pushed onto downstream outsiders.",
    },
    practice: {
      prompt: "In Case B, Maple Street Apiary earns revenue solely from honey jars even though its bees boost neighboring orchards' apple crops by 20%. Without orchard payments or community grants, how does this external benefit influence the number of hives the market produces?",
      choices: [
        "The market under-produces hives because jar prices omit unpaid pollination gains to orchards",
        "The market over-produces hives because apple growers automatically share 20% of crop revenue with apiaries",
        "Hive supply matches the social optimum because retail honey prices automatically capture nearby fruit yields",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each real-world spillover as either an external cost (tending toward market over-production) or an external benefit (tending toward market under-production).",
      pairs: [
        ["Coal-plant soot raises asthma clinic visits for downwind neighborhoods", "External cost (market tends to over-produce)"],
        ["Homeowners plant street-side shade trees that cool the entire block in July", "External benefit (market tends to under-produce)"],
        ["Residents get seasonal flu vaccinations, reducing illness spread to classmates", "External benefit (market tends to under-produce)"],
        ["Unmuffled gravel trucks wake nearby apartment residents at 4:00 a.m.", "External cost (market tends to over-produce)"],
      ],
    },
    check: {
      prompt: "A city requires factories along a bay to pay a per-ton effluent fee equal to the cost of restoring bay shellfish beds damaged by runoff. How does this fee alter the market outcome?",
      choices: [
        "It conceals cleanup bills from apparel shoppers so bayside factories can safely expand untreated runoff",
        "It transforms a negative environmental spillover into a direct rebate paid out to factory retail buyers",
        "It folds external cleanup costs into factory budgets, curbing over-production and spurring filtration",
      ],
      correct: 2,
    },
    reteach:
      "Draw three boxes for any market deal: Buyer, Seller, and Bystander. Whenever the Bystander box experiences an unpaid harm—like smoky air or polluted river water—that is an external cost. Because the Seller's price tag leaves out the Bystander's bill, the product sells too cheaply and the market produces TOO MUCH of it. Whenever the Bystander box receives a free bonus—like pollinated apple blossoms or reduced contagious illness from neighbors' vaccines—that is an external benefit. Because the Seller isn't paid for that bonus, the market produces TOO LITTLE of it.",
    transfer: {
      setting: "County transit planning board",
      prompt: "When commuters switch from solo cars to an electric commuter train, highway traffic congestion and tailpipe smog drop for drivers who never bought a train ticket. Why might a private rail company under-build routes unless the county helps fund construction?",
      choices: [
        "Solo highway commuters already send monthly rebates to rail firms whenever freeway bottlenecks ease",
        "Ticket fares alone cannot capture the cleaner air and reduced traffic enjoyed by non-riding drivers",
        "Electric commuter trains impose unpaid pollution costs on drivers that force fares below track costs",
      ],
      correct: 1,
    },
    show: {
      prompt: "A coastal town notices two patterns: late-night plastic-wrapper litter from beachfront kiosks forces taxpayers to fund daily beach cleanups, while private oyster farmers' beds filter muddy bay water for every swimmer and boater. Which statement accurately explains both market outcomes?",
      choices: [
        "Unpaid cleanup costs cause kiosk packaging to be over-produced, while unpaid water filtration leaves oyster beds under-produced",
        "Unregulated beachfront markets automatically balance disposable kiosk wrappers and water-filtering oyster beds at optimal levels",
        "Taxpayer beach cleanups cause kiosk wrappers to be under-produced, while clearer bay water causes oyster beds to be over-produced",
      ],
      correct: 0,
      rubric: {
        what: "explaining how external costs lead to over-production and external benefits lead to under-production",
        notYet: "Confuses external costs with external benefits or assumes private prices automatically reflect third-party impacts.",
        partly: "Identifies one spillover accurately as a cost or benefit but does not connect it to over-production or under-production.",
        yes: "Distinguishes external costs from external benefits and clearly explains why markets over-produce harmful spillovers and under-produce beneficial ones.",
      },
    },
  },

  "c3.6.d2.eco.9": {
    materials: "three-institution comparison matrix (corporation, non-profit, labor union) and civic economy profile cards",
    stimulus:
      "Three Organizations in Harbor City\n• HarborTech Solar Corp.: Owned by thousands of shareholders who bought stock to fund a panel factory. A board hires executives to sell solar panels profitably and distribute dividends or reinvest earnings for growth.\n• Harbor Meals Network (501(c)(3) Non-Profit): Funded by grants, donations, and thrift-store sales to deliver warm dinners to homebound seniors. Any leftover funds stay inside the mission rather than going to private owners.\n• Harbor Transit Workers Local 412 (Labor Union): Organized and funded by bus drivers and mechanics through member dues. Elected representatives negotiate a collective contract with the transit authority covering hourly pay, shift breaks, and brake-inspection safety rules.",
    teach:
      "A market economy relies on more than individual buyers and corner shops; three major institutions play distinct, complementary roles. Corporations—like HarborTech Solar—pool capital from many investors through stock shares, limit each shareholder's personal debt risk to what they invested, and pursue profits by producing goods and services efficiently at scale. Non-profits—like Harbor Meals Network—tackle community, educational, or charitable needs that profit-seeking firms may not cover, reinvesting any surplus back into their mission instead of paying dividends to private owners. Labor unions—like Local 412—represent groups of employees who bargain collectively with employers over wages, scheduling, benefits, and workplace safety, giving workers a unified voice rather than leaving each employee to negotiate alone.",
    guided: {
      prompt: "Compare the three Harbor City organizations in the brief. Which distinction accurately separates HarborTech Solar Corp. from Harbor Meals Network?",
      choices: [
        "HarborTech Solar collects member dues for shift rules, whereas Harbor Meals Network sells stock on exchanges",
        "Harbor Meals Network pays quarterly dividends to shareholders, whereas HarborTech Solar donates all factory profits",
        "HarborTech Solar pools investor capital for shareholder profits, whereas Harbor Meals reinvests surplus into meals",
      ],
      correct: 2,
      hint: "Check who owns each organization and what happens to leftover revenue at the end of the year.",
    },
    practice: {
      prompt: "Why do warehouse packers or transit mechanics form a labor union such as Harbor Transit Workers Local 412 instead of negotiating wages and safety gear strictly one worker at a time?",
      choices: [
        "A labor union issues corporate stock to outside investors so mechanics can purchase the city bus fleet",
        "Collective bargaining pools worker leverage to negotiate binding pay, break, and safety contracts",
        "A labor union replaces municipal taxes by distributing free meals and fares to city transit riders",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each economic activity to the institution—corporation, non-profit, or labor union—whose primary role it illustrates.",
      pairs: [
        ["Issuing shares of stock to finance a regional wind-turbine manufacturing plant", "Corporation"],
        ["Operating a donor-supported neighborhood clinic that reinvests fees into free checkups", "Non-profit organization"],
        ["Negotiating a three-year contract specifying nurse-to-patient ratios and overtime pay", "Labor union"],
        ["Distributing quarterly earnings to stockholders after a profitable software release", "Corporation"],
      ],
    },
    check: {
      prompt: "A regional museum charges $12 admission and runs a gift shop, earning $40,000 more than its yearly operating bills, yet it legally remains a non-profit organization. What keeps it a non-profit rather than a corporation?",
      choices: [
        "No private shareholders claim profits; its $40,000 surplus stays reinvested in exhibits and education",
        "It pays zero staff salaries to curators and runs strictly on union dues collected from visitors",
        "Tax rules prohibit charitable museums from charging admission tickets or operating any gift shop",
      ],
      correct: 0,
    },
    reteach:
      "Keep these three market institutions clear by asking one anchor question: 'Who does it answer to?' A corporation answers to shareholders who pooled capital to build a business and earn profits. A non-profit answers to a public mission—whether feeding seniors, running a museum, or protecting habitats—so leftover money cycles back into the mission, never into private pockets. A labor union answers to its worker-members, banding employees together so they can negotiate pay, benefits, and safe working conditions on equal footing with management.",
    transfer: {
      setting: "Regional hospital expansion",
      prompt: "When a city's medical system expands, three groups participate: MedSupply Inc. manufactures MRI machines for investors, HeartBridge Foundation funds free rides for rural patients, and Registered Nurses Guild negotiates safe 12-hour shift caps. Which label sequence correctly names these three institutions?",
      choices: [
        "MedSupply Inc. is a labor union, HeartBridge Foundation is a corporation, and Registered Nurses Guild is a non-profit",
        "MedSupply Inc. is a non-profit, HeartBridge Foundation is a labor union, and Registered Nurses Guild is a corporation",
        "MedSupply Inc. is a corporation, HeartBridge Foundation is a non-profit, and Registered Nurses Guild is a labor union",
      ],
      correct: 2,
    },
    show: {
      prompt: "During a city port modernization, DockCo Logistics issues stock to buy electric cranes, Baykeepers Alliance uses donations to restore shoreline marshes, and Longshore Local 88 negotiates crane-operator safety training and wage tiers. Which statement accurately describes the distinct roles these institutions play?",
      choices: [
        "All three organizations issue stock dividends while using member dues to restore marshes and fund cranes",
        "DockCo pursues investor profits, Baykeepers advances a public mission, and Local 88 bargains for workers",
        "Baykeepers negotiates worker wage tiers, Local 88 raises stock capital, and DockCo runs a charity mission",
      ],
      correct: 1,
      rubric: {
        what: "describing the distinct economic roles of corporations, non-profits, and labor unions",
        notYet: "Blurs the three institutions together or assumes non-profits cannot charge fees and unions exist to earn shareholder profits.",
        partly: "Accurately identifies two of the three institutions' primary roles while mischaracterizing the third.",
        yes: "Distinguishes corporations (investor capital and profit), non-profits (mission-reinvested surplus), and labor unions (collective worker representation) accurately.",
      },
    },
  },

  // =========================================================================
  // GEOGRAPHY IN SOCIAL STUDIES (12 skills — Part 1: 6 skills here)
  // =========================================================================

  "c3.6.d2.geo.1": {
    materials: "blank regional base map, choropleth shading palette, proportional symbol key, and thematic dataset sheet",
    stimulus:
      "Mapping Brief — Riverdale County Public Library Access\nA sixth-grade team wants to build a map arguing that public library access in Riverdale County clusters heavily along the historic rail corridor while outer agricultural townships remain underserved. Available datasets:\n• Dataset 1: Exact street addresses of all 14 county library branches and the historic commuter rail line.\n• Dataset 2: Percent of households within a 15-minute walk of a library branch, calculated for each of the 12 county census districts.\n• Dataset 3: Alphabetical list of each branch manager's favorite mystery novel.",
    teach:
      "A strong geographic map does far more than point to where places sit—it argues and explains a spatial pattern. To construct an explanatory thematic map, geographers make three deliberate design choices: select data tied directly to the claim, pick a visual symbol system that matches the data (such as shaded choropleth districts for percentages, proportional circles for totals, or overlay lines for transport corridors), and supply a clear title, legend, compass, and source note so a reader can verify the pattern immediately. In the Riverdale County brief, shading each district by the percentage of households within a 15-minute walk (Dataset 2) and overlaying the commuter rail line and branch dots (Dataset 1) makes the core-versus-outer-township gap jump off the page. Including irrelevant details like librarians' favorite books (Dataset 3) or plotting raw alphabetized labels without spatial grouping would clutter the map and hide the relationship.",
    guided: {
      prompt: "Using the Riverdale County mapping brief, which map design most clearly reveals and explains the spatial pattern of library access?",
      choices: [
        "Shade the 12 districts by 15-minute walking access rates and overlay the rail line and 14 branches",
        "Print all 14 branch names in alphabetical columns beside an unshaded outline of the county border",
        "Color each district by its branch manager's mystery genre preference while omitting the rail corridor",
      ],
      correct: 0,
      hint: "Choose the combination that pairs the household-access percentages with the historic rail corridor mentioned in the team's claim.",
    },
    practice: {
      prompt: "A class wants to construct a thematic map showing how annual rainfall relates to traditional mud-brick versus steep-pitched timber roof styles across six neighboring river basins. Which visual pairing will communicate that cultural-environmental pattern most effectively?",
      choices: [
        "A plain political boundary map with numbered river basins paired with an essay containing no legend",
        "A single uniform shade covering all six basins with each town's founding year printed beside rivers",
        "Graduated blue rainfall shading overlaid with roof-style symbols and a clear explanatory legend",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each spatial pattern a geographer wants to explain to the thematic map technique that represents it most clearly.",
      pairs: [
        ["Percentage of farmland irrigated across 15 counties", "Choropleth map with graduated color shading"],
        ["Direction and volume of grain shipments between inland depots and coastal ports", "Flow-line map with arrows scaled by tonnage"],
        ["Exact clustering of bilingual street signs along two transit avenues", "Dot or point-symbol map overlaid on street routes"],
        ["Share of residents speaking a heritage language by neighborhood tract", "Choropleth map with graduated color shading"],
      ],
    },
    check: {
      prompt: "Two students map heat-related clinic visits across a city. Student A puts one identical red dot in every neighborhood that had at least one visit; Student B shades neighborhoods by visits per 10,000 residents and overlays tree-canopy coverage. Why does Student B's map better explain the spatial pattern?",
      choices: [
        "Student B uses uniform red dots across every ward to prove all neighborhoods share equal clinic risk",
        "Student B normalizes visits per 10,000 residents and layers tree canopy to reveal where low shade meets heat stress",
        "Student B erases neighborhood borders so downtown commercial blocks blend seamlessly into wooded parks",
      ],
      correct: 1,
    },
    reteach:
      "Think of an explanatory map as a visual argument built in three steps: Claim, Layers, Legend. First, state the spatial relationship you want to show—for example, 'Settlements cluster near desert oases' or 'Library access follows the rail line.' Second, choose at most two well-matched layers (such as shaded climate zones plus settlement dots, or access rates plus transit lines) so the eye spots the overlap instantly. Third, write an informative title and legend with real units—like percentages, millimeters of rain, or tons shipped—so any reader can test your claim directly on the map.",
    transfer: {
      setting: "City parks youth advisory map",
      prompt: "A youth council wants to show city planners that public drinking fountains are concentrated in wealthier downtown plazas while outer bus-transfer hubs lack shade and water. What map construction makes this argument clearest?",
      choices: [
        "Layer neighborhood summer surface heat with fountain icons and major bus hubs using a clear legend",
        "Draw an unlabeled street grid shaded one uniform green tone to keep the advisory poster uncluttered",
        "Mark only downtown plaza monuments while adding a brief footnote stating outer bus hubs lack fountains",
      ],
      correct: 0,
    },
    show: {
      prompt: "You have data on annual snowfall, major mountain passes, and the locations of historic stone inns across an alpine province. Which map design best constructs an argument explaining why settlements and inns cluster along specific valleys?",
      choices: [
        "Pair an alphabetical directory of stone inns beside an unshaded outline of the alpine province border",
        "Color each valley by its town-name length while removing elevation lines to make symbols easier to read",
        "Layer shaded snowfall/elevation bands with mountain-pass routes, inn symbols, and an explanatory legend",
      ],
      correct: 2,
      rubric: {
        what: "designing a thematic map that represents and explains a cultural-environmental spatial pattern",
        notYet: "Lists place names without spatial encoding or selects data unrelated to the geographic relationship being explained.",
        partly: "Plots one relevant dataset on a map but omits the second explanatory layer, normalization, or legend needed to reveal the pattern.",
        yes: "Pairs well-chosen spatial layers, appropriate thematic symbols, and a clear legend/title to make an explanatory pattern visible.",
      },
    },
  },

  "c3.6.d2.geo.10": {
    materials: "world-region comparison matrix, climate-and-culture profile cards, and paired regional maps",
    stimulus:
      "Regional Comparison Table — Two River-Basin & Highland Regions\n• Andean Altiplano (South America): High-elevation plateaus (3,500–4,200 m), cold nights, thin air, seasonal rainfall. Cultural adaptations include Quechua and Aymara languages, terraced freeze-dried potato (chuño) storage, alpaca weaving, and community labor exchanges (ayni).\n• Lower Mekong Delta (Southeast Asia): Flat, low-lying tropical floodplain laced with tidal canals and annual monsoon rains. Cultural adaptations include Vietnamese and Khmer communities, floating boat markets, stilt homes raised above floodwaters, and multi-crop wet-rice cultivation.",
    teach:
      "Geographers analyze world regions by studying how cultural characteristics—such as languages, housing, foodways, and trade customs—interact with environmental characteristics—such as elevation, rainfall, soils, and waterways. Rather than reducing a region to a single trait like 'cold' or 'wet,' strong regional analysis examines how multiple features work together across space. Compare the Andean Altiplano and the Lower Mekong Delta in our table: high altitude and freezing nights in the Andes encouraged frost-tolerant tuber farming, freeze-drying preservation (chuño), warm alpaca textiles, and highland terrace engineering, whereas tropical monsoon floods and braided river channels in the Mekong Delta encouraged stilt architecture, wet-rice paddies, and boat-borne floating markets. Notice also that environment shapes possibilities without dictating everything: distinct cultural histories, languages, and cooperative norms give each region its own human geography.",
    guided: {
      prompt: "Using the Regional Comparison Table, which contrast best explains how environment and culture vary together between the Andean Altiplano and the Lower Mekong Delta?",
      choices: [
        "Cold slopes pair with chuño terraces and alpaca textiles in the Andes, while monsoon canals pair with stilt homes and wet rice in the Mekong",
        "Both regions depend on floating canal markets and tropical wet-rice paddies because river and highland civilizations develop matching diets",
        "The Andean Altiplano is shaped strictly by rugged stone landforms, whereas the Lower Mekong Delta is shaped strictly by urban commerce",
      ],
      correct: 0,
      hint: "Look across both rows of the table and pair each region's physical setting with its matching architectural, agricultural, and trade practices.",
    },
    practice: {
      prompt: "A student compares the Sahara-Sahel transition zone in North/West Africa with the Scandinavian fjords of Northern Europe. Which statement demonstrates balanced regional analysis rather than a one-factor oversimplification?",
      choices: [
        "Scandinavia is shaped strictly by deep winter snow while the Sahel is shaped strictly by windblown dunes, leaving minor cultural contrast",
        "Dry seasonal pastures and oasis towns shaped Sahel herding and earthen homes, while glaciated coasts shaped Nordic fishing and timber towns",
        "Both regions rely on similar spring planting calendars and river ferry networks because communities everywhere respond identically to weather",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each integrated cultural-environmental profile to the world region it characterizes.",
      pairs: [
        ["Freeze-dried chuño potatoes, terraced slopes, Quechua/Aymara highland textiles", "Andean Altiplano"],
        ["Monsoon wet-rice paddies, raised stilt homes, canal floating markets", "Lower Mekong Delta"],
        ["Deep ice-carved sea inlets, timber fisheries, hydroelectric valleys", "Scandinavian coastal fjords"],
        ["Seasonal pastoral grazing, oasis date groves, earthen courtyard dwellings", "Sahara-Sahel borderlands"],
      ],
    },
    check: {
      prompt: "Why does a geographer caution against describing East Asia, Sub-Saharan Africa, or Latin America as having 'one climate and one culture'?",
      choices: [
        "Because continental regions lack consistent rainfall tables or language surveys that researchers can map across borders",
        "Because national borders keep coastal cities and inland mountain villages sharing one uniform climate and language",
        "Because broad world regions span varied climates, landforms, languages, and livelihoods from coast to interior highlands",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two world regions, build a paired lens: 'Land & Climate' on the left, 'People & Practices' on the right. Never stop at naming one physical feature ('mountains' or 'delta'); ask how residents adapted food storage, housing, travel, and social cooperation to that setting, while remembering that different cultures in similar climates still speak different languages, hold distinct beliefs, and craft unique art. Comparing both halves side by side reveals real regional contrast without flattening diverse peoples into stereotypes.",
    transfer: {
      setting: "Museum world-cultures exhibit panel",
      prompt: "Curators are designing side-by-side panels comparing the Mediterranean Basin and the Pacific Northwest Coast. Which panel summary accurately integrates both environmental and cultural variation?",
      choices: [
        "Dry rocky olive hills pair with stone sea towns in the Mediterranean; rainy cedar rivers pair with plank houses and potlatch traditions in the Northwest",
        "Both coastlines support dry-summer olive orchards and stone merchant plazas beside broad glacier-fed salmon rivers and temperate coastal cedars",
        "Museum plaques should present rainfall graphs alone because regional house designs, canoe crafts, and foodways develop separately from landscapes",
      ],
      correct: 0,
    },
    show: {
      prompt: "A geography journal asks you to contrast the Tibetan Plateau with the Amazon River Basin across both cultural and environmental dimensions. Which response best fulfills that task?",
      choices: [
        "Both regions center on broad flat river plains where coastal ports and dense manufacturing strips anchor regional economies and daily diets",
        "Cold alpine grasslands on the Tibetan Plateau pair with yak herding and barley trade, while humid Amazon rainforest pairs with riverine farming and boats",
        "The Tibetan Plateau and Amazon Basin differ mainly in average summer temperature while sharing comparable wooden house styles and road corridors",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how cultural and environmental characteristics vary together across world regions",
        notYet: "Describes regions using only a single climate stereotype or ignores cultural practices altogether.",
        partly: "Names accurate environmental differences between regions but adds only minimal or generic cultural connections.",
        yes: "Integrates specific landforms, climates, livelihoods, architecture, and cultural traditions to explain rich contrasts between world regions.",
      },
    },
  },

  "c3.6.d2.geo.11": {
    materials: "global commodity flow map, climate-zone overlay, and maritime chokepoint reference cards",
    stimulus:
      "Global Trade Corridor Data — Three Export Flows\n• Flow 1 (Cacao Beans): Grown within 20° of the Equator in warm, humid West African and South American belts (Côte d'Ivoire, Ghana, Ecuador) → shipped by ocean container to temperate chocolate-processing centers in Europe and North America.\n• Flow 2 (Wheat & Soybeans): Produced in vast temperate grasslands with deep prairie soils (U.S. Midwest, Ukraine, Argentina) → exported through deep-water river and ocean ports to densely populated or arid regions in North Africa, the Middle East, and East Asia.\n• Flow 3 (Lithium & Copper): Extracted from Andean salt flats and mountain ore belts (Chile, Peru, Australia) → shipped to battery and electronics manufacturing hubs across East Asia, Europe, and North America.",
    teach:
      "World trade does not flow randomly across the globe; its spatial routes follow where climate zones, soils, mineral deposits, and manufacturing skills sit—and where navigable waterways connect them. Look at the three flows in the corridor table: cacao trees demand equatorial warmth and rainfall, so temperate northern cities cannot grow them cheaply and instead import beans from tropical belts. Conversely, vast temperate prairies grow grain surpluses that feed drier or land-scarce regions across the Mediterranean and Asia. Mineral trade adds a third layer: copper and lithium form only in specific geologic belts like the Andes, drawing shipping lanes toward industrial hubs that assemble batteries and wiring. Finally, physical geography funnels those routes through deep-water harbors, river mouths, and narrow maritime straits like the Panama Canal, Suez Canal, and Strait of Malacca—so a drought in a canal or a port closure ripples across global supply chains.",
    guided: {
      prompt: "Using the Global Trade Corridor Data, why do cacao beans flow largely from equatorial latitudes toward temperate regions while wheat often moves from temperate prairies toward arid regions?",
      choices: [
        "Temperate nations prohibit greenhouse cacao farms, whereas arid nations prefer importing grain solely over mountain caravan passes",
        "Equatorial ocean currents block cargo vessels from carrying temperate grain southward across the Equator during spring months",
        "Regional climate, soil, and season differences give each zone distinct farm strengths, creating complementary export flows",
      ],
      correct: 2,
      hint: "Compare the climate and soil requirements listed for Flow 1 and Flow 2 with the regions receiving those exports.",
    },
    practice: {
      prompt: "Why do major world shipping routes converge tightly around narrow geographic features such as the Strait of Malacca, the Suez Canal, and the Panama Canal?",
      choices: [
        "These narrow waterways cut sea mileage between resource and factory hubs, lowering global freight costs",
        "Modern container ships require shallow coastal tides and cannot navigate open deep-ocean basins safely",
        "Most global lithium salt flats, copper veins, and export grain prairies sit directly along those three straits",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic or production factor to the world trade pattern it directly explains.",
      pairs: [
        ["Equatorial humidity and frost-free growing seasons", "Exports of coffee, cacao, and bananas toward temperate markets"],
        ["Andean salt flats and volcanic ore veins", "Bulk shipments of lithium and copper to electronics factories"],
        ["Deep sheltered estuaries linked to inland rail lines", "Growth of mega-container hub ports like Rotterdam and Singapore"],
        ["Wide, fertile temperate plains with mechanized harvests", "Grain exports supplying arid or land-scarce countries"],
      ],
    },
    check: {
      prompt: "A prolonged drought lowers water levels in the Gatun Lake locks of the Panama Canal, cutting daily ship transits in half. Which spatial trade effect is most likely?",
      choices: [
        "Equatorial coastal regions quickly begin planting temperate winter wheat to replace delayed canal cargoes",
        "Ships linking East Asia and the U.S. East Coast face delays, higher freight fees, or longer detours",
        "Andean copper mines suspend ore shipments permanently because bulk metals cross oceans only via freshwater locks",
      ],
      correct: 1,
    },
    reteach:
      "Trace any global trade arrow using three checkpoints: Resource Base, Production Hub, and Corridor. Ask first: what climate, soil, or geology makes this good abundant in Region A (like equatorial cacao or Andean lithium)? Ask second: where are the factories or consumers that need it in Region B? Ask third: what river, rail link, harbor, or sea strait connects A to B at the lowest cost? Putting those three pieces together explains why world shipping maps look like braided highways instead of scattered lines.",
    transfer: {
      setting: "Supermarket produce aisle audit",
      prompt: "In January, a grocery store in Chicago stocks fresh blueberries from Chile and avocados from Michoacán, Mexico, while Illinois farms ship stored corn and soybeans down the Mississippi River to export terminals. What spatial pattern does this seasonal basket illustrate?",
      choices: [
        "Midwest plains lack summer growing warmth and rely on foreign grain imports throughout every month of the year",
        "Grocery supply chains ignore seasonal climate zones because regional warehouses stock produce only from nearby counties",
        "Opposite-hemisphere growing seasons and specialized climates drive two-way river and ocean food trade",
      ],
      correct: 2,
    },
    show: {
      prompt: "An island nation has few mineral ores and limited flat farmland, yet it sits along a major deep-water shipping strait and has invested heavily in precision electronics engineering. Based on spatial patterns of world trade, what trade profile best fits this nation?",
      choices: [
        "Importing staple foods and metal ores by sea while exporting precision electronics and port services",
        "Exporting vast prairie grain harvests and raw iron ore while importing zero industrial parts from abroad",
        "Keeping harbors closed to foreign cargo because islands lacking metal mines cannot join global trade lanes",
      ],
      correct: 0,
      rubric: {
        what: "explaining how environmental characteristics, resource endowments, and production shape spatial patterns of world trade",
        notYet: "Assumes every country produces the same goods regardless of climate or resources, or misses how shipping corridors shape trade.",
        partly: "Connects one environmental factor (such as climate or minerals) to exports without linking it to importing regions or transport routes.",
        yes: "Clearly explains how regional climates, resources, manufacturing specialties, and transport corridors interact to shape global trade flows.",
      },
    },
  },

  "c3.6.d2.geo.12": {
    materials: "paired origin-and-destination land-use maps, urbanization migration data sheet, and land-conversion cards",
    stimulus:
      "Migration & Land-Use Case — Sierra Verde Valley & Port Miraflores (1985–2025)\n• Origin (Sierra Verde Rural Highland Villages): Over 40 years, 45% of working-age residents migrated toward coastal industrial cities. Formerly hand-tended hillside corn terraces fell idle; brush and secondary pine forest regrew on steeper plots, while two remaining agribusinesses merged flatter valley pastures into larger mechanized tree-nut orchards.\n• Destination (Port Miraflores Coastal Basin): Population tripled from 420,000 to 1.3 million. Former coastal salt marshes and market-garden vegetable belts were drained and paved for high-rise apartment towers, industrial warehouses, commuter highways, and expanded drinking-water reservoirs.",
    teach:
      "When millions of people shift globally—most dramatically from rural farming regions toward growing urban and coastal corridors—land use transforms at BOTH ends of the journey. At the destination, rapid population inflow drives intense competition for space: look at Port Miraflores, where wetlands and market gardens became dense apartment districts, logistics parks, roadways, and water infrastructure, raising housing prices and stormwater runoff. At the origin, population outflow does not freeze the countryside in place—it rewrites it too: in Sierra Verde, fewer farmhands meant labor-intensive hillside terraces reverted to young forest while remaining operators consolidated flat land into mechanized orchards. Seeing both sides of migration prevents the common mistake of tracking only crowded cities while overlooking rural land-use change.",
    guided: {
      prompt: "According to the Sierra Verde and Port Miraflores case, how did rural-to-urban migration alter land use at the origin compared with the destination?",
      choices: [
        "Both regions replaced agricultural slopes with high-rise apartment districts as soon as regional highways connected them",
        "Idle highland terraces regrew into woods or merged into orchards, while Port Miraflores paved marshes for housing and warehouses",
        "Sierra Verde's terraces remained hand-farmed unchanged while Port Miraflores converted old warehouses back into coastal salt marshes",
      ],
      correct: 1,
      hint: "Read the Origin bullet for what happened to abandoned terraces and flat valley plots, then read the Destination bullet for marshes and vegetable belts.",
    },
    practice: {
      prompt: "Across parts of rural southern Europe and Japan, decades of young adults moving to major metropolitan areas have shrunk small mountain villages. Which pair of land-use changes reflects this population shift?",
      choices: [
        "Shrinking mountain villages clear steep woods for skyscrapers while growing coastal metros turn ring highways back into rice plots",
        "Neither shrinking rural valleys nor growing coastal cities shift land cover because zoning rules keep historic fields permanent",
        "Untended rural terraces regrow forest or consolidate into larger farms, while metro edges convert farmland into housing and transit",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each land-use transformation by whether it typically occurs in a rapid population-inflow destination or a population-outflow origin.",
      pairs: [
        ["Draining coastal wetlands to build apartment towers and port highways", "Population-inflow destination"],
        ["Secondary woodland regrowing over untended steep hillside terraces", "Population-outflow origin"],
        ["Expanding suburban ring roads and municipal water-treatment plants", "Population-inflow destination"],
        ["Merging vacated small family plots into larger mechanized fields", "Population-outflow origin"],
      ],
    },
    check: {
      prompt: "A booming desert sunbelt metropolis adds 500,000 newcomers over fifteen years. Which land-use pressure is planners' most immediate challenge along the metropolitan fringe?",
      choices: [
        "Paving fringe farmland and desert scrub for subdivisions while straining municipal water and transit systems",
        "Demolishing vacant downtown office towers as metro residents relocate steadily toward remote mountain pastures",
        "Preventing dense coastal wetlands and tall timber forests from overrunning expanding suburban shopping corridors",
      ],
      correct: 0,
    },
    reteach:
      "Picture a global population shift as a two-sided scale: 'Departures' on the left, 'Arrivals' on the right. Every migration wave leaves a physical footprint on BOTH plates. On the Arrivals side, growing cities expand outward over farmland and wetlands or build upward into denser housing, transit corridors, and reservoirs. On the Departures side, shrinking villages often see unused terraced slopes return to grass or woods, schools and clinics consolidate, and remaining farms switch to labor-saving machines. Always check both plates when explaining how population distribution remakes land use.",
    transfer: {
      setting: "Regional watershed planning workshop",
      prompt: "Over two decades, inland agricultural counties lose 25% of their population while the coastal capital city doubles in size. A planner reports only the capital's new housing subdivisions. What land-use dimension is missing from that report?",
      choices: [
        "Why rapidly growing coastal capitals never expand road networks or drinking-water reservoirs during population booms",
        "How inland depopulation reshapes abandoned pastures, secondary forest cover, and mechanized farm consolidation",
        "How doubling a coastal city's population increases the share of small hand-tended family plots across inland valleys",
      ],
      correct: 1,
    },
    show: {
      prompt: "Global urbanization projections show hundreds of millions more people living in coastal African and Asian cities by 2050 while many remote upland farming districts age and shrink. Which explanation best captures the dual land-use impact of this shift?",
      choices: [
        "Coastal metros will turn dense apartment blocks back into salt marshes while shrinking uplands pave steep ridges for factories",
        "Land-use boundaries will stay fixed across both zones because national borders prevent internal rural-to-urban migration",
        "Coastal cities face heavy conversion of marshes and fringe farms into housing and ports, while shrinking uplands regrow woods or merge fields",
      ],
      correct: 2,
      rubric: {
        what: "explaining how shifts in population distribution transform land use at both origin and destination",
        notYet: "Describes land use as unchanged or focuses on only vague population numbers without concrete land-use outcomes.",
        partly: "Explains destination land-use pressures (such as urban sprawl or wetland loss) but omits land-use shifts in sending regions.",
        yes: "Clearly explains specific land-use changes at both rapid-growth destinations and shrinking origins.",
      },
    },
  },

  "c3.6.d2.geo.2": {
    materials: "time-series satellite image pairs (1985 vs. 2020), historic ground photographs, and change-detection observation grid",
    stimulus:
      "Multi-Date Imagery Log — Crescent Bay & Saltpan Basin\n• 1978 Aerial Photograph (Crescent Bay): A continuous dark-green band of coastal mangrove forest lines 14 km of shoreline behind muddy tidal flats; three small wooden fishing piers dot the northern cove.\n• 2018 Satellite Image (Crescent Bay): Roughly 70% of the dark-green mangrove fringe has been replaced by bright rectangular aquaculture shrimp ponds and a concrete seawall; sediment plumes spread farther into the bay after heavy storms.\n• 1984 vs. 2022 Satellite Pair (Saltpan Basin, inland arid region): The open-water turquoise surface of Lake Saltpan shrank by 65%, leaving bright white crusty salt flats along the southern shoreline while dark-green circular center-pivot irrigation fields multiplied along the feeder river upstream.",
    teach:
      "Geographers do not rely on a single snapshot to understand environmental change; they pair maps, dated ground photographs, and multi-year satellite images of the exact same coordinates to detect how land and water transformed over time. In the imagery log for Crescent Bay, comparing the 1978 aerial photo with the 2018 satellite view reveals both WHAT changed—70% of the mangrove strip gave way to rectangular shrimp ponds and a seawall—and WHERE the ripple effect appeared, as muddy sediment plumes spread offshore where tangled mangrove roots once trapped silt. In Saltpan Basin, comparing 1984 and 2022 satellite images links two locations inside one watershed: expanding green irrigation circles upstream along the feeder river correspond directly to the shrinking lake surface and bright white salt crust downstream. Linking visual evidence to exact map locations turns pictures into geographic proof.",
    guided: {
      prompt: "Using the 1984 and 2022 satellite imagery log for Saltpan Basin, what spatial link connects the upstream river valley to the shrinking downstream lake?",
      choices: [
        "Concrete seawalls along Crescent Bay diverted tidal saltwater uphill into the inland desert lake basin",
        "Expanding upstream irrigation circles along the feeder river align with Lake Saltpan's 65% drop and exposed salt flats",
        "Bright white shoreline crusts show Lake Saltpan overflowed the irrigation circles during a decade of heavy winter blizzards",
      ],
      correct: 1,
      hint: "Look at the two changing features noted in the 1984 vs. 2022 Saltpan Basin entry: one upstream along the feeder river and one at the lake's southern edge.",
    },
    practice: {
      prompt: "Comparing the 1978 aerial photo and 2018 satellite image of Crescent Bay, why do larger muddy sediment plumes now spread into the bay after heavy storms?",
      choices: [
        "Replacing 70% of shoreline mangroves with shrimp ponds removed dense roots that once trapped coastal silt",
        "Wooden fishing piers photographed in 1978 expanded underwater and steered tidal storm mud offshore",
        "Modern orbital sensors brighten warm bay waters digitally whenever they scan tropical shrimp coastlines",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each visual clue seen across dated maps, satellite images, or ground photos to the environmental change it documents.",
      pairs: [
        ["Dark-green forest canopy replaced by herringbone roads and pale cleared strips", "Deforestation expanding along logging access roads"],
        ["Bright white ice tongue retreating two miles up a mountain valley between 1965 and 2020", "Alpine glacier retreat under warming temperatures"],
        ["Gray paved rectangles replacing green floodplain meanders around a city edge", "Urbanization expanding impervious surfaces onto floodplains"],
        ["Former brown strip-mine scars turning back into dense green woodland over 30 years", "Mine-site land reclamation and forest regrowth"],
      ],
    },
    check: {
      prompt: "A student compares a 1990 photograph of a valley taken in dry August with a 2020 photograph of the same valley taken right after an April spring flood and claims the climate became permanently wetter. What methodological flaw weakens this image comparison?",
      choices: [
        "Ground photographs taken from valley overlooks cannot capture reliable shoreline width or vegetation changes",
        "A thirty-year gap between photographs is far too brief to detect shifts in valley stream depth or plant cover",
        "Pairing dry August with flooded April mixes normal seasonal runoff with long-term environmental change",
      ],
      correct: 2,
    },
    reteach:
      "Treat multi-date geographic imagery like a careful 'Spot the Change' lab with three rules. Rule 1: Lock the location—confirm rivers, coastlines, or mountain ridges line up between dates. Rule 2: Match the season—compare July to July or winter to winter so seasonal snow or dry grass does not fool you. Rule 3: Connect adjacent features—ask how a change in one spot (like cleared slopes, new dams, or upstream farm circles) explains a physical response nearby (like sediment plumes, fuller reservoirs, or dry lakebeds).",
    transfer: {
      setting: "Watershed restoration review",
      prompt: "Environmental scientists display July satellite images of a coastal estuary from 2000, 2010, and 2024. Between 2010 and 2024, abandoned dike walls were breached and pale dry fields turned back into branching green tidal marshes. What environmental trend does this time-series confirm?",
      choices: [
        "Dry fields expanded permanently into the sea after new concrete dikes sealed off the harbor",
        "Removing dikes allowed tidal water to return and restore wetland marsh habitat along the estuary",
        "Satellite images from 2024 cannot be compared with 2010 views because tidal marshes move every hour",
      ],
      correct: 1,
    },
    show: {
      prompt: "A historical atlas map from 1920 shows a meandering river with wide riverside wetlands, while a 2023 satellite image of the exact same coordinates shows a straightened concrete channel bordered tightly by warehouses and parking lots. Which conclusion is best supported by pairing these two sources?",
      choices: [
        "Channelization and paving replaced meanders and wetlands, shrinking room for floodwaters along the river",
        "Regional earth tremors straightened the meandering riverbed into concrete walls long before warehouses opened",
        "The 1920 atlas and 2023 satellite scan show different continents because river courses stay identical over a century",
      ],
      correct: 0,
      rubric: {
        what: "using dated maps, photographs, and satellite images to connect locations to environmental change",
        notYet: "Describes surface colors or guesses causes without linking specific visual shifts across dates to the mapped location.",
        partly: "Notes one visible change between the earlier and later image but misses the geographic cause or surrounding landscape impact.",
        yes: "Accurately pairs dated spatial imagery of the same location to explain concrete environmental changes and their geographic connections.",
      },
    },
  },

  "c3.6.d2.geo.3": {
    materials: "layered GIS classroom map viewer, spreadsheet graphing tool, and neighborhood spatial table",
    stimulus:
      "Digital GIS & Chart Dataset — Millbrook City (6 Wards)\n• Ward 1 (Old Mill): Tree Canopy 12% | Avg July Surface Temp 39°C | Community Gardens 1 | Spanish/Vietnamese Dual-Language Signs 42\n• Ward 2 (Railside): Tree Canopy 15% | Avg July Surface Temp 38°C | Community Gardens 2 | Dual-Language Signs 36\n• Ward 3 (Central): Tree Canopy 22% | Avg July Surface Temp 36°C | Community Gardens 3 | Dual-Language Signs 21\n• Ward 4 (Oak Hill): Tree Canopy 38% | Avg July Surface Temp 32°C | Community Gardens 5 | Dual-Language Signs 9\n• Ward 5 (Rivercrest): Tree Canopy 44% | Avg July Surface Temp 31°C | Community Gardens 6 | Dual-Language Signs 6\n• Ward 6 (Cedar Park): Tree Canopy 49% | Avg July Surface Temp 30°C | Community Gardens 7 | Dual-Language Signs 5",
    teach:
      "Modern geographers combine digital mapping—such as Geographic Information Systems (GIS) that stack separate data layers over one base map—with statistical graphs to detect patterns neither tool shows as sharply alone. Look at the Millbrook City dataset: plotting Tree Canopy (%) on the horizontal axis and July Surface Temperature (°C) on the vertical axis of a scatter plot immediately exposes a strong inverse pattern—as canopy climbs from 12% in Old Mill to 49% in Cedar Park, summer surface temperature drops by 9°C. Meanwhile, loading those same ward numbers into a digital map layer alongside Dual-Language Signs reveals WHERE the hottest blocks sit (clustered in industrial Old Mill and Railside) and where multilingual heat-safety outreach will reach the most residents. Pairing a graph (which measures the relationship cleanly) with a map (which anchors it in real space) gives middle-school researchers powerful analytical clarity.",
    guided: {
      prompt: "Using the Millbrook City GIS & Chart Dataset, what relationship emerges if you graph Tree Canopy (%) against Average July Surface Temperature (°C) across Wards 1 through 6?",
      choices: [
        "July surface heat climbs steadily alongside tree canopy, reaching its highest mark inside wooded Cedar Park",
        "Tree canopy and July surface heat show no clear pattern because every Millbrook ward stays close to 35°C",
        "Higher tree canopy aligns with cooler July ground temperatures, dropping from 39°C at 12% to 30°C at 49%",
      ],
      correct: 2,
      hint: "Compare Ward 1 (12%, 39°C) through Ward 6 (49%, 30°C) step by step as canopy percentage increases.",
    },
    practice: {
      prompt: "City outreach staff want to locate the two wards where multilingual summer cooling-center flyers are most urgently needed. Which digital GIS layer combination from the Millbrook dataset identifies those exact wards?",
      choices: [
        "Sorting ward titles alphabetically and charting the character count of each neighborhood label in a spreadsheet",
        "Overlaying the July temperature map layer with dual-language sign counts to pinpoint Wards 1 and 2",
        "Graphing Ward 5 and Ward 6 community garden counts alone while omitting both heat and language layers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each paper or digital geographic technique with the specific analytical task it handles best.",
      pairs: [
        ["GIS multi-layer map overlay", "Seeing where flood zones intersect historic residential blocks"],
        ["Scatter plot comparing two ward columns", "Testing whether higher tree canopy correlates with cooler summer ground temperatures"],
        ["Time-series line graph from 1990 to 2025", "Tracking how a neighborhood's transit ridership rose or fell across decades"],
        ["Clustered point-symbol map layer", "Pinpointing which three commercial avenues hold the densest concentration of heritage bakeries"],
      ],
    },
    check: {
      prompt: "A student maps school bus stops in a digital spreadsheet-map tool and also creates a bar chart of average commute minutes by neighborhood. Why does using BOTH the map and the bar chart strengthen the spatial analysis?",
      choices: [
        "The bar chart compares exact commute minutes clearly, while the map shows which neighborhoods lack bus stops",
        "Pairing two colorful graphics hides errors in survey timing because readers focus on map legends instead",
        "Digital mapping tools display physical elevation lines well but cannot encode street bus-stop coordinates",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple division of labor between maps and graphs: graphs show 'HOW MUCH and HOW RELATED,' while maps show 'WHERE and NEXT TO WHAT.' When you graph Millbrook's canopy against temperature, the downward-sloping dots prove a crisp numerical link; when you layer those same rows onto a digital map with transit stops or language signs, you see the real neighborhoods where patterns cluster. Whether you draw on tracing-paper overlays or toggle layers in a GIS dashboard, combining one visual map with one clean graph turns raw tables into sharp geographic evidence.",
    transfer: {
      setting: "School bike-safety advocacy report",
      prompt: "Middle-school students collect GPS points of every cracked bike-lane section near campus plus a table of weekly student bike counts across four entry streets. Which digital combination best presents their evidence to the city traffic engineer?",
      choices: [
        "A pie chart of student bicycle colors paired with an unmarked national interstate highway reference map",
        "A text list of raw decimal latitude-and-longitude coordinates without map pins or street rider totals",
        "A digital street map plotting GPS hazard points paired with a bar chart of weekly rider counts by street",
      ],
      correct: 2,
    },
    show: {
      prompt: "In the Millbrook City dataset, Ward 1 has 12% canopy, 1 community garden, and 42 dual-language signs, while Ward 6 has 49% canopy, 7 gardens, and 5 dual-language signs. Which combined mapping-and-graphing workflow best investigates where to invest in urban cooling and green space?",
      choices: [
        "Graph canopy against community gardens while omitting temperature columns and hiding Wards 1 and 2 from the map",
        "Layer heat, canopy, and dual-language sign density on a digital map beside a canopy-vs-temperature scatter plot",
        "Display one bar for the 30% citywide canopy average so planners evaluate Millbrook without ward-level contrasts",
      ],
      correct: 1,
      rubric: {
        what: "using paper or digital mapping and graphing techniques together to analyze spatial patterns",
        notYet: "Relies on citywide averages or unrelated charts that conceal spatial clustering across locations.",
        partly: "Selects either a helpful map layer or an accurate graph but does not combine both to connect statistical trends with exact locations.",
        yes: "Selects well-matched digital map layers and complementary graphs to quantify relationships and pinpoint where cultural or environmental features cluster.",
      },
    },
  },

  "c3.6.d2.geo.4.culture-shapes-places": {
    materials: "supply-chain footprint map, nearby-vs-distant impact chart, and agricultural case cards",
    stimulus:
      "Connected Places Dossier — Shade-Grown Coffee & Fast Fashion\n• Case 1 (Café Preferences → Cloud-Forest Farms): When European and North American coffee drinkers shifted toward certified shade-grown beans, cooperative farmers in Alta Verapaz, Guatemala kept native canopy trees standing above coffee shrubs. Nearby city café routines stayed familiar, while distant hillsides retained migratory songbird habitat and cooler soil moisture.\n• Case 2 (Seasonal Apparel Trends → Aral & Cotton Basins): Rapid turnover of low-cost cotton garments in distant retail malls expanded water-intensive cotton irrigation along Central Asian rivers, lowering river flows and altering fishing and farming routines for villages thousands of kilometers away.",
    teach:
      "Cultural habits and economic choices never stop at the city limits where a shopper spends money or builds a neighborhood—they write directly on environments and daily life both nearby and half a world away. Locally, a cultural preference for shaded courtyard alleys or dense streetcar suburbs shapes a town's daily walking habits, microclimate, and land cover. Across distances, global markets link everyday consumer choices to far-off landscapes, as our dossier illustrates: demand for shade-grown coffee encouraged Guatemalan growers to preserve multi-story forest canopies that shelter migratory birds, whereas demand for ultra-cheap, frequently replaced cotton garments drove massive river diversions that shrank fisheries in distant Asian river basins. Geographers trace these 'teleconnections' so citizens can see how local economic decisions reshape both hometown streets and faraway ecosystems.",
    guided: {
      prompt: "Based on the Connected Places Dossier, how did distant consumer preferences influence environments and daily life in Alta Verapaz, Guatemala?",
      choices: [
        "Demand for shade-grown coffee gave farmers an incentive to keep forest canopies standing, aiding birds and soils",
        "European café owners exported volcanic hillside soil by ship so city parks could cultivate local coffee shrubs",
        "Northern coffee preferences had zero land effect because Guatemalan coffee grows identically without canopy choices",
      ],
      correct: 0,
      hint: "Look at Case 1 to trace the link between what café drinkers chose to buy and how cooperative farmers managed trees on their hillsides.",
    },
    practice: {
      prompt: "In the Mediterranean region, centuries of culinary demand for olive oil and cultural traditions of hilltop village living shaped stone-walled hillsides across Greece, Spain, and southern Italy. How does this example show culture and economy shaping a nearby landscape?",
      choices: [
        "Stepped hillside stone walls formed naturally from ancient lava flows long before Mediterranean farming began",
        "Regional olive-oil commerce pushed coastal villages to abandon terraced slopes and import cooking oils instead",
        "Dietary customs and olive-oil trade led generations to carve stone terraces holding soil and shaping daily life",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each landscape or lifestyle shift by whether it illustrates a nearby local effect or a distant cross-regional effect of cultural and economic decisions.",
      pairs: [
        ["Suburban preference for wide detached lawns increases summer municipal water use inside the same town", "Nearby local impact"],
        ["Surging laptop and phone upgrades in wealthy cities expand cobalt mining pits in Central Africa", "Distant cross-regional impact"],
        ["Neighborhood demand for pedestrian night markets turns a local car lane into shaded food stalls", "Nearby local impact"],
        ["Year-round berry demand in northern winters expands greenhouse irrigation across dry southern coastal valleys", "Distant cross-regional impact"],
      ],
    },
    check: {
      prompt: "How does Case 2 (rapid seasonal apparel turnover and cotton irrigation) demonstrate that economic decisions in one country can alter daily life in a distant place?",
      choices: [
        "Apparel cotton mills operate inside suburban retail plazas, keeping all water and soil effects next to shoppers",
        "Rapid cheap-cotton demand drove heavy river irrigation, shrinking water flows and fisheries thousands of kilometers away",
        "Central Asian fishing villages bottled freshwater exports directly to supply overseas clothing factories and showrooms",
      ],
      correct: 1,
    },
    reteach:
      "Think of every cultural habit or purchase as dropping a pebble with two rings of ripples: an inner ring (Nearby) and an outer ring (Distant). The inner ring shows up in your own community—how street design, lawn culture, or weekend markets alter local shade, water use, and daily routines. The outer ring travels along trade routes to where raw materials are grown, mined, or stitched—changing distant forests, rivers, and workers' schedules. Tracing both rings reveals the full geographic story behind ordinary choices.",
    transfer: {
      setting: "School cafeteria procurement meeting",
      prompt: "A district switches from individually wrapped tropical-oil snack packs to seasonal regional apples and bulk oat bars. Which pair accurately traces both nearby and distant impacts of this economic decision?",
      choices: [
        "Nearby: less wrapper trash and stronger regional orchard sales; Distant: slightly lower tropical palm-clearing pressure",
        "Nearby: local apple yields shrink from extra orders; Distant: school districts assume management of tropical farm ports",
        "Nearby: cafeteria participation drops sharply; Distant: global shipping carriers reroute grain trade away from ports",
      ],
      correct: 0,
    },
    show: {
      prompt: "In an arid Southwestern city, cultural norms favoring lush green grass front yards pair with surging global demand for semiconductor microchips manufactured in local water-using fabrication plants. Which explanation best analyzes how cultural and economic choices shape environments near and far?",
      choices: [
        "Suburban grass traditions reshape only distant regions while microchip fabrication uses zero local municipal water",
        "Global microchip sales refill desert groundwater automatically as overseas device buyers fund upstream snowpack",
        "Local lawn customs and global chip demand jointly strain desert aquifers while powering digital routines worldwide",
      ],
      correct: 2,
      rubric: {
        what: "explaining how cultural patterns and economic decisions influence environments and daily life near and far",
        notYet: "Treats consumer or cultural habits as isolated from physical environments or ignores distant supply-chain impacts.",
        partly: "Explains either the local environmental impact or the distant trade connection, but not both halves together.",
        yes: "Clearly traces how cultural patterns and economic decisions alter landscapes and daily routines both locally and across distant regions.",
      },
    },
  },

  "c3.6.d2.geo.5": {
    materials: "two-place Venn matrix (environmental vs. cultural columns) and paired city-profile sheets",
    stimulus:
      "Paired Place Profiles — Cusco (Peru) & Lhasa (Tibet)\n• Cusco (Andes Mountains, ~3,400 m elevation): Cool, thin mountain air, dry winters, wet summers, steep rocky valleys. Stone masonry blends Inca dry-fitted walls with Spanish colonial plazas; Quechua and Spanish are spoken; terraced potatoes, quinoa, and maize anchor traditional cooking alongside Catholic and Andean festivals.\n• Lhasa (Tibetan Plateau, ~3,650 m elevation): Cool, thin mountain air, dry winters, intense high-altitude sunlight, broad alpine valley. Whitewashed stone-and-timber architecture surrounds Buddhist monasteries like the Potala Palace; Tibetan and Mandarin are spoken; roasted barley (tsampa), yak butter tea, and high-altitude pastoralism anchor daily life.",
    teach:
      "When geographers compare two places, they never ask simply 'Are they alike or different?'—they analyze the exact COMBINATION of environmental and cultural characteristics that creates both parallels and contrasts. Look at Cusco and Lhasa in our paired profiles: environmentally, both sit above 3,400 meters in thin, cool mountain air with dry winters, which pushed both societies toward thick stone buildings that hold heat, cold-hardy crops, and sturdy pack animals (llamas and alpacas in the Andes; yaks on the Tibetan Plateau). Culturally, however, different histories, religions, languages, and outside empires produced sharp contrasts: Quechua-Spanish heritage, potato-maize terraces, and Inca-colonial plazas in Cusco versus Tibetan Buddhist monasteries, barley tsampa, and Himalayan trade links in Lhasa. Weighing both dimensions prevents us from mistaking similar climates for identical cultures.",
    guided: {
      prompt: "Using the Cusco and Lhasa profiles, which combination best captures what makes these two mountain cities alike and what sets them apart?",
      choices: [
        "Alike in cool high-altitude air and thick stone walls; different in languages, faiths, crops, and historical roots",
        "Alike in Quechua speech and monsoon wet-rice plots; different primarily because Cusco sits in a coastal lowland",
        "Different in elevation and seasonal frost patterns, yet alike in Tibetan Buddhist monasteries and barley staples",
      ],
      correct: 0,
      hint: "List the shared physical-altitude traits first, then compare language, religion, crops, and historical architecture across both profiles.",
    },
    practice: {
      prompt: "Compare Cairo on the Nile Delta in Egypt with Ho Chi Minh City near the Mekong Delta in Vietnam. Both cities sit near fertile, flat river-delta farmland fed by seasonal waters, yet one stands in an arid desert climate with Arabic Islamic heritage while the other sits in a humid monsoon tropics with Vietnamese Buddhist heritage. What geographic lesson does this pairing teach?",
      choices: [
        "Fertile alluvial river deltas everywhere share arid rainfall totals and uniform courtyard brick housing styles",
        "Places can share fertile delta landforms while differing sharply in climate zones, languages, faiths, and crops",
        "Cultural heritage shapes cities inside arid river basins while having minor influence in humid monsoon deltas",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each comparison statement about Kyoto (Japan) and Florence (Italy) as an environmental similarity, an environmental difference, a cultural similarity, or a cultural difference.",
      pairs: [
        ["Both cities lie in scenic inland valleys ringed by hills and crossed by historic rivers", "Environmental similarity"],
        ["Kyoto experiences humid monsoon summers and frequent seismic tremors, whereas Florence has dry Mediterranean summers", "Environmental difference"],
        ["Both cities became renowned capitals of fine craft guilds, gardens, and historic preservation", "Cultural similarity"],
        ["Kyoto centers on wooden Shinto shrines and Buddhist temples, whereas Florence centers on stone Renaissance cathedrals and piazzas", "Cultural difference"],
      ],
    },
    check: {
      prompt: "A classmate argues that Phoenix, Arizona and Dubai, United Arab Emirates are 'completely identical' because both sit in hot, dry deserts with modern glass skyscrapers. Which factor did the classmate overlook?",
      choices: [
        "Neither Phoenix nor Dubai experiences intense summer heat or relies on cooled high-rise towers downtown",
        "Arid cities develop identical daily customs and civic institutions whenever residents share warm climates",
        "Distinct histories, languages, civic rules, and coastal-vs-inland settings separate daily life despite desert parallels",
      ],
      correct: 2,
    },
    reteach:
      "Use a 2×2 Place-Comparison Grid whenever two cities or regions appear side by side: top row for Environment (Similar / Different), bottom row for Culture (Similar / Different). Filling all four boxes guarantees balanced analysis. Two mountain capitals like Cusco and Lhasa share thin air and cold nights (top-left), yet differ in specific rain patterns or ocean distance (top-right), share deep textile and masonry crafts (bottom-left), and differ sharply in language, religion, and cuisine (bottom-right). Real geography lives in the mix across all four boxes.",
    transfer: {
      setting: "Sister-city student exchange prep",
      prompt: "Sixth graders in Portland, Oregon prepare a briefing comparing their hometown with their sister city Sapporo, Japan. Both cities have forested mountain backdrops, strong public rail systems, and vibrant park cultures, yet Sapporo receives heavy winter snowstorms and celebrates a winter snow festival while Portland sees mild rainy winters and rose festivals. Which summary captures their full comparison?",
      choices: [
        "Both pair mountain backdrops, rail transit, and parks, yet differ in winter snow, festivals, and national culture",
        "Portland and Sapporo record identical winter snowfall totals, differing mainly in commuter rail route mileage",
        "Sitting on opposite rims of the Pacific Ocean prevents both cities from sharing physical or urban traits",
      ],
      correct: 0,
    },
    show: {
      prompt: "Venice (Italy) and Suzhou (China) are both nicknamed canal cities because historic builders linked lagoons or rivers with dense canal networks, stone bridges, and water-facing merchant workshops. However, Venice sits on an Adriatic saltwater lagoon shaped by Mediterranean sea trade and Italian architecture, while Suzhou sits on the freshwater Yangtze plain shaped by silk weaving, classical Chinese gardens, and the Grand Canal. Which analysis best explains their relationship?",
      choices: [
        "Venice and Suzhou share saltwater Adriatic lagoons and Venetian plazas because canal networks enforce identical cultures",
        "Shared canal-and-bridge adaptations unite them, while saltwater-vs-freshwater settings and Italian-vs-Chinese cultures differ",
        "Suzhou and Venice offer no useful comparison because river-plain cities cannot share engineering traits with sea lagoons",
      ],
      correct: 1,
      rubric: {
        what: "analyzing the mix of environmental and cultural characteristics that make two places alike and different",
        notYet: "Calls two places identical or totally opposite based on a single trait without weighing both culture and environment.",
        partly: "Identifies accurate similarities or differences in environment alone, or culture alone, without integrating both dimensions.",
        yes: "Analyzes how specific environmental and cultural characteristics combine to create nuanced parallels and contrasts between places.",
      },
    },
  },

  "c3.6.d2.geo.6": {
    materials: "place-identity cultural map, oral-history quote strips, and regional heritage comparison cards",
    stimulus:
      "Voices of Place — Three Community Perspectives\n• St. John's, Newfoundland (North Atlantic Coast): 'Foghorns, salt wind, steep clapboard row houses painted bright yellow and red so boats spot harbor slopes through mist, and centuries of cod fishing live in our songs, kitchen gatherings, and local sayings.'\n• Siwa Oasis, Western Egypt (Desert Spring Basin): 'Natural freshwater springs rising amid golden dunes sustain our date palms and olive groves. We build cool kershef earthen walls from sun-dried salt-mud and hold an annual harvest peace festival under the autumn moon.'\n• Minneapolis–St. Paul, Minnesota (Northern Lakes & Falls): 'St. Anthony Falls powered early flour mills while chains of glacial lakes freeze into winter skating rinks and ski trails, shaping a civic pride rooted in both Dakota homeland history and four-season outdoor life.'",
    teach:
      "Places are never just coordinates on a map—their physical features (oceans, desert springs, mountain valleys, winter lakes) and their human landmarks (colored fishing houses, earthen oasis walls, historic bridges and neighborhoods) weave deeply into how communities see themselves. Read the three voices in our stimulus: coastal fog and fishing decks in Newfoundland inspired bright harbor colors, sea ballads, and maritime idioms; desert springs in Siwa shaped salt-mud architecture and harvest rituals; northern waterfalls and frozen lakes in the Twin Cities connect Indigenous heritage, milling history, and winter community festivals. Geographers call this emotional and cultural bond 'sense of place.' Because identity grows out of living inside a landscape, dramatic physical or economic changes—like closing a historic harbor or drying an oasis—affect not only household budgets but also community memory and pride.",
    guided: {
      prompt: "Using the Voices of Place excerpts, how do physical and human features of St. John's, Newfoundland connect directly to residents' cultural identity?",
      choices: [
        "Desert dunes and autumn date harvests led harbor families to build thick salt-mud walls around coastal springs",
        "Glacial flour mills and flat prairie elevators replaced ocean weather traditions across steep harbor slopes",
        "Coastal fog, steep harbor slopes, and cod fishing shaped bright row houses, folk ballads, and local idioms",
      ],
      correct: 2,
      hint: "Re-read the first excerpt and match St. John's physical coast and fishing work to the human architecture, music, and expressions residents mention.",
    },
    practice: {
      prompt: "Why might longtime residents of a historic mountain coal-or-timber valley feel deep concern if a highway bypass demolishes their old stone town square and clears the forested ridge above town, even if the bypass saves commuters ten minutes?",
      choices: [
        "Ridges and historic squares anchor shared stories and identity—not merely interchangeable acreage",
        "Bypass highways erase residents' familiarity with regional county road maps within a single winter",
        "Mountain valleys develop cultural meaning only after commercial logistics centers replace older squares",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each physical or human characteristic of a region to the cultural identity practice it helps foster.",
      pairs: [
        ["Desert oasis springs and groves of date palms in Siwa", "Salt-mud kershef architecture and autumn harvest peace festivals"],
        ["Deep winter freeze across northern glacial lakes", "Community ice-skating festivals, snow-sculpture parks, and cold-weather sports pride"],
        ["Steep foggy Atlantic fishing harbors", "Brightly painted hillside row houses and maritime folk ballads"],
        ["Ancestral cedar forests and salmon-bearing Pacific rivers", "Wood-carved totem art, dugout canoe journeys, and First Salmon ceremonies"],
      ],
    },
    check: {
      prompt: "In Louisiana's bayou parishes, Cajun and Creole communities blend French-Acadian, African, Caribbean, and Indigenous heritage with cypress swamps, crawfish marshes, and Gulf storms. What does this show about place and identity?",
      choices: [
        "Coastal wetland ecosystems alone require every neighboring parish to adopt one single spoken language",
        "Cultural heritage and wetland ecosystems combine to shape cuisine, music, architecture, and regional pride",
        "Distinctive cultural traditions develop chiefly inside state capitals and fade out in rural marsh parishes",
      ],
      correct: 1,
    },
    reteach:
      "Ask yourself what makes your own town or neighborhood feel unmistakably like 'home'—maybe a river trail, a corner bakery, winter lake wind, mural walls, or a summer street fair. Notice that your mental picture mixes BOTH physical traits (weather, water, hills) AND human traits (buildings, foods, languages, history). Across the world, that same blend creates 'sense of place': people shape their landscape to meet daily needs, and in turn that landscape shapes their stories, festivals, art, and shared sense of who they are.",
    transfer: {
      setting: "Neighborhood oral-history exhibition",
      prompt: "Students interview elders in a former steel-mill riverfront district whose brick row houses, union hall, and footbridge over the river still stand beside new riverfront parks. Which exhibit theme best illustrates the connection between place and human identity?",
      choices: [
        "Leave out the riverfront, brick houses, and union hall so panels display national steel output graphs instead",
        "Argue that neighborhood identity ended permanently on the closing day of the last riverside steel furnace",
        "Show how the riverfront, brick row houses, and labor heritage still anchor stories, festivals, and civic pride",
      ],
      correct: 2,
    },
    show: {
      prompt: "Nomadic Mongolian herders living across wide open steppe grasslands build portable felt gers (yurts), celebrate horse racing and archery at the Naadam festival, and compose throat-singing songs echoing steppe winds and rivers. Which statement best explains how place connects to identity here?",
      choices: [
        "Open grasslands and herding life weave into portable gers, Naadam games, and steppe throat-singing identity",
        "Seasonal steppe grazing makes outdoor festivals difficult and limits oral musical traditions across rural valleys",
        "Portable felt gers and archery festivals emerged recently for tourism apart from Mongolian herding landscapes",
      ],
      correct: 0,
      rubric: {
        what: "explaining how physical and human features of places connect to cultural traditions and human identities",
        notYet: "Treats physical geography and cultural identity as completely unrelated or relies on vague stereotypes.",
        partly: "Mentions either physical features or cultural traditions of a place without clearly linking how the two shape residents' sense of identity.",
        yes: "Clearly explains how specific physical environments and human-built traditions intertwine to shape community identity and sense of place.",
      },
    },
  },

  "c3.6.d2.geo.7": {
    materials: "historical transport-network map (Erie Canal, Silk Road, rail & telegraph), travel-time bar table, and diffusion arrow cards",
    stimulus:
      "Network Shift Table — Erie Canal (1825) & Transcontinental Telegraph (1861)\n• Before Erie Canal (1817): Hauling 1 ton of wheat from Buffalo to New York City by wagon over rough roads took ~20 days and cost ~$100. Inland villages traded mostly with immediate neighbors.\n• After Erie Canal (1825): Canal barges moved 1 ton of wheat along the 363-mile waterway in ~8 days for ~$10. Rochester, Syracuse, and Buffalo boomed; newspapers, books, and reform lecturers traveled steadily along canal boats.\n• After Transcontinental Telegraph (1861): Messages between New York and San Francisco dropped from ~10 days by Pony Express relay to minutes over copper wire, linking distant newspaper editions, commodity prices, and civic debates.",
    teach:
      "Whenever a society transforms transportation or communication—through paved Roman roads, Silk Road caravanserais, canals, steamships, telegraphs, or undersea fiber-optic cables—it redraws which settlements thrive and how far ideas travel. Look at the Network Shift Table: cutting the Erie Canal slashed Buffalo-to-New York freight costs by 90% and trimmed transit from 20 days to 8, turning quiet canal stops like Rochester and Syracuse into booming commercial hubs while towns bypassed by the waterway grew more slowly. Better links carry far more than wheat barrels: canal boats carried books, religious revivals, and abolitionist speakers westward, while the 1861 telegraph decoupled information from physical travel altogether, letting distant cities react to the same news on the same day. In geography, this shrinking of effective travel time and cost between connected places is called time-space compression.",
    guided: {
      prompt: "Using the Network Shift Table, how did opening the Erie Canal reshape BOTH settlement growth and the movement of ideas across New York?",
      choices: [
        "It raised freight rates to $100 per ton and insulated western New York towns from eastern print circulation",
        "It slashed freight costs, spurred Rochester and Buffalo's growth, and carried books and reform ideas inland",
        "It replaced Hudson River barges with overland Pony Express horse relays across rural upstate counties",
      ],
      correct: 1,
      hint: "Check the 'After Erie Canal (1825)' row for both the cities that boomed and the cultural items that traveled alongside wheat.",
    },
    practice: {
      prompt: "Along the medieval Silk Road and Indian Ocean monsoon routes, networks of caravanserai inns and dhow sailing ports linked East Asia, South Asia, the Middle East, and East Africa. Beyond silk and spices, what cultural impact did these improved travel links produce?",
      choices: [
        "Caravan guild rules kept mathematical texts and metalworking skills strictly inside merchants' home cities",
        "Expanded dhow harbors reduced cultural mixing so coastal ports spoke fewer regional languages over time",
        "Linked trade hubs spread papermaking, algebra, astronomy, instruments, and faiths across distant regions",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each transportation or communication breakthrough with the spatial connection or cultural diffusion pattern it triggered.",
      pairs: [
        ["Erie Canal barge waterway (1825)", "Booming inland canal towns and lower Midwest-to-Atlantic freight costs"],
        ["Transcontinental telegraph wire (1861)", "Same-day price quotes and national news shared across distant coasts"],
        ["Undersea fiber-optic cables and mobile internet", "Global collaboration in music, science, and bilingual media across continents"],
        ["Roman stone road network with milestone inns", "Reliable imperial tax movement, Latin legal customs, and shared urban planning across provinces"],
      ],
    },
    check: {
      prompt: "When a regional high-speed rail line opens linking two mid-sized towns directly to a major port city—while skipping an older highway-only town 40 miles off the track—how are settlement connections likely to shift?",
      choices: [
        "Rail-linked towns build tighter commuter and cultural ties to the port, while the bypassed town grows less linked",
        "The bypassed highway town captures most port passenger transfers even without connecting to the new rail tracks",
        "High-speed rail weakens communication between linked towns as residents shift away from downtown storefronts",
      ],
      correct: 0,
    },
    reteach:
      "Think of transportation and communication networks as the wiring diagram of human geography. When you upgrade a wire—from muddy wagon track to canal, or from horseback letter to telegraph or fiber cable—two big shifts happen at once. First, settlements plugged directly into the upgraded hub grow closer in travel time and trade more heavily, while bypassed towns can lose traffic. Second, ideas, inventions, music, slang, and political movements ride right beside cargo and messages, spreading across regions that once barely interacted.",
    transfer: {
      setting: "Rural broadband town forum",
      prompt: "A rural mountain county installs high-capacity fiber-optic broadband connecting three valley towns to regional universities and markets. How will this communication upgrade reshape connections and cultural exchange?",
      choices: [
        "Mountain valley towns will relocate closer to coastal highways and scale back county road maintenance",
        "Students, artisans, and clinics gain remote courses, markets, and telehealth without leaving the valley",
        "High-speed broadband cables replace local community meetings and erase regional mountain dialects quickly",
      ],
      correct: 1,
    },
    show: {
      prompt: "In the late 1800s, refrigerated steamships and transoceanic telegraph cables connected ports in Argentina, New Zealand, and Britain. Which analysis best explains how these twin innovations reshaped global settlements and cultural exchange?",
      choices: [
        "Telegraph cables and refrigerated ships ended long-distance wool and meat trade by making ports self-sufficient",
        "Refrigerated steamships carried only diplomatic mail while telegraph lines handled overseas agricultural freight",
        "Linked ports grew into synced trade hubs, widening the spread of market prices, migrants, news, and sports",
      ],
      correct: 2,
      rubric: {
        what: "explaining how transportation and communication changes rewire settlement links and spread ideas and cultural practices",
        notYet: "Describes a single vehicle or gadget without explaining how it alters connections among settlements or spreads ideas.",
        partly: "Explains lower travel times or cargo movement accurately, but omits how bypassed places or cultural diffusion respond.",
        yes: "Clearly explains how upgraded transport and communication shift settlement connectivity and widen the spread of ideas and cultural practices.",
      },
    },
  },

  "c3.6.d2.geo.8": {
    materials: "settlement-expansion vs. contraction map pair, aquifer-depletion graph, and movement-corridor cards",
    stimulus:
      "Two Human-Environment Cases — Extending & Contracting Settlement\n• Case A (Expansion — Imperial Valley Canals, 1901–1950): Diverting Colorado River water through engineered concrete canals turned dry southern California desert flats into year-round vegetable fields, extending permanent towns, rail sidings, and farm labor routes across land that previously held only sparse seasonal camps.\n• Case B (Contraction — High Plains Ogallala Aquifer & Coastal Isle de Jean Charles): Where decades of heavy groundwater pumping dropped wells below profitable reach on dry western plains, some farmsteads consolidated and small grain-elevator towns shrank; along sinking Louisiana barrier ridges exposed to marsh loss and rising tides, residents relocated inland along safer highways.",
    teach:
      "Human-environment relationships act like an accordion on settlement maps—sometimes stretching where people can live and travel, and sometimes pulling those boundaries back. Ingenious adaptations such as irrigation canals, terraced slopes, flood levees, snow-cleared mountain tunnels, and deep wells extend settlement into arid plains, steep valleys, or harsh winters, as Case A shows in the Imperial Valley. Yet overusing an ecosystem or triggering unintended land changes can contract those very settlements, as Case B illustrates: draining a slow-refilling underground aquifer forces dryland towns to shrink, salinized irrigation soil in ancient Mesopotamia pushed farming villages northward, and coastal marsh loss forces island families to move inland. Geographers analyze both stretching and shrinking so communities recognize environmental limits before infrastructure fails.",
    guided: {
      prompt: "Compare Case A and Case B in the stimulus. What explains why human-environment relationships stretched settlement in Case A yet contracted it in Case B?",
      choices: [
        "Farmers settled desert flats strictly by chance and later moved inland only when steel rail tracks ran short",
        "Canals brought reliable water that expanded desert towns, while aquifer drop and marsh loss shrank settlements",
        "Both regions experienced steady population expansion because engineered canals and levees avoid resource limits",
      ],
      correct: 1,
      hint: "Contrast what changed about water availability and habitable land in Case A versus the two regions in Case B.",
    },
    practice: {
      prompt: "In ancient southern Mesopotamia around 2000 BCE, centuries of canal irrigation in hot, poorly drained soils left behind heavy white salt crusts that ruined wheat harvests. How did this human-environment interaction reshape regional settlement patterns?",
      choices: [
        "Crop output and urban centers shifted northward toward fresher soils as several southern fields contracted",
        "Mineral salt crusts boosted southern barley yields, pulling northern Mesopotamian towns toward the coast",
        "Sumerian cities abandoned irrigated river plains altogether and rebuilt walled towns on dry mountain peaks",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each human-environment interaction by whether it extends or contracts spatial patterns of settlement and movement.",
      pairs: [
        ["Building qanat underground gravity tunnels to carry mountain snowmelt into arid Iranian plains", "Extends settlement and movement"],
        ["Overpumping a non-renewable desert aquifer until town wells go dry", "Contracts settlement and movement"],
        ["Carving heated alpine rail tunnels that keep mountain passes open through winter", "Extends settlement and movement"],
        ["Severe coastal erosion and wetland loss washing out the sole highway to a barrier-island village", "Contracts settlement and movement"],
      ],
    },
    check: {
      prompt: "In the Arctic sub-region, thawing permafrost caused by regional warming is buckling roadbeds, cracking building foundations, and shortening the winter ice-road season that once carried supplies to remote mining towns. How does this shift affect spatial movement?",
      choices: [
        "Thawing tundra ground turns bumpy snow trails into smoother all-season highways that double freight hauls",
        "Remote sub-Arctic towns expand onto softening peat wetlands because thawed soil simplifies heavy construction",
        "Shorter ice-road windows and buckled roads shrink winter overland routes, forcing air freight or relocation",
      ],
      correct: 2,
    },
    reteach:
      "Picture settlement maps stretching out or pulling back depending on whether human practices strengthen or exhaust the land and water underneath them. When communities engineer smart adaptations—like ancient Persian qanat tunnels, Inca mountain terraces, or canal water systems—settlements stretch into challenging terrain. When extraction outpaces renewal—draining aquifers, salting farm soil, clearing hillside trees until landslides bury roads—settlement and travel routes pull back. Asking 'Does this practice add carrying capacity or deplete it?' quickly tells you which direction the map will move.",
    transfer: {
      setting: "Regional drought resilience hearing",
      prompt: "A western valley town expanded rapidly over thirty years by pumping a deep aquifer faster than winter snowmelt refilled it. Now shallow household wells are failing on the outer edges of town. What spatial pattern is developing?",
      choices: [
        "Outer residential tracts will spread faster because shallow dry wells push rural land values upward",
        "Aquifer drop is contracting habitable settlement limits unless conservation or new supplies stabilize water",
        "Deep groundwater pumping has minimal effect on residential zoning or farm boundaries in arid valleys",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two historical corridors: (1) Inca engineers laid stone-paved mountain trails, suspension bridges, and food storehouses across steep Andean ridges; (2) 1930s deep-plowing of native prairie grasses during a multi-year Great Plains drought triggered Dust Bowl wind erosion across Oklahoma and Texas counties. Which analysis best connects both cases to settlement and movement?",
      choices: [
        "Inca roads stretched durable travel across steep Andes, while Dust Bowl erosion contracted Plains farm towns",
        "Both Inca trails and 1930s deep plowing steadily expanded rural populations because soil rarely limits travel",
        "Inca grain storehouses drained highland valleys, whereas Dust Bowl windstorms drew new homesteaders westward",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how human-environment relationships extend or contract spatial patterns of settlement and movement",
        notYet: "Treats settlements as fixed on maps or confuses resource depletion with settlement expansion.",
        partly: "Explains either how adaptation extends settlement OR how degradation contracts it, without analyzing both dynamics.",
        yes: "Accurately analyzes how specific human-environment adaptations extend corridors and how resource depletion or hazards contract settlement and movement.",
      },
    },
  },

  "c3.6.d2.geo.9": {
    materials: "transboundary watershed map, conflict-vs-cooperation evaluation rubric, and international treaty excerpt cards",
    stimulus:
      "Shared Basin Comparison — Two Long-Term Environmental Strains\n• Basin A (Upper-to-Lower River Damming Dispute): Over 30 years, upstream irrigation withdrawals and a massive new hydroelectric dam reduced dry-season water flows reaching downstream rice deltas by 35%. With no binding flow-sharing agreement in place, downstream farming federations protested, border customs checks tightened, and diplomatic talks stalled.\n• Basin B (Rhine River Industrial Cleanup & ICPR Accord): After decades of industrial chemical discharges and a 1986 chemical warehouse spill killed fish along hundreds of kilometers crossing Switzerland, France, Germany, and the Netherlands, all bordering countries strengthened the International Commission for the Protection of the Rhine—sharing real-time water monitors, funding treatment plants, and restoring salmon runs.",
    teach:
      "Long-term human-caused environmental changes—such as depleting a shared river, polluting cross-border air, or overfishing international waters—rarely respect political borders. Geographers evaluate why similar environmental strains push some regions toward conflict while sparking cooperation in others. In Basin A, unilateral upstream damming cut downstream irrigation without an agreed schedule or shared data, turning scarce water into a zero-sum dispute among neighboring states. In Basin B, by contrast, transboundary pollution along the Rhine pushed four nations to strengthen a joint commission, enforce common discharge limits, and split monitoring costs because every country depended on a healthy river for drinking water and barge trade. Institutions, transparent data sharing, and mutual dependence often determine whether environmental stress divides neighbors or brings them to the bargaining table.",
    guided: {
      prompt: "Comparing Basin A and Basin B in the Shared Basin Comparison, what critical factor helps explain why long-term environmental strain led to tension in Basin A yet joint action in Basin B?",
      choices: [
        "European industrial waterways stay within single countries, whereas Basin A crosses steep mountain deltas",
        "Basin B avoided factory pollution entirely, whereas Basin A experienced only one brief summer dry spell",
        "Basin A saw unilateral water cuts with no treaty, whereas Basin B used a joint commission and shared rules",
      ],
      correct: 2,
      hint: "Look closely at the institutional response in each basin: unilateral withdrawals without an agreement versus a joint international commission.",
    },
    practice: {
      prompt: "In the late 1900s, sulfur emissions from coal-burning power plants drifted across national borders in North America and Northern Europe, turning downwind mountain lakes acidic and harming timber forests. Which outcome illustrates successful cooperation in response to this long-term environmental change?",
      choices: [
        "Downwind provinces paused lake-acidity testing so regional coal utilities could maintain fuel budgets",
        "Neighboring nations signed air-quality accords mandating smokestack scrubbers and caps to restore lakes",
        "Upwind coal regions erected tall timber windbreaks along borders to block prevailing sulfur plumes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each regional response to long-term human-induced environmental change as driving conflict or building cooperation.",
      pairs: [
        ["An upstream state fills a massive reservoir during a drought without notifying downstream irrigators", "Drives regional conflict"],
        ["Four nations sharing a fishery set science-based annual catch quotas and inspect boats jointly", "Builds regional cooperation"],
        ["Competing fleets ignore depleted cod stocks and send patrol boats to expel rival vessels from shared banks", "Drives regional conflict"],
        ["Border cities co-fund a shared wastewater treatment plant to clean a bay both rely on for tourism", "Builds regional cooperation"],
      ],
    },
    check: {
      prompt: "Why do geographers argue that long-term human-caused environmental stress does NOT automatically guarantee armed conflict between neighboring regions?",
      choices: [
        "Shared vulnerability often pushes neighbors to build treaties, water schedules, and joint conservation boards",
        "International political boundaries physically prevent polluted runoff, smoke plumes, and fish from crossing",
        "Human-induced environmental stresses naturally reverse within a few seasons before border disputes start",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any transboundary environmental crisis using three diagnostic switches: Scarcity, Power Asymmetry, and Shared Institutions. When one upstream or upwind party imposes long-term harm on neighbors without consultation, conflict escalates—disputes flare over water, fish, or farmland. When affected regions recognize mutual dependence and build transparent treaties—like the Rhine River Commission, the Indus Waters Treaty, or North American acid-rain accords—the exact same environmental pressure can forge durable cooperation. Always examine both the ecological strain AND the political rules neighbors choose.",
    transfer: {
      setting: "Interstate aquifer compact debate",
      prompt: "Three neighboring U.S. states pump from the same underground sandstone aquifer, whose water table has dropped 40 feet over twenty years. State A proposes a joint metering board and phased pumping limits tied to crop-efficiency grants; State B threatens to drill deeper border wells first. Which evaluation best contrasts these two pathways?",
      choices: [
        "Drilling deeper border wells settles shortages calmly because deep aquifers never respond to pumping rates",
        "Neither state faces serious risk because sandstone aquifers refill completely after one wet spring week",
        "State B's unilateral drilling fuels conflict over shrinking water, while State A's compact builds cooperation",
      ],
      correct: 2,
    },
    show: {
      prompt: "Decades of industrial overfishing and coastal runoff depleted fish populations across an enclosed sea bordered by five countries. Two countries propose unilateral navy patrols to block foreign boats from disputed reefs, while three countries propose a five-nation marine sanctuary, shared satellite tracking, and phased fleet limits. Which evaluation best weighs how long-term environmental change shapes conflict and cooperation?",
      choices: [
        "Unilateral navy patrols rebuild depleted fisheries rapidly without regulating runoff or national catch limits",
        "Unilateral reef grabs risk maritime conflict, while five-nation sanctuaries, tracking, and quotas build cooperation",
        "Coastal farm runoff affects only shoreline marshes and has minimal connection to disputes among fishing fleets",
      ],
      correct: 1,
      rubric: {
        what: "evaluating how long-term human-induced environmental change influences spatial patterns of conflict and cooperation",
        notYet: "Assumes environmental strain always causes war or ignores how borders and agreements shape regional outcomes.",
        partly: "Describes either conflict risk or a cooperative agreement without evaluating the conditions that steer regions toward one path over the other.",
        yes: "Evaluates how transboundary environmental strain can fuel unilateral disputes or motivate treaties, shared monitoring, and joint management.",
      },
    },
  },

  // =========================================================================
  // HISTORY (15 skills — Part 1: 5 skills here)
  // =========================================================================

  "c3.6.d2.his.1": {
    materials: "nested-context timeline organizer (local event / regional trend / wider era) and Silk Road & printing-press dossier",
    stimulus:
      "Historical Context Brief — Mainz Printing Workshop (1455) & Timbuktu Manuscript Trade (1500s)\n• Event A (Mainz, 1455): Johannes Gutenberg's workshop prints roughly 180 copies of a Latin Bible using reusable metal movable type and an oil-based ink screw press.\n• Broader Context A: Paper mills spreading into Europe via Islamic Spain and Italy made sheets far cheaper than calfskin parchment, growing urban universities expanded literacy among merchants and clerks, and European metalworkers had mastered fine coin-punch alloys.\n• Event B (Timbuktu, early 1500s): Scholar Ahmad Baba's family library grows to over 1,600 handwritten manuscripts in astronomy, law, and medicine.\n• Broader Context B: Under the Songhai Empire, trans-Saharan gold-and-salt caravans linked West African river ports to North African scholarly centers, making books one of the highest-value commodities traded in Timbuktu.",
    teach:
      "A historical event never drops out of thin air—it happens inside a broader historical context of economic, technological, cultural, and political developments that make the event possible and shape its impact. Look at Event A in our brief: memorizing 'Gutenberg printed a Bible in 1455' is only a surface fact. Placing it inside its broader context shows WHY it sparked an information revolution right then: cheaper rag paper had arrived from Asia via the Islamic world, metalworking guilds knew how to cast durable alloys, and rising university and merchant towns hungered for affordable books. The exact same contextual thinking illuminates Timbuktu in Event B: Ahmad Baba's vast library thrived because Songhai political stability and trans-Saharan caravan trade poured wealth, paper, and visiting scholars across the Niger Bend. Historians always zoom out from the single event to the wider currents surrounding it.",
    guided: {
      prompt: "Using the Historical Context Brief, which wider developments help explain why Gutenberg's 1455 printing workshop spread rapidly across Europe?",
      choices: [
        "Cheaper rag paper, coin-alloy skills, and growing urban literacy supplied both materials and eager readers",
        "European universities shuttered libraries around 1450, leaving Mainz workshops as the sole Latin publishers",
        "Trans-Saharan gold caravans carried steam-driven screw presses directly from Timbuktu into German cities",
      ],
      correct: 0,
      hint: "Look directly at the 'Broader Context A' bullet to connect materials, craft skills, and readership to the 1455 workshop.",
    },
    practice: {
      prompt: "In 1324, Mali's ruler Mansa Musa traveled from West Africa to Cairo and Mecca carrying generous gold gifts that temporarily lowered gold's price in Egyptian markets. Which broader historical context best connects this famous journey to its era?",
      choices: [
        "Mali remained largely cut off from Mediterranean trade and lacked established caravan corridors across deserts",
        "Early steam rail networks had already linked West African river towns directly to Cairo trading houses",
        "Trans-Saharan trade routes, West African gold output, and shared Islamic learning tied Mali to Afro-Eurasia",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific historical event to the broader historical context that illuminates why it happened and why it mattered.",
      pairs: [
        ["Builders complete the Roman Pont du Gard aqueduct in southern Gaul (1st century CE)", "Imperial urban expansion, concrete engineering, and tax-funded public infrastructure"],
        ["Song Dynasty merchants begin using jiaozi paper currency notes in Sichuan (~1024 CE)", "Booming commercial markets, heavy copper coin shortages, and woodblock printing"],
        ["Athens builds a fleet of 200 trireme warships in 483 BCE", "Discovery of Laurion silver veins paired with looming Persian naval invasion"],
        ["Timbuktu scholars copy over 1,600 treatises in astronomy and law (1500s)", "Songhai Empire stability and flourishing trans-Saharan book and gold caravans"],
      ],
    },
    check: {
      prompt: "A student writes a report about the 1849 California Gold Rush by listing only the date James Marshall spotted flakes at Sutter's Mill, without mentioning steamships, the recent Mexican-American War, or global economic hardships in China and Europe. What is missing from the report?",
      choices: [
        "An expanded catalog listing the steel shovel and wooden gold-pan brands stocked by Sacramento merchants",
        "Broader political, maritime, and economic context explaining how one strike became a global migration",
        "Archival verification proving zero gold nuggets had ever been panned anywhere outside California previously",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Picture Frame' rule in history: the specific event is the portrait in the center, and historical context is the wide scene surrounding it. Whenever you encounter a date—like 1455 printing in Mainz, 1024 paper money in Song China, or 483 BCE ships in Athens—ask three frame questions: (1) What economic or trade shifts were already underway? (2) What technologies or ideas were circulating? (3) What political or social pressures pushed people to act? Answering those three questions turns isolated dates into connected history.",
    transfer: {
      setting: "Local historic courthouse walking tour",
      prompt: "A tour plaque reads: 'In 1889, Oakville built a grand brick train depot and three grain elevators.' To connect this local milestone to its broader historical context, which explanation should the tour guide add?",
      choices: [
        "Link the depot to national rail growth, mechanized prairie harvests, and booming eastern city food markets",
        "Report the exact brick count and mortar recipe of the depot chimney without mentioning regional railroads",
        "Show that Oakville pioneered grain storage apart from national rail routes or coastal wholesale markets",
      ],
      correct: 0,
    },
    show: {
      prompt: "In 1215, English barons pressed King John to seal Magna Carta at Runnymede, limiting arbitrary royal taxation and requiring lawful judgment for free men. Which statement places Magna Carta inside its broader historical context rather than treating it in isolation?",
      choices: [
        "Magna Carta emerged during a quiet decade when King John fought zero overseas wars and cut noble taxes",
        "Magna Carta immediately granted equal voting ballots to peasant households across medieval England and France",
        "Costly wars in France, heavy feudal taxes, and crown-baron friction converged to spur written royal limits",
      ],
      correct: 2,
      rubric: {
        what: "analyzing connections between specific historical events and their broader historical contexts",
        notYet: "Recites an isolated event date without connecting it to surrounding economic, political, or cultural developments.",
        partly: "Mentions one related background detail but does not explain how wider trends shaped the event or its significance.",
        yes: "Clearly situates a specific event inside broader political, economic, technological, or cultural developments of its era.",
      },
    },
  },

  "c3.6.d2.his.10": {
    materials: "archive-inventory checklist, surviving-vs-missing voices chart, and archaeological evidence comparison cards",
    stimulus:
      "Surviving Archive Inventory — Ancient Port of Ostia & Medieval Manor Roll\n• Collection 1 (Ancient Roman Port of Ostia, 2nd Century CE): We possess carved marble inscriptions honoring wealthy male shipping guild presidents, stamped amphora oil jars, and official imperial grain-dole laws. We possess almost ZERO diaries written by enslaved dockworkers, female bread-sellers, or seasonal sailors.\n• Collection 2 (14th-Century English Manor Court Roll): Written in Latin by the lord's steward, recording fines paid by tenants for grazing sheep on the lord's meadow or grinding grain at unauthorized mills. Missing: tenants' own spoken accounts of why they challenged the mill rules, plus perishable wooden tools and cloth garments that rotted in damp soil.",
    teach:
      "The historical record is never a complete mirror of the past—it is a patchwork of whatever happened to be written down, carved in stone, or physically preserved, leaving huge silent gaps. Historians detect those gaps by comparing different kinds of sources and asking two pointed questions: 'Whose voices could afford durable records?' and 'What materials decayed or were never recorded?' In our Ostia inventory, wealthy male guild leaders left marble monuments while enslaved loaders and market women left virtually no personal texts—yet archaeologists can partially detect their presence through cramped apartment ruins, worn cooking pots, and graffiti scratched onto warehouse walls. Likewise, a manor steward's Latin fine book reveals rules from the lord's side while hiding peasant conversations, pushing historians to cross-check wills, folk songs, and excavated house floors to spot what the official parchment leaves out.",
    guided: {
      prompt: "Examining Collection 1 (Ancient Port of Ostia) in the archive inventory, what major gap in the written historical record becomes clear, and what non-textual sources help historians detect it?",
      choices: [
        "Marble stones record wealthy guild leaders while omitting enslaved laborers and market women, glimpsed via ruins and pots",
        "Ostia's marble memorials preserved detailed personal work logs from dockworkers, leaving minimal gaps in port history",
        "Stamped olive-oil amphorae confirm that wealthy male guild officers handled nearly all daily labor along Ostia's wharves",
      ],
      correct: 0,
      hint: "Compare who could commission marble inscriptions in Collection 1 with the groups listed as having almost zero surviving diaries.",
    },
    practice: {
      prompt: "Why do historians studying the Classic Maya or ancient West African kingdoms combine surviving stone monuments and royal chronicles with household trash middens, pollen samples, and oral traditions?",
      choices: [
        "Carved royal stelae rarely preserve verified dynastic dates or rulers' names and must be discarded from research",
        "Elite monuments highlight rulers while leaving gaps in commoners' diets and lives that archaeology and oral lore help reveal",
        "Household pottery fragments and spoken traditions leave fewer historical gaps than cross-checking multiple source types",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each surviving historical source to the specific gap in the record a careful historian would detect.",
      pairs: [
        ["A manor steward's Latin ledger recording peasant fines", "Omits tenants' spoken grievances and everyday household routines"],
        ["Carved stone statues of ancient kings and generals", "Leaves out working artisans, women, and enslaved laborers"],
        ["Excavated bronze spearheads and ceramic bowls from a damp riverside village", "Perishable woven cloth, wooden looms, and baskets have rotted away"],
        ["Published 1850 city business directory listing property-owning merchants", "Excludes renters, domestic workers, and transient laborers who owned no shop"],
      ],
    },
    check: {
      prompt: "A museum exhibit displays ten ornate gold rings from a 7th-century royal burial mound and concludes: 'Everyone in this early medieval kingdom wore gold jewelry and ate off silver plates.' What gap-detection error did the exhibit writer commit?",
      choices: [
        "Assuming gold rings must belong to foreign caravan merchants rather than local artisans inside the kingdom",
        "Relying on ten excavated rings without checking whether damp burial soil dissolved bronze coins in the mound",
        "Treating rare elite burial treasures as typical of everyone while overlooking plain wood and iron goods that decayed",
      ],
      correct: 2,
    },
    reteach:
      "Run a 'Silence Scan' on any collection of historical sources by asking three quick checks: (1) Literacy & Power—who had the schooling, leisure, or money to write or carve this? (2) Survival Bias—what durable stone, metal, or official vault records lasted while wood, textiles, and spoken stories vanished? (3) Cross-Source Clues—what do pottery shards, censuses, maps, or oral histories hint existed even when official chronicles stay silent? Naming what is missing makes your historical conclusions honest and accurate.",
    transfer: {
      setting: "School centennial archive project",
      prompt: "Students researching their school's 1950s history find only formal yearbook portraits of sports captains and minutes from the adult PTA board. Which gap should they flag in their research log?",
      choices: [
        "Yearbooks and board minutes omit daily voices of non-athletes, school staff, and families unable to attend meetings",
        "Formal yearbook portraits show sports captains made up the clear majority of enrolled middle-school students then",
        "Combining printed school portraits with adult PTA minutes already captures hallway life across all student groups",
      ],
      correct: 0,
    },
    show: {
      prompt: "A historian studying 18th-century Atlantic port life holds ship-owners' cargo manifests and customs tax ledgers, but finds almost no letters written by deckhands or harbor laundresses. Using different kinds of sources, how should the historian diagnose and address this gap?",
      choices: [
        "Assume steady cargo manifests show harbor deckhands and laundresses felt satisfied with port wages and hours",
        "Note the elite commercial gap and cross-check court depositions, hospital logs, probate lists, and tavern artifacts",
        "Discard ship manifests and customs tax ledgers completely because any missing group invalidates trade data",
      ],
      correct: 1,
      rubric: {
        what: "detecting gaps and missing perspectives in the historical record by comparing different types of sources",
        notYet: "Assumes surviving official records tell the entire story or dismisses all sources without identifying whose perspectives are absent.",
        partly: "Spots that a group is missing from a record but cannot explain why the gap occurred or what other source types might reveal clues.",
        yes: "Pinpoints specific voices or material evidence missing from surviving records and names alternative source types that expose or narrow those gaps.",
      },
    },
  },

  "c3.6.d2.his.11": {
    materials: "unlabeled mystery-source packet, corroborating reference sheets (currency, events, script), and inference log",
    stimulus:
      "Unlabeled Mystery Source (Fragment X) & Corroborating Reference Clues\n• Mystery Fragment X (torn paper handbill, no printed date or author): 'Fellow shopkeepers! Since the new canal locks opened to Lake Erie last autumn, flour barrels roll past our wharf at a tenth the old wagon charge. Join Thursday evening at Eagle Tavern to petition Albany lawmakers for a wider town basin before spring barges jam our bridge!'\n• Corroborating Clues:\n  - Clue 1 (State Engineering Archive): The full Erie Canal officially opened between Lake Erie and the Hudson River in October 1825.\n  - Clue 2 (County Gazetteer): Albany became New York's permanent state capital in 1797; Eagle Tavern operated on the Rochester canal wharf from 1824 to 1839.",
    teach:
      "Historians often uncover unlabeled artifacts—a torn pamphlet, an unsigned diary page, a faded photograph, or an uninscribed pottery seal—whose maker, date, origin, and audience are missing. Rather than guessing blindly, historians act like forensic detectives: they pull internal clues out of the mystery item itself (places named, currency, technology, dialect, events mentioned as recent) and cross-check them against dated external sources to narrow down a plausible provenance. Watch how that works on Mystery Fragment X: the line 'opened to Lake Erie last autumn' combined with Clue 1 (full opening in October 1825) points squarely to winter or early spring 1826; 'petition Albany lawmakers' plus Clue 2 (Eagle Tavern on the Rochester wharf) pinpoints Rochester, New York as the origin; and the greeting 'Fellow shopkeepers!' identifies local canal merchants as both likely makers and intended audience.",
    guided: {
      prompt: "By combining internal clues in Mystery Fragment X with Corroborating Clues 1 and 2, what is the most plausible date, origin, and audience for this unlabeled handbill?",
      choices: [
        "Printed around 1790 in London by British railway engineers addressing Atlantic steamship captains before winter",
        "Printed around 1895 in Chicago by grain laborers protesting the scheduled closure of the Erie Canal locks",
        "Printed in early 1826 in Rochester, New York by local merchants addressing shopkeepers before spring barges",
      ],
      correct: 2,
      hint: "Match 'last autumn' against the October 1825 canal opening, Eagle Tavern against the gazetteer, and 'Fellow shopkeepers!' against the audience.",
    },
    practice: {
      prompt: "An undated bronze coin dug near an ancient Indian Ocean port bears a Greek-style portrait wearing a distinctive four-pronged royal crown and carries an inscription praising 'King Ezana, ruler of the Aksumites' alongside a small Christian cross. External chronicles show King Ezana of Aksum adopted Christianity around 330 CE. What can historians plausibly infer about this coin?",
      choices: [
        "Minted by the Kingdom of Aksum in East Africa after ~330 CE for regional and Indian Ocean merchants",
        "Struck in Classical Athens around 500 BCE to finance Mediterranean silver trade before Aksum arose",
        "Cast by medieval European cathedral artisans who borrowed Greek lettering for continental fair tokens",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each clue pulled from an unlabeled historical source to the provenance detail it helps a historian infer.",
      pairs: [
        ["The phrase 'Since the canal opened to Lake Erie last autumn' cross-checked with October 1825 records", "Plausible date"],
        ["References to 'Eagle Tavern' and petitioning 'Albany lawmakers'", "Plausible geographic origin"],
        ["Opening salutation 'Fellow shopkeepers!' and a call to expand the wharf basin", "Plausible maker and audience"],
        ["A postage stamp showing a monarch who reigned only from 1910 to 1936", "Plausible date"],
      ],
    },
    check: {
      prompt: "An unmarked black-and-white photograph in a town attic shows paved streets lined with Model T automobiles, a silent-movie theater marquee advertising Charlie Chaplin's 'The Kid' (released 1921), and a banner reading 'Welcome Home 1922 County Fair.' What is the strongest supported inference?",
      choices: [
        "Taken during the 1860s Civil War decade by an itinerant portraitist traveling across unpaved country roads",
        "Taken around 1921–1922 during a county fair, likely by a local resident or press photographer on Main Street",
        "Taken around 1955 to promote a vintage automobile parade recreating classic silent films on Main Street",
      ],
      correct: 1,
    },
    reteach:
      "When a source arrives without a label, build a four-slot Provenance Grid—Maker, Date, Origin, Audience—and fill each slot ONLY with an inference backed by a cross-check. First, highlight internal markers inside the source: named events, technology, money, idioms, or local landmarks. Second, pair each marker with a reliable external reference (a dated chronicle, gazetteer, mint record, or release date) to bracket the earliest possible date (terminus post quem) and likely place. Always call your conclusion a 'plausible inference' supported by evidence, not an unsupported guess.",
    transfer: {
      setting: "Local archive mystery-letter workshop",
      prompt: "A torn postcard found in a library book has no date or signature, only the note: 'Dear Clara, We waited in line two hours to cross the brand-new Golden Gate Bridge on opening pedestrian day—windy but thrilling!' External archives record that Pedestrian Day on the Golden Gate Bridge occurred on May 27, 1937. What provenance can you infer?",
      choices: [
        "Sent in 1906 by a steel bridge contractor in New York updating municipal highway commissioners on tolls",
        "Composed in the 1970s by a California historian summarizing Pacific bridge design for college readers",
        "Sent around late May 1937 in the San Francisco Bay Area by a visitor or resident writing personally to Clara",
      ],
      correct: 2,
    },
    show: {
      prompt: "An unlabeled ceramic ostracon (pottery shard) uncovered in a Nile village carries short inked tally marks for '14 measures of emmer wheat owed to the granary of Pharaoh Ramesses II, Year 5' written in informal hieratic script. External lists date Ramesses II's reign to roughly 1279–1213 BCE and note hieratic was used by administrative scribes for daily records. What is the strongest supported inference about its provenance?",
      choices: [
        "Inked around 1274 BCE in ancient Egypt by a local scribe for granary tax bookkeeping rather than public display",
        "Carved around 400 CE in Rome by Greek-speaking scholars drafting epic festival verse for amphitheater audiences",
        "Painted around 2500 BCE by Old Kingdom pyramid builders leaving personal souvenir messages for temple priests",
      ],
      correct: 0,
      rubric: {
        what: "using internal clues and corroborating sources to infer a plausible maker, date, origin, and audience for an unlabeled source",
        notYet: "Guesses dates or authors without citing textual/material clues or ignores corroborating external references.",
        partly: "Infers one provenance element (such as approximate date or location) accurately using clues, while omitting maker or audience.",
        yes: "Cross-checks internal markers against external sources to build a well-reasoned inference covering maker, date, origin, and audience.",
      },
    },
  },

  "c3.6.d2.his.12": {
    materials: "multi-source contradiction chart, follow-up inquiry prompt strips, and archive-search target cards",
    stimulus:
      "Conflicting Sources — The 1894 Millbrook Shoe Factory Walkout\n• Source A (Factory Owner's Press Statement, May 14, 1894): 'Our cutting-room wages remained generous and steady all spring; the walkout was stirred up solely by three outside organizers who do not even live in Millbrook.'\n• Source B (Stitchers' Committee Petition, May 15, 1894): 'Since February, piece rates were cut by 18% while rent in company-owned cottages rose $1.50 per month; 140 longtime Millbrook workers signed this petition.'\n• Source C (Town Physician's Annual Report, Dec. 1894): Notes an unusual spike in untreated spring respiratory complaints among shoe-room workers, without mentioning the walkout directly.",
    teach:
      "Real historical inquiry rarely ends after reading two or three documents—in fact, the sharpest contradictions between sources are arrows pointing directly toward your NEXT question and your NEXT source. Look at our 1894 Millbrook Shoe Factory dossier: Source A claims wages stayed steady and outsiders caused the walkout, while Source B insists piece rates dropped 18%, company rents rose, and 140 local workers signed on—and Source C hints at dusty shop air. Instead of flipping a coin between Source A and Source B, a historian uses those exact collisions to formulate targeted follow-up inquiries: 'Did pay rates actually fall between January and May?' → check the factory's raw weekly payroll ledger! 'Were the 140 signers real Millbrook residents?' → cross-check petition signatures against the 1894 town directory or census! Letting sources generate your next search turns disagreement into discovery.",
    guided: {
      prompt: "Looking at the clash between Source A and Source B in the 1894 Millbrook dossier, which follow-up question and additional source would best test the conflicting claims about wages and company-cottage rents?",
      choices: [
        "Ask which leather boot styles sold best in 1870 and inspect an antique wholesale shoe-polish catalog",
        "Ask whether wages fell and rents rose in early 1894, and check weekly payroll books and rent receipts",
        "Ask which county newspaper printed larger headlines and re-read Source A's press statement more closely",
      ],
      correct: 1,
      hint: "Target the concrete factual disagreement—whether piece rates dropped 18% and cottage rents increased—and pick the primary financial records that track those numbers.",
    },
    practice: {
      prompt: "Source B claims 140 longtime Millbrook residents signed the walkout petition, while Source A blames three outsiders who did not live in town. Which additional source directly investigates that discrepancy?",
      choices: [
        "A contemporary tourist brochure highlighting historic walking trails and downtown Millbrook cafés",
        "A 1920 statewide rainfall almanac recording seasonal spring weather across surrounding farm counties",
        "The signed petition list cross-checked against the 1890 census or 1894 Millbrook street directory",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each unresolved question raised by comparing sources to the specific additional source a historian should seek next.",
      pairs: [
        ["Did cutting-room piece rates drop 18% between February and May 1894?", "Factory weekly payroll ledger and workers' pay envelopes"],
        ["Did dusty ventilation contribute to the respiratory spike noted by the town physician?", "State factory-inspector safety reports and worker clinic records"],
        ["Were the 140 petition signers actual Millbrook townspeople?", "1894 Millbrook street directory and state census rolls"],
        ["How did neighboring merchants react to the factory walkout?", "Local shopkeeper credit books and independent town newspaper editorials"],
      ],
    },
    check: {
      prompt: "While researching ancient Pompeii's bakery trade, you read Pliny's letter describing the eruption of Mount Vesuvius and a guidebook claiming bakers were the wealthiest residents in town. Which inquiry move best applies C3 source-driven questioning?",
      choices: [
        "Ask how bakers' wealth compared with rivals, and check bakery floor plans, graffiti, and financial tablets",
        "Accept the modern guidebook's claim directly because Pliny's volcano letter never explicitly disputes it",
        "Abandon researching Pompeian bakeries because Pliny's surviving letters omit wholesale flour and bread prices",
      ],
      correct: 0,
    },
    reteach:
      "Whenever two sources clash or leave a puzzle dangling, run the 'Disagreement → Question → Target Source' loop. Step 1: Circle the exact factual claim where Source A and Source B diverge (wages? resident count? safety?). Step 2: Turn that clash into a testable question. Step 3: Name a specific type of primary or authoritative source that recorded that fact for a different reason—like payroll books, rent receipts, census rolls, or inspector reports. Good historians never treat a contradiction as a dead end; they treat it as a compass.",
    transfer: {
      setting: "City transit-history research project",
      prompt: "Two 1955 clippings disagree on why your city retired its electric streetcars: a bus manufacturer's ad claims riders preferred quieter buses, while a neighborhood letter claims tracks were profitable until city officials refused repair permits. What should your research team look for next?",
      choices: [
        "Gather five additional glossy brochures printed by the same bus manufacturer during the late 1950s",
        "Check 1950–1956 city transit minutes, streetcar ridership and profit audits, and track repair permits",
        "Poll sixth-grade classmates today on whether they prefer commuting on modern electric buses or bikes",
      ],
      correct: 1,
    },
    show: {
      prompt: "In studying the 19th-century construction of a regional canal, you have (1) the canal company's celebratory opening-day brochure praising swift completion and safety, and (2) an Irish immigrant laborer's letter describing malaria outbreaks and unpaid injury days along the marshy western section. Which follow-up inquiry plan best uses these two sources to guide next research steps?",
      choices: [
        "Set aside the laborer's private letter because printed company brochures contain official safety summaries",
        "Leave both conflicting 19th-century texts aside and report instead on modern canal recreational boating",
        "Ask how widespread marsh illness was, and check county hospital logs, contractor medical books, and burials",
      ],
      correct: 2,
      rubric: {
        what: "using questions raised by comparing multiple sources to identify targeted follow-up inquiries and additional sources",
        notYet: "Picks one source at random to believe or asks off-topic questions unrelated to the discrepancy between sources.",
        partly: "Formulates a relevant follow-up question from a contradiction but suggests vague or poorly matched additional sources.",
        yes: "Uses specific contradictions or unanswered clues across sources to pose testable follow-up questions and target concrete corroborating records.",
      },
    },
  },

  "c3.6.d2.his.13": {
    materials: "source-evaluation rubric (maker, date, origin, audience, purpose), relevancy-vs-utility grid, and Roman/Silk Road document cards",
    stimulus:
      "Research Question: 'How did everyday Roman soldiers experience daily rations, weather, and homesickness on Britain's northern frontier around 100 CE?'\n• Source 1 (Vindolanda Wooden Writing Tablet #343, ~100 CE): A private inked letter from a supply contractor and soldiers stationed near Hadrian's frontier mentioning muddy winter roads, requests for warm socks and underpants, and delayed grain wagons.\n• Source 2 (Roman Emperor Trajan's Marble Triumph Column in Rome, 113 CE): Public stone carvings celebrating grand imperial victories in Dacia (modern Romania) to glorify the emperor before Roman citizens.\n• Source 3 (A 2024 Fantasy Video-Game Lore Wiki): Describes imaginary magic shields used by fictional legions battling dragons in northern Britain.",
    teach:
      "Before putting any source into a historical essay, historians test two separate traits: RELEVANCY (does it speak directly to my specific question?) and UTILITY (given its maker, date, origin, audience, and purpose, how trustworthy and useful is it for answering that question?). Look at our research question about everyday Roman soldiers on Britain's frontier around 100 CE. Source 1—a genuine Vindolanda wooden letter written right at the British frontier around 100 CE for private personal communication—scores high on BOTH relevancy and utility: soldiers asking relatives for warm socks had no reason to stage imperial propaganda. Source 2—Trajan's Column—is an authentic ancient primary source, yet it has LOW relevancy to British frontier life (it shows a different province, Dacia) and narrow utility because its purpose was public imperial praise, not candid soldier complaints. Source 3 fails both tests for historical evidence because it is modern fiction. Notice the key middle-school insight: a source can be genuinely old and still be low-utility for your specific question!",
    guided: {
      prompt: "Using the three sources in the stimulus for the research question on Roman soldiers' daily life in northern Britain around 100 CE, why does Source 1 outrank Source 2 in both relevancy and utility?",
      choices: [
        "Source 1 was engraved on grand civic marble inside downtown Rome, whereas Source 2 was translated recently",
        "Source 1 is private ~100 CE British-frontier mail on socks and mud; Source 2 is public Dacian war propaganda",
        "Source 2 is an unverified fantasy gaming site, whereas Source 1 is a modern overview of Roman campaigns",
      ],
      correct: 1,
      hint: "Compare each source's origin (Britain vs. Dacia/Rome), audience (private friend vs. Roman public), and purpose (practical request vs. glorifying victory).",
    },
    practice: {
      prompt: "Suppose your research question CHANGES to: 'How did Emperor Trajan want Roman citizens in the capital to view his military leadership in 113 CE?' How does that new question shift the relevancy and utility of Source 2 (Trajan's Marble Column)?",
      choices: [
        "Source 2 gains high relevancy and utility because its public celebratory purpose shows imperial messaging",
        "Source 2 stays low in utility because celebratory imperial monuments cannot answer any historical question",
        "Source 3 becomes the strongest evidence because modern digital lore summarizes Roman military culture broadly",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Evaluate each source against the research question 'What working conditions did teenage textile-mill workers face in Lowell, Massachusetts in 1845?' and match it to its best relevancy-and-utility rating.",
      pairs: [
        ["1845 letter from a 16-year-old Lowell loom operator to her sister describing 13-hour shifts and lint-filled air", "High relevancy and high utility (eyewitness private account from target place and year)"],
        ["1845 promotional pamphlet printed by mill owners to recruit farm daughters from Vermont", "Relevant to recruitment image, limited utility alone for candid shop-floor hazards"],
        ["1845 ledger from a whaling ship sailing out of New Bedford", "Low relevancy (authentic 1845 record, but different industry and place)"],
        ["A modern historical-fiction novel set in 1920s Chicago meatpacking plants", "Low relevancy and low utility for 1845 Lowell mill evidence"],
      ],
    },
    check: {
      prompt: "A student researching everyday Mayan farming tools finds a 1560s Spanish colonial official's report written decades after conquest to justify collecting higher royal tribute taxes. How should the student evaluate its utility?",
      choices: [
        "Treat its tribute rows as neutral eyewitness evidence of pre-conquest tools simply because it dates to the 1560s",
        "Dismiss the colonial document entirely as forged because Spanish officials wrote in alphabetic script, not glyphs",
        "Note its post-conquest date and tax motive: useful for colonial rule, needing archaeology for pre-conquest farming",
      ],
      correct: 2,
    },
    reteach:
      "Judge every source with a five-point checklist—MDOAP: Maker, Date, Origin, Audience, Purpose—and then measure it against YOUR EXACT QUESTION. A source isn't magically 'good' or 'bad' in a vacuum. A royal victory monument is poor evidence for humble soldiers' socks, yet gold-standard evidence for how emperors advertised victory. A mill owner's recruitment brochure won't give the whole truth about factory injuries, yet it is sharp evidence for how companies pitched factory life to parents. Always pair MDOAP with the question on your desk.",
    transfer: {
      setting: "Local history debate prep",
      prompt: "Your research question asks: 'How accurately did local weather observers predict the Great Blizzard of 1888?' You find (A) daily 1888 U.S. Signal Service telegraph forecast logs and (B) a colorful 1938 anniversary memoir written fifty years later by someone who was six years old during the storm. Which evaluation best compares their utility?",
      choices: [
        "The 1938 memoir has stronger forecast utility because retrospective essays recall barometric data more clearly",
        "The 1888 logs excel for real-time forecast accuracy, while the 1938 memoir fits how residents later remembered it",
        "Both sources lack utility for 1888 weather study because neither carries digital radar maps or hourly sensors",
      ],
      correct: 1,
    },
    show: {
      prompt: "To answer 'Why did residents of a 19th-century mining town oppose a proposed county railroad tax in 1878?', which source scores highest on both relevancy and utility based on maker, date, origin, audience, and purpose?",
      choices: [
        "1878 town-meeting minutes and signed local taxpayer petitions stating concrete objections to the rail tax",
        "An 1878 address by an eastern railroad president praising interstate freight dividends to bondholders",
        "A 1995 souvenir museum postcard illustrating a painted vintage steam locomotive crossing a stone trestle",
      ],
      correct: 0,
      rubric: {
        what: "evaluating a source's relevancy and utility using maker, date, origin, audience, and purpose",
        notYet: "Judges sources only by age or length without checking whether origin, audience, and purpose match the research question.",
        partly: "Identifies whether a source matches the topic but omits how purpose, date, or audience limits or strengthens its usefulness.",
        yes: "Evaluates both relevancy to the exact question and utility based on maker, date, origin, audience, and purpose.",
      },
    },
  },

  "c3.6.d2.his.15": {
    materials: "cause-weighting balance scale graphic, structural-vs-trigger sorting cards, and Western Roman Empire evidence sheet",
    stimulus:
      "Causal Evidence File — Decline of the Western Roman Empire (3rd–5th Centuries CE)\n• Long-Term Fiscal & Political Strain: Repeated civil wars among rival generals drained treasury gold, debased silver coinage, and fractured tax collection across western provinces.\n• Military & Frontier Overstretch: Defending thousands of miles of Rhine and Danube borders forced Rome to hire autonomous federate troops whose loyalty lay more with their own commanders than with distant emperors.\n• Immediate Trigger (476 CE): Germanic commander Odoacer deposed the young Western Emperor Romulus Augustulus in Ravenna, sending the imperial regalia to Constantinople—after decades in which western emperors had already lost control of Gaul, Spain, and North Africa.",
    teach:
      "Listing three causes of a historical turning point is only the first step; historians go deeper by evaluating RELATIVE INFLUENCE—arguing with evidence which causes laid the decisive foundation and which served as secondary contributors or final triggers. Look at the Western Roman Empire file: Odoacer's removal of Romulus Augustulus in 476 CE was the immediate trigger, yet it occurred only after western tax revenue, coinage, and frontier authority had already eroded over two centuries of civil wars and military overstretch. Had western tax bases and unified armies stayed intact, a single commander's coup would not have dissolved an entire empire. Weighing causes means comparing duration, geographic reach, and counterfactual impact ('Without this factor, would the shift still have unfolded?') rather than treating every cause as equal.",
    guided: {
      prompt: "Using the Western Roman Empire evidence file, why do most historians assign greater underlying weight to long-term fiscal strain and frontier overstretch than to the single 476 CE coup by Odoacer?",
      choices: [
        "Odoacer's coup never actually occurred in Ravenna and was added later by eastern chroniclers to explain western taxes",
        "Fiscal crises lasted only a single season, whereas Odoacer personally commanded Western Europe for two hundred years",
        "Centuries of civil war, tax loss, and frontier strain had already hollowed western rule before Odoacer acted in 476 CE",
      ],
      correct: 2,
      hint: "Contrast what had already eroded across Gaul, Spain, and North Africa with the timing of Odoacer's final action in Ravenna.",
    },
    practice: {
      prompt: "Historians studying the 1532–1533 collapse of the Inca Empire weigh three causes: (1) a devastating smallpox epidemic introduced ahead of European arrival that killed Emperor Huayna Capac, (2) a bitter succession civil war between brothers Atahualpa and Huascar, and (3) Spanish steel weapons and horses. Which reasoning best evaluates their relative influence?",
      choices: [
        "Spanish steel weapons alone explain the fall because Andean armies had never organized mountain campaigns previously",
        "Smallpox and the ensuing civil war fractured Inca armies and rulers, magnifying the small Spanish expedition's edge",
        "The three factors acted independently because epidemic outbreaks rarely alter royal succession or army loyalty",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each factor in a major historical turning point as a deep structural cause, an amplifying multiplier, or an immediate trigger.",
      pairs: [
        ["Centuries of debased currency and shrinking provincial tax revenue in the Western Roman Empire", "Deep structural cause"],
        ["Odoacer deposing Emperor Romulus Augustulus in Ravenna in 476 CE", "Immediate trigger"],
        ["Severe drought hitting several Late Bronze Age kingdoms already strained by disrupted tin and copper trade", "Amplifying multiplier"],
        ["A single assassination sparking alliance mobilizations built over decades of European rivalry", "Immediate trigger"],
      ],
    },
    check: {
      prompt: "A student claims that the sole cause of the 1930s Dust Bowl was 'two unusually dry summers in 1934,' ignoring twenty years of deep tractor plowing that stripped away deep-rooted native prairie sod. What is the main weakness in that causal ranking?",
      choices: [
        "It overweights a dry-weather trigger while ignoring the deep plowing that left prairie topsoil exposed",
        "It places excessive weight on deep tractor plowing while overlooking that severe drought struck in 1934",
        "It demonstrates that natural multi-year droughts play almost no role in agricultural crises on grasslands",
      ],
      correct: 0,
    },
    reteach:
      "Rank historical causes using the 'Foundation, Fuel, Spark' model. The Foundation is the slow, deep condition—like drained treasuries, fragile alliances, or stripped prairie grass—that makes a system vulnerable. Fuel consists of amplifying pressures—like plague, drought, or trade disruption—that widen cracks across regions. The Spark is the visible final event—a coup, a spark-lit battle, or a bank closing—that tips an already unstable structure over. Explaining WHY the Foundation and Fuel outweighed the Spark alone shows real historical judgment.",
    transfer: {
      setting: "Town historic-mill closure panel",
      prompt: "A 100-year-old wool mill closed after (A) twenty years of synthetic-fabric competition cutting regional wool demand by 60%, (B) aging water-wheel machinery that doubled repair bills, and (C) a spring flood that soaked the basement boiler. Which evaluation ranks these causes most persuasively?",
      choices: [
        "The spring flood alone closed the wool mill because profitable factories rarely invest in drying basement boilers",
        "Aging water wheels had little impact because textile buyers still purchased double the historic volume of wool",
        "Long-term demand decline and rising upkeep were the core causes, while the flood served as the final trigger",
      ],
      correct: 2,
    },
    show: {
      prompt: "When analyzing the rapid spread of the Black Death across Afro-Eurasia in the 1340s, historians examine (1) dense long-distance Mongol and Mediterranean trade corridors, (2) crowded medieval port cities with rats and fleas, and (3) a single ship docking in Messina, Sicily in October 1347. Which argument best evaluates their relative influence?",
      choices: [
        "The Messina ship carried greater causal weight than Eurasian trade lanes because plague could enter only one harbor",
        "Dense trade corridors and crowded ports drove continental spread, while the Messina ship was one early entry point",
        "Overland Mongol trade routes slowed bacterial movement while crowded harbor docks kept fleas off merchant vessels",
      ],
      correct: 1,
      rubric: {
        what: "evaluating and ranking the relative influence of structural causes, multipliers, and immediate triggers",
        notYet: "Treats a single immediate spark as the sole cause or lists factors without comparing which carried greater weight.",
        partly: "Distinguishes long-term causes from an immediate trigger but offers little evidence explaining why one outweighed another.",
        yes: "Weighs structural causes, multipliers, and triggers using concrete historical evidence to justify relative influence.",
      },
    },
  },

  "c3.6.d2.his.16": {
    materials: "claim-evidence-reasoning outline cards, source-sorting tray (supporting / complicating / irrelevant), and Nile Valley dossier",
    stimulus:
      "Evidence Pool — Prompt: 'How did the predictable annual flooding of the Nile River support the rise of centralized government in Old Kingdom Egypt?'\n• Item 1 (Nilometer Stone Gauge, Elephantine Island): Royal priests measured Nile flood height each summer to predict autumn grain harvests and calculate annual tax quotas.\n• Item 2 (Wadi al-Jarf Papyrus Logbook, ~2560 BCE): Lists organized labor teams shipping limestone blocks by river barge during the inundation season when farm fields lay underwater.\n• Item 3 (Royal Decree Fragment): Describes state granaries storing surplus emmer wheat from high-yield flood years to feed provinces during low-Nile droughts.\n• Item 4 (Museum Gift Shop Catalog, 2023): Advertises miniature plastic sphinx keychains for $6.50.\n• Item 5 (Archaeological Note on Low-Nile Years): Shows that occasional severe droughts still caused local hunger and tested royal authority when state granaries ran thin.",
    teach:
      "Gathering ten historical facts does not yet make a historical argument. Organizing applicable evidence into a coherent argument requires four disciplined steps: (1) state a clear, defensible claim that answers the question; (2) filter OUT irrelevant material—like Item 4's modern keychain catalog; (3) group applicable supporting items logically so each piece proves a distinct strand of the claim (Item 1 for flood-based taxation, Item 2 for seasonal barge labor, Item 3 for state grain storage); and (4) integrate complicating evidence (Item 5's drought limits) instead of hiding it, explaining how low-Nile famines actually underscore why centralized granaries mattered so much. Clear grouping and explicit reasoning turn loose note cards into persuasive history.",
    guided: {
      prompt: "Using the Old Kingdom Egypt Evidence Pool, which organization plan builds the most coherent historical argument?",
      choices: [
        "Claim Nile floods backed taxes, seasonal labor, and storage; group Items 1–3; cut Item 4; use Item 5 to qualify drought limits",
        "Keep every item—especially Item 4's modern gift-shop keychain price—in random numerical order without stating a central claim",
        "Build the essay exclusively on Item 5 to argue the Nile stayed dry while dropping Items 1–3 because ancient papyri are brief",
      ],
      correct: 0,
      hint: "Look for the plan that filters out irrelevant Item 4, groups the three primary administrative records logically, and thoughtfully accounts for Item 5.",
    },
    practice: {
      prompt: "A sixth-grade historian is arguing that the Abbasid Caliphate's House of Wisdom in Baghdad flourished through cross-cultural scholarly exchange. Which piece of evidence should be REMOVED as inapplicable before drafting the body paragraphs?",
      choices: [
        "Records of scholars translating Greek astronomy, Indian numeral treatises, and Persian medical texts into Arabic",
        "Catalog notes showing state stipends paid to Muslim, Christian, and Jewish translators working side by side",
        "A modern airline timetable listing weekly nonstop flights between London and Baghdad",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each item from an argument dossier on ancient Athenian maritime power into its proper architectural role in a coherent essay.",
      pairs: [
        ["'Silver revenue from Laurion mines and Piraeus port tolls funded the fleet that anchored Athenian influence'", "Central historical claim"],
        ["'Excavated ship-sheds at Zea Harbor and tribute quota lists carved on marble stelae'", "Corroborating primary evidence"],
        ["'Plague inside overcrowded city walls during the Peloponnesian War showed naval power could not protect against every crisis'", "Complicating evidence that refines the claim"],
        ["'Modern ferry ticket discounts for summer island tourists in Athens'", "Irrelevant detail to exclude"],
      ],
    },
    check: {
      prompt: "Why does grouping evidence by analytical themes—such as 'taxation,' 'seasonal labor,' and 'famine storage'—work better than listing five unrelated facts in chronological order when writing a historical argument?",
      choices: [
        "Thematic grouping allows historians to adjust unclear dates whenever two primary archives report different years",
        "Thematic grouping shows how each evidence cluster proves one pillar of the claim instead of reading like a list",
        "Chronological sequencing is discouraged in middle-school history writing because timelines hide primary sources",
      ],
      correct: 1,
    },
    reteach:
      "Build every historical argument like a sturdy bridge with four parts: Deck (your clear Claim), Pillars (2–3 themed clusters of applicable evidence, never a grab-bag dump), Mortar (reasoning sentences explaining HOW each piece proves the claim), and Guardrails (acknowledging one piece of complicating evidence while trimming off-topic trivia). Before writing a single paragraph, sort your note cards into 'Keep & Group,' 'Qualify,' and 'Cut' piles—your argument will immediately snap into focus.",
    transfer: {
      setting: "History Day exhibit board layout",
      prompt: "Your team is building an exhibit panel arguing that the Songhai Empire's wealth rested on controlling BOTH trans-Saharan trade routes AND Niger River food agriculture. You have six note cards: two on Timbuktu gold-salt customs taxes, two on Songhai river-valley rice estates, one acknowledging Moroccan military pressure in 1591, and one on 20th-century soccer tournaments. How should you organize the board?",
      choices: [
        "Put the claim on top, pair columns for Trade Taxes and River Farms, add a 1591 Challenges box, and drop soccer",
        "Arrange all six cards in one vertical stack starting with the soccer tournament card to hook passing visitors",
        "Feature only the 1591 Moroccan military pressure card and leave out both gold-salt taxes and Niger rice estates",
      ],
      correct: 0,
    },
    show: {
      prompt: "To argue that Inca road engineering unified a rugged Andean empire politically and economically, you hold four items: (A) Spanish chronicler Cieza de León's account of chasqui relay runners delivering orders across mountain highways, (B) archaeological maps of 40,000 km of stone highways and qollqa storehouses stocked with freeze-dried grain, (C) evidence that steep coastal deserts remained harder to patrol and local rebellions sometimes flared, and (D) a modern hiking-boot review from Peru. Which essay plan marshals this evidence most coherently?",
      choices: [
        "Lead with the modern hiking-boot review to prove mountain roads felt smooth, then cut storehouse maps for room",
        "Display Items A, B, C, and D without a central thesis so readers assemble their own conclusion on Inca highways",
        "State a clear road-unity claim, pair A (relays) and B (storehouses) with reasoning, note C's limit, and cut D",
      ],
      correct: 2,
      rubric: {
        what: "organizing applicable multi-source evidence into a coherent, reasoned historical argument",
        notYet: "Strings unrelated facts together, retains off-topic trivia, or makes claims without linking them to evidence.",
        partly: "Selects relevant evidence for a claim but leaves pieces ungrouped or omits reasoning and complicating context.",
        yes: "Filters out irrelevant details, groups corroborating evidence around a clear claim with explicit reasoning, and integrates complicating evidence honestly.",
      },
    },
  },

  "c3.6.d2.his.17": {
    materials: "two-media argument comparison matrix (print vs. audio/video transcript) and thesis-extraction highlighters",
    stimulus:
      "Two Secondary Works on the Silk Road (1st–10th Centuries CE)\n• Work A (Print History Book Excerpt, Dr. Mei-Ling Zhou, 'Empires of Silk'): 'Imperial diplomacy built the Silk Road. When Han Dynasty envoys forged alliances in Central Asia and Tang garrisons patrolled desert forts, state-backed peace lowered banditry enough for luxury silk bolts to cross Eurasia.'\n• Work B (Documentary Podcast Transcript, Episode 'Caravans of the Steppe', Narrator Prof. Ravi Patel): 'Forget emperors sitting in distant palaces—the real engine of the Silk Road was everyday Sogdian merchant families, oasis innkeepers, and nomadic horse-breeders who spoke five languages, extended private credit, and kept trade humming even when dynasties fell.'",
    teach:
      "History is not a single fixed script memorized from one textbook—historians interpret the past differently, and today we encounter those interpretations across books, documentaries, museum audio tours, and podcasts. Comparing two secondary works across media means stripping away presentation style (dramatic podcast narration vs. formal book prose) to compare three core elements: (1) each author's CENTRAL ARGUMENT (thesis), (2) the EVIDENCE AND ACTORS each work spotlights, and (3) where the two claims AGREE versus COLLIDE. In our Silk Road pair, Dr. Zhou's book argues that top-down imperial security and diplomacy enabled Eurasian trade, while Prof. Patel's podcast argues that bottom-up Sogdian merchant networks and nomadic intermediaries sustained exchange even through imperial collapse. Notice they agree the Silk Road connected distant societies—they disagree sharply on WHO was the decisive driver.",
    guided: {
      prompt: "Comparing Dr. Zhou's print book excerpt (Work A) and Prof. Patel's podcast transcript (Work B), what is the central disagreement between the two secondary arguments?",
      choices: [
        "Work A credits imperial diplomacy and forts, whereas Work B credits local Sogdian merchants and steppe networks",
        "Work A places the Silk Road solely inside South America, whereas Work B denies silk crossed Central Asian deserts",
        "Both works advance identical arguments that imperial courts barred oasis merchants from using credit or translation",
      ],
      correct: 0,
      hint: "Compare who gets main credit for sustaining long-distance trade in Work A's opening sentence versus Work B's opening sentence.",
    },
    practice: {
      prompt: "A history textbook chapter argues that Viking expansion (793–1066 CE) was driven chiefly by fierce coastal raids seeking monastery silver, while an interactive museum video exhibit argues that Vikings were primarily skilled shipbuilders, farmers, and long-distance traders linking Dublin, Kiev, and Baghdad. How should a Grade 6 historian weigh these two secondary works?",
      choices: [
        "Favor the museum video over the textbook because animated route maps and audio tracks signal stronger research",
        "Compare each work's thesis and evidence—raid chronicles vs. trade scales and coins—to see both sides of Viking life",
        "Set both interpretations aside because reliable historians reach identical conclusions across print and video media",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each analytical question to the step of comparing two secondary history works across different media.",
      pairs: [
        ["'What single main claim is the book author or documentary narrator trying to prove?'", "Extracting each work's central argument"],
        ["'Does the book lean on imperial treaties while the podcast leans on merchant letters and archaeological coins?'", "Comparing evidence bases"],
        ["'Do both works confirm trade spanned Asia even while disagreeing on who drove it most?'", "Mapping points of agreement and contention"],
        ["'Did dramatic music or vivid narration make a weak claim sound stronger than its actual proof?'", "Separating medium style from historical rigor"],
      ],
    },
    check: {
      prompt: "A documentary episode on the ancient Library of Alexandria focuses dramatically on a single fire in 48 BCE as the sudden overnight end of ancient learning, whereas a peer-reviewed journal article cites budget cuts, shifting royal patronage, and gradual branch closures across three centuries. Which comparison is most accurate?",
      choices: [
        "Both accounts agree closely that nearly every Alexandrian scroll burned during one single siege afternoon in 48 BCE",
        "The scholarly journal leans on dramatic narration whereas the documentary cites three centuries of payroll declines",
        "The documentary argues a single-event collapse, while the article argues gradual decline driven by funding shifts",
      ],
      correct: 2,
    },
    reteach:
      "When comparing a book chapter with a podcast, documentary, or museum exhibit, strip the audio-visual wrapping away and put both works on the same two-column Comparison Card: Row 1 = Central Thesis (one plain sentence each); Row 2 = Main Actors & Evidence Used; Row 3 = Shared Ground; Row 4 = Key Clash. Never judge an argument by whether a video feels flashier or a book looks thicker—judge BOTH by how well their evidence supports their central claim.",
    transfer: {
      setting: "Social studies documentary review club",
      prompt: "Your class reads an encyclopedia essay arguing that Roman aqueducts were built mainly to supply public baths and grand fountains for civic pride, then watches a 12-minute engineering documentary arguing aqueducts existed primarily to power hillside grain mills and flush city sewers for public health. How should you summarize their relationship?",
      choices: [
        "Both credit Roman gravity waterworks, yet the essay stresses civic bathing while the film stresses mills and sewers",
        "The engineering documentary refutes the encyclopedia by showing Roman cities constructed no public bathhouses",
        "The print encyclopedia holds higher authority solely because printed reference pages outrank video documentaries",
      ],
      correct: 0,
    },
    show: {
      prompt: "Work 1 (a print biography of Zheng He) argues that China's 1405–1433 treasure-fleet voyages aimed chiefly to display Ming imperial majesty and collect tribute across the Indian Ocean; Work 2 (a museum audio tour) argues the voyages functioned mainly as state-backed commercial and diplomatic mapping expeditions seeking spices, medicines, and maritime intelligence. Which comparison best weighs the two works?",
      choices: [
        "Work 1 and Work 2 examine unrelated Ming centuries and share zero verifiable evidence about Indian Ocean voyages",
        "Both note vast Ming fleets, yet Work 1 stresses imperial prestige while Work 2 stresses trade, mapping, and diplomacy",
        "Work 2 invalidates Work 1's biography because short museum audio guides always preserve fuller archival footnotes",
      ],
      correct: 1,
      rubric: {
        what: "comparing central arguments, evidence bases, and disagreements across secondary history works in different media",
        notYet: "Summarizes only one work or judges credibility purely by medium (print vs. video) without identifying either central claim.",
        partly: "States each work's topic or main claim accurately but misses where the two arguments agree, clash, or rely on different evidence.",
        yes: "Accurately extracts each work's thesis across media, compares their supporting evidence, and weighs points of overlap and disagreement.",
      },
    },
  },

  "c3.6.d2.his.2": {
    materials: "ancient-civilization cause-and-effect chain cards (Mesopotamia, Indus Valley, Maya, Han China) and multi-arrow flow mat",
    stimulus:
      "Ancient Society Case Studies — Causes & Effects\n• Sumerian City-States (Mesopotamia, ~3200–2500 BCE): Seasonal Tigris-Euphrates floods deposited fertile silt across arid flats, pushing villages to coordinate irrigation dikes and canals. Surplus barley fed growing cities (Uruk, Ur), sparked craft specialization (potters, weavers, bronze-smiths), and created a need to track temple grain deliveries—driving the invention of cuneiform writing on clay tablets.\n• Classic Maya Lowlands (~800–950 CE): Multi-decade severe droughts struck densely populated inland city-states like Tikal and Copán, coinciding with intensified inter-city warfare and strained forest soils. Agricultural yields dropped, kings lost credibility as rain-and-harvest mediators, and populations shifted gradually from southern inland capitals toward northern coastal trade centers.",
    teach:
      "Ancient societies rarely rose or transformed from a single magic spark—they changed through interlocking chains of MULTIPLE causes and MULTIPLE effects. Trace the Sumerian chain in our stimulus: unpredictable river floods and fertile silt motivated coordinated irrigation canals (cause) → reliable grain surpluses supported dense cities, specialized artisans, and centralized temple officials (effects), which in turn became new causes driving cuneiform bookkeeping tablets and written law codes! Now trace the Classic Maya lowland transformation around 800–950 CE: prolonged drought, heavy population pressure on soils, and rival city-state wars interacted (multiple causes) to cut maize yields, erode royal legitimacy, and prompt families to migrate toward northern Yucatan and coastal trade hubs (multiple effects—notice Maya people and culture endured even as southern stone capitals emptied). Mapping multiple arrows keeps our understanding of ancient history rich and accurate.",
    guided: {
      prompt: "Tracing the Sumerian City-States case study, which cause-and-effect chain accurately explains how Mesopotamian agriculture helped spur the earliest writing system?",
      choices: [
        "Cuneiform clay tablets halted seasonal river floods so Sumerian farmers could settle away from fertile banks",
        "Urban craft guilds ended barley cultivation across Sumer, leaving scribes solely to compose temple hymns",
        "Canal irrigation drove grain surpluses and urban trade, creating complex records that spurred cuneiform writing",
      ],
      correct: 2,
      hint: "Follow the sequence in the first bullet from coordinated irrigation to surplus barley to tracking temple grain deliveries.",
    },
    practice: {
      prompt: "In the Classic Maya Lowlands (~800–950 CE), how did multiple interacting causes produce political and geographic effects rather than the sudden disappearance of the Maya people?",
      choices: [
        "Drought, soil strain, and wars cut harvests and royal authority, shifting residents toward northern coastal centers",
        "One sudden volcanic winter wiped out every Maya community overnight, leaving zero Maya settlements in Mesoamerica",
        "Northern coastal traders conquered inland Petén capitals specifically to halt maize farming and stone reservoirs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each ancient societal cause (or cluster of causes) to the major historical effect it helped produce.",
      pairs: [
        ["Predictable annual Nile flooding and desert borders shielding the valley", "Sustained Egyptian grain surpluses and long-lasting centralized pharaonic kingdoms"],
        ["Han Dynasty state standardization of iron tools, roads, and westward envoy routes", "Expansion of overland Silk Road commerce and rising imperial tax revenue"],
        ["Mountainous Greek terrain dividing valleys alongside deep Mediterranean harbors", "Development of independent city-states (poleis) linked by maritime trade and colonies"],
        ["Urban sanitation engineering and standardized weights in Harappa and Mohenjo-daro", "Planned Indus brick grids with covered drains supporting wide regional craft trade"],
      ],
    },
    check: {
      prompt: "During the Han Dynasty (~105 CE), improved papermaking using plant fibers spread alongside imperial civil-service schooling and expanding provincial bureaucracies. Which paired effect followed from these developments?",
      choices: [
        "Imperial officials abandoned written administrative codes and returned to reciting laws purely from memory",
        "Cheaper, lighter paper cut record costs, widened access to texts, and aided governing distant provinces",
        "Silk and bamboo suppliers immediately stopped sending overland merchant caravans westward across Central Asia",
      ],
      correct: 1,
    },
    reteach:
      "Use a 'Web of Arrows' whenever you explain how an ancient society grew, shifted, or declined. Put the major shift in the center box—such as 'Rise of Sumerian Cities' or 'Transformation of Classic Maya Lowlands.' Draw at least TWO incoming arrows on the left (Causes: environment + human choices, like river floods + cooperative canals, or drought + warfare) and at least TWO outgoing arrows on the right (Effects: economic + political + cultural ripple impacts). Remember too that an effect in Step 1—like food surplus—often becomes the cause of Step 2—like specialized crafts and writing!",
    transfer: {
      setting: "Ancient Mediterranean museum guide",
      prompt: "Around 500–450 BCE, Classical Athens mined rich silver deposits at Laurion, expanded its merchant and naval harbor at Piraeus, and built a large rowing fleet requiring thousands of free citizens. Which combination of effects grew out of these developments?",
      choices: [
        "Athens closed Piraeus harbor to Mediterranean grain merchants and suspended citizen voting in the assembly",
        "Athenian fleet rowers left coastal cities to settle inland mountain valleys far from Aegean maritime trade",
        "Athens won Aegean naval power and voice for citizen rowers while sparking tension with Sparta and rivals",
      ],
      correct: 2,
    },
    show: {
      prompt: "Around 1900–1700 BCE, major Indus Valley cities such as Mohenjo-daro experienced shifts in monsoon rainfall, changing river courses, and declining long-distance trade with Mesopotamia. Which explanation best traces the multiple causes and effects of this ancient transition?",
      choices: [
        "Shifting rivers and waning external trade weakened urban hubs, prompting gradual dispersion to eastern farm villages",
        "One decisive military campaign dried every river across South Asia and ended village agriculture across the region",
        "Indus engineers designed planned brick drains and standard weights only after relocating into upland mountain caves",
      ],
      correct: 0,
      rubric: {
        what: "explaining multiple causes and effects in the rise, transformation, or decline of ancient societies",
        notYet: "Attributes a complex ancient transformation to a single oversimplified guess or reverses causes and effects.",
        partly: "Identifies one accurate cause and one effect in an ancient society but overlooks interacting factors or cascading consequences.",
        yes: "Traces multiple interlocking environmental, economic, and political causes and connects them accurately to cascading effects in ancient societies.",
      },
    },
  },

  "c3.6.d2.his.2.continuity": {
    materials: "change-and-continuity spectrum cards, dynastic timeline strips (China & Rome), and classification T-chart",
    stimulus:
      "Historical Series — Rome (100 BCE–100 CE) & Imperial China (Han → Tang → Song)\n• Series 1 (Roman Transition, 100 BCE–100 CE): Elected consuls and the Senate once held supreme authority in the Roman Republic. After decades of civil war, Augustus became first emperor (27 BCE), concentrating military command and final lawmaking in one ruler. Yet the Roman Senate still met in the Forum, Latin law courts still enforced property contracts, paved roads still carried grain taxes, and Roman citizenship kept expanding across provinces.\n• Series 2 (Chinese Dynasties, 200 BCE–1200 CE): Ruling dynasties rose, fragmented, and fell—from Han to Sui, Tang, and Song—while Buddhism arrived from India, printing spread, and southern rice output boomed. Across those same centuries, Confucian ethical classics, brush calligraphy, family-based rural agriculture, and written scholar-official governance persisted.",
    teach:
      "History never hits a total 'reset' button overnight, nor does anything stay frozen forever; every historical era mixes CHANGE (what shifted in structure, power, technology, or belief) with CONTINUITY (what carried on across generations). Look at Series 1 for Rome: power genuinely CHANGED from an elected Republic to autocratic Imperial rule under Augustus, yet CONTINUITY held strong in Senate rituals, Roman contract law, paved road logistics, and municipal life. Look at Series 2 for China: dynasties changed, movable-type printing emerged, and Buddhism transformed spiritual life, while CONTINUITY endured in Confucian ethics, written characters, agricultural rhythms, and scholar-bureaucrat governance. Classifying an entire historical series cleanly into Change, Continuity, or Both prevents exaggerated 'everything changed' headlines.",
    guided: {
      prompt: "Examining Series 1 (Roman Transition, 100 BCE–100 CE) in the stimulus, which classification accurately separates political change from institutional continuity?",
      choices: [
        "Change: Latin contracts and paved roads disappeared quickly; Continuity: elected consuls kept supreme military rule",
        "Change: supreme power shifted from Republic to one emperor; Continuity: the Senate, law courts, and road taxes lasted",
        "Change: both the Roman Senate and imperial offices ended in 27 BCE; Continuity: provinces became Greek city-states",
      ],
      correct: 1,
      hint: "Compare what changed about who held final military/lawmaking power under Augustus with the institutions listed after 'Yet' in Series 1.",
    },
    practice: {
      prompt: "Across Series 2 (Han through Song China, 200 BCE–1200 CE), which pair pairs ONE major historical change with ONE enduring continuity?",
      choices: [
        "Change: village households abandoned grain farming entirely; Continuity: the Han royal family ruled for 1,400 years",
        "Change: brush calligraphy vanished under the Tang; Continuity: woodblock printing had already run since 200 BCE",
        "Change: printing, Buddhism, and southern rice grew; Continuity: Confucian classics and scholar governance endured",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each development across the transition from the Classical Maya to Postclassic Yucatan (900–1300 CE) as an example of historical change or historical continuity.",
      pairs: [
        ["Shift of major urban population and political power from inland Petén stone capitals to northern coastal trade centers like Mayapán", "Historical change"],
        ["Continued cultivation of maize, beans, and squash alongside Maya languages and solar-ritual calendar tracking", "Historical continuity"],
        ["Greater reliance on coastal canoe commerce connecting Yucatan ports around the Gulf and Caribbean", "Historical change"],
        ["Ongoing community craftsmanship in woven cotton textiles, ceramic wares, and astronomical observation", "Historical continuity"],
      ],
    },
    check: {
      prompt: "When Egypt transitioned from the Middle Kingdom through foreign Hyksos rule into the New Kingdom (~1650–1500 BCE), Egyptian rulers adopted horse-drawn chariots and composite bows (new) while restoring Nile temple priesthoods, hieroglyphic royal titulary, and basin irrigation (persisting). How should a historian classify this sequence?",
      choices: [
        "Military-technological change paired with enduring religious, administrative, and farming continuity",
        "Pure historical continuity because adopting chariots and bronze bows changed little in New Kingdom armies",
        "Pure historical rupture because New Kingdom rulers abandoned Nile irrigation and hieroglyphic temple scripts",
      ],
      correct: 0,
    },
    reteach:
      "Think of a river flowing past a stone bridge across four seasons: the water, boats, and weather keep changing, while the riverbed and stone piers endure. When classifying a series of historical events, draw two parallel columns—'What Shifted (Change)' and 'What Carried On (Continuity)'—and test politics, economy, technology, and daily culture separately. Very often political leadership changes rapidly at the top while language, farming customs, and legal habits continue steadily underneath.",
    transfer: {
      setting: "Town Main Street anniversary timeline",
      prompt: "Comparing photographs of a town's Main Street in 1925, 1975, and 2025, students observe horse-hitching posts replaced by parking meters and EV chargers, and a hardware store becoming a robotics makerspace, while the brick courthouse square, Saturday farmers' market, and Memorial Day parade remain every year. Which classification captures this 100-year series?",
      choices: [
        "Complete continuity because surviving brick walls show local retail and transit tools never really shifted",
        "Transit tools and shops show change, while civic spaces and Saturday market traditions show continuity",
        "Complete change because installing modern EV chargers ended the brick courthouse and Saturday farmers' market",
      ],
      correct: 1,
    },
    show: {
      prompt: "From 1400 to 1650 in the Andes, the Spanish conquest dismantled the Inca imperial state, imposed Spanish colonial governance and Catholic churches, and extracted silver at Potosí; meanwhile, millions of Andean villagers continued speaking Quechua and Aymara, farming terraced potatoes and quinoa, and practicing reciprocal ayni community work. Which classification accurately analyzes this series?",
      choices: [
        "Pure continuity because Inca emperors maintained unchanged independent governance from Cuzco through 1650",
        "Pure change because colonial institutions immediately erased Quechua speech and Andean potato terrace farming",
        "Sweeping imperial, religious, and mining change alongside resilient village language, crop, and ayni continuity",
      ],
      correct: 2,
      rubric: {
        what: "classifying sequences of historical developments accurately into patterns of change, continuity, or both",
        notYet: "Labels an entire historical transition as 'everything changed' or 'nothing changed' without distinguishing specific traits.",
        partly: "Identifies examples of change accurately but overlooks enduring continuities (or vice versa) across the same series.",
        yes: "Classifies specific political, economic, technological, and cultural elements accurately as change or continuity within a historical series.",
      },
    },
  },

  "c3.6.d2.his.3": {
    materials: "historical-significance inquiry rubric (durability, reach, revealing power) and biographical profile cards",
    stimulus:
      "Historical Significance Inquiry Cards — Beyond Kings & Generals\n• Wang Zhenyi (Qing Dynasty China, 1768–1797): Self-taught astronomer, mathematician, and poet who built a tabletop lantern-and-mirror model proving how lunar eclipses happen naturally and wrote plain-language math guides—challenging norms that barred women from formal scholarship.\n• Ibn Battuta (Tangier, Morocco, 1304–1369): Legal scholar who traveled ~117,000 km across North and West Africa, the Middle East, India, Southeast Asia, and China; his dictated travelogue (Rihla) remains one of our richest eyewitness portraits of 14th-century Afro-Eurasian cities, courts, and maritime commerce.\n• Unnamed Builders & Quarry Workers of Great Zimbabwe (11th–15th Centuries): Engineered towering dry-stone granite enclosures without mortar, anchoring a gold-and-ivory trading kingdom linked to the Swahili Coast.",
    teach:
      "Why do history books highlight certain individuals and groups while leaving millions of others unmentioned? Historians do not judge historical significance by fame or royal crowns alone—they ask structured inquiry questions using three tests: (1) REMARKABILITY & DURABILITY (how deeply and how long did their work reshape ideas, institutions, or daily life?), (2) BREADTH (how many people or regions felt the impact?), and (3) REVEALING POWER (what larger story about an era do their lives unlock?). Look at our three inquiry cards: Wang Zhenyi never commanded an army, yet asking what her solar-eclipse models and writings reveal unlocks both 18th-century scientific reasoning and gender barriers in education; Ibn Battuta's travelogue is significant because it exposes an interconnected 14th-century Islamic and Indian Ocean world; and Great Zimbabwe's anonymous stonemasons show that collective groups of skilled artisans can be just as historically significant as named monarchs.",
    guided: {
      prompt: "Using the Historical Significance Inquiry Cards, why do historians treat Ibn Battuta as historically significant even though he never ruled a kingdom or led a battle?",
      choices: [
        "Because historians grant historical significance strictly to admirals and monarchs who expanded sea empires",
        "Because his 117,000-km journey and Rihla reveal connected trade, law, and city life across 1300s Afro-Eurasia",
        "Because he designed Great Zimbabwe's mortarless granite towers while visiting East Africa before 1100 CE",
      ],
      correct: 1,
      hint: "Apply the 'revealing power' criterion to what Ibn Battuta's travelogue unlocks for historians studying the 1300s.",
    },
    practice: {
      prompt: "Which inquiry question would best help a sixth-grade class analyze why Wang Zhenyi (1768–1797) is increasingly recognized as historically significant in world history?",
      choices: [
        "How did her eclipse models and math guides challenge women's barriers and illuminate 1700s science?",
        "Which calligraphy brush brand and ceramic inkwell sat on her study desk during rainy Nanjing winters?",
        "How many provincial Qing cavalry regiments did Wang Zhenyi command compared with imperial generals?",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each inquiry question to the historical-significance criterion it is testing.",
      pairs: [
        ["'How many generations or centuries did this invention or legal code reshape society?'", "Durability of impact"],
        ["'How many different regions, social classes, or communities experienced its effects?'", "Breadth of reach"],
        ["'What broader social norms, power structures, or everyday realities does this person's life illuminate?'", "Revealing power about an era"],
        ["'How did collective craft guilds or unnamed stone-builders shape a civilization's lasting economy?'", "Group significance beyond famous rulers"],
      ],
    },
    check: {
      prompt: "Why do historians' lists of 'historically significant' people and groups shift over time—for instance, giving much fuller attention today to Great Zimbabwe's builders, enslaved craftspeople, and female scientists than textbooks did a century ago?",
      choices: [
        "Because 19th-century textbooks already cataloged every archaeological site later excavated across Africa",
        "Because significance judgments carry no evidentiary standards and rotate casually from decade to decade",
        "Because wider questions about daily life, trade, and overlooked groups reveal impact ruler-only histories missed",
      ],
      correct: 2,
    },
    reteach:
      "When someone asks 'Why does this person or group matter in history?', test them with three clear questions—the D-B-R check: Durability (Did their impact last?), Breadth (Did it reach wide groups or places?), and Revealing Power (Does studying them open a window onto how an entire era worked?). Notice that someone does NOT need a crown or a battlefield victory to pass D-B-R: an artisan guild, a traveler's journal, a scientist challenging exclusion, or community bridge-builders can score high on all three.",
    transfer: {
      setting: "County heritage-plaque committee",
      prompt: "A county committee can fund only one new historical marker and wants to pick the subject with strongest historical significance: (Option A) the county's first female public-health nurse whose 1918–1935 clinics cut infant illness across twelve rural townships, or (Option B) a wealthy visitor who stayed two nights at a hotel in 1922. Which inquiry rationale best justifies selecting Option A?",
      choices: [
        "Option A affected only isolated households, whereas Option B stayed at the county's finest brick hotel",
        "Option A meets durability, breadth, and revealing power via lasting health gains across twelve townships",
        "Option B merits the plaque because famous out-of-state visitors carry stronger significance than nurses",
      ],
      correct: 1,
    },
    show: {
      prompt: "Around 1040 CE in Song Dynasty China, commoner artisan Bi Sheng invented ceramic movable type, though woodblock printing remained wider in China while movable-type printing later transformed Korea (metal type, 1200s–1300s) and Europe (1450s). Which inquiry question best analyzes Bi Sheng's historical significance?",
      choices: [
        "How did Bi Sheng's movable type showcase Song innovation and fit into the wider global spread of print?",
        "Why did Bi Sheng decline appointment as a Song Dynasty military governor along the northern border?",
        "How many ounces did one fired clay type block weigh compared with a bronze coin cast in Kaifeng?",
      ],
      correct: 0,
      rubric: {
        what: "using targeted inquiry questions to analyze why individuals and groups are judged historically significant",
        notYet: "Asks trivial biographical trivia or assumes only military rulers and monarchs possess historical significance.",
        partly: "Poses a relevant question about a person or group's actions without connecting to lasting impact, breadth, or what they reveal about their era.",
        yes: "Formulates sharp inquiry questions grounded in durability, breadth, and revealing power to evaluate both famous individuals and collective groups.",
      },
    },
  },

  "c3.6.d2.his.4": {
    materials: "perspective-factors wheel (economic stake, social rank, beliefs, era norms, geography) and Han Salt-and-Iron debate excerpts",
    stimulus:
      "Multiple Factors Shaping Perspective — Han China's Salt & Iron Debate (81 BCE)\n• Imperial Treasury Official (Sang Hongyang, Legalist administrator): 'State monopolies on salt and iron supply steady revenue to guard the northern frontier against Xiongnu raids, prevent greedy private merchants from hoarding iron plows, and fund flood-control granaries.'\n• Provincial Confucian Scholar (Learned Literati from farming districts): 'When the state runs salt and iron workshops, remote peasants are forced to buy brittle, overpriced government tools instead of sturdy wares forged by local village smiths; rulers should govern through moral restraint and low burdens, not commercial profit.'",
    teach:
      "People living in the very same year—even sitting in the same palace hall—often saw the same policy in opposite ways because MULTIPLE factors converged to shape their perspective: social role, economic interest, philosophical or religious beliefs, geographic setting, and the accepted norms of their era. Read the 81 BCE Han China Salt and Iron Debate carefully: Treasury official Sang Hongyang viewed state monopolies through his administrative duty to finance northern frontier defense and Legalist confidence in strong central control. Meanwhile, provincial Confucian scholars viewed the exact same monopolies through their rural geography (seeing villagers stuck with poor distant tools), their moral philosophy (distrusting state commercial profit), and their role speaking for local gentry and farmers. Analyzing multiple factors helps us explain historical perspectives with empathy and accuracy—without assuming everyone in an era thought alike, and without judging ancient actors as if they lived in the 21st century.",
    guided: {
      prompt: "Using the 81 BCE Han Salt and Iron Debate stimulus, which combination of factors best explains why Sang Hongyang and the provincial Confucian scholar took opposing positions?",
      choices: [
        "They lived three centuries apart in separate dynasties and disagreed over northern military boundary maps",
        "Neither official cared about rural iron tools, and they clashed mainly over court speech etiquette and ceremony",
        "Sang Hongyang's treasury duty and Legalism favored monopolies, while Confucian ethics and rural ties backed local crafts",
      ],
      correct: 2,
      hint: "Identify each speaker's official role, philosophical school (Legalist vs. Confucian), and geographic/practical concern (frontier budget vs. village tool quality).",
    },
    practice: {
      prompt: "In 133 BCE Rome, tribune Tiberius Gracchus proposed capping huge noble-owned estates and redistributing public land to landless Roman citizen-farmers. Wealthy patrician senators fiercely opposed the bill while returning veteran soldiers rallied behind it. Which pair of factors most clearly shaped these clashing perspectives?",
      choices: [
        "Patrician senators and returning soldiers held equal land assets and clashed solely over public theater festivals",
        "Economic stakes in estates, social rank, and wartime hardship pulled senators and veterans toward opposite views",
        "Neither patricians nor landless veterans understood grain farming because Rome imported every loaf from abroad",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each influence on a historical actor's point of view to the perspective-shaping factor it illustrates.",
      pairs: [
        ["A coastal shipping merchant worrying that harbor tariffs will cut spice profits", "Economic stake and livelihood"],
        ["A Confucian scholar arguing that rulers should prioritize moral harmony over state commerce", "Philosophical or religious worldview"],
        ["A frontier garrison commander prioritizing wall repairs over southern canal spending", "Geographic location and civic role"],
        ["An ancient Greek citizen accepting direct male-only assembly voting while questioning monarchy", "Prevailing cultural norms of the era"],
      ],
    },
    check: {
      prompt: "Why do historians avoid 'presentism'—judging a 15th-century villager solely as 'foolish' for believing comets warned of political crisis—when analyzing historical perspectives?",
      choices: [
        "Explaining how available science, faith, and era anxieties shaped outlooks deepens understanding without endorsing them",
        "Modern historians must set aside contemporary orbital astronomy whenever writing about 15th-century night skies",
        "Every European villager in the 1400s already held identical modern scientific explanations for comet orbits",
      ],
      correct: 0,
    },
    reteach:
      "Put yourself in a historical figure's shoes using a four-corner Perspective Map: (1) Job & Wallet (economic interest), (2) Place & Rank (geography and social position), (3) Ideas & Faith (values, religion, philosophy), and (4) World of Their Time (what knowledge and norms existed then). Rarely does ONE corner explain someone's stance all by itself—combining two or three corners explains why honest, intelligent contemporaries could look at the exact same decree and reach opposite conclusions.",
    transfer: {
      setting: "Historic factory-town role-play",
      prompt: "In 1848, a town debates building a steam railroad right through riverside grazing pastures. A dairy farmer fears spooked cattle and split meadows; a grain-mill owner sees cheaper transport to eastern ports; a local conservationist worries about coal sparks lighting dry pine woods. What does this debate illustrate about historical perspectives?",
      choices: [
        "Only one speaker in the town held an informed perspective while the other two misunderstood steam trains",
        "Nearly every rural American resident in 1848 opposed steam railroads until highways arrived decades later",
        "Distinct livelihoods, land locations, and ecological goals produced three reasoned stances on one railroad",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 16th-century Europe, when printed vernacular Bibles and pamphlets began circulating rapidly, a city printshop owner celebrated brisk sales and wider literacy, a university scholar worried about unverified printing errors spreading without expert review, and a royal censor feared printed pamphlets could stir tax rebellions. Which analysis best accounts for these three perspectives?",
      choices: [
        "All three held comparable urban workshop jobs and reacted to pamphlets strictly from personal rivalries",
        "Each person's job, financial stake, official duty, and view of authority shaped a distinct stance on print",
        "None of the three paid attention to movable-type pamphlets because printed books stayed rare until 1950",
      ],
      correct: 1,
      rubric: {
        what: "analyzing multiple converging factors (role, economic stake, beliefs, geography, era norms) that shape historical perspectives",
        notYet: "Reduces historical viewpoints to 'good versus bad' stereotypes or assumes everyone in an era thought alike.",
        partly: "Identifies one factor (such as money or job) shaping a viewpoint without recognizing how beliefs, rank, or era context interact.",
        yes: "Analyzes how multiple concrete factors—economic stake, social role, geography, and belief systems—converge to shape differing perspectives in an era.",
      },
    },
  },

  "c3.6.d2.his.5": {
    materials: "era-shift perspective timeline (1850 vs. 1920 vs. 2000), catalyst-driver cards, and wetland & library primary excerpts",
    stimulus:
      "Shifting Views Across Eras — American River Wetlands (1850s–Present)\n• 1850s Editorial (Midwest Land Bulletin): 'Swamps and river marshes breed fever mosquitoes and waste fertile acreage. Congress's Swamp Land Acts rightly reward counties for draining useless bogs into productive plowland and town lots.'\n• 1930s Conservation Report (Migratory Bird Survey): 'After decades of drainage and drought, waterfowl flocks plunged sharply; marshes are essential nesting corridors rather than empty wasteland.'\n• 1990s Municipal Watershed Plan: 'Healthy river wetlands absorb storm-surge flooding, filter farm fertilizer runoff before it reaches drinking water, and shelter biodiversity—making wetland restoration far cheaper than rebuilding concrete levees.'",
    teach:
      "Public perspectives are not carved in granite; they shift profoundly across generations in response to new scientific evidence, visible unintended consequences, economic changes, and organized civic advocacy. Trace the three excerpts on river wetlands in our stimulus: in the 1850s, limited knowledge of ecology, fear of mosquito-borne illness, and hunger for new farmland convinced lawmakers and editors to call wetlands 'useless bogs' worth draining. By the 1930s, crashing migratory bird populations and Dust Bowl droughts pushed hunters and scientists to value marshes as habitat. By the 1990s, costly floods behind concrete levees and water-chemistry research persuaded cities to rebrand wetlands as natural flood sponges and water filters. Explaining BOTH HOW a view changed (from 'nuisance to drain' to 'vital infrastructure to restore') and WHY it changed (new evidence + flood costs + ecology) is core historical reasoning.",
    guided: {
      prompt: "Using the Shifting Views Across Eras excerpts on river wetlands, what best explains HOW and WHY perspectives changed between the 1850s and the 1990s?",
      choices: [
        "Views shifted from draining 'wasteland' to restoring flood-buffering habitats, driven by bird loss, ecology, and floods",
        "Views stayed steady across eras because both the 1850s bulletin and 1990s plan urge draining river marshes into farms",
        "Views changed solely because municipal engineers stopped constructing concrete river levees after the 1930s drought",
      ],
      correct: 0,
      hint: "Trace the change from 1850s 'useless bogs' to 1930s 'nesting corridors' to 1990s 'flood absorption and filtration,' and note what new evidence drove each shift.",
    },
    practice: {
      prompt: "In 1760, many European and colonial elites viewed lending libraries as private subscription clubs reserved for paying gentlemen; by 1910, thousands of cities taxed themselves to build free public libraries open to children, immigrants, and workers. Which combination of developments best explains why perspectives on libraries changed?",
      choices: [
        "Commercial printing workshops declined sharply after 1850, leaving private member clubs short of new volumes",
        "Wealthy book subscribers stopped reading nonfiction as soon as daily newspapers reduced city election coverage",
        "Public schooling, industrial literacy needs, civic ideals, and grants reframed free libraries as public assets",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each long-term shift in historical perspective with the primary driver that moved public outlooks from one era to the next.",
      pairs: [
        ["From viewing marshes as 'wastelands to drain' (1850s) to 'natural flood buffers' (1990s)", "New ecological science and rising costs of flood damage"],
        ["From accepting 12-hour child factory shifts (1830s) to enacting child-labor bans and mandatory schooling (1900s–1930s)", "Investigative photojournalism, labor organizing, and changing views of childhood education"],
        ["From treating clean drinking water as each household's private well chore (1800) to a municipal public-health duty (1900)", "Germ-theory discoveries linking contaminated wells to cholera and typhoid outbreaks"],
        ["From assuming ancient ruins belonged to private collectors (1800s) to protecting heritage sites for scientific study and local stewardship (late 1900s)", "Growth of professional archaeology and international cultural-heritage agreements"],
      ],
    },
    check: {
      prompt: "In the early 1800s, many physicians dismissed washing hands between patients as unnecessary; by 1900, hospital sanitation protocols were standard medical practice. What caused that dramatic shift in medical perspective?",
      choices: [
        "Hospital directors voted casually to test soap in 1899 without reviewing any clinic mortality statistics",
        "Ward mortality statistics and germ-theory lab proofs showed invisible microbes caused surgical infections",
        "Urban hospitals ended surgical procedures once printed medical journals circulated among university faculty",
      ],
      correct: 1,
    },
    reteach:
      "When tracking how views moved with the times, build a three-step 'Then → Catalysts → Later' bridge. On the left ('Then'), state the earlier outlook accurately in its own context. In the middle ('Catalysts'), identify the concrete forces that cracked the old view—new scientific data, painful real-world failures, economic shifts, or tireless civic reformers. On the right ('Later'), describe the revised outlook. Never say simply 'People got smarter'—explain WHAT new evidence or lived experience changed minds.",
    transfer: {
      setting: "City transportation heritage exhibit",
      prompt: "In 1958, many city planners viewed wide elevated downtown expressways as thrilling symbols of modern progress; by 2015, several of those same cities tore down aging waterfront highways to restore walkable parks and light rail. Which explanation accounts for how and why urban perspectives shifted?",
      choices: [
        "Displacement, smog, noise, and cut-off riverfronts pushed planners toward walkable parks and transit over freeways",
        "Municipal civil engineers in 2015 lost access to highway paving materials and replaced waterfront lanes with turf",
        "Urban transportation ideals remained identical between 1958 and 2015 as cities doubled elevated waterfront lanes",
      ],
      correct: 0,
    },
    show: {
      prompt: "In the 1840s, early photographic portraits of industrial textile mills were celebrated mainly as emblems of progress even when nine-year-old workers stood beside spinning frames; by 1915, Lewis Hine's photographs of child mill-workers sparked public outrage and state labor reforms. Which statement best explains how and why perspectives changed over those seventy years?",
      choices: [
        "Early 1840s cameras could not photograph bright factory interiors, whereas 1915 lenses triggered automatic laws",
        "Public views stayed steady across seventy years because textile mills phased out child work right after 1840",
        "Universal-schooling norms, injury exposés, and reform movements reframed child mill work as exploitation needing law",
      ],
      correct: 2,
      rubric: {
        what: "explaining both how and why historical perspectives on an issue shifted across eras",
        notYet: "Claims 'people just got smarter' without citing historical causes or denies that perspectives changed across time.",
        partly: "Describes the earlier and later perspectives accurately but omits the evidence, events, or movements that drove the shift.",
        yes: "Clearly traces both the shift in outlook across eras and the concrete scientific, economic, or social catalysts that caused perspectives to evolve.",
      },
    },
  },

  "c3.6.d2.his.6": {
    materials: "creator-lens analysis chart (position, audience, purpose, included vs. omitted) and paired Kadesh & port-ledger excerpts",
    stimulus:
      "Two Accounts of the Same Encounter — Battle of Kadesh (1274 BCE)\n• Source 1 (Pharaoh Ramesses II's Carved Temple Wall at Karnak, Egypt): 'His Majesty charged alone like the war god Montu through 2,500 Hittite chariots, scattering terrified foes into the Orontes River until the defeated Hittite prince begged trembling for mercy.'\n• Source 2 (Clay Diplomatic Peace Treaty Tablet from Hattusa, Hittite Capital, ~1259 BCE): 'Great King Hattusili of Hatti and Great King Ramesses of Egypt swear eternal brotherhood as equals, pledge never to invade each other's lands, and promise mutual defense if an enemy attacks either realm.'",
    teach:
      "Every historical source is filtered through its creator's seat—their social position, political goals, and intended audience steer BOTH what information they put in AND what they conveniently leave out. Compare Source 1 and Source 2 on the Battle of Kadesh: Ramesses II commissioned Source 1 on colossal public temple walls to project godlike invincibility before Egyptian subjects and rival princes, so he dramatized heroic solo victory and omitted Egyptian casualties or the fact that the city of Kadesh remained under Hittite control! Source 2, a practical clay diplomatic treaty signed fifteen years later between two equal empires, leaves out boastful war speeches and instead records balanced clauses of mutual defense—revealing that Kadesh was actually a hard-fought stalemate neither empire could crush. Asking 'What did the creator want the audience to feel or do?' unlocks why sources select different facts.",
    guided: {
      prompt: "Comparing Source 1 (Karnak temple carving) and Source 2 (Hattusa treaty tablet), how did Ramesses II's position and purpose shape what Source 1 included and left out?",
      choices: [
        "To project royal might on a public wall, Source 1 stressed solo heroism while omitting stalemate and Hittite gains",
        "Because Ramesses II addressed Source 1 privately to Hittite diplomats, he detailed Egyptian losses and equal terms",
        "Ramesses II's royal role did not alter Source 1 because carved temple reliefs record impartial casualty tallies",
      ],
      correct: 0,
      hint: "Think about who stood looking up at the Karnak temple wall and why a pharaoh would depict himself charging alone rather than negotiating an equal draw.",
    },
    practice: {
      prompt: "In 1520, Spanish conquistador Hernán Cortés wrote letters to King Charles V portraying the Aztec capital Tenochtitlan as dazzlingly rich yet urgently needing Spanish rule, while decades later Nahua elders working on the Florentine Codex recorded grief over shattered temples, disease, and broken hospitality. What does comparing these creators' seats reveal?",
      choices: [
        "Both accounts shared the exact purpose of persuading King Charles V to expand Cortés's colonial authority",
        "Cortés's bid for royal backing stressed wealth and conquest, while Nahua elders recorded community trauma and memory",
        "The elders' Florentine Codex shows Tenochtitlan lacked major stone temples, causeways, or lively marketplaces",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each source creator's seat and purpose to the specific emphasis or omission likely to appear inside their historical account.",
      pairs: [
        ["Pharaoh commissioning a grand temple victory relief for Egyptian subjects", "Highlights divine heroism while omitting setbacks or stalemates"],
        ["Frontier town booster publishing an 1882 land-sale pamphlet for eastern investors", "Praises lush harvests and mild springs while downplaying blizzards and drought"],
        ["Private merchant keeping a personal warehouse ledger for family partners", "Logs exact prices, spoiled goods, and debts candidly while omitting wider political speeches"],
        ["City mayor delivering a July 4th ceremonial dedication speech for a new bridge", "Celebrates civic unity and engineering pride while glossing over budget disputes"],
      ],
    },
    check: {
      prompt: "A factory safety inspector's 1908 state report lists broken belt guards and blocked fire exits on every floor, whereas the factory's 1908 souvenir postcard shows a spotless brick courtyard and smiling workers outside the gate. Why do these two 1908 sources contain such different information?",
      choices: [
        "One record must be a modern forgery because two authentic 1908 documents cannot show opposite views of one mill",
        "Early state labor inspectors remained outside factory walls and examined only brick courtyard landscaping",
        "Each role steered selection: the inspector's mandate targeted inside hazards, while the postcard sold a tidy exterior",
      ],
      correct: 2,
    },
    reteach:
      "Think of a creator's perspective as a camera lens with a tight frame: whoever holds the camera decides what sits brightly in the center AND what gets cropped outside the border. When analyzing any historical document, ask two twin questions: 'What did this creator's position and purpose push them to spotlight?' and 'What might that same seat motivate them to shrink or crop out?' Spotting both the spotlight and the crop lets you use biased sources intelligently instead of swallowing them whole—or throwing them away.",
    transfer: {
      setting: "School newspaper vs. club flyer",
      prompt: "After a rainy sixth-grade field trip to a historic fort, the trip sponsor's newsletter to parents praises students' curiosity during the musket-maker workshop, while a student's diary focuses on soaked sneakers, muddy trails, and sharing dry sandwiches under a cannon shed. How do their seats explain the different accounts?",
      choices: [
        "The sponsor highlighted learning goals for families, while the student wrote privately about rain and friends",
        "One writer fabricated the entire field trip because two honest eyewitnesses never focus on different events",
        "The student's diary entry proves the historic fort canceled the afternoon musket-maker demonstration",
      ],
      correct: 0,
    },
    show: {
      prompt: "An 1875 shipping company's brochure for prospective emigrants describes steerage deck cabins as 'airy, cheerful sea quarters with generous daily meals,' whereas an immigrant passenger's letter home from the same vessel describes cramped bunks, damp blankets, and watery soup. Which analysis best explains how creators' perspectives shaped these two sources?",
      choices: [
        "The passenger letter proves ocean liners lacked bunk cabins, whereas the brochure printed verified health scores",
        "Ticket-sales motives drove glossy brochure claims omitting crowding, while family mail shared candid discomfort",
        "Both 1875 accounts reflect identical viewpoints because both authors sailed aboard the exact same Atlantic ship",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how a creator's position, audience, and purpose shape what a historical source emphasizes and omits",
        notYet: "Declares one source completely 'fake' without explaining how author role, audience, or purpose shaped content selection.",
        partly: "Notes that a creator had bias or a goal but does not identify specific details included or omitted as a result.",
        yes: "Clearly explains how each creator's position, intended audience, and purpose steered both what the source highlights and what it leaves out.",
      },
    },
  },

  "c3.6.d2.his.9": {
    materials: "source-taxonomy deck (primary text, material artifact, visual/cartographic, quantitative/census, oral tradition, secondary scholarship) and Great Zimbabwe secondary excerpt",
    stimulus:
      "Secondary Interpretation Excerpt — From 'Stone Cities of the Indian Ocean' (Dr. Amina Diallo, 2021)\n'Between 1100 and 1450 CE, Great Zimbabwe thrived as an inland trading capital linked to East African Swahili ports. Excavated Chinese celadon porcelain bowls, Persian glass beads, and local soapstone bird carvings inside the Great Enclosure confirm long-distance luxury exchange (1). Arabic geographical writings by Kilwa visitors record inland gold arriving at coastal harbors (2), while Shona oral histories preserved by elders transmit ancestral memories of royal leadership and stone-building lineages (3). Finally, building on archaeologist Gertrude Caton-Thompson's 1929 stratigraphic study (4) and modern radiocarbon timber-beam dates (5), scholars reject colonial myths and affirm indigenous Shona engineering.'",
    teach:
      "When you read a history book, documentary, or museum essay—a SECONDARY interpretation—you are looking at a finished building made from many distinct building blocks. Historians classify those underlying sources by kind so readers can judge how solid and varied the foundation is. Look at the numbered clues inside Dr. Diallo's 2021 essay on Great Zimbabwe: (1) Chinese porcelain bowls, glass beads, and soapstone carvings are MATERIAL / ARCHAEOLOGICAL ARTIFACTS; (2) medieval Arabic coastal travel writings are PRIMARY TEXTUAL SOURCES; (3) Shona elders' transmitted accounts are ORAL HISTORIES / TRADITIONS; (4) Caton-Thompson's 1929 published study is EARLIER SECONDARY SCHOLARSHIP; and (5) radiocarbon dating of wooden lintels is SCIENTIFIC / QUANTITATIVE ARCHAEOLOGICAL DATA. Strong secondary histories weave multiple kinds of sources together so each type cross-checks the others.",
    guided: {
      prompt: "Using the numbered references inside Dr. Diallo's secondary interpretation of Great Zimbabwe, which classification correctly names items (1), (2), and (3)?",
      choices: [
        "(1) Secondary university textbook chapters, (2) radiocarbon dates, (3) medieval European stone castles",
        "(1) Transmitted oral traditions, (2) statistical census tables, (3) modern travel newspaper brochures",
        "(1) Material archaeological artifacts, (2) primary written travel texts, (3) oral historical traditions",
      ],
      correct: 2,
      hint: "Match physical excavated objects (porcelain, beads, soapstone), written Arabic visitor texts, and elder-transmitted Shona memories to their exact source categories.",
    },
    practice: {
      prompt: "In footnote (4) of the excerpt, Dr. Diallo cites Gertrude Caton-Thompson's 1929 archaeological study of Great Zimbabwe's wall layers. How should a student classify Caton-Thompson's 1929 book within Dr. Diallo's 2021 interpretation?",
      choices: [
        "An earlier secondary scholarly study built from excavation layers that Dr. Diallo cites",
        "An original 13th-century Shona primary inscription carved directly onto granite enclosure stones",
        "A centuries-old Swahili oral maritime ballad passed down by Indian Ocean sailors in Kilwa",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each source cited in a historian's chapter on 19th-century Erie Canal towns into its accurate historical source category.",
      pairs: [
        ["1832 toll-collector's tonnage table logging 42,000 barrels of flour shipped monthly", "Quantitative / administrative primary data"],
        ["1835 lithograph engraving and town plat map of Rochester's mill race", "Visual and cartographic primary source"],
        ["An 1834 diary kept by a canal-boat captain's teenage daughter", "Primary personal textual source"],
        ["A 2010 university monograph analyzing New York's canal banking system", "Secondary scholarly source"],
      ],
    },
    check: {
      prompt: "A secondary history article on ancient Pompeii relies on Latin election graffiti painted on bakery walls, excavated bronze baking pans, and a 2018 historian's analysis of Roman grain supply. What strength does classifying these source kinds reveal?",
      choices: [
        "The author relies exclusively on one repeated rumor with zero surviving material artifacts from Pompeii",
        "It triangulates primary texts, material artifacts, and modern scholarship instead of one single source type",
        "Excavated bronze bakery pans become secondary sources once museum curators place them behind display glass",
      ],
      correct: 1,
    },
    reteach:
      "When reading any secondary history work, put on 'X-Ray Specs' to see the raw ingredients tucked behind the author's sentences and footnotes. Sort every ingredient into six clear bins: (1) Primary Texts (letters, laws, chronicles), (2) Material Artifacts (pottery, tools, coins, ruins), (3) Visual & Cartographic (maps, carvings, photos), (4) Quantitative Data (censuses, tax tables, radiocarbon figures), (5) Oral Traditions/Interviews, and (6) Other Secondary Works (prior historians' books). Noticing WHICH bins a historian drew from—and which bins are empty—makes you a sharp critical reader.",
    transfer: {
      setting: "Museum exhibit bibliography check",
      prompt: "At a local Native American history exhibit, the wall credits list: (A) woven cedar baskets from 1840, (B) recorded oral narratives shared by tribal elders, (C) an 1855 federal treaty text, and (D) a 2019 ethnohistorian's book. Which classification matches all four correctly?",
      choices: [
        "A = secondary book, B = primary federal text, C = material artifact, D = transmitted oral narrative",
        "All four displayed items count as secondary works simply because they sit inside a modern museum gallery",
        "A = material artifact, B = oral history, C = primary legal text, D = secondary scholarly book",
      ],
      correct: 2,
    },
    show: {
      prompt: "A documentary script on the medieval Mali Empire quotes Ibn Battuta's 1352 court description, displays the 1375 Catalan Atlas painting of Mansa Musa holding a gold orb, cites 1990s excavations of terracotta horse figures at Djenné-Jeno, and interviews a West African griot alongside a university professor of medieval Africa. Which source-classification summary is most accurate?",
      choices: [
        "It blends primary text, cartographic art, archaeological artifacts, oral tradition, and secondary scholarship",
        "It relies exclusively on contemporary television interviews while citing zero primary or physical artifacts",
        "Both the 1375 Catalan Atlas painting and Djenné terracotta figures classify as quantitative census datasets",
      ],
      correct: 0,
      rubric: {
        what: "classifying the diverse kinds of primary, material, visual, quantitative, oral, and secondary sources used in a historical interpretation",
        notYet: "Calls every source inside a museum or book a 'secondary source' or cannot tell material artifacts from written primary accounts.",
        partly: "Correctly classifies two or three source types in an interpretation while mislabeling oral histories, visual maps, or prior scholarship.",
        yes: "Accurately classifies textual, material/archaeological, visual/cartographic, quantitative, oral, and secondary sources embedded in a historical work.",
      },
    },
  },

  // =========================================================================
  // INQUIRY AND SOURCES (11 skills — Part 1: 1 skill here)
  // =========================================================================

  "c3.6.d3.evi.3": {
    materials: "claim-evidence-limitations organizer, multi-source civic data packet, and scope-limit flag cards",
    stimulus:
      "Multi-Source Packet — Claim: 'Planting native shade trees along schoolyards lowers afternoon outdoor temperatures and improves student comfort.'\n• Source 1 (City University Thermal Study, July 2024): Measured afternoon air temperatures across 8 shaded vs. 8 unshaded public elementary playgrounds in Oak City; shaded yards averaged 3.4°C cooler at 2:00 p.m.\n• Source 2 (Principal's Recess Log, Pineview Middle School, Sept. 2024): Recorded 35% more students choosing outdoor courtyard benches after 12 mature oak trees were planted along the west fence.\n• Source 3 (Parks Department Budget Sheet, 2024): Shows planting and three-year watering of 12 young shade trees costs $4,800 per campus, and newly planted saplings take 8–12 years to reach full shade canopy.",
    teach:
      "Honest inquiry never pretends evidence proves MORE than it actually shows. Strong middle-school researchers pair multi-source supporting evidence directly with its LIMITATIONS—the clear boundaries where that evidence stops. Look at our schoolyard shade packet: Source 1 (16 playgrounds in Oak City) and Source 2 (Pineview's courtyard counts) corroborate the claim that mature shade trees cool yards and draw more students outside. Yet careful readers attach clear limits: Source 1 studied only 16 elementary sites during a single July in one city, so exact temperature drops may vary in drier or windier climates; Source 2 covered just one middle school in September; and Source 3 warns that saplings take 8–12 years and $4,800 in maintenance to deliver mature shade. Stating limitations honestly makes your claim MORE trustworthy, not weaker.",
    guided: {
      prompt: "Using the Multi-Source Packet, which statement presents supporting evidence for the schoolyard tree claim while accurately noting its key limitations?",
      choices: [
        "Sources 1 and 2 prove every school yard drops exactly 3.4°C right after saplings are planted, with zero cost limits",
        "Sources 1–2 back cooling (3.4°C) and use (+35%), yet are limited to one city's July sample, one school, and an 8–12 year wait",
        "Source 3 shows shade trees fail to cool paved courtyards because newly planted oaks need three summers of watering",
      ],
      correct: 1,
      hint: "Pair the concrete numbers from Sources 1 and 2 with the exact sample, timing, and tree-maturity limits visible across all three sources.",
    },
    practice: {
      prompt: "A student team supports the claim 'Middle-schoolers read more library books when checkout limits rise from 2 to 5 books' using checkout logs from one seventh-grade homeroom during October. Which limitation must the team state alongside this evidence?",
      choices: [
        "School library circulation spreadsheets cannot track book loans accurately unless librarians audit shelves weekly",
        "Expanding student book checkout limits consistently lowers reading comprehension across middle-school grades",
        "One homeroom in October is a narrow sample that may miss other grades, seasons, or whether books were read",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of multi-source evidence to the specific methodological limitation a careful researcher should attach to it.",
      pairs: [
        ["Survey of 28 sixth graders in one coastal school about winter commuting", "Small single-site sample cannot automatically generalize to inland or snowy districts"],
        ["City air-quality readings collected only on sunny Sunday mornings in May", "Narrow time window omits weekday rush-hour traffic and summer heat spikes"],
        ["Ancient Roman senator's letters praising provincial grain harvests", "Elite single-class viewpoint omits small tenant farmers' harvest struggles"],
        ["Municipal pilot showing bus ridership rose 15% during a two-week free-fare festival", "Short promotional window may not predict year-round ridership once fares return"],
      ],
    },
    check: {
      prompt: "Why does attaching clear limitations to multi-source evidence actually STRENGTHEN a civic or historical report rather than undermining it?",
      choices: [
        "It shows rigorous scrutiny, prevents overclaiming, and clarifies what additional data to gather next",
        "It spares civic researchers from verifying whether their cited sources actually support the main claim",
        "It demonstrates that quantitative tables and eyewitness interviews cannot reinforce each other in reports",
      ],
      correct: 0,
    },
    reteach:
      "Treat every piece of evidence like a flashlight beam: it lights up one concrete patch clearly, and right past the rim sits shadow. Whenever you cite multiple sources for a claim, write a two-part sentence: 'Sources A and B show [specific corroborated fact], HOWEVER they do not tell us [sample size / time span / geographic scope / missing perspective].' Naming the rim of your flashlight keeps your conclusions accurate and shows adult-level scholarly honesty.",
    transfer: {
      setting: "Student council lunch-waste briefing",
      prompt: "Student council supports the claim 'Offering half-apple slices cuts cafeteria fruit waste' using (1) two days of cafeteria tray counts at Lincoln Middle and (2) an interview with Lincoln's head cook. What limitation should the council attach when presenting to the district nutrition director?",
      choices: [
        "Report that two days of Lincoln tray counts guarantee every district cafeteria will eliminate fruit waste yearly",
        "Note promising local drops, while flagging that two days at one school misses prep costs and multi-month habits",
        "Drop the two-day tray tallies completely because brief cafeteria measurements have no value for nutrition planning",
      ],
      correct: 1,
    },
    show: {
      prompt: "To support the claim 'Community bike-share docks boost weekend visits to neighborhood shops,' a team cites (A) sales receipts from 4 bakeries near new docks showing a 12% weekend rise in July and (B) bike-share trip logs showing 1,400 Saturday checkouts near Main Street. Which summary best presents this multi-source evidence WITH its limitations attached?",
      choices: [
        "Four bakeries' 12% weekend jump proves bike-share docks double annual profits for hardware and apparel shops citywide",
        "Bike-share checkouts and bakery sales receipts directly contradict each other and offer zero support for foot traffic",
        "Bakery receipts (+12%) and 1,400 checkouts support summer traffic, yet cover just four shops in July without isolating riders",
      ],
      correct: 2,
      rubric: {
        what: "identifying corroborated multi-source evidence for a claim while explicitly stating its scope and data limitations",
        notYet: "Overclaims universal proof from narrow data or lists sources without noting any boundary or missing factor.",
        partly: "Cites supporting data from multiple sources accurately but states only a vague limitation rather than specific sample, time, or causal limits.",
        yes: "Synthesizes corroborated evidence from multiple sources and explicitly attaches concrete limitations regarding sample size, timeframe, scope, or confounding factors.",
      },
    },
  },

  "c3.6.d3.evi.4": {
    materials: "claim-counterclaim balance mat, strength-and-limit evaluation cards, and municipal policy debate packet",
    stimulus:
      "Civic Debate Brief — Converting Three Blocks of Oak Street into a Car-Free Pedestrian Plaza\n• Claim (Downtown Walking Coalition): 'Closing three blocks of Oak Street to cars will boost foot traffic, lower exhaust near outdoor cafés, and create safe community gathering space. Three peer towns saw retail sales rise 14% after pedestrianizing main plazas.'\n• Counterclaim (Delivery & Accessibility Alliance): 'Banning vehicles outright will delay morning wholesale deliveries to grocers, squeeze older residents and wheelchair users who rely on curbside drop-offs, and push rush-hour traffic onto narrow residential side streets.'",
    teach:
      "A serious civic or historical argument never beats up a weak cartoon version of the other side—it develops BOTH a well-supported claim AND a fair, steel-manned counterclaim, then weighs the strengths and limitations of each. Look at the Oak Street plaza debate: the Claim's strength lies in concrete peer-town retail gains (+14%), cleaner plaza air, and safer walking space; its limitation is that peer towns may differ in public-transit options and that the claim ignores curbside access and side-street traffic spillover. The Counterclaim's strength lies in spotlighting real accessibility needs for older and disabled riders plus morning freight logistics; its limitation is that it assumes an all-or-nothing ban rather than testing timed morning delivery windows or dedicated ADA drop-off zones at plaza corners. Weighing strengths and weak spots on BOTH sides moves debate from shouting matches toward smarter solutions.",
    guided: {
      prompt: "Using the Oak Street Civic Debate Brief, which evaluation fairly states a strength and a limitation of BOTH the claim and the counterclaim?",
      choices: [
        "The Claim carries no limitations because 14% peer sales growth prevents side-street spillover, while the Counterclaim raises minor delivery worries",
        "The Claim shines on air and sales yet misses ADA access; the Counterclaim nails deliveries and mobility yet assumes zero timed-loading compromises",
        "Both arguments remain unusable in civic deliberation because peer-town sales averages and wholesale truck logs cannot be weighed side by side",
      ],
      correct: 1,
      hint: "Identify one real asset and one real blind spot for the Downtown Walking Coalition, then do the exact same for the Delivery & Accessibility Alliance.",
    },
    practice: {
      prompt: "A sixth-grade team argues that middle schools should shift morning start times from 7:45 a.m. to 8:30 a.m. based on pediatric sleep studies. Which counterclaim is the strongest, most fair-minded opposing position to develop alongside their claim?",
      choices: [
        "Later start times could strain tiered bus routes, raise transit costs, and disrupt family childcare or sports",
        "Pediatric sleep researchers rarely include middle-school students, so teen sleep surveys carry little weight",
        "Keeping 7:45 a.m. guarantees every student finishes afternoon homework earlier regardless of bus route length",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each statement in a debate over charging a 10-cent fee on single-use plastic shopping bags as a claim strength, claim limitation, counterclaim strength, or counterclaim limitation.",
      pairs: [
        ["'Cities using 10-cent bag fees documented 60%–75% drops in plastic litter caught in storm drains'", "Strength of the fee claim"],
        ["'Reusable cotton totes require many reuses before offsetting their higher manufacturing footprint'", "Limitation of the fee claim"],
        ["'Per-bag charges take a larger share of weekly grocery budgets for low-income households without free reusable-bag distribution'", "Strength of the opposing counterclaim"],
        ["'Opposing the fee assumes families cannot receive free durable bags through SNAP or neighborhood distribution programs'", "Limitation of the opposing counterclaim"],
      ],
    },
    check: {
      prompt: "Why does steel-manning a counterclaim—building the strongest honest version of the opposing view rather than an easy straw-man—improve a student's own inquiry?",
      choices: [
        "It requires the writer to discard their original claim immediately even when strong sources still support it",
        "It pads short essays with competing quotations so readers focus less closely on the writer's own evidence",
        "It stress-tests your claim against real objections and often uncovers compromises addressing valid limits",
      ],
      correct: 2,
    },
    reteach:
      "Put every debatable issue on a four-box Courtroom Sheet: Top-Left = Claim + Best Proof; Bottom-Left = Where Claim Wobbles; Top-Right = Fair Counterclaim + Best Proof; Bottom-Right = Where Counterclaim Wobbles. Never write a silly caricature in Top-Right—ask 'What would a smart, caring neighbor who disagrees with me actually say?' Filling all four boxes honestly shows you understand the whole problem, not just one slogan.",
    transfer: {
      setting: "Public library board listening session",
      prompt: "A town debates extending public library hours until 8:00 p.m. on weeknights instead of opening on Sunday afternoons. Supporters cite working families needing evening homework computers; opponents cite seniors and weekend caregivers relying on Sunday reading rooms. Which balanced framing weighs both sides?",
      choices: [
        "Conclude evening hours outrank weekends completely because Sunday patrons rarely use public study computers",
        "Weigh weekday homework gains against lost Sunday access—and check hourly door counts and staff budgets next",
        "Treat both proposals as identical because library cardholders adjust smoothly regardless of posted opening days",
      ],
      correct: 1,
    },
    show: {
      prompt: "A history seminar debates: 'Did Qin Shi Huang's standardization of weights, coinage, axle widths, and script (221–210 BCE) benefit China overall?' Which response develops BOTH a claim and a counterclaim while noting strengths and limitations of each?",
      choices: [
        "Claim: shared standards boosted trade for centuries (misses human toll); Counterclaim: forced labor and censorship brought revolt (misses Han continuity)",
        "Claim: Qin Shi Huang's standards unified commerce with zero worker hardship; Counterclaim: the Qin Dynasty never actually unified coins, roads, or writing",
        "Because historians still debate Qin rule using ancient chronicles, no balanced claim or counterclaim can be built from surviving archaeological or textual sources",
      ],
      correct: 0,
      rubric: {
        what: "developing a supported claim and fair counterclaim while evaluating strengths and limitations of both",
        notYet: "Presents only one side or uses an exaggerated, unfair straw-man caricature instead of an honest counterclaim.",
        partly: "States both a reasonable claim and a fair counterclaim but omits explicit strengths or limitations for one or both sides.",
        yes: "Develops both a well-supported claim and a strong counterclaim while weighing concrete strengths and limitations of each side.",
      },
    },
  },

  "c3.6.d3.src.1": {
    materials: "source-gathering checklist (origin, authority, structure, context, corroboration) and 1906 earthquake research folder",
    stimulus:
      "Candidate Sources — Inquiry: 'How did San Francisco residents and public agencies organize emergency shelter and food after the April 18, 1906 earthquake?'\n• Source A: Official U.S. Army & Red Cross Relief Ledger (May–July 1906) listing camp counts, tent sites in Golden Gate Park, and daily bread-and-water rations across 21 refugee camps.\n• Source B: Letter from Chinatown merchant Lee Wong to a relative in Portland (May 2, 1906) describing family relocation, mutual-aid kitchens, and disputes with city officials over relocating Chinatown.\n• Source C: Anonymous 2023 social-media thread claiming 'nobody received any tents for six months' with zero cited archives or dates.\n• Source D: California Geological Survey Centennial Map & Report (2006) plotting firebreak zones alongside 1906 relief camp locations using archival records.",
    teach:
      "Gathering research is NOT typing a topic into a search box and copying the top three links. C3 researchers gather deliberately from MULTIPLE sources guided by five filters: (1) ORIGIN (who produced it and when?), (2) AUTHORITY (what direct expertise, eyewitness standing, or archival verification backs the creator?), (3) STRUCTURE (does its format—ledger, personal letter, GIS map, peer-reviewed report—deliver needed details?), (4) CONTEXT (under what conditions was it made?), and (5) CORROBORATIVE VALUE (does it cross-check or complement your other sources?). In our 1906 San Francisco folder, combining Source A (official quantitative relief camp data), Source B (an eyewitness community perspective capturing experiences official ledgers may smooth over), and Source D (an authoritative geological-historical spatial map) yields strong corroboration—while Source C is rejected for lacking origin, authority, and verifiable proof.",
    guided: {
      prompt: "Using the five source-gathering criteria on the 1906 San Francisco candidate list, which set of sources should a researcher gather and why?",
      choices: [
        "Gather Source C alone because brief modern social-media summaries distill relief complaints faster than ledgers",
        "Gather Source A alone because official Army camp totals remove any need for personal merchant letters or maps",
        "Gather Sources A, B, and D—combining official data, an eyewitness letter, and a vetted map while cutting Source C",
      ],
      correct: 2,
      hint: "Look for the set that rejects the anonymous unverified post while combining complementary structures—official counts, personal community letter, and vetted map.",
    },
    practice: {
      prompt: "You are researching how removing an obsolete 1912 mill dam affected river salmon recovery in your state. You already have a state Department of Fish & Wildlife five-year fish-ladder count table. Which SECOND source adds the highest corroborative value and complementary structure?",
      choices: [
        "A second fishing blog post that republishes the exact same state Fish & Wildlife table without added fieldwork",
        "An independent university riverbed ecology study paired with local tribal fishery interviews from the same basin",
        "An anonymous online news comment section estimating salmon counts based on weekend sightings from one bridge",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each research-gathering question to the C3 source criterion it applies (origin, authority, structure, context, or corroborative value).",
      pairs: [
        ["'Does the author hold direct eyewitness experience, formal scientific credentials, or vetted archival citations?'", "Authority"],
        ["'Does this document's table, map, or personal-letter format supply concrete details our other sources lack?'", "Structure"],
        ["'Do two independent archives—such as a Red Cross ledger and a merchant's letter—confirm or complicate each other?'", "Corroborative value"],
        ["'What emergency pressures or political conflicts surrounded the week this document was written?'", "Context"],
      ],
    },
    check: {
      prompt: "A student gathers four websites that all repeat the exact same unsourced statistic word for word from one original blog post and writes, 'Four sources corroborate my number!' What went wrong with the student's corroboration check?",
      choices: [
        "Repeating one origin across four copies is echoing, not independent corroboration across vetted records",
        "Finding identical figures on four separate websites confirms that an unsourced claim passed peer review",
        "True historical corroboration occurs only when two independent archives directly contradict each other",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'OASCC' backpack check before packing any source into your research notes: Origin (where did it start?), Authority (why trust this maker?), Structure (does a map, table, primary letter, or vetted report fit my question?), Context (when and under what pressures was it created?), and Corroboration (does it independently confirm or add a needed angle to my other sources?). Two independent, complementary, well-vetted sources beat ten echoed rumors every single time.",
    transfer: {
      setting: "Neighborhood flood-history briefing",
      prompt: "Your civic team investigates why Elm Creek flooded downtown basements in 1996 and 2019. Which gathered source trio best balances origin, authority, structure, context, and corroboration?",
      choices: [
        "Three re-uploaded clips of the exact same 2019 smartphone video recorded from one downtown highway bridge",
        "One unsigned neighborhood bulletin-board post paired with two historical-fiction stories about creek floods",
        "Weather Service rainfall logs (1996 & 2019), county storm-drain maps, and interviews with veteran merchants",
      ],
      correct: 2,
    },
    show: {
      prompt: "To investigate 'How did medieval West African gold-and-salt trade shape daily life in Djenné and Timbuktu?', a researcher can pick three sources from four candidates: (1) a 14th-century Arabic geographer's travel account, (2) a university archaeology team's excavation report of Djenné market weights and house floors, (3) a 2022 history museum's annotated map of Saharan caravan wells, and (4) an unattributed quiz-flashcard website with no citations. Which selection and rationale best demonstrate skilled gathering?",
      choices: [
        "Pick only the flashcard site and museum map because medieval Arabic texts and excavation reports are dense",
        "Pick (1), (2), and (3)—eyewitness text, archaeology, and vetted map corroborate each other—and drop (4)",
        "Pick all four sources equally because online study flashcards carry the same authority as excavation reports",
      ],
      correct: 1,
      rubric: {
        what: "gathering relevant multi-source information guided by origin, authority, structure, context, and corroborative value",
        notYet: "Collects anonymous or duplicated claims without checking creator authority, origin, or independent corroboration.",
        partly: "Chooses reputable sources but relies on only one source type or does not explain how sources independently corroborate each other.",
        yes: "Selects multiple independent, authoritative sources of complementary structures and explains their contextual and corroborative value.",
      },
    },
  },

  "c3.6.d3.src.2": {
    materials: "intended-use credibility matrix (high credibility for Use X / low credibility for Use Y) and primary/media source cards",
    stimulus:
      "Credibility-for-Use Test Deck — Three Sources Under Review\n• Source 1 (1896 'League of American Wheelmen' Editorial): Passionate magazine essay by bicycle-club leaders urging county officials to pave muddy rural wagon roads for safer cycling.\n• Source 2 (Aristophanes' Play 'The Wasps', Athens, 422 BCE): A comic stage satire exaggerating Athenian jury-court habits to make theater audiences laugh.\n• Source 3 (Municipal Restaurant Inspection Portal, Oct. 2025): Dated health-department sanitation scores logged by licensed inspectors using public state standards.",
    teach:
      "Credibility is NOT a permanent 'green check' or 'red X' stamped on a source forever—credibility depends on RELEVANCE and INTENDED USE. Read Source 1 in our test deck: is an 1896 bicycle-club editorial credible evidence for calculating exact county road-repair costs? NO—it is an advocacy pitch, not an accounting ledger. Yet is that exact same editorial HIGHLY credible evidence for showing what arguments early cyclists used to lobby for paved roads? YES! Look at Source 2: Aristophanes' comedy 'The Wasps' is poor evidence for exact Athenian courtroom statutes, yet strong evidence for what political jokes resonated with Athenian theatergoers in 422 BCE. Judging credibility means matching the source's intended purpose to the exact job you are asking it to perform.",
    guided: {
      prompt: "Applying relevance and intended use to Source 1 (1896 bicycle-club editorial) in the Test Deck, for which research task is it MOST credible?",
      choices: [
        "Documenting the civic arguments organized cyclists used to press 1890s counties for paved roads",
        "Measuring the exact tons of crushed gravel each county highway department spread during 1896",
        "Establishing that rural wagon farmers unanimously endorsed every road-tax bill backed by bike clubs",
      ],
      correct: 0,
      hint: "Match the editorial's persuasive purpose—lobbying for paved roads—to the question that purpose directly answers.",
    },
    practice: {
      prompt: "A student researching ancient Athens cites Aristophanes' comedic stage play 'The Wasps' (422 BCE) to claim that 'Athenian jurors spent literally every waking hour screaming at defendants inside cages.' Why is the source low in credibility for that specific intended use?",
      choices: [
        "Ancient Athenian comic play scripts vanished before scholars could verify their original festival dates",
        "Theater audiences in 422 BCE had little familiarity with Athenian jury trials or civic courtroom norms",
        "Satirical comedy exaggerates for laughs, making it credible for cultural satire—not literal court statistics",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each source to the specific research use for which it holds HIGH credibility (rather than a use that stretches beyond its purpose).",
      pairs: [
        ["An 1885 railroad company's glossy brochure promising 'mild winters and instant riches' in Dakota Territory", "Credible for studying how land promoters marketed western migration"],
        ["Municipal Health Department restaurant inspection logs (Oct. 2025)", "Credible for tracking documented kitchen sanitation compliance"],
        ["A diner's enthusiastic online review praising a restaurant's spicy noodle broth", "Credible for gauging customer flavor impressions, not official sanitation safety"],
        ["A city council member's campaign flyer highlighting park renovations", "Credible for documenting what accomplishments the candidate chose to emphasize to voters"],
      ],
    },
    check: {
      prompt: "Why is a privately funded beverage company's glossy infographic claiming 'Sugary sports drinks double homework focus' low in credibility for a middle-school health claim, even if the graphic looks polished and cites one tiny company-run survey?",
      choices: [
        "Any digital infographic displaying colorful bar charts is automatically banned from classroom research",
        "Commercial profit motives and weak testing make it credible as ad rhetoric, not neutral nutrition science",
        "Federal food rules forbid beverage manufacturers from printing nutrition panels on commercial drink bottles",
      ],
      correct: 1,
    },
    reteach:
      "Before trusting or tossing any source, ask the 'Right Tool for the Job' question: 'What was this made to DO, and does that match what I am trying to PROVE?' A hammer is awesome for driving nails and terrible for tightening screws; similarly, a promotional brochure is awesome for studying marketing rhetoric and terrible for neutral rainfall data; a satirical play is awesome for studying cultural humor and terrible for legal statistics. Credibility always lives in the fit between the source's intended use and your exact claim.",
    transfer: {
      setting: "Consumer media-literacy check",
      prompt: "Your science-civics group evaluates a battery maker's press release announcing a new electric bus fleet alongside a state transit agency's independent one-year winter mileage audit. For testing real winter range performance, which credibility judgment is right?",
      choices: [
        "The state audit is more credible for real winter range, while the press release documents launch claims",
        "The battery maker's press release is more credible for winter range because marketing teams publish first",
        "Neither report holds research credibility because public transit agencies and private firms both cite data",
      ],
      correct: 0,
    },
    show: {
      prompt: "A class studies the 1930s Great Depression using (A) a 1933 newspaper political cartoon mocking bank failures and (B) Federal Reserve monthly bank-closure statistics from 1929–1933. Which evaluation best assesses their credibility by relevance and intended use?",
      choices: [
        "The 1933 newspaper cartoon holds zero historical value because illustrations reflect bias rather than ledgers",
        "Federal Reserve tables excel for tracking public satire while cartoons excel for auditing bank dollar losses",
        "Federal Reserve logs excel for bank-closure scale, while the 1933 cartoon excels for public anger and symbols",
      ],
      correct: 2,
      rubric: {
        what: "evaluating a source's credibility relative to its relevance, purpose, and specific intended use",
        notYet: "Labels sources simply '100% trustworthy' or 'completely fake' without tying credibility to purpose or research use.",
        partly: "Identifies a creator's bias or purpose accurately but does not explain what specific research question the source CAN still credibly inform.",
        yes: "Evaluates credibility precisely by matching each source's relevance, origin, and intended purpose to what it can—and cannot—credibly establish.",
      },
    },
  },

  "c3.6.d4.act.6": {
    materials: "three-scale concentric map (local / regional / global), four-lens cards (economic, geographic, civic, historical), and e-waste case dossier",
    stimulus:
      "Multi-Scale, Multi-Lens Case — Electronic Waste (E-Waste) Over Time\n• Local Scale (Oakridge Middle School & Town): Every three years, families and schools replace cracked tablets and chargers; many land in household trash bins because the nearest free e-waste drop-off sits 12 miles away.\n• Regional Scale (County & State): County landfills face heavy-metal leachate risks (lead, cadmium) and rising recycling-contract fees, while state lawmakers debate 'right-to-repair' rules and manufacturer take-back fees.\n• Global Scale (Transnational Flows): Discarded devices from wealthy markets are exported across oceans—some legally refurbished, others dismantled informally in West African and South Asian yards where workers face toxic fumes while recovering copper and gold.\n• Historical Shift: Device replacement cycles shrank from 15+ years for 1970s repairable appliances to 2–4 years for sealed-battery electronics.",
    teach:
      "Big civic problems almost never sit neatly inside one zip code or one academic subject. C3 problem analysis looks through MULTIPLE DISCIPLINARY LENSES (historical, geographic, economic, civic) across THREE SCALES (local, regional, global) over time—including why the problem is stubborn to solve. Trace e-waste in our dossier: Historically, sealed designs shrank product lifespans from 15 years to 2–4 years; Economically, cheap replacement often undercuts repair wages and exports hidden disposal costs; Geographically, discarded electronics flow along global shipping networks from high-consumption towns to lower-wage dismantling hubs; Civically, patchwork city rules and uneven international enforcement make solutions tricky. Seeing all three scales and four lenses together prevents tiny bandage fixes that miss the root system.",
    guided: {
      prompt: "Using the E-Waste Multi-Scale Dossier, how do economic, geographic, civic, and historical lenses work together to explain why discarded school tablets connect to overseas dismantling yards?",
      choices: [
        "Shorter lifespans (history) and cheaper swaps (economics) feed discards across patchy laws (civics) and shipping lanes (geography)",
        "Discarded school tablets remain contained inside local county bins without entering interstate recycling contracts or ocean freight",
        "A single geographic map explains e-waste fully because repair pricing, product design history, and take-back laws play minor roles",
      ],
      correct: 0,
      hint: "Link all four clues in the dossier: 1970s-vs-today lifespans, repair vs. disposal prices, state/local policy gaps, and ocean export flows.",
    },
    practice: {
      prompt: "Analyze urban freshwater scarcity across three scales and multiple lenses. Which summary accurately integrates local, regional, and global dimensions alongside key challenges?",
      choices: [
        "Freshwater shortages stem solely from household faucet habits apart from regional basin compacts, farm trade, or shifting snowpacks",
        "Local leaks strain city budgets, regional farms and towns contest shrinking basins, and warming snowpacks plus food trade reshape global supply",
        "Desalinated ocean water can replace inland river basins immediately across every continent without regional treaties or energy trade-offs",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each analytical insight about declining monarch-butterfly and pollinator habitats to the disciplinary lens it applies.",
      pairs: [
        ["Comparing 1950s hedgerow-lined family farms with modern consolidated fence-to-fence monoculture fields", "Historical lens (change over time)"],
        ["Mapping how herbicide-cleared Midwest milkweed corridors link to mountain winter forests in Michoacán, Mexico", "Geographic lens (spatial connection across scales)"],
        ["Examining farm input prices, crop insurance incentives, and retail demand for blemish-free produce", "Economic lens (incentives and trade-offs)"],
        ["Evaluating municipal native-lawn ordinances, state highway wildflower programs, and cross-border conservation accords", "Civic lens (laws and public governance)"],
      ],
    },
    check: {
      prompt: "Why do civic researchers find that tackling a multi-scale problem like plastic ocean pollution or e-waste is far more challenging than solving a single-building school rule?",
      choices: [
        "Because middle-school students cannot gather reliable local waste counts inside their own school or town",
        "Because international shipping and manufacturing incentives rarely intersect with municipal landfill budgets",
        "Because causes and costs cross local-to-global borders, requiring aligned buyers, firms, cities, and treaties",
      ],
      correct: 2,
    },
    reteach:
      "Analyze tough real-world issues with a '3×4 Matrix': three rows for Scale (Local → Regional → Global) and four columns for Lenses (History: how did this grow over time? Geography: where does it flow spatially? Economics: what prices and incentives drive it? Civics: what laws or agencies govern—or fail to govern—it?). Filling in even one concrete fact per row and column exposes both hidden causes AND why lasting solutions take coordination across levels.",
    transfer: {
      setting: "Community sustainability summit",
      prompt: "At a summit on rising summer heat stress, one speaker discusses only painting a single school roof white. How can a Grade 6 panelist widen the analysis to regional and global scales using multiple lenses?",
      choices: [
        "Link the school roof to historic canopy gaps across counties, cooling bills, metro zoning, and global emissions",
        "Argue that reflective school roofs offer zero local cooling benefit and cities should pause heat planning",
        "Discuss global temperature averages alone while omitting neighborhood tree cover, bus shade, and energy bills",
      ],
      correct: 0,
    },
    show: {
      prompt: "Fast-fashion textile waste piles up in local charity drop boxes, fills county solid-waste transfer stations, and ships in bulk bales to open-air markets and coastal dumping grounds in Ghana and Chile, while synthetic microfibers enter global waterways—driven by 20-year drops in garment prices and weak cross-border disposal rules. Which analysis best captures this problem across scales, lenses, and barriers?",
      choices: [
        "Fast-fashion waste is strictly a household closet habit solved fully once towns install extra charity drop boxes",
        "Cheap synthetics and global shipping link local bins, county landfills, and overseas dumps across patchy laws",
        "Only port inspectors in Chile and Ghana deal with apparel waste, leaving exporting towns free of landfill costs",
      ],
      correct: 1,
      rubric: {
        what: "using multiple disciplinary lenses to analyze how a problem manifests across local, regional, and global scales over time with its causes and challenges",
        notYet: "Looks at only one scale (such as individual habit) through a single lens and ignores why the problem is hard to solve.",
        partly: "Traces a problem across two scales or two lenses accurately but misses historical context or the structural barriers to addressing it.",
        yes: "Integrates historical, geographic, economic, and civic lenses across local, regional, and global scales while clearly naming causes and challenges.",
      },
    },
  },

  "c3.6.d4.act.7": {
    materials: "civic-capacity & lever-of-power matrix (individual vs. collective, target decision-maker, realistic impact) and case cards",
    stimulus:
      "Action Assessment Dossier — Cutting Exhaust from Idling School Buses & Drop-Off Cars\n• Option 1 (Individual Action): One student walks to school three days a week and asks their own parent to turn off the car engine at pickup.\n• Option 2 (School-Level Collective Action): A student eco-club collects two weeks of air-sensor counts, partners with the bus drivers' union and PTA, and petitions the School Board to adopt a binding 3-minute no-idling policy with clear lane signs and driver training.\n• Option 3 (Overreaching Proposal): One sixth-grade homeroom writes a letter demanding that every automobile manufacturer worldwide stop building gasoline cars by next Tuesday.",
    teach:
      "Caring about a problem is a start, yet effective citizenship requires realistically assessing INDIVIDUAL AND COLLECTIVE CAPACITY—matching your strategy to actual LEVERS OF POWER and weighing plausible outcomes and trade-offs. Compare the three options in our idling dossier: Option 1 (individual habit) builds personal integrity and cuts a small amount of exhaust immediately, yet alone it will not transform an entire pickup line. Option 3 aims far outside a single homeroom's lever of power, burning energy with near-zero realistic effect. Option 2 hits the strategic sweet spot: by pooling student data with allies (drivers' union and PTA) and targeting the exact legal decision-maker holding authority over campus lanes (the School Board), collective action can secure a measurable, lasting rule change across hundreds of vehicles every day.",
    guided: {
      prompt: "Evaluating the three options in the Action Assessment Dossier, why does Option 2 represent the strongest match between collective capacity, lever of power, and realistic outcome?",
      choices: [
        "Option 2 needs minimal data or allies because personal preferences automatically update school-board policies",
        "Option 3 holds stronger leverage because global automakers typically answer single-homeroom deadlines swiftly",
        "Option 2 unites data and allies before the exact authority (School Board) controlling campus pickup lanes",
      ],
      correct: 2,
      hint: "Ask which decision-maker actually holds legal authority over school pickup lanes and which strategy builds real coalition leverage.",
    },
    practice: {
      prompt: "A neighborhood group wants safer crosswalks on a busy state-owned highway running past their public library. City council controls side streets, whereas the State Department of Transportation (DOT) controls signals on state highways. Which civic strategy applies the right lever of power?",
      choices: [
        "Log crossing counts with schools, seek a City Council resolution, and petition the State DOT and state lawmaker",
        "Paint bright unauthorized crosswalk lines on the state highway overnight without notifying traffic engineers",
        "Petition the school board alone to install state-highway traffic signals without contacting State DOT officials",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each civic goal to the lever of power and collective strategy best matched to move it realistically.",
      pairs: [
        ["Adding native pollinator strips along a middle-school courtyard", "Student-PTA proposal presented to the principal and district grounds office"],
        ["Funding a protected bike lane along a city-owned avenue", "Neighborhood coalition testimony during the City Council capital-budget hearing"],
        ["Expanding statewide manufacturer e-waste take-back rules", "Multi-city youth and environmental coalition lobbying state legislators and committee hearings"],
        ["Reducing single-use plastic forks inside one family's packed lunches", "Individual and household purchasing choice"],
      ],
    },
    check: {
      prompt: "When assessing a collective civic strategy, why should students weigh BOTH intended benefits AND potential unintended trade-offs before acting?",
      choices: [
        "Considering trade-offs proves youth coalitions should avoid proposing policy changes to public boards",
        "Addressing costs, worker needs like winter cab heat, and enforcement yields fairer, adoptable policies",
        "Public officials approve student proposals more smoothly when advocates omit budget costs and drawbacks",
      ],
      correct: 1,
    },
    reteach:
      "Run any civic action idea through a three-part 'Power-Match Check': (1) WHO holds the real lever to say 'yes' (principal, city council, transit board, state legislature, consumer market)? (2) WHO can join us to build collective voice (affected neighbors, workers, student clubs, local experts)? (3) WHAT realistic outcome and trade-off will follow? Individual actions spark awareness and build habits; collective strategies aimed at the right lever unlock systemic change.",
    transfer: {
      setting: "Youth coastal-cleanup strategy session",
      prompt: "Middle schoolers pick up 600 foam takeout cups during a single Saturday beach cleanup—only to find 600 more the next month. To move from individual cleanup toward stronger collective impact, which strategic shift makes the best use of civic levers?",
      choices: [
        "Pause litter tallying during cleanups and rely on seasonal offshore tides to disperse shoreline foam waste",
        "Petition one individual boardwalk snack vendor to draft and enforce nationwide federal packaging standards",
        "Tally top litter sources, partner with shops on compostable swaps, and bring data to City Council for a rule",
      ],
      correct: 2,
    },
    show: {
      prompt: "Residents notice storm drains in three riverside neighborhoods clog during heavy rains, flooding sidewalks near a senior center and bus stop. Compare (A) one resident sweeping their own curb alone, (B) a block coalition mapping recurring clog spots with photos, organizing seasonal volunteer adopt-a-drain shifts, and testifying at the City Public Works budget hearing for upgraded catch-basin grates, and (C) emailing the United Nations to sweep Elm Street. Which capacity assessment is most accurate?",
      choices: [
        "Strategy B pairs collective action with the right municipal lever (Public Works), whereas A is tiny and C misses jurisdiction",
        "Strategy C carries the strongest power because United Nations agencies directly schedule city storm-drain crews on Elm Street",
        "Strategy A achieves the same citywide infrastructure upgrade as petitioning Public Works for redesigned storm-drain grates",
      ],
      correct: 0,
      rubric: {
        what: "assessing individual and collective civic capacity by matching strategies to real levers of power and realistic outcomes",
        notYet: "Targets bodies lacking authority over the problem or assumes one individual gesture automatically transforms whole systems.",
        partly: "Identifies a helpful collective action or correct authority figure but overlooks coalition building or realistic trade-offs.",
        yes: "Evaluates individual vs. collective capacity accurately, targets the exact governing lever of power, and weighs realistic outcomes and trade-offs.",
      },
    },
  },

  "c3.6.d4.act.8": {
    materials: "deliberative-procedure protocol card (agenda, speaking turns, evidence weighing, amendment, transparent vote) and civic-budget simulation",
    stimulus:
      "Out-of-School Civic Simulation — Maplewood Community Park Grant ($25,000)\nA neighborhood youth-and-resident council must decide how to allocate a $25,000 city grant for Maplewood Park. Three proposals stand on the table:\n• Proposal 1 ($25,000): Resurface and light the basketball court for evening teen games.\n• Proposal 2 ($25,000): Build an accessible shaded picnic pavilion with wheelchair paths and misting benches for seniors and young families.\n• Proposal 3 (Amended Hybrid, $25,000): Resurface the basketball court ($12,500) AND install accessible paved paths plus a shaded four-table seating shelter ($12,500), pairing with an existing Parks maintenance fund for court lights next spring.",
    teach:
      "Democracy is far more than counting hands at the end of a loud argument—it relies on DELIBERATIVE PROCEDURES that protect fairness before, during, and after a decision in classrooms, schools, and community venues. Genuine deliberation follows clear democratic steps: (1) publish a transparent agenda and invite affected groups in advance; (2) guarantee structured, respectful speaking turns so louder voices never drown out quieter stakeholders; (3) weigh concrete evidence, costs, and minority needs rather than personal insults; (4) test constructive amendments—like Proposal 3 in our Maplewood Park case, which bridges teens' recreation and seniors' accessibility within the $25,000 cap; and (5) record a clear vote or consensus along with follow-through accountability. Good procedures build legitimacy even for participants whose first choice did not win outright.",
    guided: {
      prompt: "In the Maplewood Community Park $25,000 grant deliberation, why do democratic procedures encourage drafting and testing an amended option like Proposal 3 before calling a final vote?",
      choices: [
        "Because democratic council rules ban voting until one neighborhood group drops its recreation proposal",
        "Because deliberation weighs competing needs and budgets to craft compromises serving wider residents",
        "Because grant committees must split public funds equally by lottery without hearing community testimony",
      ],
      correct: 1,
      hint: "Look at how Proposal 3 responds to BOTH Proposal 1 (teens) and Proposal 2 (seniors and wheelchair users) while staying within $25,000.",
    },
    practice: {
      prompt: "During a middle-school student council hearing on changing hallway locker-pass rules, the council president lets four close friends speak for ten minutes each and then immediately calls a voice vote before sixth-grade representatives or students with mobility passes get a turn. Which core democratic procedure broke down?",
      choices: [
        "School bylaws prohibit student council delegates from debating hallway locker procedures during lunch",
        "Informal voice votes carry no standing unless a district superintendent moderates student sessions",
        "Equal speaking turns, stakeholder inclusion, and fair debate before voting broke down, hurting legitimacy",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each civic action during a community or school decision to the democratic deliberative principle it upholds.",
      pairs: [
        ["Posting the park-grant agenda and budget figures one week ahead in English and Spanish", "Transparency and equitable public access"],
        ["Using a timed speakers' queue so teens, seniors, and wheelchair users each have protected floor time", "Fair participation and minority-voice protection"],
        ["Proposing a revised hybrid budget after hearing data on evening court use and shaded seating costs", "Evidence-based compromise and amendment"],
        ["Publishing the final roll-call vote tally and a 60-day construction progress update", "Accountable decision-making and follow-through"],
      ],
    },
    check: {
      prompt: "After a fair, transparent vote in a neighborhood youth council selects Proposal 3 (19 votes to 7), what does democratic civic responsibility ask of both the majority and the minority?",
      choices: [
        "The majority honors minority lighting feedback as it builds, while the minority respects the vote and stays engaged",
        "The majority suspends minority voters from speaking at neighborhood park hearings for the upcoming budget year",
        "The minority rejects the recorded roll-call tally and organizes blockades until Proposal 1 receives full funding",
      ],
      correct: 0,
    },
    reteach:
      "Picture a fair democratic meeting like a well-oiled five-gear clock: Gear 1 = Open Notice (everyone affected knows what is up for decision); Gear 2 = Fair Turns (structured floor rules prevent bullies or cliques from hogging airtime); Gear 3 = Evidence Check (test claims against real budgets and facts); Gear 4 = Amend & Bridge (look for win-win adjustments before forcing an all-or-nothing split); Gear 5 = Transparent Vote & Follow-Up (record the choice cleanly and respect both majority rule and minority rights). Use all five gears in student council, clubs, and neighborhood boards alike.",
    transfer: {
      setting: "Public library teen-zone planning board",
      prompt: "A public library invites twelve middle-schoolers and eight adult patrons to decide how to reorganize a shared mezzanine floor—some want silent study desks, while others want a collaborative board-game and coding space. Which deliberative procedure best resolves this shared-space decision?",
      choices: [
        "Allow whichever five patrons arrive earliest on Monday to reorganize the mezzanine without wider consultation",
        "Review noise logs, hear both groups, test dividers or zoned hours as an amendment, and hold a fair vote",
        "Settle the mezzanine layout privately by coin toss behind the circulation desk without recording public input",
      ],
      correct: 1,
    },
    show: {
      prompt: "Your town is deciding whether to allow leashed dogs inside a historic botanical park or keep the park pet-free while expanding an adjacent off-leash meadow. As youth facilitator of the community listening session, which procedural plan best applies democratic deliberation?",
      choices: [
        "Reserve microphone time strictly for dog owners so the community forum finishes promptly with broad agreement",
        "Skip open public testimony altogether and delegate one staff volunteer to draft a park rule behind closed doors",
        "Share habitat data ahead, give equal turns to all sides, test zoning compromises, and log feedback before voting",
      ],
      correct: 2,
      rubric: {
        what: "applying transparent, equitable, evidence-based deliberative and democratic procedures in school and civic decisions",
        notYet: "Relies on unilateral control, shutting out opposing stakeholders, or deciding without transparent rules or evidence.",
        partly: "Includes voting or open discussion accurately but omits structured fairness, stakeholder inclusion, or compromise/amendment steps.",
        yes: "Designs and applies complete democratic procedures—advance transparency, fair turns, evidence review, constructive amendment, and accountable voting.",
      },
    },
  },

  "c3.6.d4.com.1": {
    materials: "argument-seams checklist (claim, corroborated pillars, acknowledged strength, acknowledged limitation) and rail-trail & Roman-road briefs",
    stimulus:
      "Multi-Source Argument Brief — Should Cedar County Convert the Abandoned 8-Mile River Rail Spur into a Paved Public Greenway?\n• Source 1 (County Health & Recreation Study, 2024): Projects 90,000 annual walking and biking trips linking three underserved riverside towns to downtown jobs and clinics.\n• Source 2 (Regional Trail Economic Audit, 2023): Two neighboring counties saw trail-adjacent cafés and bike shops add 28 part-time jobs after opening similar rail-trails.\n• Source 3 (County Engineer's Cost & Freight Memo, 2025): Estimates $3.2 million for bridge decking and paving, notes two industrial gravel quarries might need future rail access if highway trucking costs spike, and cautions that projected ridership assumes sustained maintenance funding.",
    teach:
      "When you build a formal C3 argument, the strongest papers do NOT hide their weak spots—they 'show their seams' honestly. Constructing an evidence-backed argument means weaving four essential parts into one coherent piece: (1) a crisp, contestable CLAIM; (2) multi-source CORROBORATING EVIDENCE (pairing Cedar County's health projections in Source 1 with neighboring economic audits in Source 2); (3) explicit recognition of where the argument STANDS STRONGEST (clear public-health connectivity and verified regional small-business gains); and (4) candid acknowledgment of the argument's LIMITATIONS (Source 3's $3.2M capital cost, ongoing maintenance needs, and potential future quarry freight trade-offs—perhaps addressed via 'rail-banking' so track corridors stay preserved). Showing your seams proves you evaluated the whole dossier instead of cherry-picking convenient lines.",
    guided: {
      prompt: "Using the Cedar County Rail-Trail Brief, which argument draft best combines multi-source evidence while transparently acknowledging its own strengths and limitations?",
      choices: [
        "Cedar County should build the greenway because Source 1 shows zero upkeep costs and Source 3 says quarries never ship by rail",
        "Back a rail-banked greenway—strong on access and shop jobs (Sources 1–2), while noting $3.2M cost, upkeep, and freight limits",
        "Because Source 3 lists a $3.2M construction estimate, residents lack sufficient proof to argue either for or against the spur",
      ],
      correct: 1,
      hint: "Find the draft that states a clear position backed by Sources 1 and 2 AND honestly names both its strongest points and the real limitations from Source 3.",
    },
    practice: {
      prompt: "A student writes a historical argument claiming 'Roman road networks delivered net economic benefits to provincial towns across Gaul and Britain,' citing excavated trade pottery, milestone inscriptions, and surviving merchant tax logs. Which closing paragraph best acknowledges the argument's limitations without abandoning its claim?",
      choices: [
        "Trade goods strongly support urban market growth, yet surviving sources skew elite and omit peasant labor burdens and wartime seizures",
        "Surviving ceramic jars and milestone stones prove every rural village in Gaul and Britain welcomed imperial road taxes enthusiastically",
        "Because historians possess few peasant diaries from Roman Britain, excavated trade pottery and stone highways hold no evidentiary value",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each passage from a middle-school civic argument on municipal composting to the structural job it performs.",
      pairs: [
        ["'Oakville should launch curbside food-scrap composting across all residential wards by 2027'", "Clear central claim"],
        ["'Sanitation audits show food scraps make up 29% of town landfill weight, while pilot neighborhoods cut tipping fees by 18%'", "Corroborated multi-source evidence"],
        ["'This case rests most firmly on verified municipal landfill-weight data and two full years of local pilot savings'", "Acknowledging the argument's strongest pillar"],
        ["'However, winter bin-freezing complaints in apartment buildings remain under-tested and require a multifamily pilot before citywide rollout'", "Acknowledging the argument's seams and limits"],
      ],
    },
    check: {
      prompt: "Why does acknowledging a genuine gap or boundary in your own argument make city council members or history teachers trust your conclusion MORE rather than less?",
      choices: [
        "It distracts busy council listeners so they spend less time reviewing whether cited figures match archives",
        "It eliminates any requirement to open a policy essay with a clear, contestable central claim or thesis",
        "It proves rigor—showing you weighed real costs and data gaps instead of cherry-picking one-sided lines",
      ],
      correct: 2,
    },
    reteach:
      "Think of a hand-stitched jacket turned inside out so a buyer can inspect the craftsmanship: 'showing your seams' means revealing BOTH your reinforced stitching (your strongest corroborated multi-source proof) AND any thinner fabric (cost assumptions, small samples, or missing viewpoints). Use a quick three-sentence frame: (1) 'The evidence from [Sources A & B] supports [Claim]...' (2) 'This argument stands strongest on [verifiable core proof]...' (3) 'Its main limitation is [concrete boundary/trade-off], which suggests [smart qualification or next check].'",
    transfer: {
      setting: "School district technology-policy brief",
      prompt: "Students argue that their middle school should replace disposable paper handouts with a shared classroom print-plus-digital library, citing district copier bills ($14,000/yr) and teacher workflow surveys. Which seam should they honestly acknowledge in their written argument?",
      choices: [
        "Assert that virtually zero district households encounter home internet gaps or screen-fatigue challenges",
        "Note that while copier savings are solid, families lacking home Wi-Fi or needing paper require print options",
        "Omit the $14,000 copier budget audit so board members evaluate the library plan purely on digital convenience",
      ],
      correct: 1,
    },
    show: {
      prompt: "To argue that 'Ancient Song Dynasty maritime trade transformed coastal Chinese cities into cosmopolitan centers,' you combine (1) Quanzhou harbor stone inscriptions recording Muslim, Hindu, and Christian merchant communities, (2) shipwreck cargo manifests carrying tens of thousands of ceramic bowls, and (3) awareness that inland mountain villages saw far slower commercial change and few poor sailors left written accounts. Which conclusion constructs the strongest argument while showing its seams?",
      choices: [
        "Inscriptions and shipwreck cargos prove lively cosmopolitan ports, while qualifying that records skew elite and miss slower inland villages",
        "Excavated Song porcelain shipwrecks demonstrate that inland highland farm villages also operated cosmopolitan international ocean harbors",
        "Because common merchant sailors left sparse personal letters, Quanzhou stone carvings and ship cargos cannot back any coastal trade claim",
      ],
      correct: 0,
      rubric: {
        what: "constructing a multi-source argument while explicitly acknowledging both its strongest evidence and its limitations",
        notYet: "States an unsupported opinion or cherry-picks sources while pretending zero costs, limits, or gaps exist.",
        partly: "Builds a coherent claim with multi-source evidence but either omits strengths or gives only a vague, unspecific nod to limitations.",
        yes: "Constructs a clear, multi-source evidence-based argument and candidly evaluates both its strongest foundations and its concrete limitations.",
      },
    },
  },

  "c3.6.d4.com.2": {
    materials: "data-backed explanation frame (sequence, mechanism, quantitative data, examples, self-audit) and Venice acqua alta dataset",
    stimulus:
      "Data & Sequence Packet — Why High-Tide Flooding ('Acqua Alta') Intensified in Venice, Italy (1900–2024)\n• Step 1 (Historic Lagoon Setting): Built atop wooden pilings in a shallow Adriatic tidal lagoon, Venice always experienced occasional autumn high tides pushed northward by sirocco winds.\n• Step 2 (Mid-20th-Century Groundwater Pumping): Between 1930 and 1970, mainland industrial factories near Marghera pumped deep aquifer water, causing Venice's ground to sink ~12 cm before pumping bans took effect.\n• Step 3 (Global Sea-Level Rise & Channel Dredging): Adriatic sea levels rose ~15 cm over the 20th century while deeper shipping channels sped storm tides into the lagoon; floods exceeding 110 cm jumped from ~4 times per decade (1920s) to 40+ times per decade (2010s).\n• Data Note: Since late 2020, movable MOSE seafloor floodgates have blocked major surges, though long-term ecological impacts on lagoon marshes and annual maintenance bills (~€60–80 million/yr) remain under study.",
    teach:
      "While an ARGUMENT defends a debatable stance ('Should the county build a trail?'), an EXPLANATION clarifies HOW or WHY a real phenomenon works—carrying readers step by step through logical sequence, causal mechanisms, concrete examples, and solid data while still assessing where the explanation is firm and where evidence remains incomplete. Follow our Venice acqua alta packet: it sequences geographic baseline (shallow lagoon + sirocco winds) → mid-century local subsidence (~12 cm from industrial groundwater pumping) → wider sea-level rise (~15 cm) and dredged channels → verifiable quantitative outcome (110+ cm floods leaping from ~4 to 40+ per decade). And crucially, the final data note audits the explanation's limits: MOSE floodgates are too recent (since late 2020) for decades-long ecological verdict, keeping our explanation grounded and honest.",
    guided: {
      prompt: "Using the Venice Data & Sequence Packet, which draft best builds an explanation with clear sequence, reasoning, concrete data, and honest assessment of strengths and weaknesses?",
      choices: [
        "Venice floods mainly because medieval architects ignored sea tides, and MOSE gates permanently ended every lagoon ecological worry in 2020",
        "Venice's flood history lacks a measurable trend because subsidence, sea-level rise, and storm surges cannot be tracked accurately in centimeters",
        "Lagoon winds, ~12 cm subsidence, ~15 cm sea rise, and dredging lifted 110+ cm floods from ~4 to 40+/decade—with MOSE marsh effects still early",
      ],
      correct: 2,
      hint: "Look for the explanation that links the chronological stages, quotes exact centimeter and decade figures, and notes what post-2020 data cannot yet settle.",
    },
    practice: {
      prompt: "A sixth grader explains why Britain's early Industrial Revolution clustered heavily in northern England around 1760–1830 by sequencing (1) accessible shallow coal seams and iron ore, (2) navigable rivers and newly dug canals cutting coal freight costs by half, and (3) steam-engine adoption in Lancashire cotton mills, supported by cotton-import tonnage tables. Where might a fair self-audit note a weakness in that explanation?",
      choices: [
        "Citing canal freight reductions and cotton tonnage figures clutters historical essays with unnecessary statistics",
        "Strong on coal, canals, and mill data, yet light on global colonial markets and enslaved-labor cotton supplies",
        "Sequencing coal seams beside steam engines shows northern rivers played almost no role in textile milling",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each component of a high-rigor social studies explanation to its concrete example from an explanation of urban heat islands.",
      pairs: [
        ["Clear causal sequence", "First dark asphalt absorbs afternoon sunlight, next heat radiates slowly after sunset, then overnight neighborhood air stays warmer"],
        ["Quantitative supporting data", "Satellite thermal scans show paved downtown wards averaging 4.2°C warmer than tree-lined park wards in July"],
        ["Concrete real-world example", "Replacing a cracked blacktop school parking strip in Ward 2 with permeable pavers and 18 native maples"],
        ["Honest assessment of explanation limits", "Noting that July satellite scans measure surface temperatures rather than indoor apartment air conditions across all four seasons"],
      ],
    },
    check: {
      prompt: "How does a strong social studies EXPLANATION differ from simply dumping a chronological list of five facts with numbers?",
      choices: [
        "It links examples and data through causal sequence while candidly noting where evidence has gaps",
        "It strips away dates and statistical units so readers engage primarily with vivid personal narrative",
        "It trims away every uncertain factor so a complex civic or historical cause appears straightforward",
      ],
      correct: 0,
    },
    reteach:
      "Build every data-carrying explanation with the 'S-E-D-A' blueprint: Sequence (walk Step 1 → Step 2 → Step 3 in clear causal order), Examples (anchor big ideas in real named places like Venice's Marghera pumps or Lancashire's canals), Data (embed verifiable numbers with exact units—cm, %, tons, decades), and Audit (add one candid sentence stating what your data prove firmly AND where measurements are short or incomplete). Readers immediately feel the difference between vague hand-waving and an explanation that carries its own data.",
    transfer: {
      setting: "Regional rail ridership explainer",
      prompt: "You are writing a newspaper explainer on why commuter-train ridership along the Valley Line rose 38% between 2019 and 2024. You sequence (1) 2021 double-tracking that cut delays from 18% to 4%, (2) 2022 student-and-worker pass discounts, and (3) rising downtown parking fees ($9 → $16/day), backed by quarterly transit logs. What audit note best strengthens your explainer's honesty?",
      choices: [
        "State that quarterly transit logs confirm higher parking rates alone caused 100% of the Valley Line ridership climb",
        "Remove the 38% ridership figure and 18%-to-4% delay drop so newspaper readers are not slowed by transit tables",
        "Note that logs confirm the 38% climb after all three shifts, yet rider surveys are needed to weigh each factor's share",
      ],
      correct: 2,
    },
    show: {
      prompt: "Construct a brief explanation of why the Erie Canal shifted U.S. interior grain trade from New Orleans toward New York City between 1825 and 1850 using: (a) 363-mile canal link from Lake Erie to the Hudson River, (b) shipping costs dropping from ~$100 to ~$10 per ton, (c) Great Lakes wheat shipments through Buffalo climbing over 10-fold, and (d) recognition that Mississippi steamboats STILL carried massive southern cotton and western pork cargos. Which draft handles all four pieces best?",
      choices: [
        "Once New York's canal barges began rolling in 1825, Mississippi River steamboats vanished quickly and southern river ports closed",
        "The 363-mile link cut freight from ~$100 to ~$10/ton and surged Great Lakes wheat via Buffalo, while noting Mississippi trade stayed vast",
        "New York City overtook New Orleans primarily because Buffalo sits closer to Atlantic ports by overland wagon road than Louisiana",
      ],
      correct: 1,
      rubric: {
        what: "constructing sequenced, reasoned explanations backed by concrete examples and data while assessing strengths and weaknesses",
        notYet: "Lists disconnected facts without causal sequence, omits data/examples, or exaggerates beyond what the data support.",
        partly: "Provides an accurate causal sequence with some data or examples but omits an honest assessment of where the explanation has gaps.",
        yes: "Builds a clearly sequenced, mechanism-driven explanation grounded in concrete examples and accurate data while candidly evaluating its strengths and limits.",
      },
    },
  },

  "c3.6.d4.com.3": {
    materials: "audience-and-venue adaptation matrix (city council testimony / neighborhood flyer / museum placard / short digital podcast) and crosswalk-audit data",
    stimulus:
      "Core Findings — Sixth-Grade Safe-Crossings Audit (Maple & 4th Street)\n• Key Evidence: 14-day student observation logged 410 middle-school crossings daily; faded crosswalk stripes, 14-second walk signal (too brief for slower walkers and wheelchairs), and 38 near-miss right-turn incidents; city Public Works estimates repainting + retiming to 24 seconds costs ~$1,800.\n• Four Outside Venues:\n  1. City Council 3-Minute Spoken Public Comment (elected councilors & traffic engineer)\n  2. Bilingual Neighborhood Print Flyer (busy parents & local shopkeepers on bulletin boards)\n  3. Interactive Digital Story-Map Webpage (wider regional civic readers & school district families)\n  4. Local Library Community Bulletin Placard (general walking public)",
    teach:
      "Knowing the facts is only half of civic communication—presenting your argument or explanation effectively to OUTSIDE audiences means retuning form, medium, length, and emphasis to fit WHO is listening and WHERE they encounter it, WITHOUT distorting the underlying evidence. Look at our Safe-Crossings Audit: before City Council (Venue 1), you have strictly three spoken minutes with budget decision-makers, so you open with the crisp ask ($1,800 repaint + 24-second signal), cite the 410 daily crossings and 38 near-misses, and hand the clerk a one-page data sheet. For a neighborhood print flyer (Venue 2), busy parents need bold bilingual headlines, a simple visual map of Maple & 4th, and exact hearing date/time—not dense 12-page footnotes. For a digital story-map (Venue 3), interactive pins, short photo captions, and audio narration invite deeper exploration. Same truthful core evidence—smartly tailored to each venue.",
    guided: {
      prompt: "Using the Safe-Crossings Audit findings, which adaptation best fits Venue 1 (a 3-minute spoken public comment to City Council)?",
      choices: [
        "Lead with the $1,800 repaint-and-24-sec ask, cite 410 crossings and 38 near-misses, and file the full tally sheet",
        "Read all 14 days of raw hourly crosswalk tally timestamps aloud until the three-minute council buzzer cuts the mic",
        "Inflate the 38 observed near-misses into 3,800 collisions so councilors prioritize the corner during brief remarks",
      ],
      correct: 0,
      hint: "Match City Council's brief spoken format and budget-making role while keeping every audit number accurate.",
    },
    practice: {
      prompt: "The same student team wants to inform busy parents and local shopkeepers via Venue 2 (a bilingual printed flyer posted at bus stops and cafés). Which design choice adapts the findings most effectively?",
      choices: [
        "Print a 2,500-word single-spaced report in tiny 8-point English prose without a corner map or council date",
        "Swap every safety metric for decorative clip-art borders and omit the Maple & 4th corner to save print space",
        "Pair a bilingual headline, three crisp callouts (410 crossings, 14-sec walk, 38 near-misses), a map, and QR link",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each outside audience and venue to the adapted print, oral, or digital presentation choice that serves it best.",
      pairs: [
        ["3-minute City Council public testimony", "Lead with concrete budget ask, top three verifiable metrics, and printed backup sheet"],
        ["Museum gallery wall placard for passing visitors", "75-word plain-language narrative paired with one sharp archival image and source credit"],
        ["Community digital story-map or short video explainer", "Layered clickable map pins, short captions, accessible transcripts, and narrated walk-through"],
        ["Neighborhood bilingual print flyer", "Scannable bold bullets in community languages, corner map, and clear next civic action step"],
      ],
    },
    check: {
      prompt: "When retuning an evidence-based historical or civic presentation from a formal 6-page research paper to a 90-second digital community podcast clip, what rule must NEVER change even as tone, length, and format adapt?",
      choices: [
        "Audio hosts must read every long academic citation footnote aloud verbatim inside the 90-second episode",
        "Factual accuracy, honest source attribution, and evidence limits stay intact—shorter form never excuses distortion",
        "Brief community podcasts should omit specific dates and local metrics so listeners focus on sound effects",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'V-A-F-T' Dial whenever sharing work outside the classroom: Venue (meeting chamber, bulletin board, museum wall, digital screen), Audience (budget voters, busy parents, curious visitors, peers), Format (oral remarks, scannable flyer, captioned placard, interactive audio/visual), and Truth Lock (numbers, sources, and limits stay 100% honest no matter how short the medium). Retuning the dial lets your research actually reach and move real communities.",
    transfer: {
      setting: "Local historical society digital exhibit",
      prompt: "Your sixth-grade class uncovered forgotten 1912 photos and worker letters from a historic neighborhood brickyard. You have already written a detailed class report; now the historical society invites you to share findings with visiting families on an interactive tablet kiosk. Which adaptation fits this digital venue best?",
      choices: [
        "Pair crisp 1912 photos with brief letter audio, clickable before-and-after maps, and large credited captions",
        "Upload the full 18-page plain-text class report with zero photographs, interactive maps, or menu buttons",
        "Draft fictional dramatic worker speeches to play loudly on loop so the kiosk outshines neighboring exhibits",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student team researched declining honeybee and native-pollinator counts in their county using state extension surveys and park-planting budgets. They must present to TWO outside venues: (A) the County Parks Commission's 4-minute budget hearing and (B) a printed Saturday farmers'-market table handout for home gardeners. Which paired adaptation plan is strongest?",
      choices: [
        "Distribute the identical 10-page budget spreadsheet to both Parks Commissioners and Saturday farmers'-market shoppers without adjustments",
        "Leave county pollinator survey figures out of both venues so listeners focus on flower colors rather than native-plant budgets",
        "Give Parks a 4-minute cost-and-survey brief with a 1-page handout; give market shoppers a scannable 5-plant card with a survey QR",
      ],
      correct: 2,
      rubric: {
        what: "adapting arguments and explanations in form, emphasis, and medium for outside audiences and venues while preserving factual accuracy",
        notYet: "Uses the identical dense format for every venue or distorts facts to grab attention.",
        partly: "Adjusts tone or length for an outside audience but misses key audience priorities, accessibility, or medium strengths.",
        yes: "Skillfully adapts structure, medium (print, oral, digital), and evidence emphasis to match specific outside audiences and venues with full factual fidelity.",
      },
    },
  },

  "c3.6.d4.com.5": {
    materials: "explanation-frame diagnostic checklist (sequence, causal bridges, evidence placement, unstated leaps) and draft critique excerpts",
    stimulus:
      "Draft Student Explanation — 'Why Ancient River Civilizations Built Written Records'\n(Sentence 1) Cuneiform clay tablets in Mesopotamia survived for thousands of years because baked clay does not rot easily. (Sentence 2) Therefore, every ancient empire automatically created democratic courts. (Sentence 3) Long before clay tablets existed, villages dug irrigation ditches along the Tigris and Euphrates, producing surplus barley that grew cities and required tracking grain taxes and trade debts. (Sentence 4) A census from 2020 shows millions of people still live near rivers today.",
    teach:
      "Before revising a piece of writing—or trusting someone else's explanation—you need to inspect its structural FRAME: order of steps, placement of evidence, causal links, and hidden logical leaps. Put our 4-sentence Draft Explanation under an X-ray! Look at three structural flaws in its frame: (1) SCRAMBLED SEQUENCE—Sentence 3 explains the earliest cause (irrigation → surplus → record-keeping need), yet sits buried AFTER Sentence 1's clay-preservation detail instead of opening the chain; (2) UNSTATED LOGICAL JUMP—Sentence 2 leaps out of nowhere from 'baked clay survived' to 'every ancient empire created democratic courts,' a claim unsupported by any link or evidence; and (3) MISPLACED/OFF-FRAME EVIDENCE—Sentence 4 drops a 2020 river-population figure that fails to explain ancient record-keeping at all. Critiquing the frame pinpoints exactly how to rebuild an explanation so every sentence carries load.",
    guided: {
      prompt: "Inspecting the structural frame of the Draft Student Explanation in the stimulus, which critique diagnoses its three main structural breakdowns accurately?",
      choices: [
        "Sentence 3's early cause sits out of order, Sentence 2 leaps to democratic courts, and Sentence 4 adds off-topic 2020 data",
        "The draft frame works cleanly because placing causes in Sentence 3 and leaping to modern censuses adds reader suspense",
        "The sole structural error is mentioning clay tablets in Sentence 1, which belongs outside any explanation of early writing",
      ],
      correct: 0,
      hint: "Check each sentence's job: Where did the earliest cause get buried? What unproved jump happens in Sentence 2? Does Sentence 4 support ancient writing?",
    },
    practice: {
      prompt: "Read this draft explanation: '1. In 1869, crews drove the Golden Spike completing the First Transcontinental Railroad. 2. Freight rates for western timber and cattle dropped sharply, linking Pacific ports to eastern factories. 3. Consequently, ancient Egyptian pharaohs shipped papyrus faster along the Nile. 4. Before 1869, cross-country overland mail and freight took months by wagon or sea.' Which structural revision fixes BOTH frame defects?",
      choices: [
        "Retain Sentence 3 for historical variety and move Sentence 2 ahead of Sentence 1 so freight effects come first",
        "Move Sentence 4 first for the pre-1869 baseline, follow with Sentences 1 and 2 in order, and cut Sentence 3",
        "Cut Sentences 1 and 2 altogether so the explanation relies solely on pre-1869 wagons and Egyptian papyrus",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each structural defect found while critiquing a social studies explanation to its precise frame diagnosis.",
      pairs: [
        ["Starting with the final effect, jumping back to the earliest cause in paragraph three, then skipping forward again", "Scrambled causal sequence"],
        ["Jumping from 'Harbor tolls rose 10%' straight to 'Therefore the entire empire collapsed' without intermediate steps", "Unsupported logical leap (missing causal bridge)"],
        ["Dropping a detailed rainfall table into the conclusion without a single sentence connecting it to earlier claims", "Orphaned or misplaced evidence"],
        ["Including three sentences about a famous ruler's childhood pet inside an explanation of maritime trade winds", "Off-frame irrelevant digression"],
      ],
    },
    check: {
      prompt: "A classmate writes an explanation of why monsoon winds shaped medieval Indian Ocean trade: Paragraph 1 explains seasonal summer-northeast/winter-southwest wind reversals; Paragraph 2 cites an unlabeled bar chart of modern airline passenger totals; Paragraph 3 explains how dhow sailors timed round-trip voyages between East Africa and India around those wind shifts. Which structural critique is most targeted and helpful?",
      choices: [
        "Retain the modern airline bar chart in Paragraph 2 because visual passenger graphs improve medieval trade essays",
        "Remove Paragraphs 1 and 3 because monsoon wind explanations should avoid referencing East African port calendars",
        "Paragraphs 1 and 3 flow logically, but Paragraph 2's airline chart breaks frame—swap in historical monsoon logs",
      ],
      correct: 2,
    },
    reteach:
      "Critique any explanation's architecture using four 'Frame Checks'—just like inspecting a house before moving in: (1) ORDER CHECK—do baseline context and causes arrive BEFORE effects? (2) BRIDGE CHECK—does every 'therefore' or 'because' have a real step connecting A to B, with zero sudden leaps? (3) EVIDENCE-PLACEMENT CHECK—does every example or statistic sit right beside the exact point it proves, with a sentence tying it in? (4) TRIM CHECK—does any off-topic sentence wander outside the frame? Spotting those four flaws turns messy drafts into crisp, persuasive explanations.",
    transfer: {
      setting: "Peer-editing civic brief",
      prompt: "A teammate's draft explaining why a neighborhood corner floods reads: '(A) Replacing the gravel lot with sealed asphalt doubled storm runoff speed. (B) That is why the town should install extra bleachers at the eastern baseball field. (C) Before 2018, rainwater soaked slowly into the unpaved corner lot. (D) City engineers logged four curb-overtopping storms since 2019.' Which structural advice repairs the frame cleanly?",
      choices: [
        "Keep Sentence B as the concluding takeaway and remove Sentence D so the brief avoids city engineering tallies",
        "Order C (pre-2018 baseline) → A (asphalt runoff cause) → D (post-2019 storm proof), and cut Sentence B's leap",
        "Open with Sentence D, follow immediately with Sentence B, and omit how asphalt changes rainwater absorption",
      ],
      correct: 1,
    },
    show: {
      prompt: "Critique this draft explanation of why ancient Timbuktu became a famed center of Islamic scholarship: '(1) Manuscripts in astronomy, law, and medicine sold for higher prices than gold dust in 16th-century Timbuktu markets. (2) Therefore, Timbuktu had the coldest winter climate in West Africa. (3) Situated where trans-Saharan camel routes met Niger River canoes, Timbuktu attracted wealthy caravan trade whose taxes funded Sankoré schools and visiting scholars. (4) Modern smartphones store thousands of digital books.' Which critique best diagnoses the frame and specifies the repair?",
      choices: [
        "Sentences 1 through 4 already follow an ideal causal sequence and require zero cuts, bridges, or reordering",
        "Cut Sentence 3 completely because river-and-caravan location does not connect to trade revenue or Sankoré schools",
        "Lead with Sentence 3 (trade crossroads cause), follow with Sentence 1 (book-market proof), and cut leaps 2 and 4",
      ],
      correct: 2,
      rubric: {
        what: "critiquing an explanation's structural frame—sequence, causal bridges, evidence placement, and logical leaps—and specifying targeted repairs",
        notYet: "Comments only on surface spelling or calls a disorganized draft fine without spotting scrambled sequence, misplaced evidence, or logical jumps.",
        partly: "Identifies one structural flaw (such as an off-topic sentence) while missing a sequence problem or an unsupported causal leap.",
        yes: "Accurately diagnoses sequence errors, misplaced or irrelevant evidence, and unstated leaps in an explanation's frame and proposes clear structural repairs.",
      },
    },
  },
};
