/**
 * Wave 4 lesson sources — Social Studies Grades 9–12 Part B (`social-studies-g9b`, Chrono).
 *
 * Covers 43 Grades 9–12 C3 Social Studies skills across economics (3), geography in
 * social studies (12), history (17), and inquiry & sources (11). Compiles with
 * `social-studies-g9a` into `social-studies-g9-lessons-fall-2026`. Authored with
 * authentic high-school primary-source dossiers, GIS/spatial datasets, policy cost-benefit
 * models, historiographic debates, civic deliberation briefs, balanced 0/1/2 keys, and
 * full R11–R15 compliance.
 */

export const lessons = {
  // =========================================================================
  // ECONOMICS (3 skills)
  // =========================================================================

  "c3.9-12.d2.eco.7": {
    materials: "policy cost-benefit ledger, port-emissions case dossier, and marginal social surplus balance chart",
    stimulus:
      "Policy Appraisal — Valverde Harbor Marine Fuel Rule\n• Unregulated Baseline: Cargo vessels burn high-sulfur bunker fuel, causing $48 million/year in regional respiratory healthcare costs and $12 million/year in coastal orchard crop damage ($60 million/year in external harm).\n• Option A (Mandatory Scrubbers & Low-Sulfur Fuel): Cuts external health and crop harm by $52 million/year. Compliance equipment and cleaner fuel cost shipping lines $34 million/year, plus $4 million/year in port inspection overhead ($38 million/year total cost).\n• Option B (Full Cargo-Ship Ban): Eliminates all $60 million/year in harbor sulfur harm, but forces regional freight onto long-haul diesel trucks and diverts trade, costing $190 million/year in logistics losses and lost dock wages.",
    teach:
      "Economists evaluate a public rule not by asking whether a market imperfection exists, but by comparing the total measurable gains of intervention against the full compliance, enforcement, and opportunity costs relative to the unregulated baseline. In the Valverde Harbor dossier, unregulated shipping imposes $60 million per year in unpriced external damages on downwind residents and growers. Option A requires $38 million per year in combined carrier compliance and inspection spending while preventing $52 million per year in external damage, yielding a positive net social gain of $14 million annually. By contrast, Option B eliminates the final $8 million of residual harm at an additional $152 million in lost trade and freight disruption, producing a $130 million net social loss. A policy improves a market outcome only when its incremental public benefits outweigh both private compliance costs and administrative burdens.",
    guided: {
      prompt: "Using the Valverde Harbor policy appraisal, why does Option A outperform both the unregulated baseline and Option B on a benefit-cost standard?",
      choices: [
        "Option A trims $52 million in external harm for $38 million in total cost, yielding a $14 million annual net gain",
        "Option A erases all $60 million in port pollution while keeping regional shipping lines completely free of expenses",
        "Option A avoids every inspection cost so harbor officials can spend the entire $48 million health budget on docks",
      ],
      correct: 0,
      hint: "Subtract total compliance plus enforcement costs from the prevented external damages for Option A, then compare that net figure with Option B.",
    },
    practice: {
      prompt: "A county watershed board weighs a stormwater runoff fee on large parking lots ($9 million/year in permeable-paving retrofits and monitoring, preventing $15 million/year in flood claims and water-treatment bills) against banning all new paved lots ($42 million/year in lost commercial tax base to save $17 million/year in runoff costs). Which policy passes a net-benefit test?",
      choices: [
        "Banning all new paved lots, because preventing $17 million in runoff outweighs every other municipal goal",
        "The stormwater runoff fee, because its $15 million in prevented flood and treatment costs exceeds its $9 million burden",
        "Neither option, because private lot owners should never face fees for runoff that flows into public streams",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each line item from a municipal transit-electrification appraisal into the benefit-cost category it represents.",
      pairs: [
        ["$6.4 million/year fewer asthma emergency visits near bus depots", "Social benefit reducing external harm"],
        ["$11.2 million/year for battery-bus leases and depot high-voltage chargers", "Direct compliance and capital cost"],
        ["$900,000/year for city auditing staff tracking charger reliability", "Public administrative cost"],
        ["$4.8 million/year saved on diesel purchases and brake maintenance", "Operating cost savings benefit"],
      ],
    },
    check: {
      prompt: "A state rural-broadband auction spends $28 million in public funds (including $3 million in tax-collection deadweight loss and $2 million in agency administration) to connect 14,000 households, generating $41 million in verified telehealth, schooling, and remote-earnings gains. How should an analyst judge this intervention?",
      choices: [
        "Reject the auction because any positive administrative overhead proves public policy cannot beat private markets",
        "Approve the auction only if broadband providers agree to donate the $28 million directly back to state schools",
        "Judge the auction net-positive because its $41 million in verified gains exceeds its $28 million total social cost",
      ],
      correct: 2,
    },
    reteach:
      "Think of policy evaluation like testing a medical treatment against doing nothing and against overly aggressive surgery. Leaving a market failure untouched carries real costs—polluted air, under-supplied rural infrastructure, or unsafe products—yet government intervention also consumes real resources: business compliance outlays, agency budgets, and reduced trade. Line up three columns for every proposal: baseline harm without action, gains achieved by the rule, and total costs imposed by the rule. Only when the gain column beats the total-cost column does the rule improve overall welfare compared with the unregulated market.",
    transfer: {
      setting: "Regional air quality hearing",
      prompt: "At a county air-board hearing, engineers present two plans for aging brick-kiln boilers: a $12 million catalytic-filter grant cutting $21 million in clinic and building-soot damages, or an immediate kiln closure costing $58 million in lost wages to save $23 million in soot damages. Which judgment reflects disciplined benefit-cost reasoning?",
      choices: [
        "Back the catalytic-filter grant because it delivers $9 million in net public gains without triggering massive layoff losses",
        "Back immediate kiln closure because eliminating the last $2 million of soot always justifies unlimited local job losses",
        "Reject both proposals because public grants cannot alter kiln emissions unless private buyers stop purchasing brick",
      ],
      correct: 0,
    },
    show: {
      prompt: "A metro bridge authority compares two rush-hour congestion plans against an unregulated bridge causing $30 million/year in commuter delay: Plan 1 uses automated peak-hour tolls ($5 million/year gantry overhead, cutting delay by $22 million/year); Plan 2 installs manual cash booths ($19 million/year staffing and queue overhead, cutting delay by $14 million/year). Which conclusion is best supported?",
      choices: [
        "Plan 2 outperforms Plan 1 because manual cash booths create more toll-collector salaries regardless of queue delays",
        "Plan 1 improves the market outcome by $17 million net per year, whereas Plan 2 costs $5 million more than it saves",
        "Both plans fall short of the unregulated baseline because charging peak tolls eliminates every commuter's consumer surplus",
      ],
      correct: 1,
      rubric: {
        what: "comparing a policy's quantified public benefits and total costs against an unregulated baseline",
        notYet: "Looks only at gross harm eliminated or counts compliance outlays alone without calculating net gains relative to the unregulated market.",
        partly: "Identifies the stronger policy option but omits either administrative overhead or the net numerical comparison against the baseline.",
        yes: "Accurately compares prevented external costs against combined compliance and administrative costs to justify which rule yields net social gains.",
      },
    },
  },

  "c3.9-12.d2.eco.8": {
    materials: "intended-vs-unintended policy matrix, housing and fuel-economy briefs, and incentive-chain arrows",
    stimulus:
      "Policy Side-Effect Dossier — Two U.S. Market Interventions\n• Case 1 (Municipal Rent Stabilization): A coastal city caps annual rent hikes on existing apartments at 2% to shield current working-class tenants from rapid displacement. Over ten years, long-term incumbents pay below-market rents, but owners convert 14% of older rental buildings into owner-occupied condominiums, defer roof and plumbing upgrades, and steer new capital into uncapped commercial offices.\n• Case 2 (Federal CAFE Passenger-Car Fuel Standards): Stricter miles-per-gallon targets for sedans aim to cut national gasoline use and tailpipe emissions. Fleet sedans grow more fuel-efficient, yet automakers shift marketing toward heavier SUVs classified under looser light-truck rules, and lower per-mile fuel bills prompt some commuters to drive 9% more miles annually (the rebound effect).",
    teach:
      "Public rules rarely freeze human behavior in place; instead, buyers and sellers adapt around new constraints, generating both intended outcomes and unintended side effects. In the dossier's rent-stabilization case, the intended goal—protecting current tenants from sudden rent spikes—works for residents who remain in covered units. Yet because capped rents lower returns on rental maintenance and leasing, landlords respond by converting units into condominiums and cutting upkeep, tightening long-run apartment availability for newcomers. Similarly, federal passenger-car mileage standards successfully boost sedan efficiency, yet looser classifications for light trucks incentivize SUV expansion while cheaper per-mile driving triggers extra mileage. Separating a policy's primary objective from behavioral ripple effects helps policymakers refine rules rather than treat every surprise as either total success or total collapse.",
    guided: {
      prompt: "In Case 1 of the Policy Side-Effect Dossier, which statement accurately separates the city's intended housing goal from an unintended market adjustment?",
      choices: [
        "The city sought to expand condominium sales for municipal revenue while unexpectedly lowering existing apartment rents",
        "The city aimed to stabilize incumbent rents, while deferred upkeep and condo conversions tightened long-run rental supply",
        "The city aimed to curb commercial office vacancies while rent caps unexpectedly doubled private multifamily construction",
      ],
      correct: 1,
      hint: "Identify what municipal lawmakers explicitly wanted to accomplish for tenants, then trace how landlords altered investment choices in response to the 2% cap.",
    },
    practice: {
      prompt: "A national government places a 25% tariff on imported sheet steel to shield domestic steel mills and retain foundry jobs. Domestic steel output rises 8%, while domestic tractor and appliance makers raise retail prices and lay off assembly workers due to costlier steel inputs. How does an economist classify these results?",
      choices: [
        "Higher retail tractor prices were the primary statutory aim, whereas expanded domestic steel output arrived by chance",
        "Domestic assembly layoffs were the intended economic adjustment while higher imported steel volumes were the surprise",
        "Higher domestic steel output reflects the intended goal, while pricier farm gear and assembly layoffs are side effects",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each empirical outcome from historical economic interventions as either the policymakers' intended goal or an unintended side effect.",
      pairs: [
        ["Federal vehicle trade-in rebates retire high-emission older sedans earlier than scheduled", "Intended policy goal"],
        ["Shrinking supply of affordable older vehicles raises used-car prices for low-income commuters", "Unintended side effect"],
        ["Strict overtime rules encourage factories to cap weekly shifts at 40 hours per employee", "Intended policy goal"],
        ["Some retail chains split full-time positions into two part-time schedules without benefits", "Unintended side effect"],
      ],
    },
    check: {
      prompt: "Why did passenger-car mileage rules in Case 2 trigger both a product-mix shift toward SUVs and a driving rebound effect?",
      choices: [
        "Firms shifted toward looser light-truck classes while lower per-mile fuel costs incentivized extra driving",
        "Federal regulators required commuter households to trade sedans for light trucks to retain highway toll passes",
        "Automakers phased out high-mileage sedans because highway fueling stations dropped regular unleaded gasoline pumps",
      ],
      correct: 0,
    },
    reteach:
      "Every market rule acts like placing a boulder in a flowing river: the water slows right behind the stone—your intended target—but simultaneously carves new channels around the banks. To anticipate unintended consequences, ask two follow-up questions after stating the policy goal: First, how might producers shift to an unregulated substitute or reduce quality to preserve returns? Second, how might consumers change how much they buy, drive, or borrow once the rule alters prices? Tracing both the main target and the sideways adjustments shows why well-crafted policies often pair core rules with safeguards.",
    transfer: {
      setting: "State legislature fiscal brief",
      prompt: "A state bans thin single-use supermarket plastic bags to cut coastal plastic litter. Thin-bag litter drops 70% on beaches, yet stores distribute thicker reusable polypropylene bags that many shoppers discard after two grocery trips, slightly increasing total plastic tonnage in landfills. Which brief summary best advises legislators?",
      choices: [
        "Repeal every waste rule immediately because plastic litter never responds to supermarket packaging fees",
        "Acknowledge the 70% drop in thin-bag beach litter as the achieved goal, and target the thicker-bag loophole with a per-bag fee",
        "Declare the policy a complete triumph because landfill plastic tonnage no longer matters once beaches look clean",
      ],
      correct: 1,
    },
    show: {
      prompt: "A state caps interest rates on short-term consumer loans at 18% APR to protect financially stressed households from predatory debt cycles. Afterward, licensed storefront lenders close branches in lower-income zip codes, borrowers with thin credit files face higher bank overdraft fees, and some turn to unregulated online lenders. Which evaluation captures both sides cleanly?",
      choices: [
        "The cap delivered zero consumer debt relief because financially stressed households voluntarily preferred steep bank overdraft fees",
        "Storefront lender closures were the legislature's stated goal while lower interest rates for high-credit households occurred by chance",
        "The cap curbed legal triple-digit debt cycles as intended, yet credit rationing drove high-risk borrowers to costly substitutes",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing a policy's intended market objective from incentive-driven unintended consequences",
        notYet: "Treats all outcomes as equally intended or claims the policy produced no effects at all without tracing behavioral responses.",
        partly: "Names either the protective goal or the credit-rationing side effect but does not connect how lenders and borrowers adjusted incentives.",
        yes: "Clearly separates the protective debt-relief objective from credit rationing and borrower substitution into overdrafts or unregulated loans.",
      },
    },
  },

  "c3.9-12.d2.eco.9": {
    materials: "institutional comparison cards, land-titling study summary, and contract-enforcement flowchart",
    stimulus:
      "Institutional Evidence Brief — Property Rights & Rule of Law Across Two Cases\n• Case A (17th-Century Dutch Commercial Courts vs. Arbitrary Seizure): Merchants in Amsterdam relied on written deeds, independent municipal contract courts, and secure warehouse receipts. Traders could lend capital across provinces at 4% interest to strangers without family ties, whereas regions plagued by sudden royal confiscations faced 15–20% risk premiums and short-term cash-only deals.\n• Case B (Urban Land Titling in Peru, 1996–2003): When municipal reformers issued legally recorded property titles to 1.2 million informal urban households, families no longer had to keep an adult stationed at home all day to guard plots from squatters; household outside employment rose 17%, and home-improvement investment climbed sharply as owners gained secure long-term claims.",
    teach:
      "Markets do not run on supply and demand alone; they rest on enforceable institutions—especially clear property rights, impartial courts, and predictable rule of law. In Case A, Dutch merchants extended low-interest credit to trading partners they had never met because independent courts enforced written contracts instead of favoring politically connected debtors. In Case B, formally recorded deeds in urban Peru freed households from guarding untitled plots around the clock and gave them confidence that money invested in concrete walls or plumbing would stay theirs. When ownership is murky or contracts depend on political favors, transaction risks soar: lenders charge prohibitive premiums, entrepreneurs avoid long-term equipment investments, and trade shrinks back to tiny circles of relatives.",
    guided: {
      prompt: "Based on the Institutional Evidence Brief, why did formal land titling in urban Peru increase both off-site employment and home renovations?",
      choices: [
        "Recorded municipal deeds obligated city crews to pay informal residents hourly wages for building concrete perimeter walls",
        "Recorded deeds barred informal residents from borrowing bank funds, forcing households to keep cash savings locked indoors",
        "Enforceable titles ended around-the-clock plot guarding and assured families they would keep home-upgrade value",
      ],
      correct: 2,
      hint: "Look at what untitled families had to spend their daytime hours doing before 1996, and what assured them that home improvements would not be seized.",
    },
    practice: {
      prompt: "An independent biomedical lab is choosing between two regions to build a $6 million diagnostic-sensor facility. Both regions have skilled engineers and port access, but Region X protects patents through impartial courts while Region Y frequently lets well-connected state rivals copy designs without remedies. How will institutional quality shape the lab's decision?",
      choices: [
        "The lab will favor Region X because enforceable patent rights protect its $6 million research investment from uncompensated copying",
        "The lab will favor Region Y because unpunished copying lowers engineering salaries across regional universities",
        "Institutional differences will not affect location choice because port shipping rates outweigh intellectual-property rules",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each economic behavior to the institutional condition (strong enforceable rules vs. weak or arbitrary rules) that explains it.",
      pairs: [
        ["Regional banks issue 15-year fixed mortgages using recorded land deeds as collateral", "Clear property rights and rule of law"],
        ["Grain wholesalers demand full cash upfront and refuse cross-province shipping contracts", "Weak contract enforcement"],
        ["Software startups invest heavily in five-year prototypes backed by registered patents", "Clear property rights and rule of law"],
        ["Shopkeepers hold minimal inventory and avoid expanding storefronts due to unpredictable official seizures", "Weak contract enforcement"],
      ],
    },
    check: {
      prompt: "In a provincial textile corridor, a newly appointed governor begins overturning commercial arbitration rulings whenever losing buyers donate to his political party. What is the most predictable market consequence?",
      choices: [
        "Outside fabric suppliers will cut wholesale prices to win goodwill from regional trade officials",
        "Suppliers will curb credit sales, demand higher risk premiums, or withdraw from the province altogether",
        "Small weaving mills will expand multi-year export loans because political mediation moves quicker than courts",
      ],
      correct: 1,
    },
    reteach:
      "Imagine trying to run a high-school robotics league if referees changed the scoring rules mid-match depending on which team paid them, and anyone could walk off with another school's battery packs unchallenged. Nobody would spend months building sophisticated gear. Market economies work the same way: property titles define who owns what, contract law guarantees promises are honored, and impartial courts ensure rules apply equally to strangers and elites alike. Without that institutional foundation, credit dries up, investments shrink to short-term bets, and exchange stalls.",
    transfer: {
      setting: "High school entrepreneurship pitch",
      prompt: "A student engineering cooperative invents an affordable braille-label embosser and plans to license its firmware to manufacturers across three states. Why do their mentors urge them to register formal licensing contracts and clear ownership shares before shipping prototypes?",
      choices: [
        "Written patent filings legally obligate every school district across all three states to purchase fifty Braille embossers",
        "Registered corporate ownership papers automatically waive all interstate component freight charges and state sales taxes",
        "Clear IP deeds and enforceable licenses protect co-inventors and let distant manufacturing partners invest safely",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two neighboring port towns share identical harbor depths and highway access. Town A maintains an open digital land registry and independent commercial small-claims court; Town B relies on unrecorded verbal leases that local officials periodically reassign. Which economic divergence is best supported by institutional analysis?",
      choices: [
        "Town A attracts long-term warehouse construction and lower-interest credit, while Town B stays trapped in short-term cash trade",
        "Town B attracts faster warehouse building because verbal leases spare developers from reading municipal zoning documents",
        "Both towns record identical investment rates because physical harbor depth fully determines private lending decisions",
      ],
      correct: 0,
      rubric: {
        what: "explaining how property rights and impartial contract enforcement enable investment, credit, and impersonal exchange",
        notYet: "Attributes economic differences solely to geography or claims informal verbal agreements support the same long-term lending as enforceable law.",
        partly: "Notes that Town A feels safer for business but omits concrete mechanisms such as collateral, lower risk premiums, or long-term capital investment.",
        yes: "Clearly links transparent property records and impartial courts to lower transaction risk, affordable credit, and durable investment in Town A versus short-term cash trading in Town B.",
      },
    },
  },

  // =========================================================================
  // GEOGRAPHY IN SOCIAL STUDIES (12 skills)
  // =========================================================================

  "c3.9-12.d2.geo.1": {
    materials: "GIS layer cards, Phoenix heat-and-canopy overlay table, and normalized choropleth legend guide",
    stimulus:
      "GIS Project Layer Table — Greater Phoenix Urban Heat & Canopy Equity Study\n• Layer 1 (Environmental Raster): Landsat 8 thermal infrared land-surface temperature (30m cells, July afternoon average).\n• Layer 2 (Environmental Polygon): LiDAR urban tree-canopy share (%) aggregated by census tract.\n• Layer 3 (Cultural/Historical Polygon): Digitized 1937 Home Owners' Loan Corporation (HOLC) neighborhood mortgage-grade boundaries (Grades A–D).\n• Layer 4 (Infrastructure Point): Public bus-stop shelters with shade structures.\n• Spatial Overlay Finding: Formerly Grade D (" +
      "'redlined'" +
      ") south-central tracts average 6.4°F warmer surface temperatures and 9% tree canopy compared with 28% canopy in formerly Grade A northeast tracts, with fewer shaded bus stops per 1,000 transit riders.",
    teach:
      "Geospatial technologies such as Geographic Information Systems (GIS) let analysts stack distinct cultural, historical, and environmental data layers over identical coordinates to reveal spatial relationships invisible in plain tables. In the Greater Phoenix study, plotting July thermal temperatures alone shows hot zones, but overlaying LiDAR tree-canopy polygons and digitized 1937 HOLC mortgage-grade boundaries exposes a sharp spatial pattern: historically disinvested tracts consistently combine sparser canopy with 6.4°F higher surface heat. Strong GIS mapmaking also depends on careful symbolization—using normalized rates (such as shaded bus shelters per 1,000 riders) rather than raw counts so heavily populated tracts are compared fairly, and pairing high-contrast color ramps with structured data tables for accessible interpretation.",
    guided: {
      prompt: "In the Greater Phoenix GIS Layer Table, which combination of layers best displays and explains the visible contrast in afternoon heat exposure across neighborhoods?",
      choices: [
        "Overlaying Landsat surface temperatures with LiDAR tree-canopy polygons and digitized 1937 HOLC neighborhood boundaries",
        "Plotting only Layer 4 bus-stop points on a blank white outline without temperature or neighborhood boundaries",
        "Displaying a single citywide average temperature number in a text box instead of tract-level spatial polygons",
      ],
      correct: 0,
      hint: "Match the environmental outcome (surface temperature) with both the physical buffer (tree canopy) and historical-cultural boundary layer that explain where heat clusters.",
    },
    practice: {
      prompt: "A state health department maps bilingual primary-care clinics across 58 counties ranging from 4,000 to 3.2 million residents. Why should the cartographer build a choropleth map using 'bilingual clinics per 10,000 residents speaking a non-English language at home' rather than raw clinic counts per county?",
      choices: [
        "Raw clinic totals require orbital LiDAR elevation sensors that cannot collect clean data across rural agricultural counties",
        "Population-normalized rates stop large metro counties from automatically appearing overserved beside small counties",
        "Standard GIS choropleth palettes can shade only decimal ratios below 1.0 and cannot map whole-number clinic counts",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each geospatial design task to the GIS data layer or cartographic technique that fulfills it.",
      pairs: [
        ["Show continuous afternoon pavement temperatures across every 30-meter block", "Thermal infrared raster layer"],
        ["Compare bilingual library branches fairly across districts of unequal population", "Population-normalized choropleth rate"],
        ["Mark exact street corners where cooling-center misting stations stand", "Geocoded point vector layer"],
        ["Test whether vernacular raised-stilt homes align with 100-year river overflow zones", "Polygon overlay of historic floodplains and housing parcels"],
      ],
    },
    check: {
      prompt: "An urban geographer wants to create an accessible digital map explaining why traditional adobe courtyard homes cluster in one sector of a Southwestern city while post-1980 stucco subdivisions dominate the outer fringe. Which layer pairing and explanation works best?",
      choices: [
        "Overlaying modern postal zip-code lines with statewide winter snowfall averages to compare regional commuter traffic speeds",
        "Plotting annual municipal property-tax receipts as a single pie chart because historic housing styles cannot be geocoded",
        "Overlaying parcel build-decade polygons, historic acequia canals, and architectural-style survey points",
      ],
      correct: 2,
    },
    reteach:
      "Think of a GIS map as transparent acetate sheets stacked on a light table: one sheet carries an environmental feature (heat, slope, flood risk), another carries a cultural or historical footprint (zoning, language spoken at home, historic rail lines), and a third pins exact community landmarks. A descriptive map merely says 'here is where X sits.' An explanatory geospatial map pairs X with the environmental or cultural layer that illuminates why X concentrates there—always normalizing rates by population and offering clear legends or accessible data tables so every reader can verify the contrast.",
    transfer: {
      setting: "City sustainability GIS lab",
      prompt: "Your civic-data team is mapping neighborhood fresh-produce access for a county equity dashboard. Which GIS design will clearly reveal and explain spatial food-access disparities across tracts?",
      choices: [
        "Layering walking-distance buffers around full-service grocers over census-tract median income and no-vehicle household percentages",
        "Shading each county by total supermarket square footage without showing residential population density or transit links",
        "Listing grocery street addresses alphabetically in a long paragraph without coordinates, buffers, or demographic overlays",
      ],
      correct: 0,
    },
    show: {
      prompt: "A high-school research group maps heritage-language bookstores across a metro region and notices a tight northeast-to-southwest ribbon. Which GIS layer overlay and cartographic choice will best explain that visible cultural pattern?",
      choices: [
        "Displaying raw bookstore counts per county using seven nearly identical shades of pale gray without a legend",
        "Overlaying bookstore point locations with commuter-rail station buffers and tract-level heritage-language speaker shares",
        "Replacing the metro map with a national dot map so local street corridors disappear into one regional dot",
      ],
      correct: 1,
      rubric: {
        what: "selecting GIS layers and normalized spatial design to display and explain a visible cultural or environmental pattern",
        notYet: "Picks unnormalized counts, unrelated physical layers, or non-spatial tables that cannot show why features cluster geographically.",
        partly: "Plots the target locations on a map but leaves out an explanatory cultural/environmental overlay or population normalization.",
        yes: "Combines precise point locations with relevant transit and demographic overlays using clear, accessible symbology to explain the spatial ribbon.",
      },
    },
  },

  "c3.9-12.d2.geo.10.trade-land-use": {
    materials: "two-date canal trade maps, land-use transition cards, and freight-cost comparison sheet",
    stimulus:
      "Two-Date Comparative Portfolio — Environmental & Cultural Shifts Altering Trade and Land Use\n• Pair 1 (Erie Canal Corridor, 1815 vs. 1840): Completing the 363-mile canal across New York slashed Buffalo-to-New York City freight rates from $100/ton to $6/ton. Genesee Valley land converted rapidly from mixed subsistence plots to commercial wheat farming and Rochester flour mills, while Hudson Valley farmers pivoted from wheat to perishable dairy and orchards supplying growing coastal cities.\n• Pair 2 (Panama Canal Watershed, 2005 vs. 2023): Prolonged El Niño drought lowered Gatun Lake water levels, forcing canal authorities in late 2023 to cut daily vessel transits from 36 to 24 and restrict vessel draft. Maritime carriers rerouted East Asian container cargo to U.S. West Coast ports and Suez routes, accelerating expansion of inland rail intermodal warehouses in southern California and Texas.",
    teach:
      "Places are never static backdrops for commerce; when environmental conditions, transport infrastructure, or cultural preferences change inside a place, both regional land use and distant trade arteries reorganize. Comparing 1815 and 1840 maps of upstate New York shows how cutting freight costs by over 90% linked inland soils directly to Atlantic markets, turning western valleys into specialized wheat-milling corridors while pushing eastern river counties toward fresh dairy. The 2023 Panama Canal drought reveals the environmental side of the same dynamic: low freshwater lock reserves throttled a global maritime chokepoint, redirecting ships across other oceans and stimulating industrial warehouse construction thousands of miles away. Reading paired maps across two dates reveals how local physical and cultural shifts ripple through both land parcels and global trade routes.",
    guided: {
      prompt: "Comparing Pair 1 (1815 vs. 1840) and Pair 2 (2005 vs. 2023) in the portfolio, how did changes inside each corridor reshape both trade flows and land use?",
      choices: [
        "Both waterways stopped carrying bulk commercial freight completely and returned interior valleys to subsistence woodland plots",
        "Erie freight savings specialized New York wheat and dairy belts; Gatun drought diverted ships and grew inland rail hubs",
        "Gatun Lake drought raised Erie Canal lock tolls in upstate New York, pushing Rochester flour mills toward Pacific coastal bays",
      ],
      correct: 1,
      hint: "Trace the specific land-use shift shown in New York after canal freight dropped, then trace where diverted Panama cargo drove warehouse growth.",
    },
    practice: {
      prompt: "Between 1960 and 2010, Soviet and post-Soviet river diversions from the Amu Darya and Syr Darya expanded irrigated cotton fields across Central Asia while shrinking the Aral Sea to under 15% of its former surface area. What combined land-use and trade-pattern shift appears on two-date maps of the basin?",
      choices: [
        "Former coastal fishing ports expanded deep-water tuna exports while inland cotton fields reverted to pasture",
        "Maritime ferry trade doubled across the shrinking sea as cotton trains shut down across neighboring republics",
        "Harbor towns became landlocked salt flats ending commercial fisheries, while inland rail corridors specialized in raw cotton exports",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each local environmental or cultural transformation with the trade and land-use shift it most plausibly drives.",
      pairs: [
        ["Global consumers pay premiums for certified bird-friendly organic coffee", "Hillside cattle pasture shifts to shade-grown agroforestry and specialty export roasting"],
        ["Multi-year drought lowers freshwater river locks along a major interoceanic canal", "Bulk freight diverts to longer ocean loops and inland rail transfer yards expand"],
        ["Deep-water dredging lets post-Panamax container ships dock at an Atlantic estuary", "Former marsh parcels convert to automated container cranes and highway logistics parks"],
        ["Municipal heritage designation protects a historic waterfront warehouse district", "Industrial shipping shifts downriver while old brick piers become cultural tourism and artisan markets"],
      ],
    },
    check: {
      prompt: "In Costa Rica's Central Valley, growing global cultural demand for eco-tourism and certified specialty coffee between 1985 and 2020 coincided with national forest-payment laws. How did these combined cultural and policy shifts alter regional land use and trade?",
      choices: [
        "Cleared hillside pastures regrew secondary forest corridors supporting nature tourism and higher-value shade-grown coffee exports",
        "Farmers replaced all coffee groves with open-pit coal mines to supply passenger cruise terminals on the Pacific coast",
        "Regional exports ceased completely because eco-tourism regulations forbid any agricultural produce from crossing borders",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you examine two maps of the same place separated by decades, ask a pair of linked questions: First, what changed inside this place—did water shrink, did a canal or rail corridor open, or did cultural tastes and zoning rules pivot? Second, how did those changes redraw two things at once: what people physically build or grow on the land (land use), and which directions goods travel in and out (trade patterns)? Connecting internal change to both local acreage and outward routes turns map comparison into sharp geographic evaluation.",
    transfer: {
      setting: "Port authority regional forecast",
      prompt: "Two-date Arctic projections (1995 vs. 2040) show longer ice-free summer windows along northern sea lanes alongside binding Indigenous coastal co-management zones protecting marine mammal habitats. How could these dual environmental and cultural changes alter Arctic trade and shoreline land use?",
      choices: [
        "Every equatorial port will close permanently as all global trade moves year-round through ice-free Arctic ports",
        "Seasonal transit shipping may grow along regulated corridors while coastal zones balance supply-port upgrades with protected subsistence areas",
        "Indigenous co-management agreements will refreeze sea ice each July, preventing any coastal infrastructure changes",
      ],
      correct: 1,
    },
    show: {
      prompt: "Comparing 1970 and 2025 maps of an Atlantic estuary shows three changes: deeper shipping channels dredged on the south shore, strict wetland-restoration parks protecting the north bank, and a cultural festival district replacing abandoned cannery wharves downtown. Which evaluation best links these shifts to trade and land use?",
      choices: [
        "All three waterfront shifts halted regional maritime commerce by converting deep-water ports into residential suburbs",
        "Deep-channel dredging alone dictated every shoreline parcel, proving heritage zoning exerts zero spatial pull downtown",
        "Container freight concentrated on south-shore hubs while north-bank parks and heritage zones reshaped non-industrial shores",
      ],
      correct: 2,
      rubric: {
        what: "evaluating how environmental and cultural changes jointly redirect trade patterns and reorganize land use across two dates",
        notYet: "Describes only one map date or claims physical changes and cultural zoning operate independently without altering trade or land parcels.",
        partly: "Notes either the south-shore trade concentration or the heritage/park shift, but does not integrate both environmental and cultural drivers.",
        yes: "Synthesizes two-date spatial evidence to show how dredging, ecological protection, and cultural redevelopment simultaneously redirect freight corridors and shoreline land uses.",
      },
    },
  },

  "c3.9-12.d2.geo.11": {
    materials: "transboundary resource briefs, Nile & Lithium Triangle maps, and conflict-cooperation spectrum cards",
    stimulus:
      "Global Resource Casebook — Scarcity, Markets, Rivalry & Cooperation\n• Case A (Nile River Basin): Ethiopia built the Grand Ethiopian Renaissance Dam (GERD) on the Blue Nile to electrify growing factories and homes. Downstream Egypt—relying on the Nile for over 90% of its freshwater—fears reduced irrigation flow during multi-year droughts. The project has triggered fierce diplomatic disputes alongside multi-year technical talks on drought-triggered reservoir release schedules.\n• Case B (Andean Lithium Triangle — Chile, Argentina, Bolivia): Global electric-vehicle battery demand tripled lithium-brine extraction from high-altitude salt flats (*salares*). Multinational battery firms compete for mining concessions, local Indigenous Atacameño communities challenge brine-pumping water depletion, and regional governments explore joint environmental monitoring and value-added battery-refining partnerships.",
    teach:
      "Resource scarcity connected to global markets does not automatically cause war, nor does it effortlessly produce harmony; instead, it frequently generates rivalry and cooperation side by side. In the Nile Basin, hydroelectric ambition upstream collides with irrigated agriculture downstream, creating real geopolitical tension, yet shared vulnerability to multi-year droughts also pushes engineers and diplomats toward joint flow-data protocols. In the Andean Lithium Triangle, surging global demand for clean-energy batteries intensifies competition among foreign firms and strains fragile highland aquifers, prompting both local community protests and cross-border coordination on environmental standards and domestic refining. Evaluating any resource case requires asking who depends on the resource, how global prices amplify pressure, and which institutions turn zero-sum competition into enforceable agreements.",
    guided: {
      prompt: "Using the Global Resource Casebook, why does surging battery demand in the Andean Lithium Triangle produce both rivalry and cooperation?",
      choices: [
        "Battery demand removes all water scarcity in the Andes, ending every disagreement among mining firms and villages",
        "Regional governments banned all lithium exports worldwide, preventing multinational firms from entering South America",
        "Global demand sparks competition over mining rights and water depletion while motivating joint monitoring and regional refining pacts",
      ],
      correct: 2,
      hint: "Notice both the competing interests (foreign concessions and highland water stress) and the collaborative institutions forming around monitoring and value-added processing.",
    },
    practice: {
      prompt: "In the North Atlantic and North Sea, declining cod and mackerel stocks pushed coastal nations into recurring 'fishery wars' during the 1970s, yet later produced shared scientific stock assessments and transferable catch quotas. Which factor best explains why scarce fisheries can shift from rivalry toward cooperation?",
      choices: [
        "Mutual risk of total stock collapse gives coastal fleets a shared incentive to accept verified catch limits and enforcement patrols",
        "Declining fish prices removed all commercial value from cod so trawlers voluntarily abandoned North Atlantic harbors",
        "International ocean treaties abolished national exclusive economic zones, allowing unlimited harvesting by every fleet",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each real-world response to scarce globalized resources by whether it illustrates rivalry/conflict or institutionalized cooperation.",
      pairs: [
        ["Two states impose retaliatory export bans on refined rare-earth magnets needed for wind turbines", "Resource rivalry and strategic friction"],
        ["Riparian states sign a binding dry-season flow-sharing treaty backed by joint river-gauge stations", "Institutionalized resource cooperation"],
        ["Unregulated distant-water trawlers enter a coastal nation's fishing zone, sparking patrol seizures", "Resource rivalry and strategic friction"],
        ["Mining regions and Indigenous councils co-manage real-time groundwater sensors with public veto triggers", "Institutionalized resource cooperation"],
      ],
    },
    check: {
      prompt: "Why has global demand for semiconductor rare-earth minerals triggered both export restrictions between rival powers and cross-border recycling alliances among allies?",
      choices: [
        "Rare-earth elements are abundant in every city's topsoil, removing supply-chain pressure from electronics factories",
        "Concentrated refining capacity creates strategic chokepoints that prompt export leverage alongside cooperative diversification",
        "Semiconductor manufacturers switched exclusively to timber and glass, making rare-earth supply chains obsolete",
      ],
      correct: 1,
    },
    reteach:
      "When evaluating a scarce-resource dispute, resist the urge to label it 'pure conflict' or 'pure cooperation.' Instead, map the incentives on a two-column ledger. Scarcity plus rising global prices fuels rivalry whenever one actor's extraction immediately shrinks another's share—like pumping a shared aquifer or blocking mineral exports. At the exact same time, shared risk of ruin—drought, fishery collapse, or supply-chain cutoff—creates powerful incentives to build treaties, transparent monitoring sensors, and co-management compacts.",
    transfer: {
      setting: "Model UN resource summit",
      prompt: "At a Model UN summit, an upstream nation plans a canal diverting river water to export avocados for European supermarkets, while a downstream nation warns its staple rice delta will salinize. Which summit resolution realistically addresses both rivalry and cooperation?",
      choices: [
        "Declare international fruit exports illegal worldwide so neither riparian country sells commercial produce overseas",
        "Grant 100% of dry-season river volume strictly to whichever country generates higher annual agricultural GDP totals",
        "Create a joint basin commission linking seasonal withdrawals to river gauges and shared drip-irrigation funding",
      ],
      correct: 2,
    },
    show: {
      prompt: "Despite three major wars and persistent border tensions since 1947, India and Pakistan maintained the 1960 Indus Waters Treaty's technical data-sharing commission for decades, even as glacier melt and population growth now strain its allocation rules. Which evaluation best captures this case?",
      choices: [
        "Shared dependence on seasonal snowmelt made enforceable water-sharing rules valuable despite political rivalry, though growing scarcity tests treaty adaptation",
        "The treaty ended all political disagreements between the two nations, proving resource agreements automatically resolve border disputes",
        "Glacier melt doubled dry-season irrigation supplies across both countries, eliminating any need to update the 1960 water framework",
      ],
      correct: 0,
      rubric: {
        what: "evaluating how scarcity and global economic links simultaneously generate rivalry and cooperative institutions",
        notYet: "Claims scarcity produces only inevitable war or total harmony without connecting resource incentives to institutional mechanisms.",
        partly: "Identifies either the diplomatic conflict or the treaty mechanism, but omits how escalating scarcity or global markets reshape both pressures.",
        yes: "Weighs concrete competing claims alongside shared incentives for technical monitoring and treaty adaptation to explain why rivalry and cooperation coexist.",
      },
    },
  },

  "c3.9-12.d2.geo.12": {
    materials: "cross-border shock chain diagrams, Tōhoku & Chernobyl dossiers, and trade-migration ripple matrix",
    stimulus:
      "Cross-Border Catastrophe Dossier — Natural & Human-Made Ripples\n• Event 1 (March 2011 Tōhoku Earthquake, Tsunami & Fukushima Meltdown — Japan): Beyond devastating northeastern Japan and displacing over 150,000 residents, the disaster halted specialized factories producing automotive microcontrollers and metallic paint pigments. Within three weeks, auto assembly plants in Ohio, Ontario, and Thailand cut shifts for lack of parts; meanwhile, Germany accelerated its political phase-out of domestic nuclear reactors.\n• Event 2 (April 1986 Chernobyl Nuclear Accident — Soviet Ukraine): Radioactive plumes drifted 1,500 km northwest, contaminating Scandinavian reindeer herds and halting Lapland meat sales; authorities permanently evacuated Pripyat (49,000 residents), and the initial secrecy surrounding fallout accelerated public distrust and environmental protest movements across Eastern Europe.",
    teach:
      "In an interconnected world, major natural and human-made catastrophes rarely stop at the borders where they strike; instead, they cascade across three overlapping channels—global trade, domestic and international politics, and human migration. In March 2011, just-in-time supply chains transmitted a Japanese coastal earthquake into North American and Southeast Asian factory shutdowns within weeks, while images of Fukushima reshaped European energy legislation. In 1986, atmospheric winds carried a human-engineered reactor failure in Soviet Ukraine onto Nordic pastures, damaging distant livelihoods while sparking cross-border political challenges to Soviet secrecy and permanently uprooting tens of thousands of families. Tracking a catastrophe requires following causal links step by step from the epicenter outward into foreign markets, legislatures, and resettlement corridors.",
    guided: {
      prompt: "Using the Cross-Border Catastrophe Dossier, which statement accurately tracks one disaster's ripple effects across trade, politics, and migration beyond its immediate strike zone?",
      choices: [
        "The 2011 Tōhoku disaster halted foreign auto plants via part shortages, spurred Germany's nuclear phase-out, and displaced 150,000+ residents",
        "The 1986 Chernobyl fallout stayed strictly inside Pripyat city limits, leaving Scandinavian food markets and European politics unaffected",
        "Both catastrophes boosted short-term automotive and reindeer exports because international insurance instantly rebuilt damaged plants",
      ],
      correct: 0,
      hint: "Trace all three channels—supply-chain trade, foreign policy reactions, and population displacement—in Event 1 or Event 2.",
    },
    practice: {
      prompt: "In April 2010, Iceland's Eyjafjallajökull volcano sent a fine ash plume across northern Europe, closing commercial airspace for six days. Kenyan flower farms lost millions in unsold perishable roses bound for Amsterdam auctions, stranded business travelers overwhelmed European rail lines, and EU ministers accelerated unified Single European Sky crisis protocols. Which geographic conclusion does this event support?",
      choices: [
        "Volcanic eruptions affect only agricultural regions located within fifty kilometers of an active crater",
        "Localized physical hazards can disrupt distant export livelihoods and prompt supranational political coordination",
        "Airspace closures permanently shifted African cut-flower exports from air freight to Arctic icebreaker routes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each cross-border consequence of the 2021 Suez Canal container-ship grounding and a major regional drought into the geographic domain it illustrates.",
      pairs: [
        ["Container ships reroute around southern Africa, adding ten days and spiking European retail shipping rates", "Global trade disruption"],
        ["European parliaments debate domestic subsidies to bring critical medical manufacturing closer to home", "Political and policy response"],
        ["Rural farming households in a drought-struck river basin relocate to neighboring countries' coastal cities", "Cross-border migration shift"],
        ["Maritime insurers revise canal liability rules and Egyptian authorities fund canal-widening engineering", "Political and policy response"],
      ],
    },
    check: {
      prompt: "Why did the 2021 blockage of the Suez Canal by a single grounded cargo vessel cause parts shortages in European factories and shipping-container bottlenecks at Asian ports within weeks?",
      choices: [
        "The Suez Canal carries the sole overland freight railway linking Japanese electronics factories to Mediterranean seaports",
        "International maritime law requires every port authority worldwide to halt vessel unloading whenever one canal faces wind delays",
        "Roughly 12% of global seaborne trade crosses that chokepoint, so halting vessels desynchronized global container schedules",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing any natural hazard or industrial catastrophe, draw three concentric rings outward from the impact zone. Ring 1 is local survival and displacement—who must evacuate temporarily or permanently? Ring 2 is economic linkage—which specialized components, crops, energy pipelines, or shipping chokepoints tie that region to factories and grocery shelves overseas? Ring 3 is political reaction—what treaties, safety regulations, trade-diversification laws, or refugee agreements do governments rewrite in response? Tracing all three rings keeps you from mistaking a global systems shock for a purely local tragedy.",
    transfer: {
      setting: "Global supply-chain crisis briefing",
      prompt: "A Category 5 hurricane disables U.S. Gulf Coast petrochemical refineries and ammonia-fertilizer export terminals for five weeks. Which briefing bullet accurately tracks likely cross-border consequences?",
      choices: [
        "Midwest and Latin American fertilizer costs rise, agencies waive fuel rules, and displaced coastal workers move inland",
        "Refinery shutdowns affect solely beachfront tourist resorts because ammonia fertilizer is synthesized inside local supermarkets",
        "European maritime labor unions permanently ban seasonal ocean freight across both the Indian Ocean and Mediterranean Sea",
      ],
      correct: 0,
    },
    show: {
      prompt: "Multi-year drought combined with armed conflict in a major Black Sea and river-basin grain corridor cuts regional wheat exports by 30%. Which analytical chain best traces this compound catastrophe across borders?",
      choices: [
        "Wheat shortages raise domestic bakery profits inside the conflict zone while leaving import-dependent African and Middle Eastern cities untouched",
        "Lower exports drive food-price inflation in grain-importing nations, prompt diplomatic grain-corridor pacts and export curbs, and swell cross-border refugee flows",
        "Import-dependent nations immediately replace wheat with local rice harvests within two weeks, eliminating diplomatic or migration pressures",
      ],
      correct: 1,
      rubric: {
        what: "tracing a natural or human-made catastrophe from its origin across global trade, political responses, and migration",
        notYet: "Confines impacts solely to the immediate disaster site or assumes distant markets adjust instantaneously without disruption.",
        partly: "Traces trade price spikes or refugee movement individually, but omits political/policy reactions or fails to connect the three channels.",
        yes: "Follows clear causal links from origin disruption to cross-border trade prices, international diplomatic/policy reactions, and human displacement.",
      },
    },
  },

  "c3.9-12.d2.geo.2.place-dynamics": {
    materials: "satellite imagery cards, bathymetric chokepoint map, and Singapore & Valparaíso visual dossiers",
    stimulus:
      "Spatial Visual Profile — Strait of Malacca & Singapore\n• Bathymetric & Trade Map: Singapore sits at the southern tip of the Malay Peninsula beside a 2.8-kilometer maritime pinch point linking the Indian Ocean and South China Sea, carrying over one-quarter of global seaborne freight.\n• Satellite Image: Shows scarce inland arable land and zero natural aquifers, contrasted with extensive reclaimed coastal land, deep-water container crane piers, and offshore petrochemical refining islands.\n• Urban Photographs: Show high-density public housing towers, multilingual street signage (English, Malay, Mandarin, Tamil), and advanced rainwater-catchment and recycled-water reservoirs (NEWater).",
    teach:
      "Geographers read maps, satellite imagery, and ground photographs together to connect a place's relative location (situation) and physical traits (site) to the political, cultural, and economic choices people make there. Singapore's bathymetric map highlights a premier global maritime situation—bridging East Asia, South Asia, and Middle Eastern oil lanes—while its satellite view reveals a tight island site lacking farmland and natural freshwater. That geographic pairing directly illuminates human choices seen in the photographs: specializing in high-value port logistics and finance instead of agriculture, engineering land reclamation and closed-loop water recycling for national security, and sustaining multilingual civic institutions shaped by centuries of Indian Ocean and South China Sea merchant migration.",
    guided: {
      prompt: "How do the bathymetric map, satellite image, and urban photographs in the Singapore profile work together to explain its economic and public-policy choices?",
      choices: [
        "Expansive fertile inland plains seen on satellite views led Singapore to emphasize grain exports over container logistics",
        "Its strait hub drove port and multilingual trade specialization, while tight land and aquifers drove reclamation and water recycling",
        "Multilingual street signage photographs demonstrate physical island location had no influence on port zoning or water security",
      ],
      correct: 1,
      hint: "Connect Singapore's maritime pinch-point position (map) with its tight island resources (satellite) and resulting housing, water, and cultural adaptations (photos).",
    },
    practice: {
      prompt: "A historical map of Constantinople/Istanbul shows the city straddling the narrow Bosphorus Strait between the Black Sea and Mediterranean Sea, while archival photographs show cosmopolitan merchant quarters and fortified harbor chains. Which link between location and civic-economic dynamics is best supported?",
      choices: [
        "High inland mountain barriers cut Istanbul off from regional sea tolls and discouraged cross-cultural port neighborhoods",
        "Wide flat prairie plains surrounding the Bosphorus made pastoral cattle ranching the Ottoman Empire's core tax base",
        "Controlling the lone sea link between two basins drove customs tolls, diverse merchant wards, and enduring strait treaties",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each visual-geographic clue (from maps, satellite images, or field photos) to the economic, political, or cultural dynamic it helps explain.",
      pairs: [
        ["Andean satellite view showing stepped mountain elevation zones from tropical valleys to high puna pastures", "Vertical-archipelago farming and inter-altitude communal exchange"],
        ["Aerial photograph of dense rail switches where three interstate freight lines meet on flat Midwest plains", "Inland dry-port distribution centers and intermodal warehouse zoning"],
        ["Topographic map of deep sheltered fjords along Norway's glaciated North Atlantic coast", "Maritime fishing fleets, hydroelectric valley plants, and coastal ferry networks"],
        ["Satellite view of narrow oasis settlements threaded along an arid Sahara caravan corridor", "Date-palm water-sharing councils and historic trans-Saharan toll towns"],
      ],
    },
    check: {
      prompt: "Field photographs and satellite imagery of Peru's Sacred Valley show stone agricultural terraces cut into steep Andean slopes at varying altitudes alongside communal irrigation canals. How do these visual clues connect location to cultural and economic life?",
      choices: [
        "Steep altitude gradients created microclimates suited to different crops, encouraging terraced engineering and reciprocal communal labor (*minka*)",
        "Flat coastal deltas enabled mechanized monocrop grain combines requiring zero irrigation coordination across villages",
        "High-altitude glaciers eliminated all farming below 4,000 meters, restricting local economies strictly to maritime shipping",
      ],
      correct: 0,
    },
    reteach:
      "When examining a map, satellite photo, and street view of any place, run a two-part geographic scan: 'Site' asks what is physically inside the boundary (hills, harbor depth, rainfall, soil); 'Situation' asks how that spot connects to everywhere else (straits, rail hubs, borders, trade corridors). Then ask how residents turn those site constraints and situation advantages into real choices—what industries thrive, what public engineering projects governments prioritize, and which cultural groups converge there.",
    transfer: {
      setting: "Regional economic development seminar",
      prompt: "Satellite imagery and highway maps of a mid-sized border rail junction show two Class I freight railroads crossing an international customs bridge surrounded by flat industrial parcels. Which seminar recommendation aligns with the location's dynamics?",
      choices: [
        "Zone the entire rail junction for alpine ski tourism because flat border plains resemble mountain resorts",
        "Invest in bilingual customs-logistics training and intermodal transfer yards while buffering nearby neighborhoods from diesel noise",
        "Close the international customs bridge because inland rail hubs cannot participate in cross-border supply chains",
      ],
      correct: 1,
    },
    show: {
      prompt: "A topographic map, harbor photograph, and neighborhood directory of Valparaíso, Chile show a semicircular sheltered Pacific bay ringed by 42 steep coastal hills linked by historic funicular cable cars, bustling container docks below, and tight-knit hillside civic clubs above. Which synthesis best connects location to place dynamics?",
      choices: [
        "Steep coastal ridges blocked ocean shipping altogether, turning Valparaíso strictly into an inland rail-smelting hub",
        "Hillside funicular cable cars were built chiefly to haul copper containers over the Andes into neighboring Argentina",
        "Its sheltered Pacific bay drove flat-shore port trade while steep surrounding hills shaped funiculars and hillside civic clubs",
      ],
      correct: 2,
      rubric: {
        what: "relating mapped and photographed locational traits to political, cultural, and economic choices",
        notYet: "Describes physical scenery alone without connecting harbor shelter or steep terrain to port trade, transit engineering, or neighborhood civic patterns.",
        partly: "Connects either the bay to shipping or the hills to funiculars, but leaves out how site and situation jointly shape economic and cultural dynamics.",
        yes: "Integrates map and photo evidence to connect sheltered Pacific harbor access to maritime commerce and steep topography to funicular infrastructure and hillside civic culture.",
      },
    },
  },

  "c3.9-12.d2.geo.3": {
    materials: "three-scale Southwest atlas cards, census-tract vs. national data sheets, and scale-shift organizer",
    stimulus:
      "Multi-Scale Geographic Dataset — Water Stress & Heritage Languages in the American Southwest\n• National Scale (1:20,000,000): Entire Southwestern region shades uniformly as semi-arid with statewide Spanish-at-home shares between 18% and 28%.\n• River-Basin Scale (1:2,500,000): Sharp spatial contrast appears between high-snowpack Colorado Rockies headwaters (surplus runoff) and heavily pumped desert groundwater basins in central Arizona and southern California.\n• Neighborhood/Census-Tract Scale (1:25,000): Within a single Phoenix-area county, cottonwood riparian trails, historic 72%-Spanish-speaking neighborhoods, and newly irrigated suburban turf developments sit within two miles of one another.",
    teach:
      "In geography, changing the scale of analysis does not merely zoom a camera in or out—it changes which spatial patterns appear, sharpen, or vanish altogether. At the national scale in the Southwest atlas, broad averages suggest uniform aridity and moderate bilingualism across whole states, which is helpful for comparing the Southwest to New England. Zooming to the river-basin scale exposes the critical physical divide between snowpack supply zones and desert consumption zones that governs interstate water treaties. Zooming further to the census-tract scale reveals fine-grained cultural clustering and neighborhood micro-environments that statewide averages completely erase. Skilled geographic analysis checks multiple scales before drawing conclusions so aggregate averages never mask localized inequity or environmental hotspots.",
    guided: {
      prompt: "According to the Multi-Scale Geographic Dataset, what disappears when an analyst relies solely on the national-scale map of the American Southwest?",
      choices: [
        "The geographic location of the Rocky Mountains and the relative position of the Southwest inside North America",
        "Every statewide demographic census estimate confirming Spanish is widely spoken across Southwestern states",
        "Headwater-versus-overdraft basin contrasts and fine neighborhood cultural and micro-water variations",
      ],
      correct: 2,
      hint: "Compare what stays visible at 1:20,000,000 with the specific hydrological and neighborhood patterns that only emerge at 1:2,500,000 and 1:25,000.",
    },
    practice: {
      prompt: "A state economic report celebrates a low 3.8% statewide unemployment rate, yet county-level and census-tract maps reveal 14.5% unemployment across three former coal-mining counties and two urban manufacturing wards. Which geographic concept explains why both datasets can be mathematically accurate at once?",
      choices: [
        "Scale aggregation: statewide averages smooth out sharp local pockets of job loss that only finer county and tract scales expose",
        "Cartographic projection distortion: flat maps stretch urban manufacturing wards until unemployment numbers appear larger",
        "Temporal lag: census-tract maps always measure conditions from twenty years earlier than statewide labor reports",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic research question to the spatial scale that best reveals its pattern without hiding essential variation.",
      pairs: [
        ["Compare continent-wide monsoon rainfall belts across South and East Asia", "Macro / continental scale"],
        ["Detect diesel-exhaust PM2.5 spikes affecting elementary schools within 500 meters of a freight yard", "Local / neighborhood tract scale"],
        ["Allocate snowmelt reservoir releases between upstream mountain states and downstream desert valleys", "Regional / watershed-basin scale"],
        ["Map sidewalk shade gaps and corner-store clustering inside one metropolitan council district", "Local / neighborhood tract scale"],
      ],
    },
    check: {
      prompt: "Regional air-quality monitors report that a metropolitan basin meets federal annual ozone averages, yet mobile block-level sensors show hazardous particulate spikes along a highway freight corridor every weekday morning. Why must public-health planners examine both scales?",
      choices: [
        "Block-level sensors only work indoors, whereas regional monitors track highway traffic speeds accurately",
        "Regional scale captures basin-wide air circulation, while block scale exposes localized pollution exposure masked by regional averages",
        "Regional averages are always fabricated, so planners should discard basin-level wind patterns completely",
      ],
      correct: 1,
    },
    reteach:
      "Think of geographic scale like choosing between a satellite view of an entire stadium, a broadcast shot of the field, and a close-up of one sideline huddle. Every zoom level tells a true story—and leaves another story out. Broad national or global maps expose big regional belts and cross-border flows, while local tract maps uncover localized clustering, neighborhood heritage pockets, and street-level environmental risks. Whenever a big-picture average looks smooth, test one scale closer to see whether sharp local disparities are hiding underneath.",
    transfer: {
      setting: "State redistricting and census workshop",
      prompt: "At a state civic-data workshop, students notice that California's statewide language table lists dozens of languages at under 2% each, yet a municipal tract map of Los Angeles and Santa Clara counties shows specific neighborhoods where Vietnamese, Korean, or Armenian exceeds 35%. What explains this contrast?",
      choices: [
        "Statewide census forms accidentally omit smaller languages while county surveys count every household three times",
        "Language communities live evenly scattered across every rural county, causing percentages to jump artificially in cities",
        "Zooming from state scale to neighborhood scale reveals tight local cultural clustering diluted in a 39-million-person statewide denominator",
      ],
      correct: 2,
    },
    show: {
      prompt: "A geographer studies flood risk and historical migration along the Mississippi River corridor using three maps: national (U.S. river system), multi-state Delta region, and New Orleans elevation blocks. Which evaluation best explains what persists and what changes across those scales?",
      choices: [
        "National scale shows macro drainage, Delta scale shows migration belts, and block scale exposes low-lying flood pockets",
        "Block-level elevation surveys should replace every national watershed map because upstream snowmelt never alters delta floods",
        "All three map scales show uniform flood risk because local elevation differences disappear once rivers reach coastal plains",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how spatial patterns of cultural and environmental characteristics vary across map scales",
        notYet: "Treats one map scale as the only valid view or claims patterns look identical regardless of spatial aggregation.",
        partly: "Notes that closer maps show more detail, but does not specify which macro patterns persist and which local disparities disappear when zooming out.",
        yes: "Clearly explains how national drainage patterns, regional migration belts, and block-level flood pockets emerge at distinct scales and why multi-scale analysis prevents aggregation blind spots.",
      },
    },
  },

  "c3.9-12.d2.geo.4": {
    materials: "human-environment feedback loop cards, Dutch polder & Mississippi levee briefs, and system-cycle diagram",
    stimulus:
      "Reciprocal Human-Physical Systems Brief — Two River Deltas\n• System 1 (Rhine-Meuse Delta, Netherlands): Recurring North Sea storm surges pushed medieval and modern Dutch communities to build dikes and pump water out of peat marshes (physical → human). Draining saturated peat exposed it to oxygen, causing the land surface to compact and sink up to four meters below sea level (human → physical). Rising flood severity from that human-driven subsidence forced 21st-century planners into the 'Room for the River' program—lowering floodplains and creating overflow bypass channels instead of relying solely on higher dikes (physical → human again).\n• System 2 (Lower Mississippi Delta): Annual river floods deposited rich silt attracting plantations and river ports. Tall artificial levees blocked floods from spreading across marshes, funneling sediment straight into deep Gulf waters; starved of silt, protective coastal wetlands eroded, amplifying hurricane storm surges inland.",
    teach:
      "Human and physical systems do not interact along a one-way street; they form reciprocal feedback loops in which environmental conditions shape human engineering, and those engineered choices transform the very physical landscape people must later adapt to. In the Netherlands, coastal flooding prompted dike building and peat drainage, which inadvertently sank the polder floor below sea level and compelled modern 'Room for the River' floodplain redesigns. Along the lower Mississippi, flood-control levees shielded riverside towns from spring swells while starving coastal marshes of replenishing silt—thinning the natural storm buffer and raising hurricane surge risk. Analyzing reciprocal interactions helps geographers look past immediate engineering fixes to trace how modified ecosystems push back over decades.",
    guided: {
      prompt: "In System 1 of the Reciprocal Human-Physical Systems Brief, which chain accurately traces the full two-way feedback loop in the Rhine-Meuse Delta?",
      choices: [
        "Storm surges prompted dikes and peat drainage, which caused land subsidence that later required 'Room for the River' bypass channels",
        "Building wind-powered pumps halted North Sea storms permanently, raising Dutch peat farmland two meters above sea level",
        "Dutch planners designed 'Room for the River' bypasses first, which prevented any historic dike building or peat compaction",
      ],
      correct: 0,
      hint: "Follow all three steps in sequence: physical hazard → human drainage intervention → altered physical ground elevation → new human adaptation.",
    },
    practice: {
      prompt: "In the 1910s–1920s, high wheat prices and wet years encouraged Great Plains farmers to plow millions of acres of deep-rooted native buffalo grass. When multi-year drought returned in the 1930s, exposed topsoil blew into massive Dust Bowl storms, prompting federal shelterbelt tree rows and contour-plowing reforms. How does this sequence demonstrate reciprocal interaction?",
      choices: [
        "Prairie drought occurred exclusively because shelterbelt tree rows blocked moist Pacific air masses from crossing Kansas",
        "Climate conditions shaped plowing choices, plowed soil amplified wind erosion during drought, and dust storms reshaped farming practices",
        "Farming methods had no physical link to soil erosion because wind speeds alone determine topsoil loss regardless of vegetation cover",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each human modification of a physical system with the physical feedback that later alters human decisions in the same region.",
      pairs: [
        ["Tall river levees confine spring floods strictly inside the main channel", "Downstream coastal marshes starve of silt and erode, raising storm-surge exposure"],
        ["Decades of total forest fire suppression allow dense dry underbrush to accumulate", "Infrequent crown wildfires burn hotter, forcing towns into prescribed-burn land management"],
        ["Intensive groundwater pumping empties clay-rich aquifers beneath irrigated farmland", "Compacted land sinks and cracks concrete aqueducts, prompting strict pumping caps"],
        ["Concrete seawalls armor beachfront hotels along a migrating barrier island", "Reflected waves scour down-drift sand beaches, requiring costly recurring sand-nourishment taxes"],
      ],
    },
    check: {
      prompt: "In an arid mountain watershed, ski resorts divert winter stream water into snowmaking cannons during warmer, low-snow winters. Lower winter streamflows then freeze solid, reducing spring trout survival and prompting downstream ranchers and conservation groups to negotiate seasonal withdrawal caps. What makes this a reciprocal system?",
      choices: [
        "Mountain ski resorts directly altered Pacific storm tracks, eliminating dry winter seasons across the regional watershed",
        "Downstream cattle ranchers warmed mountain winter temperatures directly by grazing livestock beside alpine storage reservoirs",
        "Warmer winters spurred snowmaking withdrawals that stressed stream trout, reshaping regional water-allocation rules",
      ],
      correct: 2,
    },
    reteach:
      "Picture a two-way arrow looping between 'Physical World' and 'Human Decisions.' A one-way story stops halfway—saying 'floods made people build levees' or 'people paved over wetlands.' A reciprocal geographic explanation completes the circle: show how the land or climate nudged human choices, how those choices physically rewired the soil, river, or coastline, and how that altered environment now forces communities to make a brand-new set of choices.",
    transfer: {
      setting: "Coastal county climate task force",
      prompt: "Owners along a sandy barrier island build rigid stone seawalls to shield oceanfront condos from winter waves. Five years later, down-drift public beaches vanish as wave reflection blocks natural sand drift, forcing the county to debate managed retreat and nourishment taxes. How should the task force explain this outcome?",
      choices: [
        "Armoring one shoreline segment altered coastal sediment transport, accelerating erosion down-drift and forcing new public-policy adjustments",
        "Stone seawalls ended coastal erosion everywhere on the island, proving marine currents no longer move barrier-island sand",
        "Public beaches eroded solely because condo owners painted seawalls light gray instead of installing wooden boardwalks",
      ],
      correct: 0,
    },
    show: {
      prompt: "In California's San Joaquin Valley, fertile alluvial soils and dry summers led growers to drill deep irrigation wells. Over decades, heavy aquifer drawdown compacted underground clay layers, sinking the valley floor up to 28 feet, buckling gravity-fed canals, and pushing the state to enact the Sustainable Groundwater Management Act. Which explanation captures this reciprocal interaction best?",
      choices: [
        "California state water statutes caused deep underground clay beds to compact decades before irrigation wells were drilled",
        "Fertile soils drew heavy pumping, pumping caused subsidence that buckled canals, and subsidence spurred groundwater law",
        "Valley floor subsidence came purely from Sierra Nevada fault lines and had no measured link to agricultural well extraction",
      ],
      correct: 1,
      rubric: {
        what: "explaining reciprocal two-way feedback loops between physical systems and human decisions",
        notYet: "Describes only a single one-way impact (land affecting people or people affecting land) without completing the feedback cycle.",
        partly: "Links irrigation pumping to land subsidence, but omits either the initial physical draw for farming or the subsequent human policy/infrastructure adjustment.",
        yes: "Traces the full reciprocal loop from physical valley conditions to intensive pumping, resulting aquifer subsidence/canal damage, and ensuing water-management reform.",
      },
    },
  },

  "c3.9-12.d2.geo.5": {
    materials: "1785 Land Ordinance survey map, urban highway-corridor archive, and landscape-legacy timeline cards",
    stimulus:
      "Historical-Landscape Archive — Past Decisions Inscribed in Today's Regions\n• Record Pair 1 (U.S. Land Ordinance of 1785 vs. Modern Midwest Aerials): Congress mandated surveying Northwest Territory lands into rigid 6-by-6-mile square townships and 640-acre square sections to standardize federal land sales and repay Revolutionary War debt. Today, aerial imagery across Iowa, Indiana, and Illinois still displays razor-straight north-south county roads, rectangular crop parcels, and dispersed farmsteads crossing hills and creeks at 90-degree angles.\n• Record Pair 2 (1956 Federal-Aid Highway Act Routing vs. Urban Districts): Mid-century state highway departments routed sunken interstate expressways directly through dense Black commercial corridors such as St. Paul's Rondo neighborhood and Durham's Hayti district, demolishing hundreds of businesses, severing pedestrian grids, and prompting 21st-century highway-cap land-bridge restoration proposals.",
    teach:
      "Landscapes act like layered historical archives: political laws and economic bets made decades or centuries ago remain physically etched in road grids, parcel lines, infrastructure, and neighborhood demographics long after the original lawmakers have left office. In Record Pair 1, a 1785 fiscal statute created the geometric patchwork visible from airplane windows across the American Midwest today. In Record Pair 2, mid-20th-century federal highway funding and local routing choices permanently divided thriving minority business districts, reshaping property values, noise exposure, and transit access for generations. Tracing two dated records—the original political-economic decision and a modern spatial view—lets geographers separate natural topography from human institutional legacies.",
    guided: {
      prompt: "Using the Historical-Landscape Archive, how do both Record Pair 1 and Record Pair 2 demonstrate earlier political and economic decisions shaping today's landscape?",
      choices: [
        "Both records prove natural creek valleys and soil curves dictate every modern American street grid automatically",
        "Federal land-sale geometry still structures Midwest rural roads, while 1950s highway routing still divides historic urban districts",
        "Modern city planners erased all 18th-century township grids and 1950s interstates during recent downtown zoning updates",
      ],
      correct: 1,
      hint: "Look at the specific dated statute in each pair and trace the visible physical and cultural legacy that still appears on modern maps.",
    },
    practice: {
      prompt: "Railroad maps of contemporary West Africa show multiple non-connecting rail lines running straight from inland cocoa, timber, and mineral zones directly to separate Atlantic ports—often built on incompatible track gauges—with few rail links connecting neighboring African capitals. Which earlier decision best explains this enduring regional network?",
      choices: [
        "Seasonal West African river floods prevented engineers from building any east-west rail bridges anywhere after 1990",
        "Modern West African parliaments unanimously outlawed cross-border passenger locomotives between neighboring nations",
        "Competing colonial powers built export spurs aimed at European shipping ports rather than regional rail integration",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each historical political or economic decision with the enduring cultural or environmental landscape feature visible decades later.",
      pairs: [
        ["1785 Public Land Survey System standardized square federal land auctions", "Checkerboard 640-acre Midwest farm grids and perpendicular county roads"],
        ["1934 Taylor Grazing Act and federal public-land reserves regulated western rangeland", "Intermountain West blend of vast federal grazing allotments, national forests, and ranching towns"],
        ["1950s sunken urban expressway routing bisected historic minority commercial corridors", "Lasting neighborhood barrier effects, higher traffic noise, and land-bridge reconnection campaigns"],
        ["Early 20th-century Los Angeles water-rights purchases diverted Owens Valley snowmelt", "Dry alkaline lakebed requiring dust-mitigation canals alongside rapid Southern California suburban growth"],
      ],
    },
    check: {
      prompt: "Across Montana, Nevada, and Utah, land-ownership maps display dramatic checkerboard strips of private ranchland alternating with public federal acreage beside transcontinental rail lines. What earlier 19th-century economic policy produced this spatial pattern?",
      choices: [
        "Federal Pacific Railway Acts granted alternating square-mile land sections to railroad companies to finance track construction",
        "State highway crews drew checkerboard boundary lines in 1995 to simplify seasonal wildfire aircraft navigation",
        "Indigenous treaty commissions mandated alternating square-mile parcels to equalize alpine snowpack across counties",
      ],
      correct: 0,
    },
    reteach:
      "When you look at a present-day satellite image or neighborhood map, treat it like a detective examining footprints in hardened concrete. Straight county borders, industrial brownfields next to working-class blocks, rail gauges that stop at national borders, and dry former lakebeds rarely arose by geographic accident. Ask two chronological questions: 'Which past government statute or corporate investment paid to draw these lines?' and 'What cultural or environmental imprint still persists on the ground today?'",
    transfer: {
      setting: "Municipal heritage planning hearing",
      prompt: "At a city planning hearing, residents ask why east-side riverfront blocks contain aging concrete warehouses, contaminated soil, and scarce parkland compared with leafy west-side blocks. Comparing a 1924 zoning ordinance with a 2025 aerial map, which explanation best traces the legacy?",
      choices: [
        "West-side topsoil naturally repels concrete foundations, forcing builders to place all factories along the east shore",
        "The 1924 ordinance designated the east riverfront for heavy smokestack industry, leaving lasting brownfields and park deficits today",
        "East-side residents petitioned city council in 2020 to remove existing public parks in favor of abandoned brick warehouses",
      ],
      correct: 1,
    },
    show: {
      prompt: "An archive pairs two records: (1) 1913 municipal bond ledgers showing Los Angeles buying Owens Valley farm water rights and opening a 233-mile aqueduct, and (2) 2024 satellite imagery showing irrigated metropolitan neighborhoods alongside engineered gravel-and-sprinkler dust-control grids on dry Owens Lake. Which conclusion best evaluates these records?",
      choices: [
        "Natural Sierra Nevada snowpack vanished completely in 1913, leaving Owens Valley parched before the aqueduct opened",
        "Aqueduct deliveries slowed Los Angeles urban growth while turning rural Owens Valley into a major maritime port hub",
        "Early municipal water purchases reshaped both regions—fueling Los Angeles sprawl while drying Owens Valley's rural basin",
      ],
      correct: 2,
      rubric: {
        what: "tracing past political and economic decisions across dated records into present cultural and environmental landscapes",
        notYet: "Attributes current landscape traits exclusively to climate or recent residents without linking dated policy choices to lasting spatial impacts.",
        partly: "Connects the 1913 aqueduct to either urban growth in Los Angeles or dry conditions in Owens Valley, but omits the linked dual-region legacy.",
        yes: "Uses both historical records to connect municipal water-rights purchases to Southern California's urban footprint and Owens Valley's ongoing ecological and economic changes.",
      },
    },
  },

  "c3.9-12.d2.geo.6": {
    materials: "before-and-after land-cover charts, Shenzhen & Chaco Canyon settlement briefs, and ecological-cultural audit grid",
    stimulus:
      "Before-and-After Settlement Audit — Two Rapid Growth Eras\n• Case 1 (Shenzhen, Pearl River Delta — 1979 vs. 2022): Designated a Special Economic Zone in 1980, Shenzhen expanded from roughly 300,000 fishing and farming villagers to over 17 million urban residents. Coastal mangrove wetlands declined by 65%, impervious asphalt increased stormwater flash runoff, and ancestral Hakka village lineages blended with nationwide migrants speaking Mandarin in high-rise industrial districts.\n• Case 2 (Chaco Canyon, New Mexico — 850 to 1150 CE): Archaeological tree-ring and soil studies show dense Puebloan ceremonial centers harvested over 200,000 spruce and fir roof beams hauled up to 80 kilometers from surrounding mountain ranges, reshaped local arroyo irrigation, and connected outlying farming settlements through engineered earthen road corridors.",
    teach:
      "Human settlement growth—whether an ancient ceremonial hub or a 21st-century electronics metropolis—leaves measurable imprints on both surrounding ecosystems and cultural life. Comparing Shenzhen in 1979 and 2022 reveals twin transformations: coastal dredging and paving trimmed protective mangroves and altered watershed drainage, while massive inward labor migration overlaid national commercial culture and Mandarin onto traditional Hakka village landscapes. Chaco Canyon shows that pre-industrial settlements also extended far beyond their immediate walls, drawing mountain timber across an 80-kilometer radius while knitting outlying communities into shared architectural and trade traditions. Testing any settlement's impact requires comparing pre-growth and post-growth evidence across both environmental systems and human land-use practices.",
    guided: {
      prompt: "In the Before-and-After Settlement Audit, what similarity links rapid settlement expansion in modern Shenzhen and ancient Chaco Canyon?",
      choices: [
        "Both settlements grew without drawing any timber, land, or hydrological resources from surrounding ecosystems",
        "Both settlements eliminated all cultural exchange with neighboring regions once permanent housing reached peak density",
        "Both settlements reshaped resource zones beyond initial village boundaries while transforming regional cultural and land-use networks",
      ],
      correct: 2,
      hint: "Look across both datasets for how expanding housing and infrastructure altered surrounding ecosystems (mangroves or mountain timber) alongside regional cultural patterns.",
    },
    practice: {
      prompt: "Comparing 1955 and 2023 records of the Las Vegas Valley shows population climbing from 48,000 to over 2.3 million, natural desert artesian springs drying up in favor of Lake Mead pipeline intakes, mandatory non-functional grass removal ordinances, and thriving multilingual hospitality and suburban districts. Which evaluation captures this settlement's regional impact?",
      choices: [
        "Rapid desert growth drained local springs and drove turf-ban laws while building a multilingual metro service culture",
        "Suburban neighborhood expansion restored ancient artesian desert wetlands across the valley through lawn irrigation",
        "Downtown hospitality hiring stayed geographically isolated without altering Lake Mead pipelines or valley land cover",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each observed settlement impact from historical and modern urban growth into whether it primarily alters the physical environment or cultural/social land use.",
      pairs: [
        ["Dredging coastal mangroves for factory ports increases tidal flood peaks and shrinks nursery estuaries", "Environmental impact of settlement"],
        ["Migrant neighborhoods establish heritage groceries, civic halls, and bilingual schools around transit corridors", "Cultural and land-use transformation"],
        ["Medieval Venice diverts silt-carrying rivers outside its lagoon to keep harbor channels navigable", "Environmental impact of settlement"],
        ["Mountain resort expansion converts family ranchland into short-term rentals and seasonal-worker housing districts", "Cultural and land-use transformation"],
      ],
    },
    check: {
      prompt: "During the 15th and 16th centuries, Venetian engineers diverted major mainland rivers away from the Venetian Lagoon so river silt would not turn the island city into a landlocked marsh. How did this settlement decision reshape both surroundings and society?",
      choices: [
        "Diverting mainland rivers turned the northern Adriatic Sea into freshwater while halting Venice's Mediterranean fleets",
        "Silt diversion kept naval channels open and reinforced maritime guild life while permanently altering lagoon marshes",
        "Canal projects forced Venetian merchants out of maritime shipping and into upland wheat estates across the eastern Alps",
      ],
      correct: 1,
    },
    reteach:
      "Every growing town or city casts an environmental and cultural shadow wider than its municipal border. Before drawing conclusions about a settlement, split your evidence board into 'Before Growth' and 'After Growth,' and check two rows in each column: Row 1 tracks physical surroundings (watersheds, wetlands, soils, timber, runoff); Row 2 tracks how people use and experience the place (livelihoods, languages, housing patterns, community institutions). Comparing both rows across time stops you from seeing only concrete sprawl or only cultural vitality.",
    transfer: {
      setting: "County watershed impact review",
      prompt: "A county board reviews a proposal to build 4,000 single-family homes on prime agricultural parcels bordering a cold-water trout stream and a 150-year-old Amish and Mennonite farming district. Which pre-approval assessment applies strong settlement-impact analysis?",
      choices: [
        "Review only projected home sale prices because surrounding creek temperatures and farm-road traffic lie outside developer parcels",
        "Assume suburban streets cool local streams automatically while expanding horse-drawn buggy pasture acreage",
        "Model paved stormwater warming on trout habitat alongside rising farm-parcel taxes and rural-road conflicts for existing farming families",
      ],
      correct: 2,
    },
    show: {
      prompt: "Comparing 1950 and 2024 records of a former Rocky Mountain silver-mining town turned year-round resort shows: stabilized mine-tailings ponds still monitoring heavy-metal runoff into headwater creeks, ski-slope clearing altering avalanche paths, soaring chalet prices displacing third-generation ranching households, and new bilingual community centers serving seasonal resort workers. Which synthesis best evaluates the settlement's effects?",
      choices: [
        "Mining and resort waves left compounding watershed scars while reshaping housing access, jobs, and bilingual community life",
        "Shifting from silver mining to ski tourism erased all past heavy-metal runoff and restored 1950 ranching household shares",
        "Seasonal resort workers caused 19th-century mine-tailings runoff while pushing chalet prices sharply downward valley-wide",
      ],
      correct: 0,
      rubric: {
        what: "testing how human settlement expansion alters both environmental surroundings and cultural/community land use across time",
        notYet: "Lists only population growth or treats either ecological runoff or cultural displacement as unrelated to settlement activities.",
        partly: "Identifies environmental watershed impacts or cultural/housing changes separately without synthesizing how layered settlement eras reshape both.",
        yes: "Integrates before-and-after evidence to evaluate how mining and resort growth jointly reshaped headwater ecology, housing access, livelihoods, and community culture.",
      },
    },
  },

  "c3.9-12.d2.geo.7": {
    materials: "spatial diffusion maps, printing-press & Sun Belt timelines, and migration-sequence verification cards",
    stimulus:
      "Diffusion & Population Movement Chronology — Two Historical Case Studies\n• Case A (Movable-Type Printing & Religious Migrations, 1450–1700): Johannes Gutenberg's Mainz press (c. 1450) diffused along Rhine riverports and northern Italian trade fairs to over 250 European towns by 1500. Cheap vernacular pamphlets accelerated Reformation splits; following France's 1685 Revocation of the Edict of Nantes, roughly 200,000 skilled Protestant Huguenot weavers, printers, and watchmakers migrated along northern trade routes into Prussia, England, and the Dutch Republic.\n• Case B (Residential Air Conditioning & U.S. Sun Belt Migration, 1950–1990): Mass-produced affordable central air conditioning spread after 1953 alongside federal Interstate Highway construction (1956) and Cold War aerospace contracts, fueling surging internal migration from Rust Belt cities into Phoenix, Houston, Dallas, and Atlanta.",
    teach:
      "Ideas, technologies, and cultural practices spread across space through trade corridors, networks, and migration routes—a process geographers call spatial diffusion—and they interact tightly with where populations choose or are forced to move. Testing any claim linking diffusion to migration requires checking exact dates and geographic corridors rather than guessing cause from coincidence. In Case A, printing presses spread first along navigable river and trade-fair hubs before vernacular ideas reshaped religious boundaries and later drove skilled Huguenot craftsmen into welcoming northern cities. In Case B, verifying the timeline shows that residential air conditioning and interstate corridors diffused across the 1950s just ahead of the explosive 1960s–1980s demographic surge in southern and southwestern metro areas.",
    guided: {
      prompt: "Using the Diffusion & Population Movement Chronology, how does checking dates and routes clarify the relationship between spatial diffusion and migration in Case B?",
      choices: [
        "Affordable air conditioning, interstate highways, and defense investment spread in the 1950s just ahead of rapid migration into Phoenix, Houston, and Atlanta",
        "Phoenix and Houston grew into America's largest cities in 1920 before central air conditioning or interstate highways were invented",
        "Sun Belt migrants moved south primarily to build Gutenberg-style printing presses along Mississippi River trade fairs",
      ],
      correct: 0,
      hint: "Check the 1950s diffusion dates for cooling technology and highways against the 1960s–1990s Sun Belt population expansion.",
    },
    practice: {
      prompt: "Between 1845 and 1855, *Phytophthora infestans* (potato blight) devastated rural Ireland just as expanding North Atlantic steamship and timber-packet routes lowered steerage fares to Liverpool, Boston, and New York. How did historical crisis and transport diffusion jointly shape Irish settlement maps?",
      choices: [
        "Rising North Atlantic fares forced Irish families to migrate overland across Eurasia instead of coastal port cities",
        "Blight spurred emigration while shipping corridors clustered arrivals in eastern port cities near jobs and kin webs",
        "Atlantic steamship firms barred steerage passengers until 1890, delaying Irish settlement in Boston for four decades",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each diffused technology, idea, or historical shock to the population-distribution shift corroborated by dates and routes.",
      pairs: [
        ["Bantu iron-smelting furnaces and sorghum cultivation diffuse southward (c. 1000 BCE–500 CE)", "Dense agricultural communities expand across eastern and southern African savannas"],
        ["Eli Whitney's 1793 cotton gin diffuses rapidly alongside Deep South plantation credit", "Forced internal migration of over one million enslaved people into Alabama, Mississippi, and Louisiana"],
        ["Post-1953 central air conditioning pairs with interstate highways and aerospace plants", "U.S. population center of gravity shifts sharply south and west toward Sun Belt metros"],
        ["High-speed fiber broadband and cloud collaboration tools normalize remote work after 2020", "Mid-sized mountain and university towns attract inflows of mobile knowledge workers"],
      ],
    },
    check: {
      prompt: "Archaeologists and linguists tracing the historical Bantu expansion across sub-Saharan Africa combine radiocarbon dates of iron-smelting slag heaps with mapped distributions of related Bantu language branches. Why is pairing chronology with spatial routes essential here?",
      choices: [
        "Language maps alone prove that ironworking diffused backward from southern Africa to West Africa during the 19th century",
        "Radiocarbon dates show ironworking arrived only via European steamships after 1880, contradicting linguistic evidence",
        "Matching progressively younger furnace dates along savanna-edge corridors verifies the direction and timing of agricultural settlement diffusion",
      ],
      correct: 2,
    },
    reteach:
      "When someone claims 'Tool X or Idea Y reshaped where people live,' test it like a route-and-calendar detective. First, check sequence: did the innovation or historical shock actually diffuse before—or alongside—the population shift? Second, check corridor: did migrants move along the same river valleys, rail trunks, shipping ports, or digital networks where the practice spread? Third, check who moved voluntarily and who was displaced or forced. Sequence plus route turns a vague correlation into grounded spatial history.",
    transfer: {
      setting: "Regional demographic briefing",
      prompt: "A county planning brief notes that remote-work software diffused widely across U.S. firms in 2020–2021, followed by a 19% two-year surge in home purchases by out-of-state buyers in fiber-connected Montana and Vermont towns while towns without broadband lost population. Which conclusion follows the dates and routes best?",
      choices: [
        "Remote-work practices diffused first and redirected migration selectively toward amenity towns already equipped with high-speed broadband corridors",
        "Out-of-state home purchases in 2015 forced software companies to invent cloud video-conferencing tools five years later",
        "Broadband access played no role in migration patterns because remote workers moved equally into disconnected rural townships",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student investigates 19th-century U.S. population maps showing explosive growth across Alabama and Mississippi between 1800 and 1840 and across Iowa and Illinois between 1840 and 1870. Checking invention dates (1793 cotton gin; 1837 John Deere steel plow) alongside steamboat and rail routes, which analysis is historically and spatially sound?",
      choices: [
        "The 1837 steel plow triggered Alabama cotton expansion in 1805 while the 1793 cotton gin drove northern Illinois wheat booms",
        "Cotton-gin diffusion aligned with Deep South forced slave migration; later steel-plow and rail diffusion aligned with Midwest settlement",
        "Both farm inventions appeared after 1870, proving tool diffusion had no chronological link to 19th-century westward movement",
      ],
      correct: 1,
      rubric: {
        what: "testing how diffused technologies and historical events shaped migration and population distribution using dates and routes",
        notYet: "Confuses chronological order or asserts technology caused migration without checking dates, regional routes, or forced versus voluntary movement.",
        partly: "Connects one technology accurately to its region, but leaves out either chronological verification or the contrast between forced and voluntary migration.",
        yes: "Uses exact invention dates and transport corridors to connect cotton-gin diffusion to Deep South forced migration and steel-plow/rail diffusion to Midwestern settlement.",
      },
    },
  },

  "c3.9-12.d2.geo.8": {
    materials: "urban-suburban-rural tri-zone matrix, commuter-rail & hospital consolidation briefs, and spatial-reach cards",
    stimulus:
      "Tri-Zone Spatial Policy Matrix — Two Regional Decisions\n• Decision 1 (35-Mile Electrified Commuter Rail Extension):\n  - Urban Core: Developers build 12-story transit-oriented apartments and retail plazas beside the downtown terminal, lifting land values and walking commutes.\n  - Inner & Outer Suburbs: Park-and-ride garages expand around suburban stations, raising single-family home prices and midday feeder-bus congestion.\n  - Surrounding Rural Fringe: Land speculators purchase former dairy pastures near the outer terminus for low-density exurban subdivisions, pushing up agricultural property assessments.\n• Decision 2 (Regional Hospital System Consolidation):\n  - Urban Core: Centralizing trauma and maternity units lowers per-patient overhead and concentrates specialist clinics.\n  - Suburbs: Outpatient urgent-care centers absorb routine visits with 15-minute ambulance access to the urban hub.\n  - Rural Counties: Closing two 25-bed county hospitals adds 55-minute highway drives for obstetric emergencies and weakens Main Street pharmacies.",
    teach:
      "A single regional economic or political decision almost never affects urban cores, suburbs, and rural counties uniformly; instead, its spatial reach bends around density, transport infrastructure, and land markets. In Decision 1 of the matrix, extending commuter rail intensifies vertical density downtown, amplifies commuter auto parking in suburbs, and triggers farmland conversion at the rural edge. In Decision 2, consolidating specialized medical beds saves operating costs in the dense urban hub while keeping suburban travel manageable, yet imposes severe emergency-distance and small-town business losses across low-density rural counties. Evaluating public and corporate policies across all three settlement types reveals hidden geographic winners and costs.",
    guided: {
      prompt: "Using Decision 2 in the Tri-Zone Spatial Policy Matrix, why did consolidating regional hospital care produce sharply different outcomes across urban, suburban, and rural areas?",
      choices: [
        "Rural counties operated three times as many emergency trauma ambulances per square mile as the dense urban core",
        "Density let urban and suburban hubs gain cost savings and fast care, while distance left rural towns far from maternity units",
        "Consolidation raised downtown surgical expenses while doubling full-service obstetric wards across rural farm counties",
      ],
      correct: 1,
      hint: "Compare how proximity and population density shape travel time and local economic spillovers in each of the three settlement rows.",
    },
    practice: {
      prompt: "A state legislature invests $400 million to guarantee symmetrical gigabit broadband upload speeds across every county. How will this single infrastructure policy most plausibly reshape spatial patterns differently across urban, suburban, and rural zones?",
      choices: [
        "Rural ranching counties will rapidly convert into 40-story financial towers while emptying urban downtown fiber hubs",
        "Identical land-use outcomes will emerge everywhere by replacing suburban subdivisions with regional grain elevators",
        "It boosts dense urban tech hubs, widens suburban hybrid commuting, and supports rural telehealth and precision farming",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each spatial outcome of a metropolitan downtown congestion-pricing toll ($12 weekday entry fee) to the settlement zone where it most directly appears.",
      pairs: [
        ["Faster delivery-truck turnarounds, bus reliability gains, and fewer idling cars on narrow grid streets", "Urban core"],
        ["Higher morning parking demand at outer rail park-and-ride lots as drivers switch from solo cars to trains", "Suburban ring"],
        ["Regional produce haulers shift farm-to-market drop-offs to off-peak night windows or wholesale hubs outside the toll zone", "Rural hinterland"],
        ["Retail foot traffic rises along newly widened pedestrian boulevards inside the central business district", "Urban core"],
      ],
    },
    check: {
      prompt: "In Decision 1 of the Tri-Zone Matrix, why does extending commuter rail outward from a city often raise property-tax pressure on working dairy farms located near the outer rural station?",
      choices: [
        "Improved commuter access to urban jobs raises speculative residential land value on nearby farmland, pushing up assessed parcel values",
        "Electrified commuter trains forbid agricultural trucks from using rural county highways within fifty miles of tracks",
        "Rail authorities automatically confiscate surrounding pastures to plant ornamental municipal flower gardens",
      ],
      correct: 0,
    },
    reteach:
      "Whenever a policymaker announces a 'one-size-fits-all' transit, healthcare, zoning, or tax plan, run it through a three-lens geographic filter: Urban (high density, vertical space, transit networks), Suburban (moderate density, auto-rail commuting, residential zoning), and Rural (low density, long travel distances, resource/agricultural land base). Asking 'How does density change this rule's ripple effect in each ring?' immediately explains why one policy can revitalize a downtown, congest a suburban corridor, and strain a rural county simultaneously.",
    transfer: {
      setting: "State transportation hearing",
      prompt: "A state freight commission proposes abandoning a short-line rural rail spur to fund an interstate highway logistics interchange on the suburban beltway. Which testimony accurately compares spatial effects across all three settlement types?",
      choices: [
        "Rural grain elevators will ship crops far cheaper without rail while urban warehouses relocate inside suburban parks",
        "Urban yards lose hub links, suburban roads absorb heavier freight trucks, and rural elevators pay higher hauling costs",
        "All three settlement zones enjoy lighter truck traffic because interstate interchanges move bulk grain underground",
      ],
      correct: 1,
    },
    show: {
      prompt: "A state funds public school buildings strictly through local municipal property-tax bases with no equalization aid. Why does this single fiscal rule yield starkly uneven spatial landscapes across dense commercial cities, affluent bedroom suburbs, and low-density agricultural counties?",
      choices: [
        "Sparse rural counties capture the highest commercial skyscraper revenues, leaving wealthy suburbs unable to maintain schools",
        "Local property formulas equalize per-pupil funds automatically because farm acreage and office towers pay equal tax totals",
        "Affluent suburbs bond campuses easily, aging cities balance commercial bases against need, and sparse rural counties fall behind",
      ],
      correct: 2,
      rubric: {
        what: "evaluating how one political or economic decision generates distinct spatial patterns across urban, suburban, and rural regions",
        notYet: "Assumes one policy produces identical effects everywhere or leaves out how settlement density and land-use tax bases drive regional outcomes.",
        partly: "Contrasts two settlement types accurately (such as suburban versus rural) but omits the third zone or leaves out the spatial mechanism.",
        yes: "Clearly explains how commercial/residential land values, density, and travel/infrastructure realities cause one funding or transport policy to produce divergent patterns across urban, suburban, and rural regions.",
      },
    },
  },

  "c3.9-12.d2.geo.9": {
    materials: "paleoclimate & rainfall charts, Norse Greenland & Sahel adaptation dossiers, and climate-vs-weather sorting cards",
    stimulus:
      "Long-Term Climate Variability Records — Historical & Contemporary Shifts\n• Record 1 (North Atlantic Cooling — Little Ice Age, 1300–1450 CE): Greenland ice-core proxies and Icelandic sea-ice chronicles show sustained colder winters and longer pack-ice seasons after 1300. Norse pastoral settlements in western Greenland lost summer hay harvests and European ship access, gradually emptying out, while Inuit communities adapted with specialized seal-hunting kayaks and sea-ice tools.\n• Record 2 (West African Sahel Rainfall Shift, 1950–2020): Multi-decade meteorological station records show a persistent 25–35% rainfall drop from the late 1960s through the 1980s. Pastoral herders shifted grazing corridors southward, rural households sent seasonal migrants to coastal cities like Abidjan and Accra, and Burkina Faso farmers built contour stone bunds and *zaï* rainwater-capture pits to revive degraded soils.",
    teach:
      "A single freak blizzard or hot week rarely reorganizes where millions of people live or farm, yet persistent multi-decade climate variability steadily rewrites migration, land use, and resource decisions from village fields to global commodity markets. In Record 1, decades of thickening North Atlantic pack ice undermined European-style cattle haying in Norse Greenland while favoring mobile Inuit marine-hunting strategies. In Record 2, a twenty-year rainfall drop across the Sahel pushed intertwined responses: seasonal migration toward coastal wage labor, southward herd relocation, and ingenious local soil-water conservation (*zaï* pits) that restored tree cover across thousands of hectares. Evaluating long-term climate records—never just a single season's weather—shows how communities adapt, innovate, or relocate when baseline physical conditions shift.",
    guided: {
      prompt: "Comparing Record 1 and Record 2 in the Long-Term Climate Variability Records, what analytical insight do both cases illustrate about multi-decade climate shifts?",
      choices: [
        "Every human society responds identically to prolonged climate shifts by immediately abandoning its homeland within one year",
        "Single hot summer afternoons always force international migration even when 30-year rainfall averages remain steady",
        "Sustained climate shifts reshape livelihoods, land practices, and migration, with outcomes shaped by whether communities adapt resource strategies or relocate",
      ],
      correct: 2,
      hint: "Notice both migration/abandonment and active technological/land-use adaptation (*zaï* pits in Burkina Faso; marine-hunting adaptation in Greenland).",
    },
    practice: {
      prompt: "Tree-ring drought reconstructions (dendrochronology) across the Four Corners region of the American Southwest show a severe 23-year 'Great Drought' from 1276 to 1299 CE coinciding with ancestral Puebloan depopulation of Mesa Verde cliff dwellings and settlement growth along perennial Rio Grande valleys. How should a historian-geographer evaluate this evidence?",
      choices: [
        "Multi-decade drought stressed dryland maize farming, helping push regional relocation toward perennial rivers alongside social shifts",
        "A single dry August in 1276 shows ancestral Puebloan farmers lacked specialized maize varieties or stone water-storage terraces",
        "Tree-ring chronologies measure only volcanic soil ash levels and cannot inform human settlement timing across the Southwest",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Distinguish short-term weather anecdotes from long-term climate-variability datasets that credibly inform regional land and water decisions.",
      pairs: [
        ["35-year satellite record showing Sierra Nevada April 1 snowpack declining 22% across elevations", "Long-term climate variability evidence"],
        ["One unseasonably cool Memorial Day weekend with two inches of rain at a mountain resort", "Short-term weather event"],
        ["60-year tide-gauge series tracking rising high-tide saltwater intrusion into Mekong Delta rice paddies", "Long-term climate variability evidence"],
        ["A single 48-hour late-April frost delaying cherry blossoms in one river valley county", "Short-term weather event"],
      ],
    },
    check: {
      prompt: "Why do water-district engineers in California and Colorado base reservoir operating manuals and orchard-crop advisories on 30-to-50-year snowpack and streamflow trends rather than last winter's single snowstorm?",
      choices: [
        "Single winter snowstorms never melt into rivers, whereas 30-year charts physically freeze reservoir surfaces",
        "Long-term records reveal sustained shifts in baseline water supply and timing needed for multi-decade orchard and infrastructure investments",
        "Federal farm agencies forbid orchard growers from recording rainfall totals during wet El Niño winters",
      ],
      correct: 1,
    },
    reteach:
      "Weather is what coat you grab on Tuesday morning; climate variability is the 30-year pattern that decides what wardrobe belongs in your closet—and whether a valley grows almonds, winter wheat, or solar panels. When analyzing human responses to long-term climate shifts, look for three layered scales: local land-use adjustments (drip irrigation, *zaï* pits, salt-tolerant aquaculture), regional movement (seasonal or permanent migration toward cities or perennial rivers), and global market ripples (grain-export shifts when major breadbaskets dry out or flood).",
    transfer: {
      setting: "Agricultural extension planning panel",
      prompt: "A 40-year county climate ledger in the western Great Plains shows summer nights averaging 3.1°F warmer, fewer winter frost days, and steady Ogallala Aquifer decline. Which recommendation best translates this persistent variability into sound land decisions?",
      choices: [
        "Expand water-intensive flood-irrigated alfalfa immediately because one wet spring storm refilled roadside ditches",
        "Ignore 40-year groundwater trends and maintain 1970 crop schedules until every municipal well runs completely dry",
        "Transition gradually toward drought-tolerant winter grains, rotational grazing, and soil-moisture sensors matched to recharge rates",
      ],
      correct: 2,
    },
    show: {
      prompt: "Long-term tide-gauge and salinity datasets in Vietnam's Mekong Delta document multi-decade sea-level rise paired with upstream dam sediment trapping, pushing salty brackish water 50 kilometers inland during dry seasons. Which multi-scale evaluation best links this persistent variability to human choices?",
      choices: [
        "Farmers shift coastal rice paddies to rice-shrimp ponds, rural youth move to Ho Chi Minh City, and global rice exports tighten",
        "Dry-season salinity alters only small village fishing nets while leaving urban migration and international rice trade unchanged",
        "One brackish dry-season tide led farmers across Southeast Asia to replace wetland rice permanently with temperate highland barley",
      ],
      correct: 0,
      rubric: {
        what: "evaluating how multi-decade climate variability reshapes migration, land use, and resource decisions from local to global scales",
        notYet: "Confuses a single weather event with climate variability or confines effects to one scale without linking records to human adaptation and movement.",
        partly: "Connects long-term salinity or drought data to local crop changes, but omits migration or broader regional/global market linkages.",
        yes: "Uses multi-decade climate evidence to trace linked local land-use transitions, internal urban migration, and international commodity impacts.",
      },
    },
  },

  // =========================================================================
  // HISTORY (17 skills)
  // =========================================================================

  "c3.9-12.d2.his.1": {
    materials: "Montgomery Bus Boycott dossier, local-vs-broader context Venn sheet, and historical-event case cards",
    stimulus:
      "Contextual Evidence Dossier — The 1955–1956 Montgomery Bus Boycott\n• Local Circumstances (Montgomery, Alabama): Jo Ann Robinson and the Women's Political Council had secretly mimeographed boycott leaflets months earlier waiting for a defensible test case; Rosa Parks was a seasoned local NAACP secretary trained in nonviolent organizing at Highlander Folk School; Black churches and taxi drivers built a citywide dispatch carpool network within 48 hours.\n• Broader Historical Contexts (National & Global): The U.S. Supreme Court's 1954 *Brown v. Board of Education* decision had just punctured 'separate but equal' doctrine; returning Black World War II veterans demanded full constitutional rights; and Cold War rivalry pressured federal leaders facing international criticism over Jim Crow segregation.",
    teach:
      "Major historical events never spring out of thin air, nor are they explained solely by grand global trends; they emerge where unique local circumstances intersect with broader regional, national, or global contexts. Reducing the 1955 Montgomery Bus Boycott to one tired commuter misses both halves of historical context. Locally, years of quiet organization by the Women's Political Council, local NAACP leadership, and church carpool networks made a 381-day boycott logistically possible in Montgomery specifically. Broadly, the 1954 *Brown* ruling, postwar veterans' civic mobilization, and Cold War media attention gave a municipal bus dispute decisive federal judicial leverage (*Browder v. Gayle*, 1956). Connecting local texture to wider currents produces rigorous historical explanation.",
    guided: {
      prompt: "Using the Contextual Evidence Dossier, how did local Montgomery conditions and broader 1950s historical contexts combine to shape the outcome of the bus boycott?",
      choices: [
        "Local activist networks and church carpools sustained the boycott while *Brown* and Cold War scrutiny raised federal pressure",
        "National Cold War diplomats organized Montgomery's church carpools from Washington with minimal participation by local riders",
        "Local Montgomery bus commuters ended segregation through one spontaneous afternoon protest unrelated to prior NAACP organizing",
      ],
      correct: 0,
      hint: "Pair one concrete local factor from Montgomery (leaflets, NAACP training, carpools) with one wider national/global condition (*Brown*, WWII veterans, Cold War).",
    },
    practice: {
      prompt: "In August 1791, enslaved people in the French Caribbean colony of Saint-Domingue launched the Haitian Revolution. Which pairing accurately links a unique local circumstance to a broader Atlantic context?",
      choices: [
        "Local British textile-factory strikes in Manchester paired with the 1914 European military alliance crisis",
        "Local 10-to-1 enslaved majority and Maroon webs paired with France's 1789 Declaration of the Rights of Man",
        "Local Parisian grain protests outside Versailles paired with 1865 U.S. post-Civil War constitutional amendments",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each factor behind the 1848 Seneca Falls Women's Rights Convention into whether it reflects a unique local circumstance or a broader historical context.",
      pairs: [
        ["Upstate New York's 'Burned-Over District' hosted dense Quaker and abolitionist networks ready to gather on short notice", "Unique local circumstance"],
        ["Transatlantic debates over legal coverture, property rights, and the 1848 European revolutionary wave questioned inherited hierarchies", "Broader historical context"],
        ["Elizabeth Cady Stanton lived in Seneca Falls beside Jane Hunt's Waterloo home where five organizers drafted the Declaration of Sentiments", "Unique local circumstance"],
        ["The Market Revolution separated wage workplaces from domestic households across the industrializing North", "Broader historical context"],
      ],
    },
    check: {
      prompt: "Why would an essay attributing the 1919 May Fourth Movement in Beijing exclusively to student frustration over one local campus speech miss half of the historical explanation?",
      choices: [
        "Beijing university students never organized public street demonstrations or regional merchant boycotts during May 1919",
        "Public campus assemblies were prohibited across China until 1949, so no organized student meetings took place in Beijing",
        "It omits the broader Versailles Peace Conference shock transferring German concessions in Shandong directly to Japan",
      ],
      correct: 2,
    },
    reteach:
      "Think of historical context like lighting a campfire: local circumstances are the dry kindling, spark, and arrangement of logs at one exact campsite; broader historical context is the regional wind and summer drought shaping the scale and reach of the blaze. Whenever you analyze any historical turning point, write two quick headings in your notes—'Inside this specific place & moment' and 'Across the wider nation or world'—and explain how both layers interacted.",
    transfer: {
      setting: "Local history archive project",
      prompt: "While researching a September 1934 textile walkout in a single Rhode Island mill town, a student finds mill-owner wage-cut notices, Franco-American mutual-aid hall records, and clippings about the nationwide 1933 National Industrial Recovery Act (Section 7a). How should the student frame the exhibit introduction?",
      choices: [
        "Connect the specific mill's wage cuts and ethnic mutual-aid solidarity to the wider New Deal legal climate and national textile union drive",
        "Exclude the federal New Deal clippings entirely because national legislation never affects workers in a single New England town",
        "Discard the local mutual-aid hall records because national economic laws explain every strike identically in every town",
      ],
      correct: 0,
    },
    show: {
      prompt: "A historian argues that the 1919 May Fourth Movement reshaped modern Chinese politics because Peking University's vibrant vernacular-press circles and urban Shanghai merchant guilds mobilized immediately after Versailles diplomats awarded Shandong rights to Japan. Why is this explanation contextually strong?",
      choices: [
        "It claims international treaties transform domestic societies automatically without local presses, schools, or guilds",
        "It connects local Beijing student and Shanghai merchant webs directly to the wider post-WWI Versailles diplomacy shock",
        "It replaces dated 1919 primary archival notices with a sweeping narrative summary of 15th-century Ming maritime fleets",
      ],
      correct: 1,
      rubric: {
        what: "evaluating how local circumstances of time and place interact with broader historical contexts to shape an event",
        notYet: "Cites only a local personality or only a sweeping global trend without connecting both levels of context.",
        partly: "Mentions both a local detail and a wider backdrop, but lists them separately without showing how they reinforced one another.",
        yes: "Clearly explains how unique local networks/conditions interacted with broader national or global developments to produce the event's timing and impact.",
      },
    },
  },

  "c3.9-12.d2.his.10": {
    materials: "1850 Slave Schedule vs. 1937 WPA narrative excerpts, dual-historian summary sheet, and evidence-limits checklist",
    stimulus:
      "Evidence & Interpretation Audit — Studying 19th-Century Plantation Life\n• Primary Record A (1850 U.S. Federal Slave Schedule): Lists county, enslaver's name, and columns of age, sex, and color ticks—omitting enslaved people's names, kinship ties, skills, and thoughts.\n• Primary Record B (1937 WPA Federal Writers' Project Interviews): Preserves priceless first-person recollections of formerly enslaved elders, yet was recorded 72+ years after emancipation, often by white state interviewers during Jim Crow, influencing what elders felt safe stating candidly.\n• Diverging Secondary Accounts: Economic Historian 1 relies heavily on surviving plantation account books and census schedules to highlight cotton-export productivity; Social Historian 2 draws on WPA narratives, Black church minutes, and material archaeology to emphasize family resilience and covert resistance.",
    teach:
      "Every historical source illuminates some facets of the past while casting shadows over others, and those evidentiary limits help explain why careful historians can study the same era and still reach diverging interpretations. In the audit dossier, the 1850 Slave Schedule provides county-level demographic counts yet literally erases enslaved individuals' names and inner lives. The 1937 WPA interviews restore human voice, yet carry memory distance across seven decades and Jim Crow power dynamics during interviewing. Because different secondary scholars weight surviving quantitative ledgers versus oral testimony differently—and ask distinct questions—their accounts diverge legitimately without either simply fabricating facts. Detecting source limitations lets readers evaluate both evidence and interpretation critically.",
    guided: {
      prompt: "Based on the Evidence & Interpretation Audit, why do Historian 1 and Historian 2 produce differing portraits of 19th-century plantation life even when working from genuine historical records?",
      choices: [
        "Historian 2 invented fictional interview transcripts because federal archives preserved zero records from the 19th-century South",
        "Each primary source carries specific omissions and recording limits, and the historians prioritize different record sets and analytical lenses",
        "The 1850 Slave Schedule and 1937 WPA interviews contain identical data, so disagreement proves one historian misread basic numbers",
      ],
      correct: 1,
      hint: "Compare what the 1850 statistical schedule reveals and omits against what the 1937 oral interviews reveal and how recording context shapes them.",
    },
    practice: {
      prompt: "Two historians studying U.S. Prohibition (1920–1933) examine the same municipal police arrest logs showing rising liquor arrests between 1922 and 1929. Historian A argues drinking surged despite the ban; Historian B argues municipal police budgets and selective raids against immigrant wards expanded while overall cirrhosis hospital admissions fell. What evidentiary limitation explains their clash?",
      choices: [
        "Municipal arrest logs establish statistically that urban drinking vanished completely nationwide prior to 1920",
        "Hospital cirrhosis tallies from the 1920s cannot be cross-checked against police logs because clinics used metric dates",
        "Arrest logs measure policing priorities rather than private drinking, inviting rival readings without corroboration",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each historical source type to the concrete evidentiary limitation a researcher must account for before generalizing from it.",
      pairs: [
        ["Surviving Roman senator letters and marble inscriptions from imperial forums", "Overrepresents wealthy literate elites while omitting enslaved and rural voices"],
        ["Oral history recorded 65 years after a wartime evacuation by a government clerk", "Subject to long-term memory shifts and interviewer-interviewee power dynamics"],
        ["1920s municipal police arrest ledgers from one industrial port city", "Tracks policing priorities and patrol targets rather than complete underlying behavior"],
        ["Destroyed 1894 factory payrolls replaced only by partisan strike flyers and owner editorials", "Missing baseline wage records force reliance on polemical accounts with competing agendas"],
      ],
    },
    check: {
      prompt: "Archaeologists excavating Pompeii preserve vivid election slogans and shop graffiti on stone walls, yet historians caution against treating those inscriptions as a complete portrait of Roman Empire society. Why?",
      choices: [
        "Pompeii was one wealthy resort town in 79 CE, underrepresenting rural peasants, other provinces, and non-literate people",
        "Volcanic ash heat altered Latin wall letters into medieval Greek script, making every preserved slogan impossible to read",
        "Imperial municipal statutes required Roman citizens to paint only fictional comic advertisements across public street walls",
      ],
      correct: 0,
    },
    reteach:
      "Think of historical evidence like inspecting a shattered stained-glass window where only a third of the colored shards survived. Each surviving shard is real, yet each shard has sharp edges where pieces are missing: a census counts bodies without motives; a memoir preserves emotion with hindsight bias; a court docket records disputes rather than peaceful routines. When two historians reconstruct the window differently, check which shards each author leaned on and what missing pieces still keep the picture open to debate.",
    transfer: {
      setting: "AP History document seminar",
      prompt: "In seminar, two textbooks clash over 16th-century Spanish Andean *mita* silver labor: Textbook X cites colonial crown tribute rolls emphasizing orderly wage quotas; Textbook Y cites Felipe Guaman Poma de Ayala's illustrated protest chronicle emphasizing forced disruption. What seminar insight detects both evidence limits cleanly?",
      choices: [
        "Discard both colonial archives entirely and rely exclusively on contemporary travel guides describing Peruvian mining towns",
        "Note that crown rolls reflect administrative ideals while protest chronicles seek royal redress, giving both selective framing",
        "Treat crown tribute rolls as neutral comprehensive truth because official revenue spreadsheets never leave out forced hardship",
      ],
      correct: 1,
    },
    show: {
      prompt: "An 1898 mill fire destroyed all factory payroll and safety logs. Two modern labor historians study the ensuing strike using surviving city newspaper editorials, union broadsides, and state mediation transcripts, yet reach opposing verdicts on whether wage cuts or unsafe looms drove the walkout. Which evaluation best explains both the evidence limit and the interpretive split?",
      choices: [
        "City editorials and union flyers share identical evidentiary goals, so careful historians always reach one verdict after reading both",
        "Once internal payroll books burn in a fire, labor historians can no longer investigate 19th-century textile strikes responsibly",
        "Losing internal wage-and-injury logs leaves partisan public texts that historians weight differently to infer strike motives",
      ],
      correct: 2,
      rubric: {
        what: "detecting limitations in historical evidence and explaining why secondary interpretations legitimately diverge",
        notYet: "Assumes surviving sources tell the whole story objectively or dismisses all differing accounts as fabrication.",
        partly: "Identifies a gap in the primary records or notes that two historians disagree, without connecting evidentiary limits to interpretive divergence.",
        yes: "Pinpoints specific omissions or biases in the surviving evidence and clearly explains how weighing incomplete records yields competing secondary interpretations.",
      },
    },
  },

  "c3.9-12.d2.his.11": {
    materials: "source-usefulness evaluation matrix, WWII British rationing dossier, and sourcing-dimensions reference strip",
    stimulus:
      "Source-Usefulness Matrix — Inquiry Question: 'How did ordinary British factory workers experience wartime food rationing in 1942?'\n• Source 1: British Ministry of Information poster ('Dig for Victory — Don't Waste Bread'), printed in London, 1942, aimed at the general public to boost morale and curb black-market hoarding.\n• Source 2: Anonymous Mass-Observation diary kept by a 29-year-old Coventry munitions-plant machinist, November 1942, written for an independent social-research archive to log daily queue times, tea shortages, and shift fatigue.\n• Source 3: 1968 published memoir by a retired Parliamentary Food Ministry official defending his wartime ration-coupon policy against postwar economic critics.",
    teach:
      "A historical source is never universally 'good' or 'useless' in the abstract; its usefulness depends strictly on the specific inquiry question you are asking, evaluated through five sourcing checks: maker, date, origin, audience, and purpose. For the question 'How did ordinary British factory workers experience rationing in 1942?', Source 2 is exceptionally useful because its maker was an actual Coventry factory worker writing contemporaneously in 1942 for a confidential social-documentation archive rather than propaganda. Source 1 (a 1942 government poster) is weak evidence for workers' genuine private frustrations—its purpose was persuasion—yet it would be highly useful for a different inquiry asking 'How did the British state try to shape public morale?' Likewise, Source 3 reflects elite policy defense written 26 years later with hindsight.",
    guided: {
      prompt: "For the specific inquiry 'How did ordinary British factory workers experience wartime food rationing in 1942?', which evaluation of the three dossier sources is most rigorous?",
      choices: [
        "Source 1 gives the clearest evidence of worker exhaustion because official morale posters mirror private kitchen routines",
        "Source 3 outranks Source 2 because a retired minister in 1968 recalled Coventry queues better than a contemporaneous diary",
        "Source 2 fits best because a worker logged 1942 conditions for an archive, while Sources 1 and 3 serve morale and policy defense",
      ],
      correct: 2,
      hint: "Test each source's maker, date, audience, and purpose directly against the exact question about ordinary workers' 1942 lived experience.",
    },
    practice: {
      prompt: "A student investigates the inquiry 'Why did some New York colonial merchants oppose declaring independence from Britain in 1776?' Which source best serves this exact question based on maker, date, origin, audience, and purpose?",
      choices: [
        "A private Feb. 1776 letter from a Manhattan shipper to his London creditor detailing fears of losing British trade protection",
        "A celebratory July 4, 1826 fiftieth-anniversary civic oration praising Continental Army solidarity at a Manhattan parade",
        "A 1954 encyclopedic reference map displaying modern Atlantic container-freight lanes linking New York Harbor and Liverpool",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each primary source to the specific historical inquiry question for which its maker, date, audience, and purpose make it MOST useful.",
      pairs: [
        ["1898 New York *Journal* sensationalist front-page cartoon blaming Spain for the USS *Maine* blast", "How did yellow-journalism publishers rally American public support for war in 1898?"],
        ["1911 U.S. Navy engineering board inspection report on USS *Maine* hull-plate bending", "What physical evidence did investigators examine to determine how the ship's hull ruptured?"],
        ["1924 railroad-company color brochure promising 'rain follows the plow' on Montana homesteads", "How did land-grant railroads market arid Great Plains parcels to prospective settlers?"],
        ["1926 Montana county tax-delinquency and farm-foreclosure ledger", "How severely did drought and falling crop prices financially strain homesteaders?"],
      ],
    },
    check: {
      prompt: "Why is a 1924 railroad promotional pamphlet advertising lush Montana wheat yields poorly suited for measuring actual homesteaders' drought losses, yet highly valuable for another historical inquiry?",
      choices: [
        "Color brochures appeared prior to practical commercial photography, making every 1920s travel booklet unusable in history",
        "Its land-sales aim hid drought risk—unreliable for crop losses yet valuable for studying corporate settlement marketing",
        "Railroad executives printed promotional brochures strictly for internal locomotive engineers rather than homestead buyers",
      ],
      correct: 1,
    },
    reteach:
      "Never stamp a source 'biased—throw it away!' Instead, treat sourcing like picking a tool from a workshop bench: a hammer is terrible for sawing plywood, yet unbeatable for driving nails. Run five quick checks—Who made it? When? Where? For whom? Why?—and immediately ask: 'Does this match my exact question?' A propaganda poster fails as neutral fact about private attitudes, yet shines as direct primary evidence of what authorities wanted citizens to believe.",
    transfer: {
      setting: "Historical research paper workshop",
      prompt: "A classmate studying 'How did textile factory owners justify opposing child-labor bans in 1908?' wants to cut a 1908 Southern Mill Owners' Association lobbying testimony because 'the mill owners are clearly biased.' What constructive sourcing advice should you offer?",
      choices: [
        "Agree and cut the testimony because historians may only cite sources authored by completely neutral outside observers",
        "Keep the testimony only to measure children's exact hospital injury rates, ignoring what owners argued",
        "Keep the testimony because its lobbying purpose makes it direct primary evidence of the exact arguments owners used to oppose regulation",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student locates an April 1882 U.S. Senate floor speech advocating passage of the Chinese Exclusion Act. Which critique accurately judges this source's usefulness across two different inquiries?",
      choices: [
        "Strong evidence for congressional exclusion rationales, yet unsuited as direct proof of Chinatown mutual-aid associations",
        "Equally authoritative for congressional debate and Chinatown guild finances because senators audited neighborhood association books",
        "Unusable for either research question because public Senate floor speeches represent formal arguments rather than private letters",
      ],
      correct: 0,
      rubric: {
        what: "critiquing a source's usefulness for a specific inquiry using maker, date, origin, audience, and purpose",
        notYet: "Labels a source wholly reliable or wholly unusable without tying its maker, audience, and purpose to the specific research question.",
        partly: "Notes the speaker's political bias or audience, but does not distinguish what question the source answers well versus what question it cannot answer.",
        yes: "Evaluates maker, date, audience, and purpose precisely to explain why the source strongly answers one inquiry while remaining unsuited for another.",
      },
    },
  },

  "c3.9-12.d2.his.12": {
    materials: "1918 Philadelphia influenza source pair, inquiry-gap prompt cards, and archival next-step planner",
    stimulus:
      "Initial Source Set — The 1918 Influenza Outbreak in Philadelphia\n• Source A (Municipal Board of Health Public Bulletin, Sept. 26, 1918): Health Director Wilmer Krusen assures citizens that influenza is merely 'old-fashioned grippe' and declares the Sept. 28 Fourth Liberty Loan Parade—expected to draw 200,000 spectators—'presents no public health danger.'\n• Source B (*Philadelphia Inquirer* Daily Obituary Tally, Sept. 28–Oct. 12, 1918): Recorded daily death notices leap from 45 on parade day to 759 two weeks later, overwhelming morgues and municipal hospitals.\n• Unanswered Inquiry Gaps: Neither record explains why Director Krusen overruled local physicians urging cancellation, nor how non-English-speaking immigrant neighborhoods learned of later closure orders.",
    teach:
      "Strong historical inquiry does not end when you finish reading the first two documents; instead, tensions and silences between initial sources generate sharper follow-up questions that point toward the exact archives you must consult next. In the 1918 Philadelphia dossier, juxtaposing the Health Director's reassuring Sept. 26 bulletin with the catastrophic Oct. 12 death spike raises urgent unanswered questions: Were doctors privately warning him beforehand, what political pressure tied the city to war-bond sales, and how did immigrant wards lacking English dailies respond? Answering those questions leads purposefully to municipal committee correspondence, Philadelphia County Medical Society minutes, and Italian- or Yiddish-language neighborhood newspapers rather than random web searches.",
    guided: {
      prompt: "Based on the gap between Source A and Source B in the 1918 Philadelphia dossier, which follow-up question and next archival source most productively advance the inquiry?",
      choices: [
        "Ask what warnings doctors sent before Sept. 28 and check Philadelphia Medical Society minutes and mayoral bond letters",
        "Ask how many wool banners were stitched in 1918 and consult a 1995 textbook summary covering World War I trench tactics",
        "Close the inquiry right away because two newspaper clippings already document every private motive inside City Hall",
      ],
      correct: 0,
      hint: "Identify what the contradiction between the reassuring bulletin and surging deaths leaves unanswered, then pick a targeted primary archive that directly records behind-the-scenes decisions.",
    },
    practice: {
      prompt: "A researcher studying the 1930s Dust Bowl examines a federal soil-erosion map and a Dorothea Lange photograph of migrant farmworkers in California, then notices a puzzling pattern: two neighboring Oklahoma counties suffered equal drought, yet County X lost 40% of its population while County Y lost only 12%. Which follow-up step best pursues this unanswered question?",
      choices: [
        "Stop using maps and write that Lange's photograph proves every single Oklahoma family migrated to California",
        "Compare county farm-tenancy census tables, local bank foreclosure logs, and New Deal relief payouts across Counties X and Y",
        "Collect five additional California highway photographs taken in 1938 to confirm that dust storms looked dark",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each unanswered gap left by an initial source pair to the additional primary source best suited to investigate it.",
      pairs: [
        ["East India Company ledgers and parliamentary speeches omit how 18th-century Bengali weavers reacted to fixed cloth prices", "Surviving Bengali guild petitions and local district magistrate price disputes"],
        ["1918 English-language health notices omit how South Philadelphia immigrant wards handled quarantine closures", "1918 Italian-, Polish-, and Yiddish-language Philadelphia newspapers and settlement-house logs"],
        ["1969 school-board minutes state a dress code passed 'smoothly' while a student flyer reports a 300-student walkout", "Local evening newspaper photo archives, principal suspension logs, and student oral histories"],
        ["1906 San Francisco mayor's press release minimizes earthquake shaking while fire-insurance maps show burned blocks", "Structural engineer damage inspections and commercial fire-policy payout claims"],
      ],
    },
    check: {
      prompt: "After reading British East India Company export ledgers and a 1772 House of Commons speech on Bengal calico production, a student asks: 'Did Bengali master weavers accept company advance-payment contracts willingly, or resist them?' Which additional source pursuit best investigates this question?",
      choices: [
        "Rereading the exact same 1772 House of Commons speech twice more to tabulate positive adjectives describing Bengal silk",
        "Examining 20th-century British rail tourism pamphlets advertising scenic coastal passenger excursions from London northward",
        "Locating translated Bengali weaver petitions, company-agent letters, and local district revenue-collector reports",
      ],
      correct: 2,
    },
    reteach:
      "Good historians read sources with a question radar turned on. Whenever Document A and Document B clash—or agree on the surface while leaving an obvious 'why?' or 'who else?' blank—circle that blank space. Write one tight follow-up question targeting that exact blank, then ask: 'Who in that time and place would have created a paper trail about this?' Matching the missing voice or hidden decision directly to an archive turns curiosity into disciplined investigation.",
    transfer: {
      setting: "Archive capstone investigation",
      prompt: "For a local-history capstone on a 1969 high-school student dress-code protest, you find school-board minutes noting 'policy adopted unanimously' alongside an underground student sheet claiming 'hundreds walked out.' What is your strongest next inquiry move?",
      choices: [
        "Ask how absences and discipline unfolded that week and check 1969 attendance logs, local press files, and alumni interviews",
        "Accept the school-board minutes as complete factual proof because formal district committees never omit student protests",
        "Pivot the capstone project to 18th-century colonial town charters because contradictory records cannot be resolved further",
      ],
      correct: 0,
    },
    show: {
      prompt: "Following the 1906 San Francisco disaster, a student compares a boosters' Chamber of Commerce bulletin stressing 'minor fire easily rebuilt' against a Sanborn fire-insurance map showing 28,000 destroyed buildings. What follow-up question and targeted record best extend this inquiry?",
      choices: [
        "Ask how many highway lanes cross modern Bay Area bridges and collect 2024 traffic-sensor reports from the Bay Bridge",
        "Ask why boosters stressed fire over shaking and check real-estate board minutes and insurance earthquake-exclusion clauses",
        "Ask whether San Francisco borders the Pacific Ocean and check a contemporary world-continents classroom wall atlas",
      ],
      correct: 1,
      rubric: {
        what: "using gaps or tensions across initial sources to formulate targeted follow-up questions and select fitting additional archives",
        notYet: "Stops investigating once initial sources conflict, picks off-topic modern sources, or rereads the same one-sided text.",
        partly: "Poses a sensible follow-up question about the conflict between sources, but does not name a concrete archival record capable of answering it.",
        yes: "Uses specific tensions across initial sources to craft a sharp follow-up question and identify a directly relevant archival record to investigate next.",
      },
    },
  },

  "c3.9-12.d2.his.13": {
    materials: "secondary-bibliography audit cards, Midwest suffrage case brief, and scope-to-source matching rubric",
    stimulus:
      "Secondary Interpretation Source Audit\n• Historian's Central Claim: 'Between 1880 and 1910, rural Midwestern farm women overwhelmingly rejected women's suffrage as a disruptive urban movement alien to farm life.'\n• Complete Source List Cited by the Author:\n  1. Four editorials from a single conservative Chicago metropolitan daily newspaper (1884–1896).\n  2. Two floor speeches by anti-suffrage Illinois state senators from urban districts (1891, 1899).\n  3. One private diary written by a wealthy St. Louis bank president's wife (1888).\n• Notable Omissions: Zero rural Grange lodge minutes, zero farm-wife letters to Midwestern agricultural papers (like *Prairie Farmer*), and zero county suffrage-petition rolls from rural Iowa, Kansas, or Nebraska.",
    teach:
      "Evaluating a secondary history book or article means going past its polished prose straight to its footnotes and bibliography to test whether the chosen sources actually fit the scale, population, and geographic scope of its conclusion. In the Source Audit, the author makes a sweeping claim about 'rural Midwestern farm women' over thirty years, yet cites exclusively urban conservative newspapers, urban male politicians, and one affluent urban banker's spouse—not a single farm woman's voice or rural organization record! Appropriate historical sourcing requires matching evidentiary scope to claim scope: regional rural claims demand rural archives across multiple counties, and sweeping generalizations require representative records rather than cherry-picked elite outliers.",
    guided: {
      prompt: "Why do the sources cited in the Secondary Interpretation Source Audit fall short of supporting the historian's central claim?",
      choices: [
        "The historian relied on dated 1880s–1890s primary newspapers rather than citing 21st-century editorial commentary",
        "All cited voices are urban elites or lawmakers, omitting farm women, Grange minutes, and county petitions matching the claim",
        "Academic historians are barred from citing city editorials or personal diaries when studying 19th-century state politics",
      ],
      correct: 1,
      hint: "Compare WHO the claim is about ('rural Midwestern farm women') with WHO actually authored the seven cited documents.",
    },
    practice: {
      prompt: "A bestselling history essay argues that 'post-1945 American suburbanization opened equal homeownership wealth to every returning World War II veteran.' Checking the bibliography reveals only Levittown developer sales brochures and national aggregate homeownership growth charts, omitting FHA redlining underwriting manuals, VA loan racial-denial data, and racially restrictive deed covenants. What is the central critique of the author's source selection?",
      choices: [
        "Levittown marketing brochures contain too few printed words to cite accurately in essays on 20th-century U.S. suburbs",
        "National homeownership aggregate charts systematically undercount suburban construction booms across the early 1950s",
        "Developer ads and national totals omit FHA redlining rules and racial covenants needed to test equal-access claims",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each overreaching secondary historical claim to the specific flaw in the sources its author selected.",
      pairs: [
        ["Claims 'all medieval peasants stayed isolated from money trade' citing only two monastic sermons", "Relies on prescriptive elite sermons while ignoring manorial market rolls and coin hoards"],
        ["Claims 'rural Midwestern farm women rejected suffrage' citing only Chicago dailies and one urban diary", "Geographic and demographic mismatch: urban elite sources cannot speak for rural farm women"],
        ["Claims '1970s oil shocks spared developing nations' citing only U.S. Congressional car-mileage hearings", "National scope mismatch: U.S. policy hearings cannot measure debt impacts in African or Asian importers"],
        ["Claims '1950s suburbs enriched every veteran equally' citing only developer ads and national totals", "Omits regulatory underwriting manuals and discriminatory covenants needed to test equality claims"],
      ],
    },
    check: {
      prompt: "A popular history podcast claims 'medieval European villagers never interacted with regional markets or coinage,' citing exclusively two 12th-century abbey sermons condemning worldly greed. Which critique best tests the appropriateness of those sources?",
      choices: [
        "Sermons teach ideals rather than trade practice; testing rural markets requires rent rolls, charters, and coin finds",
        "Medieval abbey sermons were composed in clerical Latin, which shows rural villagers rarely spoke regional dialects",
        "History podcasts must quote at least twelve separate monastic sermons before drawing claims about feudal farming",
      ],
      correct: 0,
    },
    reteach:
      "Checking a historian's bibliography is like checking a chef's ingredient list before trusting the label on the menu. If a chapter promises a panoramic portrait of 'everyday workers nationwide,' yet its footnotes list only three CEO memoirs from Boston, the ingredients cannot support the dish. Always compare three dimensions between the thesis and the footnotes: Geography (do the sources cover the regions claimed?), Group (do they represent the actual people named?), and Genre (can promotional ads or sermons measure lived economic reality on their own?).",
    transfer: {
      setting: "History peer-review workshop",
      prompt: "During peer review, a classmate submits an essay titled 'How the 1973–1979 Oil Shocks Transformed Global Developing Economies,' yet all six footnotes cite U.S. Senate energy hearings and Detroit automaker magazine advertisements. What specific source revision should you recommend?",
      choices: [
        "Add two additional Detroit automaker magazine ads from 1979 so the paper cites eight matching American sources",
        "Either narrow the claim to U.S. auto policy or add IMF debt tables and press files from oil-importing developing nations",
        "Strip out all source citations completely so readers can judge the argument strictly by its opening thesis paragraph",
      ],
      correct: 1,
    },
    show: {
      prompt: "Two scholars write rival books about Song Dynasty (960–1279) regional commerce across China. Scholar A claims Song trade flourished exclusively around the imperial court, citing only capital-city palace annals. Scholar B argues commercialization transformed provincial towns and maritime ports, citing imperial annals alongside Fujian maritime customs inscriptions, provincial tax quotas, excavated shipwrecks, and merchant family genealogies. Why is Scholar B's source base better fitted to a empire-wide commercial claim?",
      choices: [
        "Imperial palace annals lack reliable reign dates for the Song Dynasty, making Scholar A's chronology wholly unusable",
        "Scholar B's monograph prevails solely because sunken merchant hulls preserve heavier material proof than paper annals",
        "Pairing court annals with provincial tax rolls, port tablets, and shipwreck cargo fits an empire-wide commerce thesis",
      ],
      correct: 2,
      rubric: {
        what: "critiquing whether the sources selected in a secondary interpretation fit the scale, population, and scope of its conclusion",
        notYet: "Judges secondary interpretations purely by length or style without inspecting whether cited sources match the geographic and social scope of the thesis.",
        partly: "Notes that Scholar B uses more sources, but does not explain how provincial taxes, port records, and artifacts specifically fit an empire-wide commercial claim.",
        yes: "Evaluates source appropriateness by matching archival geography, social representation, and record genres against the exact scope of each historian's thesis.",
      },
    },
  },

  "c3.9-12.d2.his.14.effects": {
    materials: "Great Depression causal web diagram, divergent-impacts group cards, and multi-cause flow organizer",
    stimulus:
      "Multi-Cause & Divergent-Effects Web — The 1929–1933 Great Depression\n• Interacting Causes: Speculative margin-buying stock boom + thousands of small uninsured unit banks + 1920s agricultural overproduction and falling farm prices + Federal Reserve monetary contraction shrinking credit + 1930 Smoot-Hawley Tariff triggering retaliatory global trade barriers.\n• Divergent Downstream Effects Across Groups:\n  - Urban Industrial & Black Workers: National unemployment hit 25%, while Black urban workers faced roughly double white jobless rates under 'last hired, first fired' hiring practices.\n  - Great Plains & Southern Tenant Farmers: Collapsing crop prices and foreclosures displaced tens of thousands of sharecroppers and tenant families onto western migration highways.\n  - Latin American Export Nations: U.S. tariff walls and collapsing commodity demand triggered sovereign debt defaults and political coups across multiple commodity exporters.\n  - Federal Institutional Structure: Bank failures spurred enduring U.S. New Deal reforms including federal deposit insurance (FDIC) and Social Security.",
    teach:
      "Complex historical turning points rarely stem from a single villain or trigger, and their ripples never land identically on every social group. In the Great Depression web, five interacting vulnerabilities—stock speculation, fragile uninsured banking, farm price slumps, tight central-bank credit, and retaliatory tariffs—amplified one another into a global contraction. Equally critical, the same macro crash produced starkly uneven downstream effects: racialized layoff patterns hit Black urban workers disproportionately hard, foreclosures uprooted tenant farmers, export-dependent Latin American republics faced currency and regime crises, and surviving voters reshaped American federal governance through FDIC insurance and Social Security. Tracing both converging causes and diverging group outcomes captures history's true complexity.",
    guided: {
      prompt: "Using the Multi-Cause & Divergent-Effects Web, why is blaming the entire 1929–1933 Great Depression solely on the October 1929 stock-market crash analytically incomplete?",
      choices: [
        "The October 1929 stock drop took place solely inside European commodity exchanges and left New York banks unscathed",
        "Margin speculation automatically enacted federal FDIC deposit insurance in November 1929 prior to factory layoffs",
        "Bank runs, farm deflation, tight credit, and tariffs combined to deepen the crash and split impacts across groups",
      ],
      correct: 2,
      hint: "Trace how several structural weaknesses combined to turn a market drop into a global depression, and notice how different groups experienced distinct consequences.",
    },
    practice: {
      prompt: "In the mid-14th century, Mongol-era Eurasian trade routes, dense medieval towns, and flea-borne *Yersinia pestis* interacted to produce the Black Death (1347–1353). How did its downstream effects diverge sharply across different European groups?",
      choices: [
        "Western serfs gained wage leverage, Eastern lords tightened serfdom, and Jewish communities faced violent pogroms",
        "Every European peasant household, noble estate, and urban religious minority shared equal wage rises and civic harmony",
        "The plague permanently halted Mediterranean maritime commerce for four centuries while leaving rural land tenures intact",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each group affected by the Columbian Exchange (driven by Iberian maritime navigation, imperial conquest, and biological isolation) to its distinct downstream outcome.",
      pairs: [
        ["Indigenous nations of the Americas lacking prior immunities to Afro-Eurasian pathogens", "Catastrophic demographic collapse alongside land dispossession and coerced labor systems"],
        ["West and Central African coastal and inland polities pulled into Atlantic plantation demand", "Escalating slave-raiding warfare, demographic drain, and political destabilization"],
        ["Eurasian peasant farming regions adopting American potatoes, maize, and sweet potatoes", "Higher per-acre calorie yields fueling steady 17th–19th-century population growth"],
        ["Spanish and global silver-trading merchants linked to Potosí and Zacatecas mines", "Transpacific Manila galleon commerce alongside European price inflation"],
      ],
    },
    check: {
      prompt: "Across 1848 Europe, three interacting pressures—1845–1847 potato and grain harvest failures, artisan displacement by mechanized factories, and liberal constitutional demands—sparked continent-wide revolutions. Which outcome captures their divergent downstream effects?",
      choices: [
        "Every European royal dynasty fell permanently in 1848 and immediately instituted universal adult voting rights",
        "Armies restored most kings, yet Habsburg serfdom ended for good and nationalism reshaped later European statehood",
        "Grain shortages lifted artisan guild earnings across France and Prussia, pausing industrial factory growth for decades",
      ],
      correct: 1,
    },
    reteach:
      "Picture a historical event like a central prism: several separate beams of light (economic stress, political friction, technological shifts, environmental shocks) enter one side together, interact inside the event, and exit the far side split into separate colored rays hitting different communities in completely different ways. Whenever you map complex causation, ask two linked questions: 'Which causes amplified each other going in?' and 'Who lost ground, who gained leverage, and which institutions permanently changed coming out?'",
    transfer: {
      setting: "Modern history symposium",
      prompt: "At a symposium on the 1973–1974 OPEC oil embargo, students map interacting causes—Yom Kippur War diplomacy, rising U.S. oil-import dependence, and post-Bretton Woods currency instability. Which summary best traces divergent downstream effects across regions?",
      choices: [
        "Quadrupled oil prices hit all nations identically, closing Japanese compact-car plants and draining Gulf state funds",
        "The oil embargo altered only American highway speed signs while leaving European inflation and developing debt steady",
        "Gulf exporters built huge revenues, Japanese compact cars gained U.S. share, and oil-importing poorer nations added debt",
      ],
      correct: 2,
    },
    show: {
      prompt: "Following the 1929–1933 Great Depression web and the Columbian Exchange case, which analytical statement best models high-school causal reasoning about multiple causes and divergent effects?",
      choices: [
        "Interacting causes converge inside major turning points and then distribute power, risk, and wealth unevenly across groups",
        "Every major historical transformation stems from one lone decisive force whose consequences strike all classes symmetrically",
        "Downstream consequences can be deduced from a single archival source without checking groups' unequal starting positions",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how multiple interacting causes produce a historical turning point with divergent downstream effects across groups",
        notYet: "Reduces a complex event to a single cause or claims every social group experienced the same undifferentiated aftermath.",
        partly: "Lists several causes leading into an event, but treats downstream effects uniformly rather than contrasting how distinct groups were affected.",
        yes: "Shows how multiple converging causes interacted and traces distinct, evidence-backed downstream consequences across different groups, regions, and institutions.",
      },
    },
  },

  "c3.9-12.d2.his.15": {
    materials: "deep-causes vs. trigger sorting mat, French Revolution & U.S. Civil War dossiers, and causal-layer outline",
    stimulus:
      "Causal Layer Comparison — Long-Term Structural Causes vs. Immediate Triggers\n• Case A (French Revolution, 1789):\n  - Long-Term Causes: Regressive Three Estates tax code exempting nobles and clergy; crushing royal war debt from the Seven Years' War and American Revolution; Enlightenment critiques of absolute rule; decades of wage stagnation vs. bread prices.\n  - Immediate Triggers: Catastrophic July 1788 hailstorm destroying harvests + King Louis XVI dismissing popular finance minister Jacques Necker on July 11, 1789, sparking the Storming of the Bastille three days later.\n• Case B (U.S. Civil War, 1861):\n  - Long-Term Causes: Constitutional entrenchment of chattel slavery; diverging free-labor and plantation-slavery economies; escalating territorial crises (Kansas-Nebraska Act, *Dred Scott*).\n  - Immediate Triggers: Abraham Lincoln's November 1860 election victory followed by Southern secession and the April 12, 1861 Confederate bombardment of Fort Sumter.",
    teach:
      "When building a historical argument, separating long-term structural causes from immediate triggering events is the difference between explaining why a powder keg existed and merely naming the match that lit it. In Case A, Louis XVI's dismissal of Jacques Necker in July 1789 triggered Parisian street mobilization and the Bastille attack, yet that spark ignited a national revolution only because decades of royal fiscal insolvency, privileged tax exemptions, and bread distress had already pushed the monarchy to the brink. Similarly, in Case B, shelling Fort Sumter set active warfare in motion in April 1861, while decades of constitutional, economic, and territorial conflict over slavery created the irreconcilable crisis. Strong historical theses weigh deep pressures first and show precisely why the trigger mattered when it arrived.",
    guided: {
      prompt: "Using Case A in the Causal Layer Comparison, why would arguing 'the July 1788 hailstorm caused the French Revolution' confuse a trigger with deeper causes?",
      choices: [
        "Crop loss spurred acute hunger, yet revolution erupted because decades of unfair taxes and royal debt eroded stability",
        "Severe hailstorms never struck 18th-century France, so later historians invented the 1788 crop failure for dramatic effect",
        "King Louis XVI abolished noble tax immunities in 1787, leaving the 1788 harvest shortfall as France's lone fiscal crisis",
      ],
      correct: 0,
      hint: "Contrast the immediate spark (1788 harvest shock / July 1789 dismissal) against the decades-long fiscal and social structures already straining France.",
    },
    practice: {
      prompt: "In May 1857, rumors that new Enfield rifle cartridges were greased with cow and pig fat sparked a mutiny among Indian sepoys at Meerut, igniting the 1857 Indian Rebellion. Which analysis properly separates the trigger from deeper long-term causes?",
      choices: [
        "Greased rifle cartridges represented a century-long land policy while Company revenue burdens were a single-day rumor",
        "Cartridge rumors were the spark, while Company annexations, heavy land taxes, and sepoy rank bias were deep causes",
        "Both cartridge rumors and Doctrine of Lapse annexations occurred on the exact same afternoon, leaving no causal layers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each historical element from the 1969 Stonewall Uprising and the 1989 Fall of the Berlin Wall as either a long-term structural cause or an immediate triggering event.",
      pairs: [
        ["Decades of state criminalization, police vice raids, workplace purges, and 1950s–1960s homophile organizing", "Long-term structural cause"],
        ["The June 28, 1969 NYPD raid on the Stonewall Inn in Greenwich Village", "Immediate triggering event"],
        ["Decades of stagnant East-Bloc economies, Poland's Solidarity union, and Gorbachev refusing Soviet military intervention", "Long-term structural cause"],
        ["East German spokesman Günter Schabowski's televised Nov. 9, 1989 remark announcing immediate border crossings", "Immediate triggering event"],
      ],
    },
    check: {
      prompt: "On November 9, 1989, East German official Günter Schabowski mistakenly announced at a live press conference that border travel rules took effect 'immediately,' sending thousands of Berliners to breach the Berlin Wall that night. How should a historian frame Schabowski's press conference in an argument explaining the Wall's collapse?",
      choices: [
        "As the sole root cause of the Cold War's end, because East Germany's economy and Soviet alliance were completely stable earlier that week",
        "As irrelevant trivia, because television broadcasts never influence the timing of historic political crowds",
        "As the immediate trigger that unlocked months of mass protests, Hungary's border opening, economic stagnation, and Moscow's refusal to deploy tanks",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Dry Forest vs. Lightning Bolt' test on any historical timeline. Long-term causes are the multi-year drought and dead pine needles building up across the forest—unequal laws, mounting debt, territorial rivalry, or systemic repression. The trigger is the specific lightning strike on one afternoon—a raid, an election, a misread press memo, or a shot fired at a fort. Without the dry forest, the lightning sputters out harmlessly; without the lightning, the timing and exact spark remain unexplained. Name both layers clearly in your argument and never let the spark overshadow the fuel.",
    transfer: {
      setting: "Civic history debate prep",
      prompt: "During debate prep on the 1969 Stonewall Uprising, a teammate argues: 'The modern LGBTQ+ rights movement began purely because police raided one Greenwich Village bar on June 28, 1969.' Which revision sharpens the argument by distinguishing trigger from deeper causes?",
      choices: [
        "Treat the June 28 raid as the trigger igniting decades of policing, job bans, and prior Mattachine/Bilitis organizing",
        "Omit the June 28 Greenwich Village raid from the timeline completely so listeners focus solely on 19th-century city laws",
        "Claim zero police vice raids or civic homophile advocacy societies existed anywhere in America prior to June 1969",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which thesis statement on the outbreak of the American Revolutionary War in April 1775 most rigorously distinguishes long-term structural causes from the immediate triggering event?",
      choices: [
        "Armed rebellion began solely because British regulars marched to Concord on April 19, 1775, with no post-1763 imperial clash",
        "Twelve years of imperial tax and assembly clashes eroded legitimacy, while April 19, 1775 fighting triggered open war",
        "Lexington and Concord formed a twenty-year fiscal doctrine whereas the 1765 Stamp Act was a one-hour military flashpoint",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing long-term structural causes from immediate triggering events inside a historical argument",
        notYet: "Treats the immediate flashpoint as the sole cause or reverses structural conditions and short-term triggers.",
        partly: "Lists both long-term disputes and the April 1775 clashes, but does not explain how deeper pressures made the immediate trigger explosive.",
        yes: "Clearly separates twelve years of structural constitutional and fiscal grievances from the immediate April 19 military trigger and links them into a coherent thesis.",
      },
    },
  },

  "c3.9-12.d2.his.16": {
    materials: "Reconstruction historiographic brief, competing-thesis comparison cards, and evidence-synthesis organizer",
    stimulus:
      "Historiographic Debate Brief — Why Did Federal Reconstruction Collapse by 1877?\n• Interpretation A (Northern Economic & Political Retreat): Emphasizes the Panic of 1873 depression, rising Northern weariness over federal occupation costs, and the partisan Compromise of 1877 withdrawing remaining troops.\n• Interpretation B (Organized Counterrevolution & Judicial Narrowing): Emphasizes coordinated white-supremacist paramilitary violence—such as the 1873 Colfax Massacre and Mississippi's 1875 'Shotgun Plan'—paired with Supreme Court rulings (*United States v. Cruikshank*, 1876) stripping federal enforcement of the Fourteenth Amendment.\n• Primary Evidence Pack: (1) 1873 Jay Cooke & Co. railroad-bankruptcy panic ledgers; (2) Sept. 1875 telegram from Mississippi Governor Adelbert Ames pleading for federal troops against armed polling intimidation, declined by President Grant amid Northern Ohio election fears; (3) *Cruikshank* (1876) opinion overturning federal convictions of Colfax perpetrators.",
    teach:
      "Constructing a persuasive high-school historical argument requires more than piling up quotes that agree with one side; it demands integrating multiple primary sources while directly engaging competing secondary interpretations. In the Reconstruction brief, Governor Ames's 1875 telegram bridges Interpretation A and Interpretation B simultaneously: armed voter intimidation on the ground drove the crisis (Interpretation B), while Northern political anxiety after the 1873 depression deterred President Grant from sending troops (Interpretation A), and the *Cruikshank* ruling sealed legal rollback. A reasoned historical argument stakes a clear defensible claim, marshals corroborated primary evidence, concedes what the rival interpretation illuminates, and explains why its integrated thesis accounts for the full record better.",
    guided: {
      prompt: "Using the Historiographic Debate Brief, which thesis best integrates primary evidence while addressing both Interpretation A and Interpretation B?",
      choices: [
        "Only the Panic of 1873 mattered, proving paramilitary terror and Supreme Court decisions played zero role by 1877",
        "Post-1873 Northern fatigue curbed troop resolve while Southern paramilitary terror and *Cruikshank* undid Black voting",
        "Interpretations A and B cancel one another out, leaving historians unable to integrate 1875 telegrams with court rulings",
      ],
      correct: 1,
      hint: "Look for the claim that explicitly acknowledges Northern retreat while integrating the 1875 Mississippi telegram and 1876 *Cruikshank* ruling.",
    },
    practice: {
      prompt: "Historians debating the 1868 Meiji Restoration in Japan weigh Interpretation 1 (external gunboat pressure from Commodore Perry's 1853 arrival forced modernization) against Interpretation 2 (centuries of internal Tokugawa merchant wealth, urban literacy, and indebted lower samurai had already primed regime change). Which argument best integrates primary records and both views?",
      choices: [
        "External Western gunboat treaties single-handedly created Japanese urban literacy and merchant finance overnight in 1868",
        "Internal samurai debt ledgers confirm Western naval treaties never actually entered Tokugawa ports during the 1850s",
        "Perry's 1853–1854 treaties sparked regime crisis, while domestic debt ledgers show internal strains enabled Meiji reform",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each analytical move in a high-school historiographic essay to the argumentative role it performs.",
      pairs: [
        ["Stating a qualified central thesis that weights interacting forces across sources", "Claim formulation"],
        ["Pairing a 1875 governor's telegram with an 1876 Supreme Court opinion to substantiate a mechanism", "Multi-source evidence corroboration"],
        ["Summarizing how a rival historian explains Northern voter fatigue after the 1873 railroad crash", "Engaging a competing interpretation"],
        ["Showing where the rival explanation stops short without dismissing the valid evidence it cites", "Rebuttal and synthesis"],
      ],
    },
    check: {
      prompt: "Two competing scholarly views examine President Truman's August 1945 decision to use atomic weapons: one emphasizes projected Allied invasion casualties in Kyushu (Operation Downfall), while another emphasizes emerging Cold War leverage as Soviet forces prepared to enter Manchuria. How does a strong historical argument handle Truman's July 1945 Potsdam diary alongside Joint Chiefs casualty estimates?",
      choices: [
        "Synthesize both texts to weigh invasion-casualty estimates alongside postwar diplomatic leverage over Soviet Asia",
        "Cut Truman's July 1945 Potsdam diary from the bibliography so the military-casualty view meets zero counterevidence",
        "Dismiss both wartime records alike because historians should rely exclusively on post-1990 commemorative interviews",
      ],
      correct: 0,
    },
    reteach:
      "Think of a historiographic argument as hosting a disciplined courtroom debate rather than delivering a one-sided commercial. First, examine all exhibits on the table—letters, ledgers, treaties, court rulings. Second, summarize the strongest version of a competing historian's reading ('While Scholar X rightly points to...'). Third, present your own claim backed by multiple corroborated primary sources that explain the pieces the rival view leaves hanging. Acknowledging competing interpretations makes your argument sturdier, not weaker.",
    transfer: {
      setting: "Senior thesis defense panel",
      prompt: "During a senior thesis panel on why the Western Roman Empire fractured in the 5th century, a panelist asks: 'Your draft blames frontier Germanic migrations exclusively, yet you cite tax-base collapse and civil wars in Chapter 2.' Which revision builds the strongest reasoned argument?",
      choices: [
        "Cut Chapter 2's imperial tax and civil-war archives so the argument stays narrowly centered on frontier invasions",
        "Argue internal tax decay and civil wars weakened Roman defenses, amplifying the decisive shock of frontier migrations",
        "Replace the analytical thesis with a neutral emperor timeline without weighing internal decay against frontier pressure",
      ],
      correct: 1,
    },
    show: {
      prompt: "Historians debate why industrial mechanization took off first in 18th-century Britain: Scholar 1 emphasizes high British urban wages plus cheap domestic coal seams; Scholar 2 emphasizes Atlantic plantation capital, enslaved labor supplying raw cotton, and protected colonial markets. Which concluding thesis best synthesizes multiple primary sources and competing interpretations?",
      choices: [
        "Cheap domestic coal alone drove British textile mills because Britain imported zero Atlantic cotton prior to 1850",
        "Atlantic sugar and cotton ledgers refute the physical presence of accessible coal beds across northern England",
        "Lancashire wage-coal ledgers and Liverpool cotton rolls show domestic incentives worked alongside Atlantic colonial supply",
      ],
      correct: 2,
      rubric: {
        what: "constructing a reasoned historical argument that integrates multi-source evidence and engages competing interpretations",
        notYet: "Advances a one-sided assertion while ignoring competing scholarly views or omitting corroborating primary evidence.",
        partly: "Mentions two competing interpretations or cites two primary sources, but summarizes them separately without building a unified thesis.",
        yes: "Corroborates diverse primary evidence across competing interpretations to advance a precise, nuanced historical thesis that weighs both arguments.",
      },
    },
  },

  "c3.9-12.d2.his.17": {
    materials: "cross-media accuracy checklist, Selma monograph vs. film brief, and archival verification log",
    stimulus:
      "Cross-Media Historical Audit — The 1965 Selma-to-Montgomery Campaign\n• Medium 1 (Scholarly History Monograph): Argues the 1965 Voting Rights Act grew from years of SNCC and Dallas County Voters League grassroots organizing (led by local figures like Amelia Boynton and Bernard Lafayette) combined with SCLC's national media strategy and tense strategic coordination with President Lyndon Johnson.\n• Medium 2 (Feature Historical Drama Film): Compresses three years of local Alabama organizing into two weeks centered on a few charismatic speeches and portrays President Johnson as wholly hostile to voting-rights legislation until one televised confrontation.\n• Archival Cross-Check: Declassified White House taped phone calls (January 15, 1965) record Johnson advising Martin Luther King Jr. on using a dramatic voting-rights case to build congressional momentum while cautioning that legislative timing was tight.",
    teach:
      "People encounter history not only in academic books, but across feature films, museum exhibits, podcasts, graphic novels, and short online videos—and every medium carries distinct storytelling conventions that can sharpen public engagement or distort historical accuracy. Comparing the Selma monograph and drama film against January 1965 White House recordings shows how cinematic compression works: shortening a three-year local organizing campaign into two weeks heightens narrative pace yet erases foundational grassroots work, while turning complex presidential negotiation into simple antagonism contradicts taped archival evidence. Checking competing media accounts directly against primary sources lets readers separate legitimate dramatic condensation from genuine historical inaccuracy.",
    guided: {
      prompt: "Using the Cross-Media Historical Audit, what does checking both the scholarly monograph and the feature film against the January 1965 White House phone tapes reveal?",
      choices: [
        "Feature drama films always outrank primary phone recordings because scripted dialogue reproduces private political motives",
        "Both the scholarly monograph and the dramatic film present identical portraits of local organizers and White House talks",
        "The film compresses multi-year SNCC organizing and heightens LBJ hostility beyond what January 1965 tapes document",
      ],
      correct: 2,
      hint: "Compare what the declassified Jan. 15, 1965 recording shows Johnson saying to Dr. King against how Medium 2 depicts him.",
    },
    practice: {
      prompt: "A peer-reviewed journal article on the Underground Railroad cites 19th-century vigilance-committee ledgers and William Still's Philadelphia records to show networks relied on word-of-mouth conductors, coded letters, and safe houses. Meanwhile, an interactive regional museum audio exhibit prominently presents 'secret quilt-pattern maps' as proven nationwide Underground Railroad signals despite zero verified antebellum archival corroboration. How should a critical viewer evaluate both media?",
      choices: [
        "Trust the journal's documented vigilance-committee archives and critique the exhibit's uncorroborated quilt folklore",
        "Favor the museum audio exhibit over the journal because museum galleries always apply stricter archival checks than print",
        "Reject both accounts completely because secret escape networks never produced verifiable 19th-century vigilance records",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cross-media storytelling choice to the historical-accuracy judgment it warrants when checked against primary archives.",
      pairs: [
        ["A film combines three real factory machinists into one composite character and notes the composite in its credits", "Transparent dramatic condensation with minor biographical shift"],
        ["A 90-second viral video claims 'Cleopatra built the Great Pyramids' despite a 2,500-year radiocarbon chronology gap", "Direct chronological inaccuracy refuted by archaeological evidence"],
        ["A graphic novel quotes sworn 1942 incarceration testimony verbatim inside illustrated speech bubbles", "Accurate primary-source fidelity adapted into visual medium"],
        ["A podcast omits 1921 Red Cross relief tallies and municipal insurance files to invent unverified casualty figures", "Unsupported claim diverging from verifiable archival tallies"],
      ],
    },
    check: {
      prompt: "A student compares a documentary podcast on the 1921 Tulsa Race Massacre with a print history chapter. The podcast highlights dramatic personal testimony from survivor Mary E. Jones Parrish while the print chapter cites 1921 Red Cross casualty registers and property-insurance claim filings to estimate Greenwood's economic loss. How should the student assess these two media together?",
      choices: [
        "Discard the podcast immediately because oral survivor testimony cannot stand beside written insurance claim files",
        "Cross-check both against 1921 records: they complement each other if quotes match Parrish's 1923 book and tallies fit",
        "Assume the print textbook chapter must be inaccurate whenever its analytical prose feels calmer than an audio podcast",
      ],
      correct: 1,
    },
    reteach:
      "Every medium has a built-in gravity: textbooks compress space, films compress time and invent crisp heroes-versus-villains tension, museum walls shorten captions, and short social-media clips chase shock hooks. When comparing two histories presented in different media, run a three-step audit: (1) Identify each work's central argument; (2) Spot where medium format compressed chronology, omitted secondary actors, or simplified motives; (3) Test the disputed point against verifiable primary records—letters, audio tapes, ledgers, or archaeology.",
    transfer: {
      setting: "Public history curation club",
      prompt: "A high-school public-history club reviews a viral 60-second video asserting 'Cleopatra engineered the Great Pyramids of Giza to intimidate Julius Caesar,' alongside a university museum web timeline dating Giza's pyramids to c. 2560 BCE and Cleopatra VII to 69–30 BCE. Which critique is most accurate?",
      choices: [
        "Both media represent equally valid scholarly readings because ancient Mediterranean chronology remains open to opinion",
        "The university museum timeline lacks dramatic voiceover narration, making the viral clip better for dating monuments",
        "Radiocarbon and epigraphic records date Giza 2,500 years before Cleopatra, refuting the viral clip's timeline",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student compares an academic essay on Japanese American incarceration (Executive Order 9066) with a biographical graphic novel (*They Called Us Enemy*) depicting childhood inside Rohwer and Tule Lake camps. Checking both against War Relocation Authority registers and congressional testimony, which cross-media evaluation is sharpest?",
      choices: [
        "The essay maps national legal policy while the graphic novel renders verified lived memory—best read beside WRA files",
        "The biographical graphic novel is automatically inaccurate because illustrated panels cannot transmit authentic testimony",
        "The essay and graphic novel flatly contradict each other because federal executive orders never touched camp daily life",
      ],
      correct: 0,
      rubric: {
        what: "critiquing central arguments and historical accuracy across secondary works presented in different media using primary evidence",
        notYet: "Dismisses visual/audio media out of hand or accepts dramatic compression without checking claims against primary records.",
        partly: "Notes format differences between two media (such as essay versus film or graphic novel) without testing accuracy against verifiable archives.",
        yes: "Evaluates each medium's central argument and format-driven choices directly against primary records to distinguish faithful adaptation from distortion.",
      },
    },
  },

  "c3.9-12.d2.his.2": {
    materials: "change-and-continuity two-era ledger, Latin America & Meiji Japan evidence cards, and persistence-vs-shift matrix",
    stimulus:
      "Two-Era Comparative Record — Change & Continuity Across Turning Points\n• Pair 1 (Latin American Independence — 1790 vs. 1840):\n  - Change: Spanish colonial viceroys were expelled, new republics wrote constitutions, abolished formal Iberian trade monopolies, and expanded direct trade with Britain and the United States.\n  - Continuity: Creole landed elites retained vast *hacienda* estates, Indigenous debt peonage and racial social hierarchies persisted, and the Catholic Church remained deeply influential in education and civic life.\n• Pair 2 (Meiji Japan — 1850 vs. 1900):\n  - Change: Tokugawa hereditary domains and samurai stipends ended; national conscript armies, rail networks, and mechanized silk mills transformed the state.\n  - Continuity: Imperial legitimacy remained the symbolic center of authority, and close state-business elite coordination carried into industrial *zaibatsu* firms.",
    teach:
      "Real historical eras almost never feature total rupture where everything starts from scratch, nor total stagnation where nothing moves; instead, genuine structural changes unfold alongside powerful continuities that endure underneath. Comparing Latin America in 1790 and 1840 shows dramatic political sovereignty and freer Atlantic commerce—a clear change—yet property ownership, rural labor coercion, and Creole elite dominance carried forward from colonial rule. Likewise, Meiji Japan overhauled feudal armies and factories within fifty years while preserving imperial symbolism and elite bureaucratic coordination. Identifying both what genuinely transformed and what persisted across two dated snapshots keeps historical analysis balanced and precise.",
    guided: {
      prompt: "Using Pair 1 in the Two-Era Comparative Record, which statement accurately separates genuine historical change from enduring continuity across Latin American independence?",
      choices: [
        "Republics replaced Spanish viceroys and ended trade monopolies, yet *hacienda* landholding and labor hierarchies endured",
        "Expelling Spanish viceroys immediately redistributed all *hacienda* estates equally to Indigenous and Afro-Latin peasants",
        "Nothing shifted politically between 1790 and 1840 because Madrid's kings still appointed every South American president",
      ],
      correct: 0,
      hint: "Pair one documented political/commercial shift between 1790 and 1840 with one social or economic structure that carried on afterward.",
    },
    practice: {
      prompt: "Comparing the Russian Empire in 1914 with the Soviet Union in 1936 reveals abolished private aristocratic estates, state-planned heavy industry, and expanded basic literacy alongside centralized authoritarian secret policing and state grain requisitions from peasants. What analytical pattern do these two snapshots establish?",
      choices: [
        "Total continuity: Bolshevik governance preserved the Romanov tsar and aristocratic estates without altering Russian society",
        "Simultaneous transformation and continuity: economic ownership and industrial capacity transformed sharply while centralized coercive state power endured",
        "Total rupture: Soviet leaders eliminated every form of centralized policing and rural grain extraction immediately in 1917",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Compare Antebellum Southern agriculture (1855) with Post-Reconstruction Southern agriculture (1895) by sorting each record as either a major historical change or an enduring continuity.",
      pairs: [
        ["The Thirteenth Amendment abolished chattel slavery, allowing formerly enslaved families to legalize marriages and establish independent Black churches and schools", "Genuine historical change"],
        ["Cotton remained the dominant regional cash crop tied to merchant credit and northern/European textile mills", "Enduring historical continuity"],
        ["Formerly enslaved citizens briefly voted and held local, state, and congressional office during Reconstruction", "Genuine historical change"],
        ["Coercive sharecropping debt contracts and convict-leasing systems kept land ownership concentrated among white planters", "Enduring historical continuity"],
      ],
    },
    check: {
      prompt: "Comparing Ming Dynasty governance (1600) with High Qing Dynasty governance (1750) shows Manchu conquest establishing a new multiethnic ruling dynasty, Banner armies, and vast Central Asian territorial expansion—while retaining Confucian civil-service examinations and provincial magistrate bureaucracy. How should a historian characterize this transition?",
      choices: [
        "Pure political chaos that erased Confucian examinations and dismantled provincial administration across China",
        "Complete stagnation in which territorial borders and military organization remained identical from 1600 to 1750",
        "Dynastic and territorial transformation paired with deliberate administrative continuity in Confucian bureaucratic staffing",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two historical dates—say 1790 and 1840, or 1870 and 1965—draw a vertical line down the middle of your notes: 'What Genuinely Shifted' on the left, 'What Carried On' on the right. Check across four domains—government power, labor/economy, social hierarchy, and daily culture. Often politics shifts rapidly on the surface (a new flag or constitution) while economic structures or social inequalities carry forward underneath. Documenting both columns with dated evidence makes your analysis immune to exaggeration.",
    transfer: {
      setting: "Comparative constitutional seminar",
      prompt: "In seminar, students compare English governance in 1600 (Tudor monarchy) and 1700 (post-1689 Bill of Rights) using parliamentary tax statutes and voter-qualification rolls. Which seminar claim accurately balances change and continuity?",
      choices: [
        "Parliament won binding supremacy over taxation and succession, yet propertied voting limits and monarchy continued",
        "The 1689 English Bill of Rights abolished hereditary monarchy and granted universal voting rights to every adult resident",
        "Royal taxation authority stayed untouched after 1689 because Parliament stopped convening once William took the throne",
      ],
      correct: 0,
    },
    show: {
      prompt: "A two-period evidence table compares sub-Saharan Africa and South Asia in 1900 (high European imperialism) versus 1968 (post-decolonization): independent sovereign parliaments and national flags replaced colonial governors, nationalized schools expanded secondary enrollment, yet colonial-drawn borders persisted and export economies remained heavily tied to raw cocoa, copper, and tea shipments to former imperial metropoles. Which analysis best captures this evidence?",
      choices: [
        "Decolonization swapped national flags only and produced zero political sovereignty or public schooling expansion by 1968",
        "Sovereign parliaments and wider schooling marked real change, while colonial borders and raw-export ties persisted",
        "Post-1968 independent nations redrew every colonial boundary cleanly and shifted quickly to exporting finished electronics",
      ],
      correct: 1,
      rubric: {
        what: "analyzing genuine historical change alongside enduring continuity across two dated eras using concrete evidence",
        notYet: "Claims everything changed completely or nothing changed at all without weighing dated evidence from both eras.",
        partly: "Identifies a real change or a real continuity from the evidence, but leaves out the paired counterpart.",
        yes: "Uses specific dated records from both periods to articulate clear political/social transformations alongside persistent structural continuities.",
      },
    },
  },

  "c3.9-12.d2.his.3": {
    materials: "shifting-significance case profiles, Rachel Carson & Ida B. Wells reception timelines, and inquiry-question cards",
    stimulus:
      "Shifting Historical Significance Dossier — Two Individuals Across Eras\n• Profile 1 (Rachel Carson's *Silent Spring*):\n  - 1962 Reception: Agrochemical executives dismissed Carson's research on DDT food-chain biomagnification as 'hysterical' anti-progress alarmism; some conservationists and President Kennedy's science panel quietly opened hearings.\n  - 1972–Present Significance: After the 1969 Cuyahoga River fire, the first Earth Day (1970), creation of the U.S. EPA, and the 1972 federal DDT ban, historians re-evaluated *Silent Spring* as the pivotal catalyst of modern environmental regulation.\n• Profile 2 (Ida B. Wells's Anti-Lynching Investigations):\n  - 1892 Reception: Armed arsonists destroyed her Memphis *Free Speech* press and major national dailies largely ignored her statistical refutations of lynching pretexts.\n  - 2022–Present Significance: Historians and the 2022 federal Emmett Till Antilynching Act recognize Wells's empirical data journalism as a foundational milestone in American civil-rights and investigative reporting.",
    teach:
      "Historical significance is not permanently stamped onto an action the day it happens; rather, how societies judge the importance of an individual's or group's actions shifts over time as later events, values, and power structures change. In 1892, white-dominated national newspapers sidelined Ida B. Wells's statistical anti-lynching pamphlets while Memphis mob violence drove her north; more than a century later, as civil-rights scholarship and federal legislation reshaped public memory, her empirical methodology is celebrated as foundational. Similarly, Rachel Carson's 1962 warnings gained transformative stature once late-1960s ecological crises mobilized mass civic support for federal environmental law. Asking *who* judged an action significant—and *why* their circumstances changed between two dates—reveals how significance evolves.",
    guided: {
      prompt: "Using the Shifting Historical Significance Dossier, what explains why Rachel Carson's *Silent Spring* carried far greater public and institutional significance in 1972 than when it first appeared in 1962?",
      choices: [
        "Rachel Carson revised *Silent Spring* completely in 1971 to remove every scientific reference to DDT or pesticide spray",
        "Late-1960s pollution crises, Earth Day mobilization, and the EPA shifted the civic context in which readers judged her book",
        "Agrochemical trade associations unanimously endorsed a federal DDT ban in 1962 before biologists finished reading her text",
      ],
      correct: 1,
      hint: "Compare the political and environmental circumstances of 1962 with the civic and institutional shifts occurring between 1969 and 1972.",
    },
    practice: {
      prompt: "In 1952, mathematician Alan Turing was prosecuted under British anti-gay laws and his World War II Enigma codebreaking at Bletchley Park stayed hidden under Official Secrets classification. By the 2010s, Turing appeared on the £50 banknote and received a formal royal pardon as a founder of computer science and wartime hero. Which pair of inquiry questions best tests why the significance of his actions changed?",
      choices: [
        "What residential street address did Turing occupy in 1938, and how many metal keys sat on a standard German typewriter?",
        "Why did British dailies print detailed Bletchley Park blueprints in 1943, and why did digital computers fade after 1990?",
        "How did secrecy laws and anti-gay prosecution hide Turing in 1952, while declassification and computing lifted recognition?",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each historical figure's actions to how shifting contexts altered the significance later generations assigned to them.",
      pairs: [
        ["Bartolomé de las Casas's 1542 critique of Spanish *encomienda* abuses", "Used first in Spanish royal law debates, later weaponized in rival Protestant propaganda, and later studied in human-rights history"],
        ["Clara Lemlich's 1909 Yiddish strike speech mobilizing 20,000 garment workers", "Initially resisted by shop bosses as unruly disruption, later elevated as a watershed after the 1911 Triangle Fire spurred safety reform"],
        ["Ida B. Wells's 1892 statistical pamphlets documenting lynching", "Marginalized by Jim Crow mainstream presses in 1892, later honored in modern investigative journalism and 2022 federal law"],
        ["Alan Turing's 1940s Bletchley Park decryption algorithms", "Classified and eclipsed by 1952 prosecution, later celebrated globally once archives opened and digital computing reshaped society"],
      ],
    },
    check: {
      prompt: "In 1542, Dominican friar Bartolomé de las Casas petitioned Spain's King Charles V to curb abuses against Indigenous peoples. Why did English and Dutch publishers translate his writings enthusiastically during the late 1500s and 1600s for a completely different reason?",
      choices: [
        "Rival Protestant empires turned his Spanish moral critique into 'Black Legend' propaganda to justify attacking Spain",
        "English and Dutch trade guilds hoped translating his treatise would restore Spanish *encomienda* labor tributes abroad",
        "Spain's King Charles V paid Dutch printing houses in 1650 to circulate Las Casas's tracts strictly as coastal charts",
      ],
      correct: 0,
    },
    reteach:
      "To test shifting significance, ask the same three-part question at Date 1 and again at Date 2: 'Who was paying attention? What outcomes had unfolded by then? What civic values or power structures governed public memory?' An obscure warning, a suppressed protest, or a classified invention can look minor—or threatening—in Year 1, yet stand out as a turning point decades later once downstream crises, declassified archives, or new social movements expose what was at stake.",
    transfer: {
      setting: "Museum exhibition committee",
      prompt: "A museum committee plans an exhibit on 23-year-old garment worker Clara Lemlich's 1909 call for a general strike in New York. How should curators explain why her speech mattered differently in November 1909 versus April 1911?",
      choices: [
        "State that factory owners applauded Lemlich's 1909 safety speech yet forgot her completely after the 1911 Triangle fire",
        "Contrast bosses' 1909 dismissal of strikers with post-1911 outrage after the Triangle fire validated safety warnings",
        "Focus strictly on 1909 garment sewing-machine stitching counts without mentioning either the strike or 1911 labor laws",
      ],
      correct: 1,
    },
    show: {
      prompt: "In November 1859, many moderate Northern newspapers joined Southern leaders in condemning abolitionist John Brown's raid on Harpers Ferry as reckless treason. Yet by 1863, Union regiments marched into battle singing 'John Brown's Body' after the Emancipation Proclamation. Which set of questions best assesses how changing context shifted the significance of Brown's action?",
      choices: [
        "Did John Brown manage a woolen mill in Massachusetts, and how many bricks built the Harpers Ferry arsenal engine house?",
        "Why did Southern cotton planters adopt 'John Brown's Body' in 1863 while Northern abolitionists abandoned emancipation?",
        "Who feared civil war in late 1859, and how did active war and federal emancipation by 1863 alter Northern views of his raid?",
      ],
      correct: 2,
      rubric: {
        what: "formulating historical questions to assess how changing contexts alter the significance of an individual's or group's actions over time",
        notYet: "Treats an action's historical meaning as fixed forever or asks factual trivia unrelated to shifting audiences and contexts.",
        partly: "Notes that opinions of John Brown changed between 1859 and 1863, but omits the specific contextual drivers (fear of war vs. Union emancipation aims).",
        yes: "Poses targeted questions connecting who judged the action in each era to specific shifting political, military, and moral contexts between 1859 and 1863.",
      },
    },
  },

  "c3.9-12.d2.his.4": {
    materials: "perspective-factors web, 1787–1788 ratification actor cards, and multi-factor influence matrix",
    stimulus:
      "Multi-Factor Perspective Web — 1787–1788 U.S. Constitution Ratification Debate\n• Actor A (Coastal Boston Merchant — Federalist): Shaped simultaneously by (1) unpaid Continental war-bond holdings losing value under weak Confederation finances; (2) British exclusion of American vessels from Caribbean sugar ports; (3) anxiety over Shays's Rebellion debtor-relief laws threatening contract stability; and (4) interstate mercantile credit networks.\n• Actor B (Western Massachusetts Smallholder — Anti-Federalist): Shaped simultaneously by (1) farm foreclosures enforced by eastern courts demanding scarce silver coin for taxes; (2) lived Revolutionary War memories of distant parliamentary taxation without local control; (3) fierce attachment to town-meeting self-rule; and (4) alarm that the 1787 draft lacked a written Bill of Rights.",
    teach:
      "Historical actors almost never hold a viewpoint for one neat textbook reason; instead, economic stakes, social status, geography, lived memory, ideology, and immediate events weave together to shape how people interpret their world. In the 1787–1788 Ratification Web, neither the Boston merchant nor the western Massachusetts farmer was acting blindly: the merchant's Federalism fused war-bond finances, maritime trade exclusion, and contract anxieties, while the farmer's Anti-Federalism fused hard-currency foreclosure pain, town-meeting traditions, and Revolutionary suspicion of remote power. Tracing interacting factors explains historical disagreement with analytical depth instead of flat stereotypes.",
    guided: {
      prompt: "Using the Multi-Factor Perspective Web, why is claiming 'Western Massachusetts Anti-Federalists opposed the 1787 Constitution solely because they disliked trade' historically weak?",
      choices: [
        "Western Massachusetts smallholders owned the largest Atlantic merchant fleets in New England throughout the 1780s",
        "Backcountry Anti-Federalists enthusiastically backed distant federal tax courts and opposed drafting a Bill of Rights",
        "Foreclosure pain, memories of distant taxation, town-meeting norms, and the missing Bill of Rights drove skepticism",
      ],
      correct: 2,
      hint: "Look across all four interacting factors shaping Actor B—economic distress, political memory, local governance habits, and constitutional rights.",
    },
    practice: {
      prompt: "During the late 1870s, the California Workingmen's Party rallied white urban laborers behind exclusionary anti-Chinese rhetoric. Which analysis best traces the complex, interacting factors shaping that movement's perspective?",
      choices: [
        "Post-1873 depression joblessness, rail-layoff wage fears, land resentment, and racial press cartoons fueled exclusion",
        "Chinese immigrants controlled every California railroad board in 1878, creating a purely corporate tax dispute without race",
        "California experienced a tight labor shortage with zero unemployment in 1878, separating racial cartoons from wage fears",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each historical actor's viewpoint to the combination of interacting personal, economic, and contextual factors that shaped it.",
      pairs: [
        ["Qing statesman Zeng Guofan advocating Western steamships while defending Confucian civil governance (1860s)", "Classical scholarly training + shock of Opium War naval defeats + urgent Taiping Rebellion survival"],
        ["Lowell textile mill women petitioning the Massachusetts legislature for a 10-hour workday (1845)", "Long mechanized loom shifts + Republican 'daughters of freemen' heritage + growing labor-press solidarity"],
        ["Coastal Boston merchants endorsing a stronger federal Constitution (1787)", "Depreciated war bonds + British West Indies trade barriers + fear of state paper-money debt relief"],
        ["Western Massachusetts smallholders demanding a Bill of Rights before ratification (1788)", "Hard-coin farm foreclosures + Revolutionary anti-tax memory + local town-meeting governance habits"],
      ],
    },
    check: {
      prompt: "Why did Qing Dynasty official Zeng Guofan support building modern Western-style gunboats and arsenals during the 1860s Self-Strengthening Movement while firmly rejecting Western parliamentary democracy?",
      choices: [
        "He remained completely unaware of Western steamships or artillery and aimed to disband the imperial Qing army altogether",
        "Confucian moral training met Opium War and Taiping crises, pushing him to adopt Western weapons to defend Qing rule",
        "British treaty envoys legally required Qing shipyard commanders to preserve Confucian examination halls inside arsenals",
      ],
      correct: 1,
    },
    reteach:
      "When someone in history takes a striking stand—supporting a constitution, backing a strike, or resisting reform—imagine placing four lenses around that person: (1) Livelihood & Material Stake (how do they earn a living or owe debt?), (2) Social & Geographic Position (urban port, rural tenancy, gender, status), (3) Ideas & Cultural Traditions (religion, political heritage), and (4) Recent Shocks (war, recession, uprising). Explaining how at least two or three of those lenses reinforced one another builds rich historical perspective-taking.",
    transfer: {
      setting: "Civic empathy & history seminar",
      prompt: "In a 1933 Nebraska county, two neighboring farmers react oppositely to the New Deal's Agricultural Adjustment Act (which pays landowners to retire surplus wheat acreage): Neighbor 1 supports it enthusiastically while Neighbor 2 protests fiercely. Which multi-factor analysis best accounts for their split?",
      choices: [
        "Both Nebraska neighbors held identical farm mortgages and simply flipped a silver coin outside the county courthouse",
        "Neighbor 2 had never encountered winter wheat production because 1933 Nebraska specialized purely in orchard citrus",
        "Land tenure (paid owner vs. evicted tenant), drought debt, and competing political traditions drove their split views",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 1845, hundreds of young women operating power looms in Lowell, Massachusetts signed petitions to the state legislature demanding a ten-hour workday limit. Which synthesis best explains the interacting factors shaping their perspective?",
      choices: [
        "Loom speedups and wage cuts combined with evangelical reform, Revolutionary heritage, and women's labor newspapers",
        "Lowell textile workers petitioned strictly because Massachusetts laws barred women from reading local newspapers or ledgers",
        "Factory owners quietly drafted the ten-hour petitions themselves to attract European travelers to Merrimack River mills",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how multiple interacting material, social, cultural, and event-driven factors shape a historical perspective",
        notYet: "Reduces a historical actor's viewpoint to one simplistic stereotype or ignores how context interacts with social position.",
        partly: "Identifies one economic or ideological influence accurately, but leaves out how multiple factors worked together.",
        yes: "Synthesizes material conditions, social position, cultural traditions, and contemporary events to explain why historical actors held their specific perspective.",
      },
    },
  },

  "c3.9-12.d2.his.5.contexts": {
    materials: "cross-era social-insurance comparison sheet, historical-context shift cards, and expectation-mapping chart",
    stimulus:
      "Cross-Era Context Comparison — Public Expectations of Social Insurance (1890s vs. 1935 vs. 2020s)\n• 1890s Industrial Era: Rapid factory growth alongside limited federal tax structures, prevailing laissez-faire self-reliance norms, and fraternal/church relief led many Americans outside organized labor to view unemployment or old-age poverty primarily as private family or municipal charity responsibilities.\n• 1935 Great Depression: With unemployment exceeding 20%, thousands of bank failures wiping out frugal households' lifetime savings, and state relief funds exhausted, public expectations pivoted sharply toward federal Social Security and unemployment insurance as baseline civic safeguards.\n• 2020s Demographic Context: Higher life expectancies, lower birth rates, and shifting worker-to-retiree ratios shift contemporary public debate not toward abolishing social insurance, but toward payroll-cap adjustments, retirement ages, and fiscal sustainability.",
    teach:
      "People do not form expectations about government, war, schooling, or public health in a timeless vacuum; the broader historical conditions of their era set the horizon of what feels normal, urgent, or unthinkable—and those contexts keep reshaping perspectives right into the present. Comparing the 1890s, 1935, and the 2020s shows how changing economic realities rewired American expectations of federal social insurance: when depression crushed even thrifty families and overwhelmed local charities, the 1890s assumption of purely private relief broke down; decades later, aging demographics shifted public questions once more toward long-term solvency. Comparing circumstances across eras explains why people in different times drew different boundaries around public responsibility.",
    guided: {
      prompt: "Using the Cross-Era Context Comparison, how did shifting economic conditions between the 1890s and 1935 alter widespread public expectations of federal social insurance?",
      choices: [
        "Bank crashes, mass joblessness, and drained state relief convinced majorities private charity alone could not cope",
        "Longer 1935 life spans eliminated factory layoffs completely, prompting families to dissolve local church charity boards",
        "Public expectations stayed completely static from 1890 to 1935 because laissez-faire doctrines blocked Social Security",
      ],
      correct: 0,
      hint: "Compare what happened to savings, jobs, and local relief funds by 1935 relative to the 1890s assumptions.",
    },
    practice: {
      prompt: "Public opinion polls show strong U.S. public support for strict neutrality laws in 1937, yet overwhelming bipartisan support for overseas military alliances and global engagement by 1947. Which cross-era context comparison best explains this shift in perspective?",
      choices: [
        "American voters forgot World War I completely by 1937 and suddenly noticed European capitals on world atlases in 1947",
        "WWI casualty regret and Depression focus shaped 1937 neutrality, while Pearl Harbor and Cold War threats reshaped 1947",
        "Congressional neutrality statutes legally required citizens to reverse foreign-policy preferences every ten calendar years",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each era's broader historical circumstances to the public perspective or social expectation those conditions fostered.",
      pairs: [
        ["1660 Europe exhausted by three decades of devastating Thirty Years' War religious conflict", "Widespread readiness to accept strong centralized monarchy as a guarantor of civil order"],
        ["1789 France experiencing print-culture debate, fiscal bankruptcy, and American constitutional examples", "Rising middle-class and urban expectation of popular sovereignty and written limits on kings"],
        ["1900 industrial coal towns equating thick factory smoke with steady paychecks and civic growth", "Widespread public tolerance of coal soot as an unavoidable badge of prosperity"],
        ["1970 metropolitan America facing deadly smog inversions, medical lung studies, and Earth Day activism", "Strong public consensus backing enforceable federal Clean Air Act emission standards"],
      ],
    },
    check: {
      prompt: "Between 1870 and 1938, American expectations around secondary education shifted dramatically from viewing high school as an option for a small minority (~2% graduating) to expecting nearly all adolescents to attend public high school. Which contextual change best explains that generational shift in perspective?",
      choices: [
        "Rural farm families in 1870 already prohibited adolescent harvest work to train youths for industrial office computing",
        "Public high-school classrooms were banned nationwide inside U.S. cities until Congress ratified a 1935 amendment",
        "Mechanized jobs, child-labor bans, and Depression youth job scarcity shifted norms toward universal high school",
      ],
      correct: 2,
    },
    reteach:
      "To compare how historical circumstances shape perspectives across time, imagine putting two dated snapshots side by side and asking: 'What big reality loomed outside everyone's window in Year A versus Year B?' People in 1900 saw smokestacks and thought 'jobs'; people in 1970 saw smog alerts and asthma hospital data and thought 'pollution regulation.' Comparing the surrounding structure—economy, technology, crises, laws—lets you explain shifting public mindsets without judging earlier generations by anachronistic standards.",
    transfer: {
      setting: "Public policy history panel",
      prompt: "On a city-history panel discussing municipal clean-air rules, a student asks why a 1904 chamber-of-commerce postcard proudly pictured black factory smoke over the riverfront whereas 1972 council minutes backed tough particulate scrubbers. Which explanation connects historical contexts across both dates?",
      choices: [
        "In 1904 smoke signaled jobs amid scant lung science; by 1972 smog crises, medical studies, and federal law shifted norms",
        "Urban residents in 1904 could not visually distinguish black coal smoke until broadcast television spread in the 1950s",
        "By 1972 heavy manufacturing had vanished nationwide, leaving scrubber ordinances purely symbolic with zero cost debate",
      ],
      correct: 0,
    },
    show: {
      prompt: "Comparing public debates over women's workplace participation in 1920 (post-WWI return of male soldiers and legal marriage bars in teaching/clerical firms) versus 1975 (service-sector expansion, 1964 Civil Rights Act Title VII, and dual-earner household inflation pressures), which comparative statement best links historical circumstances to changing perspectives?",
      choices: [
        "Public expectations around women's paid careers remained completely unchanged from 1920 to 1975 across every U.S. sector",
        "Service-job growth, Title VII equality law, and household living costs shifted norms toward durable paid careers",
        "Formal 1920 marriage bars in clerical firms were drafted exclusively by women's labor unions seeking higher tax brackets",
      ],
      correct: 1,
      rubric: {
        what: "comparing how changing historical contexts across two eras shape and continue to shape people's perspectives and expectations",
        notYet: "Describes one era in isolation or attributes shifting social attitudes purely to random opinion changes disconnected from historical conditions.",
        partly: "Notes that attitudes differed between two eras, but omits concrete economic, legal, or demographic circumstances driving the shift.",
        yes: "Directly connects specific structural circumstances across two historical eras to clear changes in what broader communities expected and debated.",
      },
    },
  },

  "c3.9-12.d2.his.6": {
    materials: "Turner vs. Limerick frontier excerpts, historian-viewpoint tracing sheet, and historiographic lens cards",
    stimulus:
      "Historiography Side-by-Side — Two Writers Interpreting the American West\n• Account 1 (Frederick Jackson Turner, 1893, 'The Significance of the Frontier in American History'): Writing as a Midwestern university scholar just after the 1890 U.S. Census declared the frontier closed, Turner celebrated westward movement as the crucible forging American individualism and democracy. His narrative centered white Anglo pioneer farmers while describing Indigenous homelands as 'free land.'\n• Account 2 (Patricia Nelson Limerick, 1987, *The Legacy of Conquest*): Writing nearly a century later amid environmental history and multicultural civil-rights scholarship, Limerick reframed the West not as a disappearing line of 'free land' but as an enduring region of imperial conquest, federal water and military investment, extractive corporate mining, and ongoing encounters among Indigenous, Mexican, Asian, Black, and Anglo communities.",
    teach:
      "History is not a self-writing transcript of the past; historians themselves live inside specific eras, carry disciplinary questions, and hold social viewpoints that visibly shape which actors step into the spotlight, which archives get consulted, and which terms frame the narrative. Comparing Turner's 1893 essay with Limerick's 1987 book exposes that craft clearly: Turner's late-19th-century frontier lens elevated pioneer self-reliance and literally erased Indigenous sovereignty behind the phrase 'free land,' whereas Limerick's late-20th-century social and environmental lens brought federal infrastructure, dispossession, and multiracial Western communities back into view. Tracing a historian's perspective does not mean dismissing all history as fiction—it means reading secondary accounts with clear eyes about what their lens illuminates and what it leaves at the margins.",
    guided: {
      prompt: "Comparing Frederick Jackson Turner (1893) and Patricia Nelson Limerick (1987) in the Historiography Side-by-Side, how did each writer's historical viewpoint shape the history they produced?",
      choices: [
        "Both historians built their arguments on identical Indigenous treaties and reached one shared definition of 'free land'",
        "Turner's 1890s pioneer lens erased Indigenous claims; Limerick's 1980s lens centered conquest, federal aid, and diversity",
        "Patricia Limerick fabricated the 1890 U.S. Census report to refute Turner, proving modern scholars avoid federal data",
      ],
      correct: 1,
      hint: "Look closely at which groups, institutions, and organizing metaphors each historian chose to center because of their era and questions.",
    },
    practice: {
      prompt: "Early 1900s 'Dunning School' historians writing during the height of Jim Crow segregation portrayed Reconstruction as corrupt 'misrule' imposed on Southern whites, citing mostly white planter newspapers. In 1935, sociologist and historian W. E. B. Du Bois published *Black Reconstruction in America*, centering Black agency, public-school creation, and freedpeople's testimony. What does this contrast reveal about historical writing?",
      choices: [
        "W. E. B. Du Bois and William Dunning shared identical racial assumptions and disagreed only over Civil War battle dates",
        "Zero primary records of Reconstruction schools survived until 1995, forcing early Jim Crow scholars to guess blindly",
        "A historian's era and standpoint govern whose archives look credible and how an entire historical period gets framed",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each history writer's perspective and context to the framing choice visible in the account they produced.",
      pairs: [
        ["Herodotus writing in 5th-century BCE Athens after Greek victories over Persia", "Frames the Greco-Persian Wars as a contrast between Greek civic freedom and Persian royal autocracy"],
        ["19th-century French nationalist military officer writing a biography of Napoleon Bonaparte", "Emphasizes battlefield tactical genius and national glory while sidelining Haitian revolution resistance"],
        ["21st-century Atlantic economic historian writing a book on the Napoleonic era", "Centers Caribbean sugar revenues, Saint-Domingue's loss, and global maritime trade blockades"],
        ["1893 Progressive-era Midwestern professor writing right after the 1890 U.S. Census", "Centers Anglo agrarian pioneers while framing Indigenous homelands as open 'free land'"],
      ],
    },
    check: {
      prompt: "Why do two rigorously researched biographies of Napoleon Bonaparte—one written by a 19th-century European diplomatic historian and another by a 21st-century Atlantic social historian—devote dramatically different chapter counts to the 1802 French expedition to Saint-Domingue (Haiti)?",
      choices: [
        "Each scholar's disciplinary lens shifted what felt central: European court diplomacy versus Atlantic slavery and empire",
        "Nineteenth-century French historians lacked affordable printing paper to write more than two chapters on overseas wars",
        "Modern Atlantic historians ignore European battlefields altogether because 1815 Waterloo treaties vanished from archives",
      ],
      correct: 0,
    },
    reteach:
      "Every history book has an author standing behind a camera lens. Before summarizing a secondary account, peek behind the camera and check three clues: (1) When and where did the historian write? (2) What subfield or big question drives them—military strategy, labor from below, constitutional law, or environmental change? (3) Whose voices fill the footnotes and whose voices stay silent? Spotting the writer's angle lets you extract what their book sees brilliantly while knowing what other books you need alongside it.",
    transfer: {
      setting: "Library historiography review",
      prompt: "While reviewing two library books on World War II for a research paper, you notice Book A (a 1958 general's campaign history) devotes 90% of its pages to Allied commanders' maps, while Book B (a 2016 social history) centers home-front women welders, Black servicemen's Double V campaigns, and rationing boards. How should you evaluate their differences?",
      choices: [
        "Conclude Book A fabricated every Allied invasion map simply because it omits chapters on domestic factory welders",
        "See how military versus social-history lenses guided each author's archive choices, and combine both for fuller context",
        "Discard Book B from your bibliography because authentic World War II history treats battlefield troop maneuvers alone",
      ],
      correct: 1,
    },
    show: {
      prompt: "A high-school researcher examines two chapters on the Industrial Revolution: a 1920s business-school history celebrating steam-engine inventors and corporate growth metrics, and a 2010s environmental-and-labor history tracking coal-smoke mortality, child-textile testimony, and global cotton supply chains. Which analytical conclusion best traces how historians' viewpoints shape their work?",
      choices: [
        "Both accounts show surviving British archives cannot confirm whether coal steam engines operated in the 19th century",
        "The 2010s history copied the 1920s business chapter verbatim while inserting contemporary photographs of textile mills",
        "Each writer's era and research lens guided which archives and actors entered the story, yielding complementary narratives",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how a history writer's era, viewpoint, and disciplinary questions shape source selection and narrative framing",
        notYet: "Treats secondary accounts as purely neutral transcripts or claims differing historical viewpoints prove one author lied about basic facts.",
        partly: "Notes that two historical accounts emphasize different topics, but does not tie those choices to the writers' eras, standpoints, or questions.",
        yes: "Explicitly links each historian's historical moment and disciplinary lens to their chapter focus, source base, and framing of actors and causes.",
      },
    },
  },

  "c3.9-12.d2.his.7": {
    materials: "present-lens re-reading case cards, 1918 flu & Roman climate brief, and productive-inquiry vs. anachronism guide",
    stimulus:
      "Present-Day Perspectives & Historical Re-Interpretation\n• Case 1 (The 1918 Influenza Pandemic): For nearly a century, many U.S. survey textbooks spent a single paragraph on the 1918 flu, treating it as a brief footnote to World War I treaties. After the 2020 COVID-19 pandemic, historians and students returned to 1918 municipal archives asking newly urgent questions about school-closure timing, mask ordinances, racial disparities in hospital access, and public-trust messaging.\n• Case 2 (Ancient Roman Climate & Agriculture): Twenty-first-century climate concerns prompted Roman historians to collaborate with paleoclimatologists studying Greenland ice cores and Alpine tree rings—re-examining how the 'Roman Climate Optimum' and later 6th-century volcanic cooling interacted with imperial grain harvests and fiscal stability.",
    teach:
      "History itself does not change, yet each generation revisits the archive with new present-day concerns that illuminate evidence earlier readers walked right past. In Case 1, living through 2020 public-health debates spurred scholars to pull dusty 1918 city health ledgers off library shelves and compare Philadelphia versus St. Louis social-distancing outcomes—questions that barely appeared in 1960s textbooks. In Case 2, modern climate science pushed classical scholars to pair Latin estate records with ice-core proxies. Crucially, good historians welcome present-day curiosity to generate fresh *questions* while guarding against *presentism*—never pretending historical actors possessed today's scientific data or moral vocabulary.",
    guided: {
      prompt: "Using the Present-Day Perspectives brief, how did 21st-century concerns legitimately reshape historical scholarship on both the 1918 pandemic and the Roman Empire?",
      choices: [
        "Modern researchers rewrote surviving 1918 health bulletins and forged Roman ice cores to match current news cycles",
        "Contemporary crises pushed university historians to abandon archival records completely in favor of online opinion polls",
        "Current public-health and climate concerns spurred fresh questions and new archival readings without inventing facts",
      ],
      correct: 2,
      hint: "Notice the difference between asking new evidence-backed questions driven by today's issues versus distorting what actually happened.",
    },
    practice: {
      prompt: "Rising 21st-century debates over algorithmic misinformation and social-media polarization have spurred historians to publish major new studies of 17th-century European pamphlet wars and 1890s yellow journalism. Which statement best explains this historiographic trend?",
      choices: [
        "Modern media anxieties prompt scholars to examine how earlier print surges reshaped rumor reach and civic trust",
        "Seventeenth-century English pamphlet shops actually ran digital social algorithms uncovered in archives during 2022",
        "Nineteenth-century yellow-journalism microfilms stayed legally sealed until 2020, blocking all earlier scholarship",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Distinguish productive present-inspired historical questions from flawed presentism (anachronism) that misreads past actors through modern assumptions.",
      pairs: [
        ["Using 2020s heatwave concerns to investigate how 1890s New York tenement dwellers coped with lethal summer heat spells", "Productive present-inspired historical inquiry"],
        ["Blaming 1890s tenement builders for ignoring 21st-century satellite greenhouse-gas computer models", "Anachronistic presentism"],
        ["Using modern gig-economy debates to examine how 19th-century piecework garment contracts allocated worker risk", "Productive present-inspired historical inquiry"],
        ["Assuming 19th-century garment workers intentionally designed contracts to mimic modern smartphone delivery apps", "Anachronistic presentism"],
      ],
    },
    check: {
      prompt: "Why do historians draw a sharp line between letting present-day concerns inspire a fresh research question versus committing anachronistic presentism?",
      choices: [
        "Present-day civic issues should never inspire historical topics because scholars may only repeat 1900 survey questions",
        "Present concerns can open fresh archives, yet past actors must still be read within their own era's knowledge and limits",
        "Anachronistic presentism strengthens historical fidelity by crediting ancient builders with modern climate data models",
      ],
      correct: 1,
    },
    reteach:
      "Think of present-day concerns as a spotlight you carry into a vast dark museum warehouse. When society cares deeply about pandemics, supply chains, climate, or gig work, your spotlight swings toward shelves of 1918 health boards, 18th-century monsoon shipping ledgers, or 1890s piecework receipts that earlier visitors ignored. The spotlight legitimately guides *where you look* and *what you ask*—just never let your modern flashlight trick you into claiming past people knew what only our century knows.",
    transfer: {
      setting: "Current-events history seminar",
      prompt: "Amid contemporary debates over gig-economy worker classification (independent contractor vs. employee), a seminar student studies 19th-century dockside day-labor 'shape-up' hiring and home-based garment piecework. Which framing shows strong command of present-day perspective in history?",
      choices: [
        "Claim 1880s waterfront hiring bosses deliberately copied modern rideshare pricing algorithms from Silicon Valley",
        "Avoid citing any 19th-century wage contract ledgers because present labor disputes cannot inform historical study",
        "Show how gig-work debates spurred revisiting earlier piecework contracts while reading 1880s choices in 1880s context",
      ],
      correct: 2,
    },
    show: {
      prompt: "Following 2020s global semiconductor and shipping bottlenecks, historians began publishing new comparative research on 17th–18th-century Indian Ocean monsoon trade chokepoints and silver-galleon disruptions. Which explanation best evaluates how present concerns shape interpretations of the past?",
      choices: [
        "Modern shipping bottlenecks inspired fresh research on monsoon-trade delays while staying rooted in 17th-century records",
        "Twenty-first-century container shortages retroactively altered the historic sailing routes of 1600s Dutch merchant fleets",
        "Maritime historians studying early-modern trade must ignore contemporary questions entirely to preserve archive accuracy",
      ],
      correct: 0,
      rubric: {
        what: "explaining how present-day concerns generate new historical questions and interpretations while avoiding anachronism",
        notYet: "Claims today's perspectives either never influence historians or inevitably corrupt history by projecting modern realities backward.",
        partly: "Notes that modern events prompt fresh interest in a past topic, but omits either how new evidence is examined or how to avoid anachronism.",
        yes: "Clearly explains how contemporary concerns inspire new evidence-based historical questions and overlooked archival readings while respecting past actors' own historical limits.",
      },
    },
  },

  "c3.9-12.d2.his.8": {
    materials: "archival-representation breakdown chart, Colonial Virginia probate brief, and missing-voice audit cards",
    stimulus:
      "Archival Representation Audit — Surviving County Court & Probate Collection, Colonial Virginia (1670–1720)\n• 84% of surviving written wills, land deeds, and vestry books were authored by or centered on literate, property-owning English men.\n• 9% were dower petitions or estate depositions involving white women, typically transcribed by male court clerks.\n• 5% were brief third-party court rulings mentioning European indentured servants in runaway or contract cases.\n• Under 2% recorded perspectives of enslaved Africans or Powhatan and Pamunkey neighbors—almost always filtered through English clerks, legal translators, or enslavers' inventory appraisals.",
    teach:
      "What we can claim about any historical era is tightly bounded by *who left surviving records* and *whose voices archives chose to preserve*. In the Colonial Virginia audit, over four-fifths of surviving county documents reflect propertied English men—meaning a historian relying solely on written wills and vestry minutes hears mainly elite male priorities while missing enslaved Africans' inner worlds, Indigenous diplomacy from Indigenous perspectives, and ordinary women's daily labor. Archival silence does not mean marginalized groups were passive or absent; rather, it reveals structural literacy barriers, legal exclusions, and preservation bias that limit written interpretations unless historians explicitly state those limits and draw on archaeology, material culture, oral tradition, and careful 'reading against the grain.'",
    guided: {
      prompt: "Based on the Colonial Virginia Archival Representation Audit, how does the composition of surviving court records limit historical interpretations of 1670–1720 Virginia?",
      choices: [
        "Elite male dominance leaves enslaved, Indigenous, and non-elite women's voices sparse or clerk-filtered, limiting claims",
        "Because 84% of probate records came from English landowners, English landowners must have formed 84% of living residents",
        "County clerk volumes establish that Powhatan neighbors and indentured servants never lived inside colonial Virginia",
      ],
      correct: 0,
      hint: "Distinguish who actually lived in colonial Virginia from who had legal standing, literacy, and archival preservation to leave written records.",
    },
    practice: {
      prompt: "A museum researcher drafts an account of the 1849 California Gold Rush relying exclusively on published New York newspaper dispatches and San Francisco Anglo merchant ledgers. Whose perspectives does this archive systematically leave out, and how does that limit the resulting interpretation?",
      choices: [
        "It omits solely Atlantic ship captains, delivering an otherwise complete social record of every Sierra mining camp",
        "It omits Indigenous nations, taxed Chinese miners, and Californio rancheros, skewing accounts toward Anglo boosterism",
        "It leaves out Anglo coastal merchants because 1849 San Francisco ledgers were authored solely by Indigenous councils",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each lopsided surviving historical archive to the missing voices it obscures and the methodological adjustment needed to address the gap.",
      pairs: [
        ["Ancient Mesopotamian palace clay grain-tax tablets", "Obscures rural women and non-elite household daily life; supplement with residential archaeology"],
        ["1849 Eastern U.S. newspaper dispatches on the California Gold Rush", "Obscures Indigenous Californians, Chinese miners, and Californios; add state tax petitions, oral histories, and Spanish/Chinese records"],
        ["1869 Transcontinental Railroad executive board minutes and Golden Spike portraits", "Obscures Chinese, Irish, and Paiute/Shoshone experiences; add archaeological camp artifacts, family letters, and Tribal histories"],
        ["1920s county Chamber of Commerce photograph album of Main Street parades", "Obscures tenant farmers, immigrant factory shifts, and segregated wards; add manuscript census sheets and community oral histories"],
      ],
    },
    check: {
      prompt: "Excavated cuneiform clay tablets from ancient Sumerian and Babylonian palaces provide rich arithmetic records of royal barley rations and temple herds. Why do historians warn that palace tablets alone give a skewed picture of ancient Mesopotamian society?",
      choices: [
        "Kiln-baked clay tablets crumbled completely in desert soil, leaving zero surviving grain ratios for palace scribes",
        "Temple scribes logged every rural peasant's private diary alongside barley lists, causing chaotic archival excess",
        "Palace archives highlight state taxation and elites while leaving rural women and non-literate laborers underrepresented",
      ],
      correct: 2,
    },
    reteach:
      "Before trusting any historical reconstruction, ask the 'Empty Chair Question': Look around the room of people who actually lived through this event—workers, women, migrants, Indigenous residents, enslaved people, youth—then check whose voices actually sit on the archive shelf. If three quarters of the chairs in history have empty shelves in the archive, name those silences honestly, avoid claiming your narrow sources speak for everyone, and look for alternate evidence like census schedules, physical artifacts, petitions, or oral histories.",
    transfer: {
      setting: "County bicentennial archive committee",
      prompt: "A county bicentennial committee plans a 'Life in 1925' exhibit using its library's collection of 1920s Chamber of Commerce parade photos and local rotary-club minutes. What audit step should the committee take before finalizing exhibit labels?",
      choices: [
        "Name missing renter, immigrant, and segregated voices, add census and oral histories, and note any remaining limits",
        "Title the gallery 'Complete Portrait of Every 1925 County Resident' because Chamber photos capture Main Street well",
        "Cancel the county bicentennial project entirely because no municipal library preserves every citizen's private diary",
      ],
      correct: 0,
    },
    show: {
      prompt: "Most surviving 1860s written corporate records of the Central Pacific Railroad come from company directors and engineers, whereas thousands of Chinese railroad laborers left far fewer English-language letters due to language barriers, selective preservation, and exclusionary laws. Which statement best evaluates how archival silences limit current historical interpretations?",
      choices: [
        "Scarce English diaries from Chinese laborers prove they performed a minor share of Sierra Nevada rail tunnel work",
        "Language barriers and selective preservation underrepresent Chinese voices, requiring payrolls, archaeology, and oral history",
        "Railroad corporate board minutes recorded workers' private cultural aspirations faithfully, leaving no interpretive limits",
      ],
      correct: 1,
      rubric: {
        what: "analyzing whose perspectives surviving records represent or omit and how archival silences limit historical interpretations",
        notYet: "Equates scarce written records with historical absence or assumes elite official archives speak accurately for all groups.",
        partly: "Names a group missing from the written archive, but does not explain why those silences formed or how they bound historical conclusions.",
        yes: "Clearly explains how preservation bias and structural barriers exclude specific voices, states how those gaps limit conclusions, and identifies ways to supplement the record.",
      },
    },
  },

  "c3.9-12.d2.his.9": {
    materials: "source-to-claim trace worksheet, 1919 Chicago dossier, and inference-vs-overreach highlighter strip",
    stimulus:
      "Source-to-Claim Trace — Secondary Passage on the 1919 Chicago Race Riot\n• Secondary Textbook Draft:\n  - Sentence 1: 'On July 27, 1919, Black teenager Eugene Williams drowned near an informally segregated Lake Michigan beach after white beachgoers threw stones near his raft.'\n  - Sentence 2: 'Over seven days of violence across South Side neighborhoods, 38 residents were killed and more than 500 injured.'\n  - Sentence 3: 'Consequently, every white Chicago neighborhood unanimously petitioned City Hall for binding legal segregation ordinances by August 1919.'\n• Underlying Primary Sources Cited in Footnotes:\n  - Source A: July 29, 1919 Cook County Coroner's inquest testimony from eyewitnesses on the 29th Street beach.\n  - Source B: 1922 Chicago Commission on Race Relations official casualty and incident tables (*The Negro in Chicago*).\n  - Missing: Zero citywide precinct petitions, voting rolls, or unanimous-support records substantiating Sentence 3.",
    teach:
      "Secondary historical accounts are constructed step by step out of primary sources—and tracing a secondary claim back down its footnote ladder lets you test exactly where faithful synthesis ends and unsupported overreach begins. In the 1919 Chicago draft, Sentences 1 and 2 rest squarely on verifiable primary records: coroner inquest eyewitnesses confirm the 29th Street beach attack, and the 1922 Commission tables corroborate the 38 deaths and 500+ injuries. Sentence 3, however, leaps far beyond the cited evidence by asserting unanimous citywide petitions with zero precinct documentation. Following interpretations back to their roots teaches you both how solid historical reasoning is assembled and how to catch unwarranted leaps.",
    guided: {
      prompt: "Following the Secondary Textbook Draft back to its footnoted sources, where does the secondary interpretation cross beyond what the primary records actually establish?",
      choices: [
        "Sentence 1 oversteps its sources because the 1919 coroner inquest gathered zero eyewitness testimony about the beach",
        "Sentences 1 and 2 match coroner and 1922 Commission files, while Sentence 3 makes an unbacked 'unanimous' leap",
        "Sentence 2 exaggerates injury totals because the 1922 Chicago Commission audited strictly housing rents, not injuries",
      ],
      correct: 1,
      hint: "Check each numbered sentence one by one directly against Source A, Source B, and the noted archival absence.",
    },
    practice: {
      prompt: "A world-history summary cites two Tang Dynasty Dunhuang customs manifests (listing silk bolts, Sogdian silver coins, and cobalt glass) and monk Xuanzang's 7th-century travelogue, then concludes: 'This proves every Silk Road merchant routinely carried goods nonstop from Xi'an all the way to Rome in a single trip.' Tracing the claim back to its sources exposes which leap?",
      choices: [
        "Dunhuang customs rolls cannot prove silk existed in Tang China because woven silk began in 19th-century Rome",
        "Xuanzang's 7th-century travelogue refutes any commercial or religious exchange crossing Central Asian oasis towns",
        "The rolls prove goods passed Dunhuang, yet not that lone merchants traveled nonstop Xi'an-to-Rome rather than by relay",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Trace each statement inside a secondary essay on the 1773 Boston Tea Party back to its evidentiary relationship with surviving primary sources.",
      pairs: [
        ["Parliament's May 1773 Tea Act let the East India Company sell tea directly to colonial consignees", "Directly verified by statutory text (1773 Tea Act)"],
        ["Town-meeting resolutions and Samuel Adams's letters objected to paying the retained Townshend tea duty without representation", "Directly supported by contemporaneous 1773 correspondence"],
        ["Shoemaker George Hewes recalled dressing with soot and axes in an 1834 memoir written 61 years later", "Supported by late primary memory requiring corroboration"],
        ["Therefore, every single resident of Massachusetts secretly cheered the harbor destruction on December 16", "Unsupported secondary overreach going beyond cited sources"],
      ],
    },
    check: {
      prompt: "Why is tracing an encyclopedia article's claim about 1773 Boston Tea Party motives back to both 1773 statutes/letters and an 1834 participant memoir analytically valuable?",
      choices: [
        "It distinguishes contemporaneous statutes from late memories and exposes where secondary prose overgeneralizes",
        "It demonstrates that modern encyclopedia writers should never quote 1773 parliamentary statutes on colonial protests",
        "It eliminates all reason to consult secondary historical synthesis once a single 1834 participant memoir is found",
      ],
      correct: 0,
    },
    reteach:
      "Treat every secondary history paragraph like a bridge resting on concrete piers—the primary sources underneath. Walk backward from the conclusion sentence by sentence: 'Which pier holds up this fact? Which pier supports this cause? Is this sweeping adjective—*every, always, unanimously*—resting on solid stone, or dangling over empty air?' Tracing interpretations down to their primary foundations shows you how historical knowledge is built and exactly where claims need tightening.",
    transfer: {
      setting: "Fact-checking history club",
      prompt: "In fact-checking club, a student reviews an online essay on medieval Islamic science that cites Al-Biruni's 11th-century treatise measuring Earth's radius via mountain trigonometry, then claims: 'Al-Biruni's text proves medieval Baghdad universities launched orbital weather satellites.' Tracing the claim to the source reveals what?",
      choices: [
        "Al-Biruni's 11th-century trigonometric treatise had zero connection to Earth's circumference, geometry, or astronomy",
        "The manuscript backs Al-Biruni's Earth-radius calculation, while the orbital-satellite claim is an unbacked leap",
        "Online history essays need not match their footnoted manuscripts so long as the cited manuscript exists in an archive",
      ],
      correct: 1,
    },
    show: {
      prompt: "A secondary history passage on 1840s Massachusetts textile mills cites three primary sources: (1) an 1845 *Lowell Offering* essay praising mill reading rooms; (2) an 1846 payroll ledger showing piece-rate cuts alongside faster loom speeds; (3) an 1847 Ten-Hour Movement petition with 2,100 worker signatures. The passage concludes: 'While some workers valued factory literary culture, rising loom speeds and wage cuts sparked organized legislative petitions—proving workers universally sought to shut down every textile mill permanently.' Which trace back to the sources is most precise?",
      choices: [
        "Every single clause of the secondary summary is substantiated completely by the 1845 *Lowell Offering* essay alone",
        "The 1846 payroll ledger contradicts the historical existence of literary journals or reading rooms across Lowell",
        "The first two clauses match the sources, while claiming workers 'universally sought to shut mills' oversteps a 10-hour petition",
      ],
      correct: 2,
      rubric: {
        what: "tracing a secondary historical interpretation step by step back to its underlying primary sources to spot faithful inference versus overreach",
        notYet: "Accepts the entire secondary passage uncritically or rejects verified portions alongside unsupported extrapolations.",
        partly: "Flags an exaggerated claim in the secondary text, but does not trace which specific clauses are legitimately grounded in the cited records.",
        yes: "Maps each piece of the secondary conclusion directly to its primary citations and pinpoints the exact point where the interpretation oversteps the records.",
      },
    },
  },

  // =========================================================================
  // INQUIRY AND SOURCES (11 skills)
  // =========================================================================

  "c3.9-12.d3.1": {
    materials: "multi-view source gathering grid, ADA transit audit dossier, and corroborative-value evaluation cards",
    stimulus:
      "Source-Gathering Dossier — Inquiry: 'How effectively did the 1990 Americans with Disabilities Act (ADA) expand public transit access in U.S. cities?'\n• Source A (U.S. Government Accountability Office, 2022): Longitudinal federal audit measuring wheelchair-lift bus fleet compliance (rising from 39% in 1990 to >99% by 2020) alongside persistent elevator outages at older legacy subway stations.\n• Source B (Disability-Rights Transit Coalition, 2023): Structured rider survey and public-hearing testimonies from wheelchair, blind, and deaf commuters in Chicago and Atlanta documenting real-world boarding delays and audio-display gaps.\n• Source C (American Public Transportation Association, 2021): Municipal transit-agency budget report itemizing multi-billion-dollar retrofit engineering expenses for 100-year-old underground rail stations.\n• Source D (Anonymous Personal Blog, undated): Short rant reposting one viral video clip with no city name, date, or methodology.",
    teach:
      "Effective civic inquiry depends on deliberately assembling a source set whose members check one another across differing viewpoints, institutional vantage points, and record structures—not piling up ten articles echoing the same opinion. Guiding selection by origin, authority, structure, context, and corroborative value immediately sorts the ADA transit dossier: Source A supplies independent longitudinal oversight data; Source B captures lived commuter reality that agency averages can hide; and Source C reveals real capital-budget constraints faced by older transit systems. Together, A, B, and C cross-check one another rigorously, whereas Source D lacks verifiable origin, date, or structure and adds noise rather than corroboration.",
    guided: {
      prompt: "Using the Source-Gathering Dossier on ADA public transit access, why does combining Sources A, B, and C build a far stronger inquiry base than relying on Source A alone or adding Source D?",
      choices: [
        "Source D carries the highest civic authority because anonymous viral social clips undergo zero federal editing",
        "Source A alone settles every budget and commuter-experience question, making rider surveys and cost audits redundant",
        "Sources A, B, and C cross-check federal data, rider testimony, and agency costs, while Source D lacks origin or date",
      ],
      correct: 2,
      hint: "Examine what distinct perspective and structure each source (A, B, C) adds that checks or qualifies the others, versus what Source D lacks.",
    },
    practice: {
      prompt: "A high-school research team investigates 'How do city minimum-wage increases affect small neighborhood restaurants?' Which three-source gathering plan best spans diverse viewpoints with strong corroborative value?",
      choices: [
        "Pairing university payroll-tax studies, a restaurant-association cost survey, and structured staff interviews",
        "Collecting three syndicated op-ed columns from one partisan magazine making identical points against local wage hikes",
        "Gathering three anonymous social-media complaint threads about menu prices without naming any city, year, or statute",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each source-selection criterion in C3 inquiry to the concrete question a researcher asks when building a corroborative source set.",
      pairs: [
        ["Origin and authority", "Who produced this record, what expertise or official mandate do they hold, and what institutional stake might shape it?"],
        ["Structure and evidence type", "Does this source offer systematic audited data, primary eyewitness testimony, statutory text, or unverified commentary?"],
        ["Context", "When, where, and under what economic or political pressures was this source created?"],
        ["Corroborative value", "Can this source independently confirm, complicate, or check a specific factual claim made by another source in my set?"],
      ],
    },
    check: {
      prompt: "A coastal civic committee investigates whether a planned offshore wind farm will harm or coexist with commercial lobster fishing. They already hold the energy developer's environmental impact statement. Which next pair of sources adds the highest corroborative value and viewpoint breadth?",
      choices: [
        "Two additional promotional press briefs published by the same offshore wind-energy developer's public-relations firm",
        "Independent marine-biologist acoustic studies alongside regional lobstermen's catch logs and gear-spacing testimony",
        "A general reference encyclopedia overview describing how 19th-century Dutch wooden windmills ground regional wheat",
      ],
      correct: 1,
    },
    reteach:
      "Think of building an inquiry source set like triangulating a mountain peak with three survey stations placed on different ridges. If all three surveyors stand on the exact same rock, their readings never check one another's blind spots. Before finalizing your research folder, inspect five checkpoints for every candidate source: Origin (who made it?), Authority (why do they know?), Structure (data, testimony, law, or rant?), Context (when/why?), and Corroboration (which other source in my folder can test or balance this one?).",
    transfer: {
      setting: "High school investigative journalism desk",
      prompt: "Before publishing a student-newspaper report on the school district's proposal to replace print history textbooks with subscription digital platforms, which source portfolio ensures balanced corroboration?",
      choices: [
        "Two enthusiastic endorsement videos from the digital-platform sales executive paired with one anonymous comment thread",
        "Three nearly identical vendor press briefs reprinted verbatim from neighboring districts using that same software tool",
        "The five-year licensing audit, student/teacher accessibility and Wi-Fi surveys, and an independent print-vs-screen study",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civics researcher gathers sources to investigate 'Do county juvenile-diversion restorative-justice programs lower two-year repeat arrest rates compared with traditional juvenile court?' Which four-source gathering plan best reflects C3 origin, authority, structure, context, and corroborative rigor?",
      choices: [
        "State recidivism tables, an independent criminology review, youth/victim interviews, and defender-prosecutor budgets",
        "Four annual fundraising brochures from one restorative-justice nonprofit showcasing awards without court comparisons",
        "Four national cable-news debate segments discussing broad crime statistics without citing county juvenile diversion",
      ],
      correct: 0,
      rubric: {
        what: "gathering a multi-perspective source set guided by origin, authority, structure, context, and corroborative value",
        notYet: "Gathers one-sided promotional sources, anonymous posts, or off-topic commentary incapable of verifying inquiry claims.",
        partly: "Selects credible official data from one viewpoint, but omits independent checks or affected stakeholder perspectives needed for corroboration.",
        yes: "Assembles authoritative institutional datasets, independent scholarly review, fiscal records, and stakeholder testimony across viewpoints so sources rigorously check one another.",
      },
    },
  },

  "c3.9-12.d3.4": {
    materials: "claim-counterclaim precision cards, fare-free transit evidence brief, and scope-qualification matrix",
    stimulus:
      "Draft Debate Board — Topic: 'Should states fund universal fare-free municipal bus networks?'\n• Overbroad Initial Claim: 'Fare-free buses completely erase urban highway traffic and solve global climate change.'\n• Overbroad Initial Counterclaim: 'Fare-free buses bankrupt every city within months and ruin transit service permanently.'\n• Multi-City Empirical Evidence (Kansas City, Olympia, Tallinn — 5-Year Trials): Eliminating fares lifted bus ridership 18–35%, saved frequent low-income riders $700–$1,100 annually, shifted roughly 4–8% of solo car commutes onto buses (modest peak highway congestion drop), and required dedicated regional sales- or payroll-tax funding to sustain driver hiring and fleet maintenance.",
    teach:
      "Amateur debates shout absolute claims—'always solves,' 'totally ruins'—that collapse the instant real evidence arrives. Skilled high-school inquiry refines both the claim and the counterclaim for precision and significance, trimming exaggerated leaps while preserving each side's real empirical strength and naming its limits honestly. On the fare-free transit board, the empirical data cannot support 'erasing highway traffic' or 'bankrupting every city.' Instead, a refined claim argues that fare-free buses measurably expand ridership and household income relief for low-wage commuters while acknowledging modest auto-congestion reductions; a refined counterclaim argues that replacing farebox revenue demands durable local tax backing to prevent service cuts, while acknowledging clear equity gains for riders.",
    guided: {
      prompt: "Using the Multi-City Empirical Evidence in the Draft Debate Board, which refined claim accurately matches the evidence's actual reach without overstating it?",
      choices: [
        "Fare-free buses lift ridership 18–35% and aid low-wage riders, while cutting peak solo car traffic only modestly",
        "Fare-free bus systems eliminate urban rush-hour highway congestion and cut regional emissions to zero in one year",
        "Fare-free bus policies leave ridership flat because daily transit riders ignore $700–$1,100 in yearly pass savings",
      ],
      correct: 0,
      hint: "Keep the verified ridership and rider-savings strength while qualifying the modest 4–8% shift from solo cars.",
    },
    practice: {
      prompt: "Two students debate standardized college-admissions testing using university data showing high-school GPA predicts four-year graduation strongly overall, while test scores modestly sharpen prediction for first-year STEM courses alongside documented socioeconomic score gaps. Which refined claim-and-counterclaim pair best defines what evidence can actually support on each side?",
      choices: [
        "Claim: 'Admissions tests predict 100% of adult career happiness reliably.' Counterclaim: 'High-school grades measure zero academic college readiness.'",
        "Claim: 'Test-optional review widens access for high-GPA students despite grading variation.' Counterclaim: 'Scores aid STEM prediction yet reflect wealth gaps.'",
        "Claim: 'Public universities should discard both transcript grades and test scores.' Counterclaim: 'Admissions panels should assign freshman seats by random draw.'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each overbroad debate assertion to the evidence-disciplined refinement that states its genuine strength alongside its clear limit.",
      pairs: [
        ["'Remote work destroyed every urban downtown permanently.'", "'Hybrid office schedules lowered weekday downtown foot traffic and storefront lunches, though residential neighborhoods and leisure venues adapted unevenly.'"],
        ["'Remote work has zero drawbacks for urban tax budgets.'", "'Remote work saves commuters hours weekly, yet shrinking downtown office-building assessments strain municipal property-tax bases.'"],
        ["'Smartphone bans fix all teenage academic struggles instantly.'", "'Bell-to-bell phone lockers reduce classroom distraction and raise quiz focus, though schools must still plan for medical, accessibility, and emergency communication.'"],
        ["'Fare-free buses automatically bankrupt every municipality.'", "'Zero-fare transit increases ridership and equity, yet requires stable replacement tax funding so transit agencies avoid cutting route frequency.'"],
      ],
    },
    check: {
      prompt: "A student's draft counterclaim against remote-work tax incentives reads: 'Hybrid work hurts every worker and ruins all American businesses.' Reviewing data showing lower commuter stress alongside a 22% drop in downtown office occupancy and café receipts, how should the student sharpen that counterclaim?",
      choices: [
        "Preserve the absolute phrasing because sweeping generalizations sound bolder during high-school seminar debates",
        "Drop the counterclaim entirely so the finished essay avoids discussing downtown office vacancies or storefront sales",
        "Argue hybrid schedules reduce downtown café sales and commercial tax bases, while acknowledging commuter time savings",
      ],
      correct: 2,
    },
    reteach:
      "Refining a claim and counterclaim works like adjusting a microscope lens until both sides snap into sharp focus. Hunt down fragile absolute words—*always, never, completely, every, ruins, proves*—and swap them for calibrated evidence qualifiers: *where* does it hold, *for whom* does it work best, *how large* is the measured effect, and *what limitation or trade-off* remains? When both your claim and your counterclaim stay inside the boundaries of real evidence, your entire analysis gains credibility.",
    transfer: {
      setting: "Policy debate revision conference",
      prompt: "Before a state civics hearing on a bell-to-bell student smartphone restriction, you review two draft statements: 'Banning phones cures teen anxiety completely' vs. 'Phone restrictions violate every student's safety.' Which refined pair best reflects empirical precision and trade-offs?",
      choices: [
        "Claim: 'Phone lockers cut classroom distraction, though wider youth stress lies beyond school.' Counterclaim: 'Medical, AAC, and safety exemptions need clear design.'",
        "Claim: 'Every teen using a calculator or phone loses all classroom reading comprehension right away.' Counterclaim: 'Districts should teach all high-school courses on social feeds.'",
        "Claim: 'Classroom phone limits never change daily student focus or quiz participation.' Counterclaim: 'Medical and AAC carve-outs stop schools from enforcing any campus policies.'",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evidence from European and Canadian regional carbon-pricing trials shows a 5–12% reduction in covered industrial emissions alongside household rebates that offset costs for lower-income families, yet rural drivers with long commutes and zero rail options face steeper net fuel outlays unless supplemental rural rebates apply. Which refined claim-and-counterclaim pair best honors evidence reach and limits?",
      choices: [
        "Claim: 'Carbon pricing halts global industrial emissions immediately at zero public cost.' Counterclaim: 'Carbon pricing pushes industrial emissions higher in every region.'",
        "Claim: 'Rebate-backed carbon pricing trims covered emissions and shields lower-income urban budgets, though clean grids remain vital.' Counterclaim: 'Rural drivers need tailored rebates.'",
        "Claim: 'Household energy rebates block carbon pricing from affecting any regional power utility.' Counterclaim: 'Rural commuters strongly prefer steeper fuel prices over rail lines.'",
      ],
      correct: 1,
      rubric: {
        what: "refining both claims and counterclaims for empirical precision, scope, strengths, and limitations",
        notYet: "Retains sweeping absolutist assertions or presents only one side without acknowledging scope limits or evidence bounds.",
        partly: "Narrows the main claim accurately using evidence, but leaves the counterclaim exaggerated or omits evidentiary limitations.",
        yes: "Calibrates both the claim and counterclaim to exact empirical scope, specifying verified strengths alongside clear trade-offs and limits on each side.",
      },
    },
  },

  "c3.9-12.d3.src.2.expert-assessment": {
    materials: "expert-review panel dossier, zoning preprint evaluation cards, and credibility-weighting matrix",
    stimulus:
      "Expert Assessment Panel — Evaluating a Widely Circulated 2021 Housing Preprint\n• Source Under Review: An unrefereed online working paper asserting 'One municipal duplex-zoning ordinance cut metro apartment rents by 48% within 12 months.'\n• Expert 1 (Urban Econometrician, University Housing Lab): Praises the author's parcel-level building-permit dataset as unusually detailed and transparent, but warns the 12-month window ignores a simultaneous pandemic out-migration wave that also depressed rents.\n• Expert 2 (Municipal Chief Housing Planner): Confirms the paper accurately counts legal duplex permits approved by City Hall, yet cautions that 'approved permits' take 18–30 months to construct and do not yet represent occupied rental apartments.\n• Expert 3 (Commercial Real-Estate Trade Columnist): Endorses the paper unconditionally in an investor newsletter without reviewing its permit-vs-completion timeline or migration controls.",
    teach:
      "High-school researchers cannot replicate every econometric model or paleographic lab test themselves, so evaluating a source's credibility relies heavily on *lateral reading*—checking how scholars and practitioners with directly relevant expertise value the source and what specific flaws they flag. In the Housing Preprint panel, two relevant specialists converge on a nuanced verdict: the underlying building-permit dataset is legitimately valuable and granular, yet the headline claim ('cut rents 48% in 12 months') is overstated because it conflates approved permits with finished homes and omits pandemic migration controls. Meanwhile, the trade columnist's blanket praise carries far less weight because it lacks methodological review. Comparing expert judgments tells you *which piece* of a source you can trust and *which claim* requires caution.",
    guided: {
      prompt: "Based on the Expert Assessment Panel, how should a student researcher judge the credibility and usable value of the 2021 housing preprint?",
      choices: [
        "Accept the headline '48% rent cut in 12 months' as settled proof because the trade columnist endorsed it warmly",
        "Use its granular City Hall permit counts while rejecting the 12-month causal rent headline due to build lag and controls",
        "Reject every figure in the preprint—including verified permit approvals—because any critique voids all underlying data",
      ],
      correct: 1,
      hint: "Notice where Expert 1 and Expert 2 agree on what the paper gets right (detailed permit dataset) AND where they pinpoint methodological weaknesses.",
    },
    practice: {
      prompt: "A newly published translation of a 16th-century Lisbon shipwreck merchant logbook draws two specialist reviews: a maritime archaeologist confirms the wood-dating and ceramic cargo manifests match 1560s Portuguese trade, while a paleographer warns the translator guessed several water-damaged Arabic port names without consulting archival variants. How should a historian use this source?",
      choices: [
        "Quote the guessed Arabic port names as established fact simply because timber testing matches the 1560s period",
        "Refuse to reference the ceramic cargo inventory even though maritime archaeology corroborated those trade goods",
        "Cite corroborated 1560s ceramic manifests confidently while flagging water-damaged port names for archival checks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each expert review comment on a public source to the credibility judgment it supports for a student inquiry.",
      pairs: [
        ["Survey methodologists praise a 15,000-response online poll's size but flag non-random opt-in self-selection and leading wording", "Large volume cannot cure biased sampling; do not treat results as representative public opinion"],
        ["Archival conservators confirm a 1863 soldier's diary ink and rag paper are authentic, while military historians note he arrived three days after Gettysburg", "Authentic period source for camp morale and rumors, not eyewitness proof of battlefield tactics"],
        ["Health economists praise a think-tank report's hospital-fee tables but note its sample covers only three wealthy suburban chains", "Usable for examining those three chains' billing patterns, not for generalizing national rural hospital prices"],
        ["A paid corporate lobbyist praises an internal company study as 'flawless' while declining to release raw data or peer review", "Low independent credibility; seek peer-reviewed or audited external evaluations before relying on its claims"],
      ],
    },
    check: {
      prompt: "A viral social-media infographic claims '88% of U.S. teens oppose year-round daylight saving time,' citing a 22,000-person online poll hosted on a sleep-gadget retailer's website. Polling methodologists point out that visitors opted in voluntarily after reading an anti-daylight-saving banner. Why does expert assessment lower the infographic's credibility despite its large 22,000 sample?",
      choices: [
        "Opt-in self-selection and primed framing skew respondents regardless of size, making the poll unrepresentative",
        "Academic polling methodologists accept public surveys strictly when fewer than 500 individuals submit answers",
        "Commercial retail websites cannot compute basic percentages accurately whenever response counts top 10,000 clicks",
      ],
      correct: 0,
    },
    reteach:
      "When weighing how much to trust a complex study, report, or historical document, step outside the document itself and ask two lateral-reading questions: 'Who has genuine domain expertise in this exact method—econometrics, archaeology, survey statistics, archival forensics?' and 'What specifically do they praise versus caution against?' Rarely is an expert verdict an all-or-nothing stamp; usually experts show you the exact bright boundary between reliable evidence inside the source and overstretched conclusions wrapped around it.",
    transfer: {
      setting: "Senior capstone literature review",
      prompt: "While drafting a senior capstone on hospital price transparency, you find a widely tweeted think-tank study claiming new disclosure rules cut surgery prices 30% nationwide. Checking peer-reviewed health-economics reviews reveals the study sampled only four suburban outpatient chains and omitted emergency-room fees. How should you handle the study in your review?",
      choices: [
        "Quote the sweeping 30% national drop without caveats so your senior capstone keeps a dramatic opening claim",
        "Report its findings strictly for four suburban chains alongside economists' critiques of narrow sampling and ER gaps",
        "Omit the think-tank report completely from your review even though competing witnesses cite it in policy hearings",
      ],
      correct: 1,
    },
    show: {
      prompt: "An archivist confirms that a Civil War field diary's iron-gall ink, rag paper, and handwriting genuinely date to July 1863, while a military historian shows from regimental muster rolls that the diarist's unit was stationed twenty miles away until two days after the Battle of Gettysburg ended. Synthesizing both expert evaluations, which claim can the diary credibly support?",
      choices: [
        "It supplies direct eyewitness proof of exact troop formations across Cemetery Ridge during Day 2 combat",
        "It must be dismissed as a 20th-century forgery simply because the diarist was stationed twenty miles away",
        "It authentically documents July 5 camp rumors and aftermath impressions, not eyewitness front-line combat",
      ],
      correct: 2,
      rubric: {
        what: "evaluating a source's credibility and exact evidentiary boundaries by synthesizing judgments from relevant experts",
        notYet: "Ignores expert methodological critiques or rejects an entire authentic source rather than distinguishing verified strengths from specific limits.",
        partly: "Cites one expert's assessment accurately, but does not synthesize both physical authenticity and historical-position limits to bound usable claims.",
        yes: "Weighs converging and distinct specialist judgments to specify precisely which historical claims the source credibly supports and which it cannot support.",
      },
    },
  },

  "c3.9-12.d4.1": {
    materials: "red-light camera argument blueprint, multi-source evidence cards, and evidentiary-weakness checklist",
    stimulus:
      "Argument Blueprint — Inquiry: 'Did municipal red-light cameras significantly reduce fatal crashes in Metro County (2018–2024)?'\n• Evidence A (State DOT Crash Logs): Across 18 monitored intersections, fatal and severe right-angle ('T-bone') crashes fell 24% over six years.\n• Evidence B (Regional Auto Insurer Filings): Low-speed rear-end collisions rose 11% at those same intersections as drivers braked abruptly on yellow lights.\n• Evidence C (Methodological Weakness): Two of the 18 intersections also received brighter LED traffic signals and high-visibility crosswalk paint in 2020, making it difficult to separate camera deterrence from signal-visibility upgrades at those two corners.\n• Counterclaim (Commuter & Civil-Liberties Coalition): Argues automated fines fall disproportionately on lower-income working commuters and can be replaced with longer yellow-light timing without ticketing.",
    teach:
      "The strongest public and academic arguments do not hide messy counterevidence or sweep data gaps under the rug; they build precise, corroborated claims out of multiple sources while addressing counterclaims squarely and disclosing evidentiary weaknesses upfront. In the Metro County blueprint, an honest, authoritative argument defends red-light cameras specifically for cutting life-threatening right-angle crashes by 24% across 18 intersections—while conceding the 11% rear-end bump, engaging the civil-liberties call for longer yellow-light intervals and equitable fine structures, and noting openly that two intersections underwent concurrent LED upgrades. Transparently naming weaknesses makes an argument harder to dismiss and far more useful to decision-makers.",
    guided: {
      prompt: "Using the Argument Blueprint, which thesis-and-qualification approach builds the most credible C3 argument on Metro County's red-light camera program?",
      choices: [
        "Assert cameras halted every crash countywide while hiding insurance logs and 2020 LED upgrades to keep prose tidy",
        "Claim cameras worsened road safety using only the 11% rear-end bump while omitting the 24% drop in fatal T-bones",
        "Defend cameras for cutting fatal T-bones, address equity/rear-end concerns with longer yellows, and note LED upgrades",
      ],
      correct: 2,
      hint: "Select the option that combines multi-source crash data, responds constructively to the counterclaim, and openly states the 2020 two-intersection limitation.",
    },
    practice: {
      prompt: "A student argues for shifting high-school start times from 7:30 AM to 8:30 AM using pediatric sleep studies showing 45 additional minutes of nightly sleep and urban district attendance records showing fewer tardies. What addition turns this good draft into a truly rigorous multi-source argument acknowledging counterclaims and evidentiary weakness?",
      choices: [
        "Engaging bus-tier costs and parent childcare trade-offs while noting that rural-district data remain limited",
        "Repeating the pediatric sleep quotation three more times in bold type to persuade reluctant board members",
        "Claiming multi-tier bus changes carry zero dollar costs across school districts so opponents hold no valid point",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each paragraph inside a rigorous civic argument to the essential C3 argumentative element it supplies.",
      pairs: [
        ["'Youth voter pre-registration at age 16–17 modestly raises first-election turnout among eligible 18-year-olds by 3–7 percentage points.'", "Precise, knowledgeable claim"],
        ["'State secretary-of-state voter files from Colorado and Oregon corroborate university panel surveys across three election cycles.'", "Multi-source evidence integration"],
        ["'Critics note county clerk software upgrades carry upfront costs and argue high-school civics classes alone could drive turnout.'", "Fair acknowledgment of counterclaim"],
        ["'Because most state programs are under eight years old, evidence cannot yet confirm whether higher turnout persists into voters' thirties.'", "Explicit disclosure of evidentiary weakness"],
      ],
    },
    check: {
      prompt: "Why does explicitly naming an evidentiary weakness—such as a short three-year study window or a confounding roadway upgrade—strengthen rather than sabotage a policy argument?",
      choices: [
        "It tells informed readers to abandon the author's central claim and back the opposing statute right away",
        "It calibrates the claim to verified evidence and builds trust by pre-empting critics who expose hidden gaps",
        "It excuses the writer from checking corroborating primary sources or budget data elsewhere in the essay",
      ],
      correct: 1,
    },
    reteach:
      "Think of a durable argument as an architectural bridge tested for heavy loads. Four structural beams keep it standing: (1) a precise, bounded claim; (2) corroborating evidence drawn from multiple independent sources; (3) an honest, fair hearing for the sharpest counterclaim; and (4) a transparent inspection note pointing out where data are still thin, short-term, or confounded. Leaving out Beam 3 or Beam 4 does not hide cracks—it invites the first informed reader to bring the whole bridge down.",
    transfer: {
      setting: "Model state senate committee testimony",
      prompt: "At a Model State Senate hearing, you recommend state grants for municipal solar-plus-battery microgrids around clinics and cooling centers. You hold utility outage logs and pilot cost data, yet northern winter multi-day battery performance data remain sparse and consumer advocates worry about upfront ratepayer surcharges. Which closing testimony models strongest C3 argumentation?",
      choices: [
        "Promise senators battery microgrids run unchanged through 10-day blizzards while adding zero cents to monthly bills",
        "Halt all clinic microgrid funding indefinitely until fifty full years of blizzard logs exist across every region",
        "Back phased clinic grants via summer logs, shield low-income bills, and require winter monitoring before scaling up",
      ],
      correct: 2,
    },
    show: {
      prompt: "Reviewing three draft arguments on municipal inclusionary zoning (requiring new apartment developments to reserve 15% of units at below-market rents), which excerpt best unites precise claiming, multi-source evidence, counterclaim engagement, and evidentiary humility?",
      choices: [
        "Permit and tenant audits in Denver show density-bonus rules expand mixed-income homes; critics fairly flag developer start slowdowns, and long-term small-city displacement data stay thin.",
        "Inclusionary housing mandates permanently solve every American rent crisis overnight, and any analyst citing slower private permit starts is willfully disregarding community housing equity.",
        "Municipal permit ledgers establish conclusively that private housing markets never respond to zoning mandates, making both density incentives and neighborhood displacement studies unneeded.",
      ],
      correct: 0,
      rubric: {
        what: "constructing a multi-source argument with precise scope that addresses counterclaims and explicitly acknowledges evidentiary weaknesses",
        notYet: "Advances an unqualified claim from one perspective while ignoring opposing concerns and hiding data limits.",
        partly: "Integrates multiple sources and mentions a counterclaim, but omits concrete evidentiary limitations or exaggerates claim certainty.",
        yes: "Builds a calibrated claim corroborated across sources, engages the core counterclaim substantively, and transparently notes specific evidentiary gaps.",
      },
    },
  },

  "c3.9-12.d4.2": {
    materials: "scrambled 2008 crisis sequence strips, explanation-architecture guide, and purpose-vs-limits checklist",
    stimulus:
      "Explanation Ordering Lab — 'How Did the 2008 U.S. Housing Downturn Trigger a Global Banking Freeze?'\n• Block W (Global Contagion): Interbank lending froze worldwide in Sept. 2008 because European, Asian, and U.S. banks could not verify which institutions held now-toxic U.S. mortgage securities.\n• Block X (Credit Expansion, 2002–2006): Low interest rates and loosened underwriting expanded high-risk subprime mortgages to homebuyers with adjustable teaser rates.\n• Block Y (Securitization & Global Sale): Investment banks pooled thousands of mortgages into complex mortgage-backed securities graded AAA and sold them to pension funds and banks worldwide.\n• Block Z (Foreclosure Shock, 2007): When U.S. home prices stalled and adjustable payments reset upward, surging defaults eroded the value of those bundled securities.\n• Purpose & Scope Note: This 600-word civic brief prioritizes the clear causal sequence for general voters while leaving out mathematical derivative-pricing formulas and country-specific European sovereign-debt differences.",
    teach:
      "Unlike an argument defending one side of a debate, a strong social-studies explanation helps readers understand *how* and *why* a complex outcome unfolded—which hinges on logical sequence, pertinent data, sound causal links, and candid boundaries tailored to its purpose. Scrambling the 2008 financial crisis breaks comprehension instantly; sequencing Block X → Block Y → Block Z → Block W walks readers smoothly from subprime lending expansion, through global securitization, into 2007 foreclosures, and finally to the September 2008 interbank freeze. Equally important, stating what a concise civic explainer leaves open (like derivative math or country-by-country fiscal differences) tells readers exactly what your explanation illuminates well and where deeper specialized inquiry begins.",
    guided: {
      prompt: "In the Explanation Ordering Lab, which sequence of blocks builds the clearest causal chain showing readers how U.S. housing loans triggered a global banking freeze?",
      choices: [
        "Block X (credit expansion) → Block Y (global securitization) → Block Z (2007 foreclosures) → Block W (Sept. 2008 global interbank freeze)",
        "Block W (global freeze) → Block Z (2007 foreclosures) → Block X (2002–2006 credit expansion) → Block Y (securitization)",
        "Block Y (securitization) → Block W (global freeze) → Block X (credit expansion) → Block Z (foreclosures)",
      ],
      correct: 0,
      hint: "Follow chronological cause and effect: mortgages must first be issued, then bundled and sold globally, then hit by defaults, before global banks freeze lending.",
    },
    practice: {
      prompt: "A student writes a 700-word explanation of how the 1909 Haber-Bosch synthetic nitrogen fertilizer process reshaped the 20th century. Which structural sequence paired with a scope acknowledgment serves high-school readers best?",
      choices: [
        "Open with 2024 Gulf dead zones, jump backward to medieval fallow fields without dates, and leave out crop yield data",
        "Order: (1) nitrogen bottleneck → (2) ammonia synthesis → (3) grain/population data → (4) runoff, noting trade-tariff omissions",
        "List twenty industrial chemistry formulas alphabetically without connecting synthetic nitrogen to yields or watersheds",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Order the four analytical steps of an explanation answering 'Why Do Urban Tree-Planting Corridors Lower Neighborhood Heat Deaths?' by matching each step to its proper sequential role.",
      pairs: [
        ["Satellite thermal maps showing asphalt-heavy blocks running 7°F hotter than leafy blocks", "Step 1: Establish baseline disparity with pertinent data"],
        ["Leaf shade blocking direct solar absorption plus evapotranspiration cooling surrounding air", "Step 2: Explain the core physical mechanism"],
        ["Five-year neighborhood sensor logs and summer ER heat-stroke admission declines", "Step 3: Connect mechanism to measured outcome"],
        ["Noting the brief excludes municipal irrigation-crew budgets and ten-year sapling survival rates", "Step 4: Acknowledge limits relative to purpose"],
      ],
    },
    check: {
      prompt: "Why does an effective explanatory brief include a brief statement acknowledging what it omits or leaves open relative to its purpose?",
      choices: [
        "To apologize to readers for picking an unresearchable social-studies topic lacking verified chronological steps",
        "To stretch brief handouts artificially so civic summaries match the length of graduate academic journal papers",
        "To state clearly what scale and variables the brief covers well versus which complexities stay outside its scope",
      ],
      correct: 2,
    },
    reteach:
      "Building an explanation is like laying out clear trail markers up a mountain so a newcomer never gets lost in fog. Check four things before publishing: (1) Starting Conditions—what baseline facts or data set the stage? (2) Step-by-Step Mechanism—does each link lead cleanly into the next without jumping backward or skipping a gear? (3) Pertinent Data—are concrete numbers anchored right where each step needs them? (4) Honest Boundaries—have you told the reader what this short account leaves open for deeper study?",
    transfer: {
      setting: "City budget explainer handout",
      prompt: "You are creating a two-page resident handout explaining how rising downtown office vacancies translate into cuts in municipal library hours. Which sequence and limitation note best helps residents follow the fiscal chain?",
      choices: [
        "Sequence vacancy data → lower commercial appraisals → city general-fund drop → library cuts, noting uncertain state aid",
        "Open with frustrated library-patron quotes, skip property-tax steps completely, and close with national stock charts",
        "Present municipal tax formulas in reverse chronological order while insisting two-year city forecasts carry zero risk",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which outline best constructs a high-school explanation of how 19th-century undersea telegraph cables reshaped global commodity pricing—maintaining sound sequence, pertinent data, and candid scope boundaries?",
      choices: [
        "1. Summarize 1905 wheat futures; 2. Mention Atlantic clipper ships briefly; 3. Claim cables ended all famines worldwide with zero limits.",
        "1. Pre-1850 12-day mail price gaps → 2. 1866–1875 cable rollout → 3. Narrowed port spreads → 4. Scope note: omits inland colonial markets.",
        "1. Catalog every copper-wire insulation patent from 1840 to 1920 alphabetically without linking undersea cables to regional commodity trade.",
      ],
      correct: 1,
      rubric: {
        what: "constructing a logically sequenced, data-backed explanation that acknowledges strengths and limitations relative to purpose",
        notYet: "Scrambles cause and effect, omits pertinent empirical data, or presents an explanation without clarifying scope or limits.",
        partly: "Sequences major steps logically and includes pertinent data, but omits either a causal mechanism or an honest acknowledgment of what remains open.",
        yes: "Orders baseline conditions, causal mechanism, and concrete data cleanly for readers while explicitly stating strengths and limitations relative to its explanatory purpose.",
      },
    },
  },

  "c3.9-12.d4.4": {
    materials: "op-ed claim-evidence audit sheet, apprenticeship budget verification table, and source-fit rubric",
    stimulus:
      "Editorial Credibility Audit — Op-Ed: 'State Youth Apprenticeship Grants Waste Public Funds'\n• Claim 1: 'Apprenticeships never lead to durable adult careers.'\n  - Cited Evidence: One viral social-media post from a 19-year-old who quit an electrical apprenticeship after eight weeks.\n• Claim 2: 'State funding for youth apprenticeships rose 40% between 2019 and 2024.'\n  - Cited Evidence: Audited State Workforce Agency budget ledger showing $14.0 million in FY 2019 and $19.6 million in FY 2024.\n• Claim 3: 'Manufacturing employers privately regret hiring teen apprentices.'\n  - Cited Evidence: A 2012 national survey of college philosophy professors discussing undergraduate liberal-arts majors.",
    teach:
      "Reading an argument critically means testing every individual link between a claim and its supporting evidence rather than accepting or rejecting an editorial based on whether you like its headline. Auditing the apprenticeship op-ed line by line reveals three completely different credibility levels: Claim 2 is accurately earned—audited state budget numbers confirm a precise 40% rise ($14.0M to $19.6M). By contrast, Claim 1 leaps from a single individual anecdote to an absolute 'never' generalization, and Claim 3 leans on an entirely irrelevant 2012 university survey that never polled manufacturing employers or apprentices at all. Separating warranted claims from anecdotal leaps and irrelevant citations is core civic defense.",
    guided: {
      prompt: "Auditing the three claims in the Editorial Credibility Audit, which assessment accurately marks where evidence earns its claim versus where it falls short?",
      choices: [
        "All three op-ed claims fail basic verification because state budget tables never capture yearly percentages accurately",
        "Claim 2 fits the audited 40% budget jump, while Claim 1 relies on one anecdote and Claim 3 cites an unrelated 2012 poll",
        "Claims 1 and 3 rest on direct worker proof, whereas Claim 2 overstates the spending move from $14.0M to $19.6M",
      ],
      correct: 1,
      hint: "Verify the arithmetic on Claim 2 ($5.6M / $14.0M = 40%), then check representativeness on Claim 1 and topic relevance on Claim 3.",
    },
    practice: {
      prompt: "An energy-policy blog asserts: 'State wind-energy mandates caused 100% of the February winter-storm power blackouts.' Checking the blog's sole cited footnote—an independent grid-operator post-mortem report—reveals frozen natural-gas wellheads and coal-pile failures accounted for 68% of offline megawatts while wind icing accounted for 22%. Which credibility critique is most accurate?",
      choices: [
        "The blog's 100% claim is fully earned because regional wind turbines experienced partial blade icing during the storm",
        "The independent grid post-mortem is irrelevant to blackouts because engineers count megawatts instead of utility bills",
        "The cited grid report undercuts the '100%' claim, showing frozen gas and coal caused 68% of outages versus 22% for wind",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each claim-evidence pairing from civic arguments according to the exact credibility verdict it merits.",
      pairs: [
        ["Claim: 'State apprenticeship outlays rose 40% (2019–2024).' Evidence: Audited state ledger ($14.0M to $19.6M).", "Earned: authoritative data directly matches claim scope"],
        ["Claim: 'Apprenticeships never build careers.' Evidence: One teenager's tweet after quitting at week eight.", "Weak: single anecdote cannot earn a universal claim"],
        ["Claim: 'Factories dislike hiring teen apprentices.' Evidence: 2012 poll of college professors on liberal-arts majors.", "Irrelevant: cited source examines a different group and topic"],
        ["Claim: 'Brand X tablets boost math scores everywhere.' Evidence: Unreviewed marketing flyer paid for by Brand X.", "Low credibility: conflicted vendor promotion lacking independent peer check"],
      ],
    },
    check: {
      prompt: "A district flyer opposing a four-day school week cites a peer-reviewed five-state longitudinal study of rural math achievement (matching the district's rural profile), while a competing flyer cites an out-of-state urban parent poll asking only 'Do you enjoy three-day weekends?' How should a voter critique both flyers?",
      choices: [
        "The five-state rural study matches learning outcomes, while the weekend poll is irrelevant and uses leading wording",
        "Both flyers carry identical credibility because each campaign piece cites at least one published outside document",
        "The urban weekend poll outweighs the study because one-line preference polls always beat longitudinal achievement data",
      ],
      correct: 0,
    },
    reteach:
      "When critiquing any op-ed, campaign mailer, or speech, apply a three-point 'Evidence Earns the Claim' checklist to every major sentence: (1) Relevance—is the cited source actually about the same topic, group, and time period? (2) Credibility—is it audited, peer-reviewed, or independent rather than an unverified rumor or paid vendor brochure? (3) Reach—does the scale of the evidence (one anecdote or two weeks of data) actually match the size of the claim ('always,' 'citywide,' 'permanently')?",
    transfer: {
      setting: "School board public-comment review",
      prompt: "At a school board hearing on eliminating late-work grade penalties, a speaker claims 'Removing late penalties causes college dropout rates to double statewide,' citing a 2009 blog post about one private university's library-fine policy. How should a student representative critique this evidence?",
      choices: [
        "Accept the warning because university library-fine blogs and statewide college graduation studies track the same issue",
        "Note a 2009 library-fine blog is off-topic and too narrow to earn a statewide claim on grading and college dropout rates",
        "Dismiss every community speaker at the hearing because public testimony never cites credible educational research",
      ],
      correct: 1,
    },
    show: {
      prompt: "A municipal campaign mailer claims: 'Protected downtown bike lanes permanently cut neighborhood retail sales in half.' Checking the fine print reveals the mailer cites cash-register totals from two hardware stores measured during the ten-day period when heavy asphalt paving trucks closed the street entirely—omitting the city revenue department's 18-month post-opening sales-tax report showing a 6% corridor gain. Which critique best exposes why the evidence does not earn the claim?",
      choices: [
        "Ten days of receipts from two hardware counters conclusively establish that bike lanes lower retail sales permanently",
        "The campaign mailer's chief shortcoming is stylistic because small fine-print footnotes strain older voters' eyesight",
        "Citing two stores during a ten-day paving closure mistakes construction disruption for permanent impact and skips 18-month tax data",
      ],
      correct: 2,
      rubric: {
        what: "critiquing how claims and evidence are used in arguments by testing source credibility, relevance, and evidentiary reach",
        notYet: "Judges an argument by personal agreement with its conclusion rather than testing whether cited evidence credibly supports the claim's scope.",
        partly: "Notes that the campaign mailer's sample is small or biased, but omits explaining how construction-closure timing and omitted 18-month tax data undercut the permanent claim.",
        yes: "Pinpoints the exact mismatch between narrow temporary construction-period evidence and a sweeping permanent claim while contrasting it against authoritative corridor-wide data.",
      },
    },
  },

  "c3.9-12.d4.5": {
    materials: "salt-marsh explanation audit sheet, missing-link diagnostic cards, and causal-bridge flowchart",
    stimulus:
      "Draft Explanation Audit — 'Why Coastal Salt-Marsh Restoration Lowers Inland Flood Damage'\n• Sentence 1: 'Since 1960, Atlantic coastal counties have lost 35% of tidal salt marshes to shoreline fill and channel dredging.'\n• Sentence 2: 'Restored marsh grasses provide vital nursery habitat for juvenile blue crabs and nesting shorebirds.'\n• Sentence 3: 'Therefore, funding salt-marsh restoration sharply reduces residential flood-insurance claims inland during tropical storms.'\n• Diagnostic Review: Although Sentence 1 and Sentence 2 state accurate facts, Sentence 2 pivots to wildlife ecology without explaining the hydraulic mechanism (dense cordgrass stems dampening wave energy and spongy peat absorbing storm-surge volume) or citing flood-depth/claim data that connect marsh acres to inland property savings.",
    teach:
      "An explanation can contain nothing but true sentences and still break down logically if it drops a crucial intermediate step, scrambles cause-and-effect order, or substitutes an unrelated supporting detail for the real mechanism. In the Salt-Marsh Audit, Sentence 1 establishes marsh loss and Sentence 3 states an inland flood-insurance outcome, yet Sentence 2 talks about blue crabs and birds instead of how cordgrass stems slow incoming storm waves and soak up surge water! Critiquing explanations means tracing each arrow from Step A to Step B to Step C, catching skipped gears, out-of-order sequences, and missing supporting data.",
    guided: {
      prompt: "In the Draft Explanation Audit, what exact reasoning gap prevents Sentence 3 ('reduces inland flood-insurance claims') from following logically out of Sentences 1 and 2?",
      choices: [
        "Sentence 2 covers wildlife instead of how marsh grass dampens storm waves, leaving flood-depth evidence absent",
        "Sentence 1 is factually inaccurate because Atlantic counties never dredged or filled coastal marshes after 1960",
        "Sentence 2 must be removed solely because juvenile blue crabs inhabit freshwater inland mountain reservoirs",
      ],
      correct: 0,
      hint: "Ask: 'How do juvenile blue crabs lower someone's residential flood-insurance claim?' Then name the missing physical mechanism and supporting flood evidence.",
    },
    practice: {
      prompt: "A student's history explanation reads: '(1) Railroad track mileage across the Midwest tripled in the 1850s. (2) Consequently, Chicago became North America's dominant meatpacking center.' Which missing step and supporting detail must be inserted so the conclusion actually follows?",
      choices: [
        "Adding a detailed paragraph highlighting the architectural dome span of Chicago's 1893 World's Fair pavilions",
        "Explaining Union Stock Yards rail convergence and refrigerated cars shipping dressed beef east, with shipping data",
        "Swapping Sentences 1 and 2 to argue Chicago packers engineered steam locomotives before Midwestern rails expanded",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Diagnose the exact structural weakness inside each flawed social-studies explanation.",
      pairs: [
        ["Jumps from 'Midwest rails expanded in the 1850s' directly to 'Chicago led meatpacking' with zero mention of stockyards or refrigerated cars", "Missing causal mechanism step"],
        ["Places 'Federal Reserve raised interest rates to cool prices' before 'global supply bottlenecks triggered the inflation surge'", "Inverted chronological / causal sequence"],
        ["Explains salt-marsh flood protection using only statistics about migrating shorebird counts", "Off-target supporting detail unrelated to outcome mechanism"],
        ["Asserts 'rural hospital closures pack urban ERs' without ambulance transfer-time data or diversion logs", "Unsupported empirical bridge needing concrete data"],
      ],
    },
    check: {
      prompt: "A draft economics explainer states: '(1) The central bank sharply raised benchmark interest rates in 2022. (2) Borrowing costs climbed for mortgages and business loans. (3) Earlier supply-chain bottlenecks and energy spikes had already pushed consumer inflation above 8%, which is why the bank hiked rates.' What critique best fixes the explanation's sequencing?",
      choices: [
        "Drop all reference to supply chains because central banks set benchmark interest rates by random calendar timing",
        "Remove Sentence 2 completely because higher central-bank benchmark rates never carry over into home mortgages",
        "Move Sentence 3 first so sequence flows cleanly: supply-driven inflation → central-bank rate hikes → pricier loans",
      ],
      correct: 2,
    },
    reteach:
      "Read every explanation you critique as a row of dominoes standing upright. Push the first domino and watch carefully: does Domino 1 actually strike Domino 2, and does Domino 2 strike Domino 3? Whenever you spot a gap where a reader has to ask 'Wait—how did we get from *that* to *this*?', you have caught a missing step. Check three specific faults: a skipped causal link, an upside-down sequence (effect placed before cause), or a nice-sounding detail that belongs to a different story (like shorebirds in a flood-insurance explanation).",
    transfer: {
      setting: "Peer writing center review",
      prompt: "At the writing center, a peer's civics explainer reads: '(1) Several U.S. cities adopted ranked-choice voting (RCV) where voters rank candidates 1st, 2nd, and 3rd. (2) Therefore, candidates immediately run kinder, less negative campaign ads.' What diagnostic feedback helps your peer repair the missing step?",
      choices: [
        "Insert the missing link—courting rivals' voters for 2nd-choice runoff votes—and cite studies noting mixed results",
        "Delete Sentence 1 altogether so readers never learn how municipal voters mark ranked preferences on local ballots",
        "Replace Sentence 2 with a technical breakdown of ballot-cardstock weights purchased by county election offices",
      ],
      correct: 0,
    },
    show: {
      prompt: "Critique this four-sentence explanation: '(1) Twelve rural hospitals closed across the state between 2014 and 2024. (2) Rural highways feature scenic autumn foliage attracting weekend tourists. (3) Urban emergency rooms 60 miles away now face 90-minute ambulance wait times. (4) Therefore, keeping rural hospitals open lowers urban emergency congestion.' Which critique best identifies the flaw and repair?",
      choices: [
        "Sentence 2 demonstrates convincingly that autumn foliage tourists caused rural hospital closures after 2014",
        "Swap off-target Sentence 2 for how closures reroute trauma and obstetric patients to urban ERs, citing transfer logs",
        "Reverse Sentences 1 and 4 so readers conclude urban ambulance delays began decades before rural clinics closed",
      ],
      correct: 1,
      rubric: {
        what: "critiquing explanations to identify missing causal steps, flawed sequencing, off-target details, and needed supporting evidence",
        notYet: "Accepts an explanation with an unrelated detail or logical gap, or edits wording style without fixing the broken causal chain.",
        partly: "Flags the off-target foliage sentence, but omits naming the missing intermediate mechanism or concrete supporting data required to connect cause to outcome.",
        yes: "Pinpoints the off-target detail, specifies the exact missing causal bridge connecting rural closures to urban ER crowding, and names concrete empirical data needed to substantiate it.",
      },
    },
  },

  "c3.9-12.d4.6": {
    materials: "interdisciplinary four-lens case board, Hampton Roads flooding dossier, and cross-discipline diagnostic matrix",
    stimulus:
      "Interdisciplinary Problem Dossier — Chronic 'Sunny-Day' Coastal Flooding in Hampton Roads, Virginia\n• Geographic Lens: Regional land subsidence from historic groundwater pumping combines with rising Atlantic sea levels to send high tides up low-lying tidal creeks even on clear days.\n• Economic Lens: Rising flood-insurance premiums erode middle-class home equity, while protecting naval shipyards and container ports demands multi-billion-dollar floodwall trade-offs.\n• Historical Lens: Mid-20th-century segregation and redlining concentrated aging undersized storm drains inside historically Black waterfront neighborhoods.\n• Civic/Political Lens: Overlapping federal Navy bases, state highway corridors, and seven separate municipal councils complicate who approves and funds regional tide gates.",
    teach:
      "Complex local-to-global public challenges almost never fit neatly inside one academic box; looking through a single discipline shows only a slice of the problem and leads to half-baked fixes. In Hampton Roads, a purely geographic lens sees sinking land and high tides; adding an economic lens exposes insurance burdens and port-budget trade-offs; adding a historical lens reveals why drainage inequality maps onto 20th-century redlining; and adding a civic lens explains why seven separate city councils and federal agencies struggle to coordinate floodwalls. Combining disciplinary lenses uncovers deeper causes and shows why lasting solutions must bridge physical reality, funding fairness, historical legacy, and governance across time and place.",
    guided: {
      prompt: "Using the Hampton Roads Interdisciplinary Dossier, how does pairing the historical lens and the civic/political lens change what an analyst sees beyond a purely geographic diagnosis?",
      choices: [
        "History links weak drains to redlined wards, while civics explains why overlapping city and federal authorities stall action",
        "History and civics refute Atlantic tide-gauge data, proving coastal water heights depend strictly on local council votes",
        "Combining extra disciplines narrows regional flooding down to one storm pipe so neighboring cities stop coordinating",
      ],
      correct: 0,
      hint: "Compare what geography detects (subsidence and tidal sea level) with the distinct equity and jurisdictional obstacles revealed by history and civics.",
    },
    practice: {
      prompt: "Global electronic-waste ('e-waste') dismantling hubs in West Africa such as Agbogbloshie (Accra, Ghana) expose informal workers to toxic heavy-metal fumes while supplying secondary copper and functional refurbished parts locally. How does applying BOTH an economic lens and a geographic lens deepen diagnosis compared with a single lens?",
      choices: [
        "Both fields conclude identically that discarded consumer electronics never cross ocean shipping routes after disposal",
        "Economics tracks disposal cost gaps and local scrap income; geography maps shipping flows, wetlands, and soil plumes",
        "Geographic spatial analysis replaces economics entirely by proving copper scrap prices have zero tie to worker income",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each diagnostic insight about persistent broadband internet gaps on rural Tribal reservations to the social-studies discipline that brings it into focus.",
      pairs: [
        ["Low population density across vast rugged canyons multiplies per-mile fiber trenching expenses", "Geographic lens"],
        ["Private telecom carriers see low short-term subscriber revenue per mile of cable, deterring private buildout", "Economic lens"],
        ["Nineteenth- and twentieth-century federal land-allotment and treaty-dispossession policies shaped fragmented parcel tenure", "Historical lens"],
        ["Tribal sovereignty, FCC spectrum licensing rules, and federal-state grant jurisdiction govern who controls local broadband networks", "Civic / political lens"],
      ],
    },
    check: {
      prompt: "Why would diagnosing persistent broadband gaps on Tribal reservations strictly through a single economic-pricing lens overlook essential barriers and solutions?",
      choices: [
        "Economic models disregard fiber-cable trenching expenses and household subscription fees when studying telecoms",
        "Rural broadband deployment requires zero terrain mapping, legal spectrum licensing, or land-tenure verification",
        "Pricing misses historic land allotment (history), rugged distances (geography), and Tribal spectrum rules (civics)",
      ],
      correct: 2,
    },
    reteach:
      "Imagine inspecting a complicated engine with four specialized goggles: Geography spots terrain, climate, spatial flows, and borders; Economics spots incentives, prices, trade-offs, and scarce funds; History spots earlier policies and legacies shaping today's starting line; Civics spots laws, rights, and overlapping authorities. Putting on at least two pairs of goggles exposes why 'simple' single-discipline remedies stall—and points toward realistic multi-layered responses.",
    transfer: {
      setting: "Youth civic innovation challenge",
      prompt: "Your team investigates rising heat-stroke hospitalizations among outdoor farmworkers in an agricultural valley. A teammate suggests printing safety posters alone. Using BOTH a geographic lens and an economic/civic lens, why is a multi-disciplinary diagnosis necessary?",
      choices: [
        "Geography maps rising wet-bulb heat zones while economics/civics expose piece-rate pay pressure and weak enforcement",
        "Geography and labor economics show farmworker heat hospitalizations happen almost exclusively inside urban offices",
        "State civic codes prohibit distributing bilingual safety leaflets whenever regional heat maps record summer spikes",
      ],
      correct: 0,
    },
    show: {
      prompt: "A metropolitan region confronts a severe shortage of affordable family apartments. Which synthesis best demonstrates using multiple social-studies disciplines to diagnose its causes and implementation hurdles across time and place?",
      choices: [
        "Economics alone confirms urban apartment shortages stem strictly from lumber prices, making zoning history and transit maps irrelevant.",
        "Economics shows supply costs, geography maps job-transit mismatch, history traces redlining, and civics exposes suburban zoning vetoes.",
        "Historical archives confirm 1950s covenants permanently halted urban building everywhere, leaving mortgage rates and zoning boards idle.",
      ],
      correct: 1,
      rubric: {
        what: "applying multiple social-studies disciplinary lenses to diagnose causes, contexts, and barriers of complex local-to-global problems",
        notYet: "Views a multi-faceted civic problem through a single narrow lens or claims disciplines contradict one another instead of revealing complementary layers.",
        partly: "Applies two disciplinary lenses to name causes, but does not explain how combining them changes understanding of barriers and solutions.",
        yes: "Integrates distinct insights across economics, geography, history, and civics to diagnose root causes and cross-jurisdictional implementation challenges.",
      },
    },
  },

  "c3.9-12.d4.8": {
    materials: "deliberative procedure toolkit, three-setting governance scenarios, and participation-and-dissent checklist",
    stimulus:
      "Civic Deliberation Toolkit — Fitting Democratic Procedures to Three Settings\n• Setting A (High-School AP Seminar — 26 students choosing a two-week local-archive inquiry): Structured round-robin speaking order so quieter students speak before repeat voices, collaborative consensus-building with recorded minority perspectives, and ranked-choice runoff if consensus stalls.\n• Setting B (Student Government Assembly — 60 elected delegates allocating an $18,000 club grant pool): Advance written agenda notice (72 hours), open public-comment window for non-delegates, conflict-of-interest recusal when voting on one's own club, and transparent roll-call votes.\n• Setting C (Municipal Watershed Advisory Board — residents, farmers, and utility engineers): Translated briefing packets, accessible written/AAC/online public-comment options alongside floor microphones, neutral technical presentations, and a published written response explaining how dissenting objections shaped—or why they were not adopted in—the final recommendation.",
    teach:
      "Democratic decision-making is not one rigid ritual stamped onto every room; healthy civic communities match specific deliberative procedures to the size, stakes, and diversity of each setting while safeguarding two core pillars: equitable participation and protected dissent. Inside a 26-student seminar, round-robin turns and ranked-choice consensus keep assertive voices from drowning out thoughtful peers. Inside a 60-delegate budget assembly, advance dockets, conflict-of-interest recusal, and roll-call transparency deter backroom favoritism. At a public municipal watershed board, translated briefs, multi-modal accessible comment channels, and formal responses to objections ensure shift workers, multilingual residents, and dissenters shape legitimate public outcomes.",
    guided: {
      prompt: "Using the Civic Deliberation Toolkit, why does Setting B (allocating an $18,000 student grant pool) require advance docket notice, recusal rules, and roll-call votes rather than casual show-of-hands consensus?",
      choices: [
        "Public roll-call votes silence student dissent by barring delegates from questioning proposed club grant requests",
        "Dividing $18,000 across 60 delegates risks conflicts of interest, so notice, recusals, and roll calls guard fairness",
        "Informal show-of-hands polling creates binding city ordinances even when assemblies keep zero financial records",
      ],
      correct: 1,
      hint: "Look at the stakes and scale in Setting B ($18,000 public club pool, 60 delegates) and connect them to accountability and conflict-of-interest safeguards.",
    },
    practice: {
      prompt: "During a high-school student council debate over a controversial cafeteria composting and lunch-schedule overhaul, four vocal seniors dominate the open microphone for thirty minutes while freshmen, multilingual students, and quieter delegates stay silent. Which procedural adjustment best restores democratic deliberation?",
      choices: [
        "Close floor discussion right away and let the four vocal senior officers settle cafeteria rules privately after school",
        "Require all 1,800 students to reach 100% unanimous consensus before testing any cafeteria schedule or composting pilot",
        "Use a 'step up / step back' speaking queue, gather written/AAC input beforehand, and hold small tables before voting",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each democratic procedure to the specific civic safeguard (equitable participation, accountability, or protected dissent) it primarily upholds.",
      pairs: [
        ["Publishing translated meeting briefs and accepting written, online, or AAC testimony alongside spoken floor comment", "Broadening equitable access and participation"],
        ["Requiring delegates to recuse themselves from voting on grants funding their own organization", "Preventing conflict of interest and ensuring accountability"],
        ["Entering a formal written minority report into official meeting minutes alongside the majority decision", "Protecting legitimate dissent and preserving future review"],
        ["Posting draft agenda proposals and budget numbers 72 hours prior to a public vote", "Preventing surprise ambushes and enabling informed participation"],
      ],
    },
    check: {
      prompt: "At a city planning hearing over a proposed bus-rapid-transit corridor, 70% of testimony favors the plan while 30% of local shopkeepers raise serious delivery-truck access objections. How does a legitimate democratic decision process honor dissent without paralyzing action?",
      choices: [
        "Log objections publicly, test delivery-zone tweaks, publish trade-off reasons, and preserve formal appeal channels",
        "Remove dissenting local merchants from the council chamber so published civic minutes display unanimous agreement",
        "Scrap the regional bus corridor permanently whenever even a single business owner voices concerns during comment",
      ],
      correct: 0,
    },
    reteach:
      "Before starting any group or public decision—from a classroom project to a city commission—ask three practical civic-design questions: (1) *Who might get shut out by our current format?* (Fix with advance agendas, time limits, translations, or multi-modal written/digital/AAC options.) (2) *Could insiders tilt the outcome?* (Fix with recusals and public vote records.) (3) *What happens to the people who lose the vote?* (Fix by logging minority viewpoints respectfully and explaining reasons clearly so dissenters stay trusted members of the community.)",
    transfer: {
      setting: "Neighborhood tenant-landlord mediation forum",
      prompt: "A city housing office convenes a neighborhood forum of evening-shift tenants, bilingual families, residents using mobility or AAC supports, and small landlords to draft lease-notice standards. Which procedural design fits this out-of-school civic setting best?",
      choices: [
        "Schedule one unannounced 10:00 AM Tuesday forum in a walk-up upstairs room using dense English-only legal handouts",
        "Hold accessible evening/weekend hybrid forums with interpreters, plain-language drafts, balanced turns, and AAC input",
        "Limit floor speaking privileges strictly to licensed commercial real-estate attorneys so sessions conclude quickly",
      ],
      correct: 1,
    },
    show: {
      prompt: "A public school district launches a $50,000 student participatory budgeting process allowing students across three high schools to propose and select campus improvements. Which end-to-end deliberative workflow best exemplifies democratic procedure across scale, inclusion, and protected dissent?",
      choices: [
        "Principals pick three favored campus ideas behind closed doors and hold a brief pep-rally cheer contest to select the winner.",
        "Only varsity captains attend a single after-school session, and any idea drawing one dissenting note is immediately discarded.",
        "Collect multilingual/accessible ideas, vet feasibility openly, deliberate recording critiques, run ranked votes, and publish reasons.",
      ],
      correct: 2,
      rubric: {
        what: "selecting and applying context-appropriate democratic procedures that protect equitable participation, transparency, and dissent",
        notYet: "Relies on informal popularity contests, closed insider decisions, or procedures that exclude marginalized participants or silence dissent.",
        partly: "Includes a fair voting method, but omits pre-vote accessibility, structured deliberation, transparency, or respectful handling of dissenting views.",
        yes: "Matches structured deliberation, accessible multi-modal participation, transparent vetting, fair voting, and documented treatment of dissent cleanly to the civic setting.",
      },
    },
  },

  "c3.9-12.d4.act.7.compare-actions": {
    materials: "civic-action strategy matrix, Riverbend pedestrian-safety dossier, and causal-consequence tree cards",
    stimulus:
      "Civic Action Comparison Matrix — Addressing High-Speed Pedestrian Crashes Outside Riverbend High School\n• Individual Option 1 (Personal Habit): Wearing high-visibility reflective straps and crossing strictly at marked signals—immediate personal protection, zero risk of delay, yet changes nothing for 1,500 other students or speeding drivers.\n• Individual Option 2 (Formal Civic Filing): Sending a documented photo log and state crash-rate letter to the city traffic engineer—low time cost, puts the hazard on official legal record, yet can sit in a queue without broader civic pressure.\n• Collective Option 3 (Coalition Advocacy): Partnering with student senate, parent council, and nearby merchants to gather 600 signed petitions, testify at the City Council capital-budget hearing, and co-design a raised crosswalk—requires sustained coordination and negotiation, yet can unlock permanent municipal safety infrastructure.\n• Collective Option 4 (Unannounced Roadway Blockade): Standing across morning commute lanes without notice or safety marshals—gains immediate social-media clips, yet risks student injury, alienates potential neighborhood allies, and may prompt defensive council pushback before official channels are tried.",
    teach:
      "Thoughtful civic agency combines self-reflection ('What skills, time, and constraints do I actually have?') with strategic comparison of individual versus collective options and realistic causal forecasting of both direct effects and backfire risks. On the Riverbend safety matrix, Individual Option 1 protects you immediately today without fixing the street; Individual Option 2 creates a vital paper trail easily; Collective Option 3 demands organizing work and patience yet carries genuine leverage over municipal capital budgets; and Collective Option 4 shows that not every loud collective tactic helps—jumping straight to an unsafe unannounced blockade can endanger peers and turn sympathetic neighbors against your goal. Comparing scale, leverage, personal capacity, and second-order effects produces wise civic strategy.",
    guided: {
      prompt: "Using the Civic Action Comparison Matrix, why does pairing Individual Option 2 (formal crash-data filing) with Collective Option 3 (coalition petition and council budget testimony) strategically outperform relying on Option 1 or Option 4 alone?",
      choices: [
        "Option 1 modifies municipal road-construction budgets automatically once ten students buy reflective backpack straps",
        "Option 4 guarantees instant concrete crosswalk construction within 24 hours without safety or public-support hazards",
        "Option 2 builds official crash filings while Option 3 adds council-budget leverage without Option 4's safety risks",
      ],
      correct: 2,
      hint: "Weigh what each option can actually change (personal protection vs. official record vs. municipal budget power) alongside likely unintended reactions.",
    },
    practice: {
      prompt: "A high-school environmental club wants to cut regional electricity emissions. Members compare an individual lifestyle pledge (biking to school and unplugging dorm chargers) against a collective campaign (joining a regional youth-and-homeowner coalition testifying before the state public-utility commission for community solar and heat-pump rebates). Which strategic assessment accurately compares both options?",
      choices: [
        "Personal conservation builds daily credibility while collective utility advocacy targets grid-wide rules despite higher effort",
        "Unplugging individual dorm chargers shuts down regional coal power stations immediately, making utility hearings redundant",
        "Collective utility advocacy needs zero research or compromise, while biking to school rewrites state energy codes directly",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each civic action option on global garment-factory labor safety to its primary strategic strength and realistic causal limit.",
      pairs: [
        ["Individual consumer choosing certified fair-trade clothing when budget allows", "Aligns personal spending immediately; tiny solo leverage on multinational factory contracts"],
        ["Individual student writing a researched op-ed in a regional newspaper exposing supply-chain hazards", "Raises public awareness at low cost; relies on readers and groups to translate awareness into action"],
        ["Multi-university student coalition pressuring boards to adopt binding worker-monitored university-apparel codes", "Pools institutional purchasing clout for verifiable factory audits; demands long coalition coordination"],
        ["Unplanned store-window vandalism during a weekend mall rush", "Generates brief headlines; risks criminal liability and shifts public focus away from garment-worker demands"],
      ],
    },
    check: {
      prompt: "Before selecting between an individual action and a collective campaign, why is 'self-reflection' explicitly paired with 'complex causal reasoning' in civic strategy?",
      choices: [
        "Self-reflection encourages high-school citizens to stay out of every community debate beyond their own block",
        "Self-reflection weighs honest time, skills, and safety while causal reasoning traces multi-step public reactions",
        "Complex causal reasoning guarantees every student coalition wins 100% of its policy goals on the opening vote",
      ],
      correct: 1,
    },
    reteach:
      "When choosing how to act on a local or global problem, test every option—solo or group—on a four-square scorecard before moving: (1) *My Capacity* (what skills, hours, and safety boundaries fit me right now?); (2) *Target Leverage* (does this reach the person or institution with actual power to change the rule or budget?); (3) *Scale of Impact* (does it help one person today or build lasting systemic change?); (4) *Second-Order Ripple* (could this tactic backfire, alienate potential allies, or cause unintended harm?). That scorecard turns passion into smart civic action.",
    transfer: {
      setting: "High school civic capstone planning",
      prompt: "Low-income students across three neighboring high schools lack evening home Wi-Fi to finish assignments. You compare tutoring one younger neighbor on your personal hotspot versus uniting student councils and librarians across all three districts to apply for state digital-equity library-hotspot grants. Which capstone evaluation best weighs both paths?",
      choices: [
        "Sharing one personal hotspot resolves district-wide home broadband disparities permanently across all three counties",
        "Decline to help your younger neighbor today because individual tutoring blocks libraries from winning public grants",
        "Solo hotspot sharing aids one neighbor now, while a three-district library coalition targets lasting grant funding",
      ],
      correct: 2,
    },
    show: {
      prompt: "Students confronting plastic-bottle buildup along a local river evaluate two actions: Action A (one student picking up litter every Saturday morning for a semester) versus Action B (organizing a watershed youth-and-angler alliance to document brand-audit counts, lobby city council for filtered water-refill stations in parks, and negotiate storm-drain trash traps). Which assessment shows the strongest strategic comparison?",
      choices: [
        "Action A delivers immediate solo cleanup without halting inflows; Action B needs coordination yet targets storm drains—and combining both pairs action with policy",
        "Action A achieves nothing because removing physical bottles from riverbanks never cuts debris, while Action B needs zero municipal council approvals or budgets",
        "Both options produce identical long-term outcomes because municipal storm-drain engineering upgrades automatically whenever one resident cleans a riverside trail",
      ],
      correct: 0,
      rubric: {
        what: "comparing individual and collective civic options through self-reflection, strategy assessment, and multi-step causal reasoning",
        notYet: "Treats personal habits as equivalent to systemic policy reform or picks a collective tactic without weighing feasibility, leverage, or unintended effects.",
        partly: "Contrasts the scale of individual versus collective action, but omits self-reflection on capacity/constraints or realistic second-order consequences.",
        yes: "Evaluates personal capacity, institutional leverage, scale, and likely causal trade-offs across both individual and collective options to justify a coherent civic strategy.",
      },
    },
  },

  "c3.9-12.d4.com.3.audience-presentation": {
    materials: "dual-audience presentation planner, Metro Youth Transit-Pass brief, and fidelity-vs-adaptation rubric",
    stimulus:
      "Core Verified Research Finding — Metro Youth Transit-Pass Pilot (12-Month Evaluation)\n• Confirmed Evidence: Issuing free unlimited city bus passes to 1,400 high-school students across four Title I campuses raised on-time attendance by 6.2 percentage points and increased participation in after-school jobs and tutoring by 19%.\n• Cost & Methodological Uncertainty: One-year pilot cost $410,000 (~$293/student); because data span only twelve months, researchers cannot yet confirm multi-year graduation gains or long-term transit revenue impacts without Year-2 tracking.\n• Audience 1 (Municipal Transit Finance Committee): Ten-minute formal budget hearing requiring per-student cost tables, funding trade-offs, and explicit statistical caveats.\n• Audience 2 (Multilingual High-School Family Night & Community Social Feed): Two-minute accessible visual infographic plus captioned bilingual audio brief highlighting daily bus-route logistics, verified attendance benefits, and clear notes that renewal depends on next year's budget review.",
    teach:
      "Communicating inquiry findings effectively to outside audiences means adapting vocabulary, format, medium, and entry hooks to fit each venue *without* silently editing out inconvenient evidence, opposing trade-offs, or genuine uncertainty. For the Transit Finance Committee, the Metro Youth pilot belongs in a crisp policy memo and cost-per-student slide deck detailing the $410,000 outlay (~$293 per rider), attendance gains, and explicit Year-2 evaluation gaps. For a Multilingual Family Night and community feed, that exact same finding transforms into plain-language captioned audio, clear route icons, and student voices—yet still reports the 6.2-point gain honestly and notes that permanent renewal remains under budget review. Great adaptation changes *how* you reach people, never *what* the evidence truthfully supports.",
    guided: {
      prompt: "Using the Metro Youth Transit-Pass Pilot brief, which dual-audience plan adapts form and venue effectively while keeping evidence and uncertainty intact?",
      choices: [
        "Give Finance per-student cost tables and 12-month caveats; give Family Night a captioned bilingual infographic noting pending renewal",
        "Hand Family Night the dense 40-page econometric appendix in small print, and hand Finance a cheerful slogan poster omitting the $410,000 cost",
        "Report the $410,000 pilot cost honestly to Finance while telling Family Night that multi-year graduation jumps are already guaranteed forever",
      ],
      correct: 0,
      hint: "Check that each audience gets a medium and tone suited to its venue AND that neither audience is misled about costs or the 12-month study limit.",
    },
    practice: {
      prompt: "A high-school history team uncovers archival records and oral histories documenting a forgotten 1920s neighborhood mutual-aid hall (noting two unverified oral-history dates awaiting deed corroboration). Which paired presentation strategy adapts this discovery best for (A) a State Historic-Preservation Grant Board and (B) a Neighborhood Walking-Tour Audio Podcast?",
      choices: [
        "Read raw 1920s parcel deed numbers aloud on the neighborhood podcast while sending purely fictional scenes to the Grant Board",
        "Send a footnoted structural dossier flagging unverified dates to the Grant Board, and craft a captioned resident-voice tour noting gaps",
        "Erase the unverified oral-history caveats from both formats so listeners and grant officials treat every single date as proven",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each audience-adaptation move as either faithful audience adaptation (preserves evidence and uncertainty) or distorting simplification (breaks evidentiary honesty).",
      pairs: [
        ["Translating '$410,000 across 1,400 passes' into 'about $293 per student for one pilot year, pending renewal review' on a family flyer", "Faithful audience adaptation"],
        ["Changing 'one-year pilot linked to 6.2-point attendance gain' into 'scientifically proven to double four-year graduation forever' on social media", "Distorting simplification"],
        ["Adding audio descriptions, captions, and plain-language route maps to a digital watershed storymap for riverfront homeowners", "Faithful audience adaptation"],
        ["Deleting an inconvenient cost-overrun table solely because the audience prefers upbeat community slides", "Distorting simplification"],
      ],
    },
    check: {
      prompt: "A student adapts a sleep-science study reporting a 'moderate correlation between post-midnight phone scrolling and weekday fatigue (margin of error ±4%, observational sample)' into a one-panel school-newspaper graphic reading: 'PROVEN: Late Phones Cause 100% of Teen Fatigue!' Which principle of audience adaptation did this graphic break?",
      choices: [
        "High-school newspapers must never publish visual charts or concise headlines when reporting public-health findings",
        "Observational sleep research cannot be adapted for teen readers unless every clinical term stays wholly untranslated",
        "Adapting findings for a general venue may simplify phrasing, yet never turn a bounded correlation into a 100% proof",
      ],
      correct: 2,
    },
    reteach:
      "Think of adapting one finding for two audiences like translating an important letter into two languages and two formats—say, a crisp budget brief for municipal engineers and a 90-second captioned video storymap for homeowners. You change the channel (print table vs. oral/digital story), the hook (fiscal per-unit return vs. household daily impact), and the accessibility supports (captions, translations, clean visuals). What stays rock-solid across both versions is the *spine of truth*: accurate numbers, real trade-offs, and honest markers showing what your evidence has not yet proven.",
    transfer: {
      setting: "Community watershed expo",
      prompt: "A student watershed team proves upgrading three undersized creek culverts cuts 10-year street flooding by ~40%, though exact bids ($1.8M–$2.4M) remain preliminary until geotechnical drilling finishes. Which adaptation pair serves BOTH county stormwater engineers and riverfront homeowners honestly?",
      choices: [
        "Give stormwater engineers a brief comic strip without flood numbers and hand homeowners an unannotated 80-page hydrology CAD file",
        "Brief engineers on the preliminary $1.8M–$2.4M bids while assuring homeowners online that zero tax funds are needed and floods end",
        "Give engineers a hydraulic memo citing the 40% drop and $1.8M–$2.4M drilling range; build homeowners a captioned street-level storymap",
      ],
      correct: 2,
    },
    show: {
      prompt: "A civics class completes a multi-source inquiry on converting city-owned vacant lots into community vegetable gardens—finding documented modest neighborhood produce access and lower illegal dumping alongside unresolved soil-lead testing costs and five-year volunteer-retention uncertainty. Which paired presentation plan best adapts this finding for (1) City Council Zoning Officials and (2) Neighborhood Youth Volunteers?",
      choices: [
        "Give Council a zoning brief detailing dumping drops, lead-test quotes, and leases; give youth a captioned showcase noting soil tests and upkeep",
        "Deliver identical dense municipal zoning statutes verbatim at both venues so neither audience gets tailored visual, oral, or digital design",
        "Disclose soil-lead testing expenses strictly to City Council while concealing soil-safety steps from youth volunteers to keep signups cheerful",
      ],
      correct: 0,
      rubric: {
        what: "adapting a single verified inquiry finding across print, oral, or digital venues for two distinct audiences while preserving evidence and uncertainty",
        notYet: "Uses one rigid format for both audiences or alters/conceals costs, trade-offs, and uncertainties to flatter one audience.",
        partly: "Tailors format and tone well for two distinct audiences, but drops an explicit methodological caveat or cost trade-off in the public-facing version.",
        yes: "Designs distinct, accessible, evocative formats suited to each venue while accurately preserving core evidence, trade-offs, and remaining uncertainties in both.",
      },
    },
  },
};
