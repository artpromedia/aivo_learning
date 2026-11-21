/**
 * Wave 4 lesson sources — geography-g11-12 (Grades 11–12, k12w2-geography-9-12, Atlas).
 * Authored per skill against the Wave 4 manifest for Grades 11 (17 skills) and 12 (17 skills)
 * with authentic geospatial case briefs, quantitative verification, balanced answer keys
 * per grade pack, and full R11–R15 compliance.
 */
export const lessons = {
  // ─────────────────────────── GRADE 11 (17 skills) ───────────────────────────

  "aivo.geography.11.analyze-feedback-loops": {
    materials: "coupled climate-feedback loop diagrams, Arctic surface albedo datasets, and infrared radiative-flux charts",
    stimulus:
      "Climate System Dossier — Beaufort Sea & Yakutia Monitoring Transect (1995–2024)\n• Ice-Albedo & Permafrost Loop: Summer sea-ice extent retreated 38%, shifting surface albedo from 0.65 (snow-covered ice) to 0.08 (dark open ocean) and increasing local absorbed solar radiation by ~180 W/m². Simultaneously, mean summer permafrost thaw depth expanded from 0.45 m to 0.92 m, exposing ancient organic soils that emit additional CO₂ and CH₄.\n• Planck Radiative Response: As global mean surface temperature rises from 288 K to 290 K, outgoing thermal infrared radiation increases with the fourth power of temperature (290⁴ / 288⁴ ≈ 1.028, or ~2.8% greater heat loss to space, roughly 3.2 W/m² per °C of warming).",
    teach:
      "Earth's climate system rarely responds to a disturbance in a straight line because coupled physical processes feed back onto the initial change. An amplifying (positive) feedback reinforces the starting shift: in the Beaufort Sea record, initial warming melts reflective sea ice (albedo 0.65), exposing dark ocean water (albedo 0.08) that absorbs roughly 180 W/m² more solar energy and drives further warming, while deepening permafrost thaw releases heat-trapping methane and carbon dioxide. A damping (negative) feedback counteracts the initial push: under the Planck radiative response, a warmer surface radiates infrared energy to space proportional to T⁴, shedding ~3.2 W/m² per degree of warming and preventing runaway overheating. Tracing both loops side by side explains why warming accelerates across polar latitudes yet eventually stabilizes at a new equilibrium once forcing stops.",
    guided: {
      prompt: "Using the Beaufort Sea and Yakutia dossier, which chain of events traces an amplifying climate feedback from start to finish?",
      choices: [
        "Initial warming melts reflective sea ice, dark water absorbs more solar energy, and regional temperatures rise further",
        "Initial warming raises surface temperature, outgoing infrared radiation increases sharply, and net atmospheric heat gain slows",
        "Initial warming strengthens polar winter snowstorms, fresh white snow raises surface albedo, and absorbed solar energy drops",
      ],
      correct: 0,
      hint: "Look for the sequence where the final outcome pushes temperature further in the same direction as the original warming.",
    },
    practice: {
      prompt: "Why does the Planck radiative response act as a damping mechanism when global surface temperatures climb from 288 K to 290 K?",
      choices: [
        "Higher surface temperatures refreeze upper Arctic peatlands and shut down seasonal microbial methane release",
        "Warmer surfaces emit ~2.8% more outgoing infrared energy to space, offsetting part of the heat gain",
        "Darker open oceans reflect a larger share of incoming shortwave sunlight back above the polar atmosphere",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each climate-system process from the Arctic monitoring record by its feedback role.",
      pairs: [
        ["Sea-ice retreat lowers albedo from 0.65 to 0.08", "Amplifying feedback"],
        ["Deepening permafrost thaw releases stored CH₄ and CO₂", "Amplifying feedback"],
        ["Warmer Earth radiates 3.2 W/m² more infrared per °C", "Damping feedback"],
        ["Rising atmospheric water vapor traps extra longwave heat", "Amplifying feedback"],
      ],
    },
    check: {
      prompt: "A lab partner argues that because the Planck response is a strong damping feedback, polar amplification cannot occur. What flaw undermines that reasoning?",
      choices: [
        "Thermal infrared emission ceases completely wherever coastal winter temperatures drop below seawater freezing",
        "Thawing permafrost carbon remains chemically inert across polar plains until mean annual temperature hits 300 K",
        "Local amplifying loops add extra forcing that shifts polar equilibrium higher before damping balances it",
      ],
      correct: 2,
    },
    reteach:
      "Treat every feedback loop like a closed circuit with a plus or minus sign on each arrow. Ask two questions in order: First, what was the initial push (for example, +1 °C warming)? Second, after following every arrow around the circle, does the loop add more warming (amplifying) or subtract warming (damping)? Remember that 'positive' in systems geography never means beneficial—it strictly means reinforcing the original change. Conversely, 'negative' means stabilizing or counteracting the push. Real climate trajectories reflect the tug-of-war between fast amplifying loops (ice loss, water vapor, permafrost carbon) and stabilizing radiative emission.",
    transfer: {
      setting: "boreal forest carbon briefing",
      prompt: "In northern Canada, hotter summers trigger larger boreal wildfires that release stored forest carbon, while bright post-fire winter snow on cleared ground reflects more March sunlight than dark spruce canopies. How should a climate geographer classify those two pathways?",
      choices: [
        "Wildfire carbon release amplifies warming, whereas brighter post-fire winter snow cover locally damps warming",
        "Wildfire carbon release damps warming, whereas brighter post-fire winter snow cover locally amplifies warming",
        "Both wildfire carbon emissions and higher post-fire snow reflectivity amplify net atmospheric warming equally",
      ],
      correct: 0,
    },
    show: {
      prompt: "A semi-arid continental basin experiences a severe spring drought. Dry soils reduce evaporative cooling—driving summer air temperatures even higher—while sparse vegetation raises pale bare-soil reflectivity slightly above dark cropland. Which analysis accurately compares both feedbacks?",
      choices: [
        "Loss of evaporative cooling damps summer heat waves while pale bare soil amplifies regional warming",
        "Dry soils amplify local heat via less cooling, while paler bare soil offers a modest damping effect",
        "Soil moisture loss and pale bare soil cancel each other exactly across continental basins after spring",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing amplifying and damping feedbacks in coupled climate systems and explaining their net consequences",
        notYet: "Treats amplifying and damping mechanisms interchangeably or assumes 'positive feedback' denotes a beneficial climate outcome.",
        partly: "Identifies the amplifying pathway correctly from the scenario, needing prompting to explain how the damping loop counteracts part of the shift.",
        yes: "Accurately traces both amplifying and damping pathways around closed causal loops and explains how their interaction shapes climate equilibrium.",
      },
    },
  },

  "aivo.geography.11.analyze-place-branding": {
    materials: "municipal marketing campaigns, census-tract canopy and air-quality maps, and neighborhood transit headway tables",
    stimulus:
      "Place-Branding Audit — Port Meridian 'Green Innovation Hub' Campaign vs. 2024 Municipal Records\n• Promotional Brochure Claims: 'A 100% Clean-Tech Waterfront,' '15-Minute Walkable Neighborhoods for Every Resident,' and '38% Citywide Green Canopy.'\n• Waterfront Innovation District (Tracts 1–3; 18% of population): 44% tree canopy, 12-minute light-rail headways, PM2.5 = 6.2 µg/m³, 68% software/finance employment.\n• Industrial Southside (Tracts 9–14; 54% of population): 11% tree canopy, 35-minute diesel-bus headways, PM2.5 = 14.8 µg/m³ (nearly triple WHO 5 µg/m³ guideline), 71% warehouse and port-drayage employment.",
    teach:
      "Cities and regions construct place brands to attract corporate headquarters, tourists, and skilled migrants, selectively spotlighting showcase corridors while omitting everyday spatial disparities. Auditing a brand requires testing each promotional claim against disaggregated local records rather than citywide averages. In Port Meridian, the brochure's 'clean-tech walkable green city' narrative fits Tracts 1–3 along the redeveloped waterfront, where tree canopy reaches 44% and light rail arrives every 12 minutes. Yet 54% of residents live in the Industrial Southside, where canopy falls to 11%, bus waits stretch to 35 minutes, and fine-particulate pollution reaches 14.8 µg/m³—exposing how a narrow district snapshot was marketed as universal urban reality.",
    guided: {
      prompt: "Comparing Port Meridian's brochure with 2024 municipal records, which spatial pattern exposes the sharpest gap between the city's brand and lived conditions?",
      choices: [
        "Waterfront Tracts 1–3 hold slightly more office workers than surrounding suburban counties",
        "Citywide tree canopy figures were collected during midsummer rather than early winter",
        "Over half of residents live in Southside tracts with 11% canopy, slow buses, and high PM2.5",
      ],
      correct: 2,
      hint: "Check where the majority of Port Meridian's population actually lives and compare their environmental and transit data against the brochure claims.",
    },
    practice: {
      prompt: "Why does Port Meridian's advertised '38% Citywide Green Canopy' statistic mislead an outside reader about neighborhood life across the municipality?",
      choices: [
        "Lush waterfront parks and hillsides mask severe shade scarcity across dense Southside tracts",
        "Satellite imagery cannot reliably separate urban tree canopy from coastal marine haze in ports",
        "Industrial warehouses count toward green canopy whenever owners install reflective white roofs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each statement about Port Meridian with whether it represents promotional place branding or disaggregated geographic evidence.",
      pairs: [
        ["'15-minute walkable neighborhoods for every resident'", "Promotional place-brand claim"],
        ["Southside diesel buses run on 35-minute headways", "Disaggregated local evidence"],
        ["'A 100% clean-tech waterfront driving tomorrow'", "Promotional place-brand claim"],
        ["PM2.5 averages 14.8 µg/m³ across Tracts 9–14", "Disaggregated local evidence"],
      ],
    },
    check: {
      prompt: "An economic-development official insists the brochure is accurate because Tracts 1–3 genuinely achieve 44% canopy and 12-minute transit. How should a geographer critique that defense?",
      choices: [
        "Waterfront Tracts 1–3 should be omitted from city data whenever dockland parcels are privately leased",
        "Scaling showcase-district metrics to 'every resident' hides daily reality for the 54% in Southside",
        "Light-rail headways and neighborhood PM2.5 monitors measure unrelated non-spatial economic factors",
      ],
      correct: 1,
    },
    reteach:
      "Run a three-step spatial audit on any city or regional brand. Step 1: Underline every sweeping promise in the campaign ('for everyone,' 'green,' 'affordable,' 'historic'). Step 2: Pull tract-level maps and tables for the exact metrics behind those promises—wages, transit frequency, pollution, housing cost, or park access. Step 3: Ask 'Whose neighborhood is pictured, and whose neighborhood is cropped out?' Place branding is rarely pure fabrication; more often it takes a real, localized amenity and scales it up rhetorically to stand for the entire city.",
    transfer: {
      setting: "alpine resort planning audit",
      prompt: "A mountain town markets itself as an 'Authentic Zero-Impact Alpine Retreat,' highlighting solar ski lodges and pedestrian chalets. County records show 68% of hotel housekeepers commute 55 km daily across a congested canyon because local rents tripled, while snowmaking draws down municipal reservoirs 22% each dry autumn. What does this audit reveal?",
      choices: [
        "Solar-powered ski lodges confirm that seasonal alpine tourism creates zero regional watershed or road impacts",
        "Long canyon commutes reflect worker preference for warmer lower valley towns over high-elevation housing",
        "The eco-retreat brand highlights resort amenities while omitting worker displacement and reservoir draw",
      ],
      correct: 2,
    },
    show: {
      prompt: "A post-industrial river city launches a 'Creative Arts Capital' campaign featuring loft galleries downtown. Municipal tax and transit records show arts-nonprofit funding dropped 28% in five years, working-artist studio leases shrank by half outside two riverfront blocks, and 82% of city employment remains in healthcare, retail, and regional shipping. Which assessment best evaluates the brand?",
      choices: [
        "The campaign spotlights a narrow two-block loft corridor while omitting shrinking studios and falling arts aid",
        "The campaign fits the local workforce well because regional healthcare and shipping directly employ studio artists",
        "The campaign exaggerates downtown gallery foot traffic because zoning laws forbid art studios near riverfronts",
      ],
      correct: 0,
      rubric: {
        what: "auditing regional or municipal place branding against disaggregated spatial and socioeconomic evidence",
        notYet: "Accepts promotional campaign slogans at face value or dismisses them without citing contrasting local data.",
        partly: "Identifies one mismatch between the city's marketing slogan and municipal statistics without connecting it to spatial scale or omitted populations.",
        yes: "Systematically compares promotional claims against tract-level evidence, identifying what the brand highlights, who it omits, and why averages conceal disparity.",
      },
    },
  },

  "aivo.geography.11.analyze-urban-change": {
    materials: "longitudinal census-tract housing tables, rent-to-income calculators, and residential mobility flow maps",
    stimulus:
      "Urban Change Dataset — Harborview Ward (Fixed 6-Tract Boundary, 2015 vs. 2023)\n• Median Monthly Gross Rent: $1,150 (2015) → $1,840 (2023) [+60.0%]\n• Median Monthly Household Income: $4,600 (2015) → $6,440 (2023) [+40.0%]\n• Median Rent-to-Income Ratio: 25.0% (2015) → 28.6% (2023)\n• Cost-Burdened Renters (paying >30% of income): 34% (2015) → 51% (2023)\n• Net Household Mobility (2015–2023): 1,420 households earning <$45,000/yr exited (74% relocated to outer-ring suburbs 14 km east); 1,580 households earning >$90,000/yr moved in; 410 longtime neighborhood-serving storefronts closed after commercial lease renewals doubled.",
    teach:
      "Distinguishing genuine neighborhood revitalization for longtime residents from displacement-driven gentrification requires tracking rents, incomes, and residential turnover inside the exact same boundary over time. In Harborview Ward between 2015 and 2023, median rent surged 60.0% (from $1,150 to $1,840) while median household income rose 40.0% (from $4,600 to $6,440), pushing the share of cost-burdened renters from 34% to 51%. Crucially, rising tract median income does not mean original families got 40% raises—mobility records show 1,420 lower-income households left while 1,580 higher-income households moved in. Combining price growth with compositional turnover reveals who gained access to Harborview and who was priced out toward distant suburbs.",
    guided: {
      prompt: "Using the Harborview Ward 2015–2023 table, why is a 40.0% jump in median household income insufficient proof that longtime residents became more prosperous?",
      choices: [
        "Census median income figures omit wages earned by self-employed shopkeepers and part-time service staff",
        "Mobility logs show 1,420 lower-income households left while 1,580 higher-income newcomers moved in",
        "Outer-ring suburban municipalities 14 km east logged identical 40.0% median household income growth",
      ],
      correct: 1,
      hint: "Look closely at the Net Household Mobility line to see whether the same families stayed or whether household composition changed.",
    },
    practice: {
      prompt: "In Harborview Ward, median rent rose 60.0% while median household income rose 40.0%. What immediate affordability consequence is confirmed by the 2023 data?",
      choices: [
        "Longtime storefront leases stabilized because higher newcomer incomes offset commercial property taxes",
        "Rent-to-income ratios fell below 25% as newly constructed units expanded low-cost housing supply",
        "Over half of renting households (51%) became cost-burdened, spending more than 30% of income on rent",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Harborview Ward indicator to the urban-change phenomenon it primarily documents.",
      pairs: [
        ["Rent rose 60.0% while income rose 40.0%", "Housing affordability squeeze"],
        ["1,420 lower-income households moved 14 km east", "Out-migration and displacement"],
        ["1,580 households earning >$90k moved into the ward", "Upward compositional shift"],
        ["410 longtime local storefronts closed after rent doubled", "Commercial gentrification"],
      ],
    },
    check: {
      prompt: "A city planner compares Harborview's 2015 boundary with an expanded 2023 zone that adds two wealthy lakeside precincts and concludes rents jumped 85%. What methodological error invalidates that figure?",
      choices: [
        "Expanding the boundary mixes distinct neighborhoods instead of tracking one fixed district over time",
        "Using monthly gross rent instead of annual mortgage payments systematically understates lease growth",
        "Comparing housing data across an eight-year span is too brief to capture true neighborhood turnover",
      ],
      correct: 0,
    },
    reteach:
      "Think of a neighborhood data table as a photograph taken eight years apart—if the people standing in the frame changed, the average height can rise even if nobody grew taller. Always check three numbers together inside a fixed geographic boundary: (1) Price pace—did rents outrun wages? (2) Burden share—are more remaining renters paying over 30% of income? (3) Turnover direction—who moved out, who moved in, and where did departing households relocate? That three-part check works equally well for analyzing rapid gentrification or structural urban disinvestment and decline.",
    transfer: {
      setting: "industrial corridor disinvestment study",
      prompt: "In Steelton South (fixed 4-tract boundary, 2012–2022), population dropped 19%, median rent fell 8% after inflation, vacant residential parcels climbed from 9% to 28%, and municipal property-tax receipts declined 24% after two anchor factories closed. Which urban process does this record document?",
      choices: [
        "Transit-oriented gentrification propelled by speculative luxury condo development along rail stops",
        "Structural urban decline marked by factory loss, out-migration, vacancy, and shrinking tax capacity",
        "Suburban boundary annexation shifting wealthy homeowners and retail centers into an adjacent county",
      ],
      correct: 1,
    },
    show: {
      prompt: "Following a new commuter-rail station opening, Elm Terrace (fixed boundary, 2016–2024) records median rent rising 48%, tract median income rising 55%, longtime-tenant retention falling from 74% to 46%, and lower-income eviction filings tripling. Which conclusion is best supported by all four metrics?",
      choices: [
        "Existing low-income tenants gained significant wage raises because income growth outpaced rent growth by 7 points",
        "The rail station caused neighborhood decline because longtime-tenant retention fell below half of baseline households",
        "Affluent in-migrants pulled up the tract median income even as steep rent hikes displaced a large share of existing renters",
      ],
      correct: 2,
      rubric: {
        what: "analyzing neighborhood gentrification or decline using fixed-boundary data on rents, incomes, and residential turnover",
        notYet: "Reads rising median tract income as automatic improvement for original residents without checking turnover or cost-burden data.",
        partly: "Notes rising rents and cost burdens accurately, needing guidance to explain how household turnover shifts aggregate tract medians.",
        yes: "Integrates rent growth, income composition, cost burden, and in/out-migration records inside a fixed boundary to explain who stays and who is displaced.",
      },
    },
  },

  "aivo.geography.11.assess-resource-geopolitics": {
    materials: "transboundary watershed elevation profiles, maritime chokepoint route maps, and bilateral treaty briefs",
    stimulus:
      "Transboundary Resource Brief — Blue Nile Hydropolitics (Ethiopia, Sudan, and Egypt)\n• Physical Geography: Originating in the Ethiopian Highlands, the Blue Nile supplies ~85% of the Nile's peak summer flood volume. Upstream Ethiopia constructed the Grand Ethiopian Renaissance Dam (GERD: ~74 billion m³ reservoir capacity; ~5,150 MW planned hydropower) to expand electricity access.\n• Downstream Dependence: Arid Egypt relies on the Nile for over 90% of its renewable freshwater, storing multi-year reserves behind the Aswan High Dam to irrigate farmland and supply >100 million people. Midstream Sudan balances potential flood control and cheaper power against dam-operation coordination and reduced floodplain silt.\n• Strategic Asymmetry: Upstream geography grants physical control over reservoir filling rates and drought-year discharges; downstream states hold diplomatic, trade, and regional-financing leverage but face acute water vulnerability without binding operational data-sharing protocols.",
    teach:
      "Control over a critical transboundary resource—whether river headwaters, oil pipelines, or mineral corridors—shapes foreign policy by creating asymmetric geographic leverage. In the Blue Nile Basin, elevation and hydrology hand upstream Ethiopia physical control over the timing of reservoir filling and drought-year water releases at the Grand Ethiopian Renaissance Dam, directly affecting downstream Egypt, which depends on the river for over 90% of its renewable freshwater. Midstream Sudan faces a mixed strategic calculus, weighing steadier seasonal flows and hydropower imports against operational safety and agricultural silt loss. Because physical control rarely belongs equally to all parties, resource disputes turn on how states combine geographical position with diplomatic, financial, and legal tools to negotiate predictable rules.",
    guided: {
      prompt: "Based on the Blue Nile brief, what specific geographic advantage gives Ethiopia strategic leverage over downstream Egypt during drought negotiations?",
      choices: [
        "Highland headwaters supplying ~85% of peak Nile flow allow upstream control of reservoir releases",
        "Direct Red Sea port sovereignty lets Ethiopia block Egyptian grain shipments passing through Suez",
        "Deep underground fossil aquifers allow Ethiopia to pump desalinated freshwater directly to Cairo",
      ],
      correct: 0,
      hint: "Focus on where the river's water originates physically and what infrastructure sits in the highlands.",
    },
    practice: {
      prompt: "Why do Sudan's negotiating priorities in the Blue Nile basin differ from Egypt's strictly defensive water-volume posture?",
      choices: [
        "Sudan depends entirely on Red Sea desalination plants and draws zero Nile water for irrigated farming",
        "Midstream geography balances flood moderation and power imports against dam-safety coordination",
        "Sudan controls highland tributaries upstream of Lake Tana and therefore sets the dam filling schedule",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each geographic position in the Blue Nile resource system to the strategic leverage or constraint it creates.",
      pairs: [
        ["Upstream highland headwaters with large dam storage", "Physical control over flow timing and filling pace"],
        ["Downstream arid delta reliant on >90% Nile water", "High drought vulnerability driving diplomatic urgency"],
        ["Midstream floodplain between two major reservoirs", "Dual stake in flood moderation and data coordination"],
        ["Binding real-time hydrologic data-sharing protocol", "Institutional tool reducing drought-year uncertainty"],
      ],
    },
    check: {
      prompt: "A commentator claims that Egypt holds zero leverage in Nile talks because it sits downstream at the end of the river. What geographic-political factor complicates that claim?",
      choices: [
        "Downstream delta states can physically reverse river flow using coastal tidal pumping stations in winter",
        "International water treaties automatically transfer ownership of highland dams to downstream countries",
        "Downstream states still wield diplomatic coalitions, international-lending sway, and regional trade ties",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing resource geopolitics, draw a simple directional flow arrow—upstream to downstream for rivers, or extraction site → transit state → consumer market for oil and gas. Label three things at each node: (1) Physical control (who can turn the valve, fill the dam, or close a strait?), (2) Dependence ratio (how much of the partner's water, power, or revenue relies on this single route?), and (3) Substitution options (can the buyer switch to LNG ships, aquifers, or alternate corridors?). Whenever dependence is high and substitutes are scarce, geographic location becomes potent political leverage.",
    transfer: {
      setting: "energy transit corridor briefing",
      prompt: "Country A exports 70% of its natural gas overland through a single pipeline crossing Country B to reach coastal buyers in Country C. Country B earns 18% of its national budget from transit fees and buys half its winter heating gas from the same pipe. How does this geography shape leverage during a pricing dispute?",
      choices: [
        "Mutual vulnerability: Country B can disrupt flow, yet shutting the line cuts its own fees and winter heat",
        "Country A holds sole leverage because overland pipelines cannot be shut down at mid-route valve stations",
        "Country C controls Country A's inland gas fields directly simply by owning coastal regasification ports",
      ],
      correct: 0,
    },
    show: {
      prompt: "Two neighboring states share a coastal maritime chokepoint through which 28% of global liquefied natural gas passes, while an inland supplier relies on that strait for 80% of its export revenue. Which geopolitical assessment best captures how this geography alters diplomatic options?",
      choices: [
        "Maritime chokepoints eliminate energy leverage because LNG tankers divert overland at negligible added cost",
        "Strait control offers high disruption leverage, yet closure hurts the exporter's revenue and draws global pushback",
        "Chokepoint geography influences only naval warship patrols while leaving global energy contracts unaffected",
      ],
      correct: 1,
      rubric: {
        what: "assessing how physical control of transboundary resources or corridors shapes asymmetric leverage and diplomatic options",
        notYet: "Describes a resource dispute solely in terms of political rivalry without linking options to physical location, flow direction, or dependence.",
        partly: "Identifies one party's physical control over a resource, needing a prompt to weigh mutual dependencies, midstream roles, or diplomatic counter-leverage.",
        yes: "Explains asymmetric leverage using spatial flow direction, resource-dependence metrics, substitution limits, and countervailing diplomatic or economic stakes.",
      },
    },
  },

  "aivo.geography.11.audit-sustainability-claims": {
    materials: "sustainability index weighting formulas, municipal consumption-emissions accounts, and waste-export manifests",
    stimulus:
      "Sustainability Index Audit — 'GreenMetro 2025' Ranking\n• Published Formula: Score = 0.50(Local Grid Renewables) + 0.30(Bike-Lane km per 100k) + 0.20(Municipal Curbside Recycling Rate), each sub-score 0–100.\n• City Alpha: Grid = 90, Bike Lanes = 80, Recycling = 70 → Composite = 45 + 24 + 14 = 83.0 (#1 Rank).\n• City Beta: Grid = 68, Bike Lanes = 70, Recycling = 85 → Composite = 34 + 21 + 17 = 72.0 (#6 Rank).\n• Uncounted Scope-3 & Ecological Footprint Audit: City Alpha imports 84% of its food and consumer goods by long-haul air/truck freight (consumption footprint = 15.6 t CO₂e/person/yr) and ships 60% of collected curbside plastic to overseas landfills. City Beta sources regional agriculture locally, repairs municipal bus fleets, and holds consumption emissions to 7.4 t CO₂e/person/yr.",
    teach:
      "Every sustainability index is a set of value choices encoded as math: what indicators get included, how heavily each is weighted, and where spatial boundaries stop. In the GreenMetro 2025 ranking, City Alpha earns an 83.0 composite score—beating City Beta's 72.0—because half the weight rewards local electricity-grid renewables (where Alpha scores 90). Yet auditing what the formula leaves out flips the environmental story: GreenMetro counts only territorial metrics inside city borders and curbside collection rates, ignoring Scope-3 embodied emissions from Alpha's imported goods (15.6 t CO₂e per person, more than double Beta's 7.4 t) and overlooking that 60% of Alpha's 'recycled' plastic ends up in foreign landfills. Auditing a green claim always means checking both the weighted formula and the exported costs hidden outside the boundary.",
    guided: {
      prompt: "Looking at the GreenMetro 2025 audit, which boundary omission most strongly challenges City Alpha's #1 sustainability ranking?",
      choices: [
        "The weighted formula assigns only 20% weight to municipal curbside recycling rather than 30% or 40%",
        "City Beta maintains a ten-point lower bike-lane score per 100,000 residents compared with City Alpha",
        "The index omits Scope-3 imported emissions (15.6 t CO₂e/person) and overseas plastic landfilling",
      ],
      correct: 2,
      hint: "Look at the Uncounted Audit section to find real environmental harms that occur outside City Alpha's borders.",
    },
    practice: {
      prompt: "In the GreenMetro 2025 formula, why does a 22-point lead in Local Grid Renewables give City Alpha an 11-point overall advantage over City Beta even though City Beta leads in recycling?",
      choices: [
        "Grid renewables carry 50% weight (+11.0 pts to Alpha), whereas recycling carries only 20% weight",
        "Bike-lane kilometers receive an exponential bonus multiplier whenever grid renewables pass 80%",
        "Curbside recycling points are subtracted from composite scores whenever plastic is processed locally",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each indicator from the GreenMetro 2025 dossier by whether the published index counts it or omits it.",
      pairs: [
        ["Percentage of municipal electricity generated from wind and solar", "Counted in GreenMetro score"],
        ["Embodied carbon in air-freighted food and consumer electronics", "Omitted externalized cost"],
        ["Share of collected curbside plastics later dumped overseas", "Omitted externalized cost"],
        ["Kilometers of protected bicycle lanes per 100,000 residents", "Counted in GreenMetro score"],
      ],
    },
    check: {
      prompt: "Suppose GreenMetro adds a fourth indicator (Consumption Emissions per Capita) weighted at 40% while scaling existing weights down proportionally. How would that change the comparison between Alpha and Beta?",
      choices: [
        "City Alpha's lead would widen further because its local renewable grid offsets imported freight carbon",
        "City Beta's score would gain sharply relative to Alpha because Beta emits less than half the CO₂e per person",
        "Both cities' scores would remain identical because consumption emissions correlate perfectly with bike-lane length",
      ],
      correct: 1,
    },
    reteach:
      "Audit any green score or eco-label with three sharp questions: (1) Weight check—which single sub-score dominates the final number? (2) Measurement check—does the indicator measure real outcomes (plastic actually remade into products) or mere inputs (bins placed at the curb)? (3) Boundary check—did the city or company genuinely cut impact, or did it export pollution, carbon, and waste beyond its border? If a 'sustainable' rating collapses once exported impacts are added back in, the score is rewarding narrow accounting rather than ecological stewardship.",
    transfer: {
      setting: "corporate data-center audit",
      prompt: "A tech company advertises its desert data center as '100% Carbon-Neutral' by purchasing unbundled wind-energy certificates from another state, while its cooling towers evaporate 4.2 million liters of municipal groundwater daily inside an overdrafted basin. What is the sharpest critique of this sustainability claim?",
      choices: [
        "Data centers cannot legally purchase wind-energy certificates across regional electricity-grid boundaries",
        "Evaporative water cooling generates more greenhouse gases directly than coal-fired backup turbines",
        "The single-metric carbon label omits severe local aquifer depletion and relies on off-site paper offsets",
      ],
      correct: 2,
    },
    show: {
      prompt: "A national forestry dashboard awards 'Net Forest Gain' status after logging 40,000 hectares of biodiverse old-growth temperate rainforest and planting 45,000 hectares of single-species commercial eucalyptus rows. Which audit finding exposes the flaw in the metric?",
      choices: [
        "Counting bare canopy area equates monoculture timber rows with biodiverse old-growth carbon stores",
        "Planting 45,000 hectares of commercial eucalyptus fails mathematically to replace 40,000 logged hectares",
        "National forestry dashboards should score only urban street-tree shade rather than rural watersheds",
      ],
      correct: 0,
      rubric: {
        what: "auditing sustainability scores and claims by checking indicator weights, proxy validity, and omitted externalized costs",
        notYet: "Repeats a published green score or eco-claim without examining what its formula measures or leaves out.",
        partly: "Spots one omitted environmental impact in the scenario, needing guidance to tie it back to index weights or boundary choices.",
        yes: "Deconstructs how indicator selection, weighting, and spatial boundaries shape a sustainability rating and demonstrates how omitted costs alter the verdict.",
      },
    },
  },

  "aivo.geography.11.critique-published-forecast": {
    materials: "retrospective census population forecasts, utility water-demand logs, and scenario fan charts",
    stimulus:
      "Retrospective Forecast Audit — Sunbelt County 2010–2025 Municipal Water & Population Plan\n• 2010 Published Projection for 2025: Forecasted population = 620,000 (extrapolated straight from the 2000–2008 housing boom at +3.2%/yr); assumed constant per-capita water use = 640 L/day → Projected 2025 demand = 396.8 million L/day.\n• Observed 2025 Census & Utility Records: Actual population = 530,000 (growth slowed after post-2008 lending shifts and rising home prices); actual per-capita water use = 440 L/day (following turf-removal rebates and low-flow fixtures) → Actual 2025 demand = 233.2 million L/day.\n• Forecast Error: Overpredicted demand by +163.6 million L/day (+70.2% above actual), leaving ratepayers financing an oversized $190 million treatment plant running at 59% capacity.",
    teach:
      "Published geographic forecasts—whether for population, water demand, or sea-level rise—are only as reliable as their underlying assumptions. Evaluating a forecast starts with hindcasting: comparing an earlier edition's prediction against what actually happened in the same place. Sunbelt County's 2010 plan overestimated 2025 water demand by 163.6 million L/day (+70.2%) because two hidden assumptions compounded each other: planners extrapolated a short 2000–2008 housing boom linearly (+3.2%/yr) and froze per-capita consumption at 640 L/day, ignoring housing-market cycles and conservation rebates that cut usage to 440 L/day. Spotting fixed-rate extrapolation and missing uncertainty bands helps citizens judge whether a forecast warrants multi-million-dollar capital spending.",
    guided: {
      prompt: "In the Sunbelt County audit, why did the 2010 water forecast miss actual 2025 demand by +70.2%?",
      choices: [
        "County water meters stopped recording residential lawn and park irrigation between 2018 and 2025",
        "Planners extrapolated a brief housing boom linearly and froze per-capita use despite conservation",
        "Severe regional floods forced half of Sunbelt County's residents to leave the basin before 2020",
      ],
      correct: 1,
      hint: "Compare both assumptions written into the 2010 forecast (population growth rate and daily liters per person) against what actually occurred.",
    },
    practice: {
      prompt: "What real-world consequence followed Sunbelt County's failure to publish low-, medium-, and high-demand scenario bands in 2010?",
      choices: [
        "Municipal water pipes ran dry every summer because treatment plants lacked surge capacity",
        "State census auditors revoked the county's legal authority to issue residential building permits",
        "Ratepayers funded an oversized $190 million treatment plant now operating at only 59% capacity",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each element of the Sunbelt County forecast critique to the diagnostic concept it illustrates.",
      pairs: [
        ["Extending 2000–2008 boom growth unchanged to 2025", "Short-window linear extrapolation"],
        ["Holding daily usage constant at 640 L/person", "Ignoring behavioral and policy elasticity"],
        ["Testing the 2010 projection against 2025 meter logs", "Retrospective accuracy check (hindcast)"],
        ["Publishing a single line with no high/low range", "Omitted uncertainty bounds"],
      ],
    },
    check: {
      prompt: "A county spokesperson says the 2010 model was 'only off by 17% on population, so the forecast was mostly right.' Why does that miss the bigger forecasting lesson?",
      choices: [
        "Multiplying overestimated population by overestimated per-capita use compounded error to +70.2%",
        "A 17% census population overestimate automatically violates federal limits on municipal bond rates",
        "Population projections stop influencing water-treatment demand once household meters turn digital",
      ],
      correct: 0,
    },
    reteach:
      "Treat every published forecast like an 'if–then' equation rather than a crystal ball. Pull the curtain back with three checks: (1) Baseline window—did the modeler project forward from an unusually hot boom or unusual weather decade? (2) Frozen variables—which factors (prices, conservation codes, birth rates, ice-sheet physics) did the author assume would never change? (3) Track record—how far off was the same agency's forecast 10 years ago, and did its errors consistently lean too high or too low? Good forecasts declare their assumptions and present a range of plausible futures.",
    transfer: {
      setting: "coastal sea-level review",
      prompt: "A 2005 port-authority sea-level forecast projected 12 nuisance-flood days per year by 2024 using thermal ocean expansion alone, explicitly excluding rapid polar ice-sheet melt. Tide gauges recorded 29 nuisance-flood days in 2024. What does this retrospective check reveal about the 2005 model?",
      choices: [
        "Harbor tide gauges miscount nuisance-flood days whenever shipping channels are dredged deeper",
        "Omitting accelerating polar ice-sheet melt systematically biased the 2005 projection downward",
        "Ocean thermal expansion reversed after 2010 and unexpectedly cooled coastal harbor waters",
      ],
      correct: 1,
    },
    show: {
      prompt: "A regional transit agency published a 2019 rail-ridership forecast predicting +4.5% annual commuter growth through 2030 based solely on 2014–2019 downtown office hiring, with no remote-work or fare-sensitivity scenarios. By 2025, actual ridership stands 28% below the curve. Which critique best diagnoses the forecast?",
      choices: [
        "Commuter rail agencies cannot project passenger ridership reliably beyond one fiscal year under any model",
        "Planners relied on regional employment census records rather than interviewing commuters on rail platforms",
        "Extrapolating a five-year hiring boom without remote-work scenarios left the forecast fragile to shifts",
      ],
      correct: 2,
      rubric: {
        what: "critiquing published geographic forecasts by auditing underlying assumptions, compounding errors, and retrospective accuracy",
        notYet: "Judges a forecast simply as 'good' or 'bad' without identifying specific assumptions or comparing predictions to observed records.",
        partly: "Calculates the gap between forecasted and observed figures accurately, needing support to pinpoint which model assumptions produced the bias.",
        yes: "Traces forecast error back to explicit structural assumptions (extrapolation windows, frozen elasticities, omitted drivers) and recommends scenario-based testing.",
      },
    },
  },

  "aivo.geography.11.debate-region-definition": {
    materials: "watershed ridgeline layers, commuter-flow OD matrices, and regional governance proposal briefs",
    stimulus:
      "Regional Boundary Hearing — Defining the 'Cascadia Transit & Watershed District'\n• Proposal A (Hydrologic Watershed Line): Follows mountain ridgelines enclosing the full river basin. Captures 100% of upstream timber runoff and downstream floodplains, but cuts two dense commuter suburbs in half across county lines.\n• Proposal B (Functional Commutershed Line): Includes every municipality where ≥25% of workers commute into the metro core. Aligns 91% of transit riders and sales-tax revenue, but leaves 42% of upstream headwaters outside district jurisdiction.\n• Proposal C (Vernacular Cultural Region): Follows residents' survey maps of shared 'Cascadia identity.' Generates strong public recognition, yet edges fade gradually across state lines with no clear statutory tax boundary.",
    teach:
      "Regional boundaries are analytical and political tools—not fixed lines stamped onto Earth's surface—so geographers debate them by matching boundary criteria to a specific governance purpose. In the Cascadia hearing, Proposal A's formal physical watershed boundary captures 100% of flood and runoff dynamics from headwaters to estuary, making it decisive for stormwater management while fragmenting suburban transit routes. Proposal B's functional commutershed aligns 91% of daily labor flows and tax revenues for rail planning, yet leaves 42% of upstream watershed lands unregulated. Defending a regional boundary in debate means anchoring your line to the primary problem to be solved while proactively addressing the spatial trade-off your opponent's map exposes.",
    guided: {
      prompt: "If the new agency's primary statutory mandate is preventing downstream river flooding and protecting drinking-water quality, which boundary proposal has the strongest mapped justification?",
      choices: [
        "Proposal A (hydrologic watershed), because it encloses 100% of upstream runoff sources and downstream floodplains",
        "Proposal B (functional commutershed), because it aligns 91% of daily metro transit riders and retail tax receipts",
        "Proposal C (vernacular identity region), because survey respondents express strong civic pride in the regional name",
      ],
      correct: 0,
      hint: "Match the agency's core mission (flood and water-quality control) to the boundary that actually contains the physical water flows.",
    },
    practice: {
      prompt: "During debate, a speaker advocating Proposal B (commutershed) faces the objection that 42% of headwater runoff lies outside the line. What is the most constructive geographic rebuttal?",
      choices: [
        "Argue that mountain headwater runoff rarely reaches downstream floodplains once storm drains are paved",
        "Concede the upstream gap and propose an inter-district water compact while keeping transit taxes aligned",
        "Replace Proposal B's 25% commuter cutoff with open-ended cultural surveys so tax edges stay flexible",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each boundary proposal from the Cascadia hearing to the type of geographic region it represents and its primary trade-off.",
      pairs: [
        ["Mountain ridgeline enclosing full river drainage", "Physical formal region; splits commuter suburbs"],
        ["Municipalities with ≥25% metro core commuters", "Functional region; omits 42% of headwaters"],
        ["Surveyed public sense of shared regional identity", "Vernacular region; lacks crisp taxing borders"],
        ["Nested water compact plus transit commutershed", "Multi-scalar compromise matching distinct flows"],
      ],
    },
    check: {
      prompt: "Why do geographers reject the claim that Proposal C (the vernacular region) is 'useless,' even though it is poorly suited as a legal tax district?",
      choices: [
        "Vernacular boundaries follow exact latitude and longitude grids that municipal courts enforce automatically",
        "Vernacular identity surveys consistently match hydrologic watershed ridgelines within a 500-meter margin",
        "Vernacular maps still show shared civic identity and trust that aid public outreach and stewardship",
      ],
      correct: 2,
    },
    reteach:
      "Every regional boundary debate hinges on one rule: Purpose drives perimeter. Before choosing a line, ask what spatial process you are managing—water moving downhill (formal watershed), commuters moving to jobs (functional nodal region), or shared language and heritage (vernacular region). No single line captures every human and physical flow cleanly. A winning debate argument cites mapped coverage numbers for its chosen line, concedes the specific edge spillover it creates, and proposes a coordination rule across that border.",
    transfer: {
      setting: "coastal hurricane evacuation board",
      prompt: "A coastal state is drawing Regional Hurricane Evacuation Zones. One committee favors county lines for sheriff coordination; another favors highway-network sheds linking barrier-island bridges to inland interstate corridors. Which argument best defends the highway-shed boundary?",
      choices: [
        "Evacuation jams follow roads across county lines, so highway sheds align contraflow and shelter plans",
        "Highway-shed zones physically block ocean storm surge on barrier islands without inland rescue hubs",
        "County jurisdictional borders are omitted from official state GIS road layers used during emergencies",
      ],
      correct: 0,
    },
    show: {
      prompt: "Three cities inside a mountain-ringed valley debate whether an Air-Quality Management District should follow existing city limits or the full atmospheric inversion basin (which includes two rural freight townships). Which debate statement uses mapped evidence most effectively?",
      choices: [
        "Keep boundaries strictly at municipal borders because rural freight exhaust stays inside township lines",
        "Adopt the inversion-basin line since trapped air ignores borders, pairing rural townships with fleet grants",
        "Draw the air-quality district around local sports-team fandom so residents feel deeper regional pride",
      ],
      correct: 1,
      rubric: {
        what: "defending a regional boundary choice using mapped evidence and responding directly to spatial counterevidence",
        notYet: "Asserts a preferred boundary without linking it to the agency's purpose or addressing what lies inside versus outside the line.",
        partly: "Matches a boundary type to the stated goal using map data, needing prompting to address the competing boundary's strongest objection.",
        yes: "Justifies a purpose-matched regional boundary with mapped evidence, concedes its edge spillover, and offers a reasoned counter-response to alternative lines.",
      },
    },
  },

  "aivo.geography.11.design-geographic-inquiry": {
    materials: "research-design matrices, stratified spatial sampling grids, and thermal/ACS metadata sheets",
    stimulus:
      "Geographic Inquiry Design Brief — Afternoon Heat Exposure at Desert Metro Bus Stops\n• Driving Spatial Question: Do bus stops in lower-income census tracts experience hotter afternoon surface temperatures and less shade canopy than stops in higher-income tracts?\n• Candidate Plan 1 (Stratified Spatial Sampling + GIS Overlay): Select 60 bus stops stratified evenly across 4 household-income quartiles (15/quartile); log calibrated IR surface temperature and shade percentage between 14:00 and 16:00 on clear days; join field readings with 30 m Landsat 9 land-surface temperature and ACS tract income, controlling for impervious-pavement share and elevation.\n• Candidate Plan 2 (Convenience Poll): Interview 20 riders at one downtown central hub at noon about whether the bench feels hot.\n• Candidate Plan 3 (Single-Station Average): Compare one airport weather station's annual mean temperature against citywide median income.",
    teach:
      "Designing a credible geographic inquiry means tightly aligning three pillars: a testable spatial question, an unbiased data-collection plan matched to the right spatial scale, and an analysis method that controls for confounding factors. To test whether lower-income bus stops face worse afternoon heat, Candidate Plan 1 succeeds because stratified sampling ensures equal representation across all four income quartiles (15 stops each), standardized 14:00–16:00 measurements remove time-of-day noise, and overlaying field readings with 30 m satellite thermal bands and pavement data links socioeconomic pattern to physical mechanism. By contrast, Plan 2 samples only one downtown location (no spatial contrast) and Plan 3 collapses neighborhood variation into a single airport reading (scale mismatch).",
    guided: {
      prompt: "Why does Candidate Plan 1's stratified sample of 60 bus stops across four income quartiles outperform Plan 2's 20 interviews at one downtown hub?",
      choices: [
        "Downtown afternoon bus riders experience lower heat stress than night-shift commuters in outer tracts",
        "Handheld infrared thermometers lose thermal calibration inside busy central business transit corridors",
        "Stratified sampling gathers comparable readings across all income tiers rather than one lone hub",
      ],
      correct: 2,
      hint: "Think about what your research question asks you to compare—can one downtown hub show differences across income tracts?",
    },
    practice: {
      prompt: "In Candidate Plan 1, why do investigators measure shade and temperature within a fixed 14:00–16:00 clear-sky window and include impervious-pavement share in the analysis?",
      choices: [
        "Fixed weather/time removes sun-angle noise, while pavement data tests the physical heat driver",
        "Landsat 9 thermal sensors only capture bus shelters when afternoon road traffic exceeds 1,000 cars",
        "Census ACS household income brackets fluctuate between morning rush hour and late-afternoon runs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each design element from the Desert Metro heat inquiry to the methodological function it serves.",
      pairs: [
        ["15 stops selected per tract income quartile", "Ensures balanced comparison across income groups"],
        ["Logging readings strictly 14:00–16:00 on clear days", "Controls time-of-day and cloud confounding"],
        ["Joining stops to 30 m thermal bands and ACS income", "Links physical microclimate to neighborhood demographics"],
        ["Using one airport station for citywide temperature", "Scale mismatch masking local heat islands"],
      ],
    },
    check: {
      prompt: "A team member proposes replacing Plan 1's 30 m thermal overlay with a 10 km regional weather grid to simplify GIS processing. How would that choice undermine the inquiry?",
      choices: [
        "A 10 km weather grid omits census income codes because meteorology agencies block demographic joins",
        "A 10 km cell blends rich and poor tracts together, erasing block-level heat gaps around bus stops",
        "A 10 km regional grid logs temperatures in Celsius instead of Fahrenheit, breaking correlation tests",
      ],
      correct: 1,
    },
    reteach:
      "Build every geographic inquiry with the Q–S–A checklist: Question, Scale/Sample, and Analysis. First, check that your Question names both a spatial pattern ('where') and a relationship ('compared with what'). Second, check Scale and Sample: does your data resolution match the real-world phenomenon (meters for bus-stop shade, tracts for income, basins for watersheds), and does your sampling cover the full range you want to compare? Third, verify Analysis: pick a spatial test (overlay, network travel time, quartile comparison, or regression) and name at least one confounding variable you will hold steady or control.",
    transfer: {
      setting: "urban food-access study",
      prompt: "Students design an inquiry asking whether car-free households in North Ward have worse access to fresh produce than South Ward. Which data and analysis plan best fits that question?",
      choices: [
        "Tally total grocery stores per square kilometer across the entire county without mapping ward borders",
        "Draw straight-line 1 km buffers around supermarkets while ignoring rivers, highways, and bus schedules",
        "Measure walk-and-bus network times from homes to full-service grocers and compare car-free wards",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student team investigates whether highway sound walls lower fine-particulate air pollution at adjacent elementary schools. Which inquiry design shows the strongest alignment of question, sampling, and analysis?",
      choices: [
        "Pair upwind/downwind PM2.5 sensors at walled and unwalled schools over 14 days with wind and traffic data",
        "Interview principals at five highway-adjacent schools on whether classrooms feel quieter behind new walls",
        "Compare one regional EPA air monitor 12 km upwind before and after repaving two nearby interstate lanes",
      ],
      correct: 0,
      rubric: {
        what: "designing a coherent geographic inquiry with aligned spatial question, appropriately scaled sampling plan, and justified analysis method",
        notYet: "Proposes a vague topic or convenience data source whose spatial scale cannot test the stated geographic question.",
        partly: "Formulates a clear spatial question and relevant dataset, needing support to justify sampling controls or appropriate spatial analysis.",
        yes: "Constructs an inquiry with matched spatial scale, unbiased stratified or paired sampling, explicit control of confounders, and a well-justified analysis method.",
      },
    },
  },

  "aivo.geography.11.diagram-regional-linkages": {
    materials: "interregional freight flow tables, broadband trunk maps, and hub-and-spoke network diagrams",
    stimulus:
      "Regional Flow Matrix — Great Lakes Multimodal Corridor (Annualized 2024 Records)\n• Corridor 1 (Chicago ↔ Detroit): 42,000 freight railcars/yr; 18 daily intercity passenger departures; 3 redundant fiber-optic trunk lines (99.9% high-speed broadband).\n• Corridor 2 (Detroit ↔ Cleveland): 31,000 freight railcars/yr; 12 daily passenger links; 2 redundant fiber-optic trunks (97% broadband).\n• Corridor 3 (Northern Tier / Upper Peninsula ↔ Chicago & Detroit): 4,200 seasonal freight trucks/yr (zero direct freight-rail interchange); 1 daily intercity bus (10-hour trip); single fiber-optic spur (61% broadband coverage) crossing one suspension bridge subject to winter wind closures.",
    teach:
      "Regions function as living networks knit together by flows of physical goods, moving people, and digital information—not just shaded shapes on a map. Diagramming these linkages with proportional line widths reveals both core spines and fragile bottlenecks. In the Great Lakes matrix, Chicago–Detroit and Detroit–Cleveland operate as thick, multi-redundant corridors carrying tens of thousands of railcars, frequent passenger transit, and dual or triple fiber trunks. By contrast, the Northern Tier shows thin, single-point dependence: zero direct freight rail, one 10-hour daily bus, 61% broadband, and a single bridge-and-fiber choke point vulnerable to winter shutdowns. Identifying where ties are thinnest guides targeted infrastructure resilience investments.",
    guided: {
      prompt: "Using the Great Lakes flow matrix, what makes the Northern Tier corridor the weakest structural link in the regional network?",
      choices: [
        "Northern Tier county roads ban commercial freight trucks throughout the busy summer harvest season",
        "It combines thin freight, one daily bus, 61% broadband, and single-bridge/single-fiber exposure",
        "Detroit and Cleveland agencies decline to share regional winter weather forecasts across state lines",
      ],
      correct: 1,
      hint: "Compare all three flow types—goods, people, and digital media—plus route redundancy across Corridors 1, 2, and 3.",
    },
    practice: {
      prompt: "Why does a regional geographer map goods, people, and media/data flows together instead of diagramming freight railcars alone?",
      choices: [
        "Freight railcar counts are always identical to daily passenger bus departures across every corridor",
        "Fiber-optic broadband cables can only be laid along active interstate passenger rail embankments",
        "A place can have seasonal resource exports yet remain isolated in passenger access or digital connectivity",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each corridor feature from the Great Lakes flow matrix to its network-structure role.",
      pairs: [
        ["Chicago ↔ Detroit: 42k railcars, 18 transit links, 3 fiber trunks", "High-capacity redundant core spine"],
        ["Single bridge + lone fiber spur serving Northern Tier", "Single-point structural bottleneck"],
        ["61% broadband availability across rural northern counties", "Thin digital/media linkage"],
        ["Adding a second cross-lake fiber cable and rail siding", "Targeted redundancy upgrade"],
      ],
    },
    check: {
      prompt: "If a severe ice storm shuts down the single suspension bridge and cuts the lone fiber spur into the Northern Tier for 48 hours, which regional impact follows directly from the flow diagram?",
      choices: [
        "Simultaneous outage of truck freight, passenger transit, and regional digital communications",
        "Full shutdown of Chicago–Detroit rail freight because Corridor 1 detours through the northern peninsula",
        "Minimal local disruption because Northern Tier towns switch onto redundant underground rail tunnels",
      ],
      correct: 0,
    },
    reteach:
      "Draw a region as nodes (cities and towns) connected by three colored lines: brown for goods, blue for people, and purple for media/data. Make each line's thickness match its volume, and mark single-path chokepoints with a red triangle. Thick triple-colored corridors with backup routes form the region's integrated core; thin single-colored spokes with no alternate route mark the weak links. A strong geographic diagram shows not only who is connected, but what breaks first if one link fails.",
    transfer: {
      setting: "East African trade-corridor map",
      prompt: "Along the Mombasa–Nairobi–Kampala corridor, a standard-gauge railway, paved highway, and dual submarine-linked fiber cables carry high cargo and data volumes between major hubs, while surrounding highland coffee districts rely on a single unpaved feeder road that washes out during rainy seasons and intermittent 3G cell towers. Where is the regional linkage weakest?",
      choices: [
        "Along the paved standard-gauge rail and highway spine linking Mombasa to Nairobi's container depot",
        "Along washed-out unpaved feeder roads and sparse 3G links connecting rural coffee farms to the spine",
        "Across dual submarine fiber-optic cables connecting Mombasa's port to Indian Ocean digital hubs",
      ],
      correct: 1,
    },
    show: {
      prompt: "An island archipelago's flow diagram shows the capital island receiving daily container ships, 14 inter-island flights, and two undersea fiber cables, whereas four outer atolls rely on one supply barge every 21 days, no airstrip, and weather-sensitive satellite links. Which policy diagnosis accurately reads this linkage diagram?",
      choices: [
        "Outer atolls stay well integrated economically because daily container ships reach the capital harbor",
        "Laying a third undersea cable solely to the capital island will resolve outer-atoll supply delays",
        "Sharp hub-and-spoke asymmetry leaves outer atolls exposed to 21-day barge delays and data outages",
      ],
      correct: 2,
      rubric: {
        what: "diagramming regional flows of goods, people, and information and pinpointing thin links or single-point bottlenecks",
        notYet: "Lists cities inside a region without distinguishing flow volumes, flow types, or where connectivity is weak.",
        partly: "Identifies one under-connected sub-region from a flow table, needing prompting to compare goods, passenger, and digital redundancy together.",
        yes: "Synthesizes freight, passenger, and media linkages to distinguish redundant core spines from peripheral weak links and single-point vulnerabilities.",
      },
    },
  },

  "aivo.geography.11.evaluate-climate-evidence": {
    materials: "paleoclimate proxy comparison charts, Antarctic ice-core gas profiles, and global station metadata",
    stimulus:
      "Climate Evidence Comparison Matrix — Three Lines of Evidence\n• Line 1 — Antarctic Dome C Ice Cores: Time span ~800,000 years; resolution ~100–500 years (decadal near top); preserves trapped ancient air bubbles (direct CO₂ and CH₄ concentrations) plus deuterium/oxygen-18 isotope proxies for polar temperature; requires ice-age gas-age offset calibration.\n• Line 2 — Bristlecone Pine Tree-Ring Chronologies (SW North America): Time span ~4,000–8,000 years; exact annual growing-season resolution; strong regional drought/temperature signal, yet geographically restricted to mid-latitude land and influenced by local soil moisture and CO₂ levels.\n• Line 3 — Global Surface, Ocean-Buoy, and Satellite Instrumental Network: Time span ~1880–present (satellites 1979–present); hourly-to-daily resolution across global grids; direct physical temperature measurements adjusted for station moves and urban-heat bias, too short alone to span glacial–interglacial cycles.",
    teach:
      "No single climate record answers every geographic question on its own—geographers rank evidence strength by matching each source's time span, temporal resolution, spatial coverage, and calibration assumptions to the specific question being asked. Instrumental weather stations and satellites provide the highest precision (daily, global direct measurements) for analyzing post-1880 warming, yet they cannot show how today's climate compares with past ice ages. Conversely, Antarctic ice cores span 800,000 years and directly trap ancient air bubbles of CO₂ and methane, but smooth over individual seasons and represent polar conditions. Tree rings bridge multi-century annual droughts regionally, yet cannot stand in for global ocean temperatures. Combining independent lines of evidence that cross-check one another produces far stronger conclusions than relying on any solitary archive.",
    guided: {
      prompt: "Which line of evidence from the matrix is strongest for testing whether today's atmospheric CO₂ concentration exceeds any peak during the last 500,000 years?",
      choices: [
        "Antarctic Dome C ice cores plus modern air monitors, since trapped gas bubbles span 800,000 years",
        "Southwestern bristlecone pine tree rings alone, since annual wood layers trap global CO₂ gas pockets",
        "Post-1979 satellite microwave radiometers alone, since satellites log hourly global atmospheric scans",
      ],
      correct: 0,
      hint: "Match the question's 500,000-year timeframe and atmospheric gas variable to the archive that actually spans that duration.",
    },
    practice: {
      prompt: "Why do climate geographers treat southwestern bristlecone pine rings as weaker evidence for global mean temperature than for regional multi-century droughts?",
      choices: [
        "Mountain tree rings cannot be dated to exact calendar years without deep-ocean sediment layers",
        "Ring widths reflect local land moisture and warmth, rather than global ocean-air temperatures",
        "Bristlecone pine trunks cease growing annual rings whenever summer heat increases by 0.5 °C",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each climate archive to the key limitation or calibration assumption geographers must account for.",
      pairs: [
        ["Antarctic ice-core isotope and gas layers", "Century-scale smoothing and gas-age offset"],
        ["Mid-latitude mountain tree-ring chronologies", "Regional land bias and moisture confounding"],
        ["1880–present surface weather-station records", "Station relocations and urban-heat homogenization"],
        ["1979–present polar-orbiting satellite grids", "Short 45-year span missing multi-century cycles"],
      ],
    },
    check: {
      prompt: "A skeptic argues that because ice cores use isotope ratios as proxies rather than thermometers, ice-core temperature curves are mere guesswork. Which evaluation best counters that critique?",
      choices: [
        "Isotope ratios measure solely volcanic ash fallout rather than snowfall temperature, missing climate trends",
        "Mercury thermometers were embedded in Antarctic glaciers 400,000 years ago to verify every annual core layer",
        "Isotope physics calibrates against modern snowfall and aligns with independent marine-sediment and borehole records",
      ],
      correct: 2,
    },
    reteach:
      "Rank climate records with the four-column S–R–C–A scorecard: Span (how far back?), Resolution (days, years, or centuries?), Coverage (one valley or the whole planet?), and Assumptions (direct gauge or calibrated proxy?). A daily airport thermometer beats an ice core for tracking last July's heat wave, while an 800,000-year ice core beats a thermometer for comparing modern CO₂ to past glacial cycles. Strongest climate science stacks multiple independent records whose strengths cover each other's blind spots.",
    transfer: {
      setting: "coastal paleoclimate seminar",
      prompt: "Geographers want to know whether North Atlantic ocean warming over the last 40 years is unusual compared with the entire past 5 million years. Which paired evidence ranking best addresses both parts of that question?",
      choices: [
        "Marine foraminifera sediment cores (multi-million-year span) paired with modern Argo buoys and satellites",
        "Twenty years of coastal harbor tide gauges paired with port-town newspaper weather diaries from 1910–1930",
        "Single-valley alpine bristlecone tree rings (3,000-year span) paired with five-year beach-sand grain logs",
      ],
      correct: 0,
    },
    show: {
      prompt: "A municipal resilience board wants to verify whether local severe-drought frequency during the 2000–2024 period broke the 1,000-year regional record for their river basin. Which evidence combination is ranked strongest for this exact question?",
      choices: [
        "Antarctic Dome C ice-core methane averages alone, since they cover 800,000 years of global atmospheric gas",
        "Basin tree-ring drought reconstructions (annual, >1,000 yrs) cross-checked against post-1895 streamgauges",
        "Global satellite ocean-surface temperature grids (1990–2024) alone, since they provide daily global pixels",
      ],
      correct: 1,
      rubric: {
        what: "evaluating and ranking lines of climate evidence by time span, temporal resolution, spatial coverage, and proxy assumptions",
        notYet: "Selects a climate archive by familiarity alone without checking whether its time span, resolution, or coverage fits the question.",
        partly: "Matches one source's time span to the question accurately, needing prompting to address resolution limits or cross-record corroboration.",
        yes: "Ranks competing climate archives accurately by span, resolution, spatial representativeness, and calibration assumptions, pairing complementary sources.",
      },
    },
  },

  "aivo.geography.11.evaluate-map-bias": {
    materials: "competing thematic choropleths, projection distortion overlays, and histogram class-break cards",
    stimulus:
      "Cartographic Audit — Three Published Maps of the Same 2024 Regional Dataset\n• Map A (Raw-Count Choropleth of County ER Visits): Shades Metro County (pop. 800,000; 24,000 visits → 30 per 1,000) dark crimson, and Rural Frontier County (pop. 20,000; 1,400 visits → 70 per 1,000) pale yellow.\n• Map B (Mercator Global Overlay of Polar Shipping Zones): Preserves true compass angles, yet stretches Greenland (~2.16 million km²) to appear nearly equal to Africa (~30.37 million km²), distorting high-latitude area roughly 14-fold.\n• Map C (Custom-Break Choropleth of Uninsured Rates): Sets class boundaries at 0–14.0%, 14.1–14.5%, 14.6–15.0%, and >15.0% so two adjacent counties at 14.0% and 15.1% appear in opposite extreme shades.",
    teach:
      "Every published map makes design choices—projection, data normalization, symbol scaling, and class breaks—that can either illuminate spatial reality or silently distort it. In Map A, shading polygons by raw emergency-room visit counts simply redraws a population map: Metro County looks far worse (24,000 visits) even though Rural Frontier County's per-capita rate is more than double (70 vs. 30 per 1,000). In Map B, using a conformal Mercator projection to display areal shipping zones wildly inflates polar land and sea areas relative to the tropics, where Africa is actually 14 times larger than Greenland. In Map C, cherry-picking razor-thin 0.5-point class intervals turns negligible statistical noise into dramatic visual contrast. Auditing map bias means pinpointing the exact cartographic choice and stating precisely what it overstates.",
    guided: {
      prompt: "Inspecting Map A in the cartographic audit, what impression does shading raw ER visit counts create, and what reality does it obscure?",
      choices: [
        "It exaggerates ER visits per square kilometer in small rural counties while hiding urban clinic waits",
        "It erases emergency counts in both counties because choropleths cannot shade integer visit totals",
        "It overstates Metro County's burden while hiding Frontier's higher rate (70 vs. 30 per 1,000)",
      ],
      correct: 2,
      hint: "Compare the raw visit counts (24,000 vs. 1,400) against the population-normalized rates (30 vs. 70 per 1,000).",
    },
    practice: {
      prompt: "Why does Map B's Mercator projection introduce serious bias when a report uses it to compare the total geographic area of Arctic versus equatorial ocean habitats?",
      choices: [
        "Mercator preserves bearings by progressively stretching area poleward, inflating high latitudes",
        "Mercator shrinks polar continents below true area so Europe and North America center near zero",
        "Mercator omits longitude meridians above 60° N so Arctic shipping distances cannot be calculated",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cartographic design flaw to the specific visual distortion it produces for map readers.",
      pairs: [
        ["Mapping raw totals on a polygon choropleth", "Conflates large population size with high local rate"],
        ["Using Mercator for global area comparisons", "Inflates polar area relative to equatorial continents"],
        ["Squeezing three color classes into 14.0%–15.1%", "Exaggerates trivial gaps into stark color contrast"],
        ["Switching to an equal-area projection with rates", "Restores honest area proportions and per-capita comparison"],
      ],
    },
    check: {
      prompt: "A newsroom wants to fix Map C so readers see the actual clustering of county uninsured rates (ranging smoothly from 5% to 24%) without artificial shock breaks. Which adjustment best removes the classing bias?",
      choices: [
        "Retain the tight 0.5% breaks around 14% while switching the sequential blue ramp to red-green hues",
        "Apply natural breaks (Jenks) or equal intervals across the full 5%–24% span with a legend histogram",
        "Delete all numeric class labels from the legend so map readers interpret shade intensity intuitively",
      ],
      correct: 1,
    },
    reteach:
      "Inspect any persuasive map with the P–N–S–C bias detector: Projection (is area stretched for an area claim?), Normalization (are totals divided by population or land area on a choropleth?), Symbols (does circle area—not radius—match the data?), and Classing (are legend breaks evenly spaced or natural clusters, or bunched tightly around one threshold to dramatize a tiny difference?). State both the cartographic trick and the exact group, region, or trend it exaggerates.",
    transfer: {
      setting: "energy export infographic review",
      prompt: "An industry magazine prints a proportional-circle map of national coal exports where circle radius doubles whenever export tonnage doubles (scaling radius linearly instead of area). What exact visual bias does this symbol choice create?",
      choices: [
        "Smaller coal exporters appear larger than top producers because linear radius scaling inverts widths",
        "All circles draw identically because linear radius scaling adjusts legend boxes rather than map icons",
        "Doubling export tonnage quadruples circle area, severely inflating top coal exporters' visual share",
      ],
      correct: 2,
    },
    show: {
      prompt: "A statewide drought-impact poster shades sparsely populated 12,000 km² ranch counties dark red for 'total crop insurance claims' and tiny dense vegetable-farming counties light beige, even though insured loss per hectare is triple in the smaller counties. Which critique identifies both the cartographic bias and its exact correction?",
      choices: [
        "Large polygons and raw totals inflate ranch counties; normalize per farmed hectare or use a cartogram",
        "Red choropleth palettes violate cartographic rules; switching to blue on raw totals fixes area stretch",
        "Small vegetable counties should be merged into huge ranch polygons so raw county claim counts equalize",
      ],
      correct: 0,
      rubric: {
        what: "evaluating published maps for projection, normalization, symbol, or classing bias and stating what each choice overstates",
        notYet: "Calls a map biased in general terms without naming the specific cartographic choice or explaining what it exaggerates.",
        partly: "Identifies one map flaw (such as raw counts or Mercator area stretch), needing a prompt to state the exact distortion and appropriate cartographic fix.",
        yes: "Diagnoses projection, normalization, symbol-scaling, or class-break bias accurately, states precisely what is overstated, and specifies a valid cartographic correction.",
      },
    },
  },

  "aivo.geography.11.evaluate-migration-policy": {
    materials: "regional visa outcome tables, rural retention charts, and policy-reform evaluation briefs",
    stimulus:
      "Migration Policy Evaluation — Regional Skilled-Healthcare Visa Program (2019–2024)\n• Stated Policy Goal: Reduce nursing vacancies across 18 rural shortage counties by offering 3-year employer-tied visas with a 6-month credential-licensing window.\n• Five-Year Flow & Outcome Record:\n  – Visas issued: 4,200 (target: 4,000 — admission volume met).\n  – Practicing as licensed RNs within 12 months: 41% (state-board transcript verification averaged 14 months, leaving 59% in lower-paid aide roles or exiting early).\n  – Rural county retention past Year 3: 28% (72% relocated to metro hospitals once employer tie expired, citing restricted spousal work permits and scarce rural childcare).",
    teach:
      "Evaluating a migration policy requires separating administrative output (how many permits were issued) from real-world spatial and human outcomes (whether the rule achieved its intended geographic impact without unintended bottlenecks). In the Regional Skilled-Healthcare Visa Program, officials hit their admission target (4,200 visas versus 4,000 planned), yet the program fell far short on its core goal: 59% of recruited nurses could not practice as licensed RNs within a year due to 14-month credential backlogs, and 72% left rural counties as soon as the 3-year employer tie ended. Using outcome data to argue for a targeted adjustment—such as pre-arrival credential recognition and rural spousal work authorization—addresses the proven bottlenecks rather than merely expanding raw visa quotas.",
    guided: {
      prompt: "According to the 2019–2024 outcome table, why did meeting the 4,000-visa target fail to resolve rural nursing shortages sustainably?",
      choices: [
        "Too few international nurses applied for the program after 2021 due to metro hospital wage freezes",
        "14-month licensing delays blocked 59% from RN practice, and 72% left rural counties after Year 3",
        "Rural counties closed all 18 public clinics before the first cohort of visa holders arrived",
      ],
      correct: 1,
      hint: "Compare the number of visas issued against the two downstream outcome rates: licensing within 12 months and retention past Year 3.",
    },
    practice: {
      prompt: "Based strictly on the recorded bottlenecks, which single policy adjustment is best justified to raise long-term rural nurse retention?",
      choices: [
        "Double the annual visa cap to 8,400 while leaving the 6-month license limit and spousal ban unchanged",
        "Require international nurses to repay clinic stipends whenever state licensing exceeds six months",
        "Add pre-arrival credential verification and spousal work permits for families in shortage counties",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each finding from the healthcare visa evaluation into the policy-assessment dimension it represents.",
      pairs: [
        ["4,200 visas issued against a 4,000 admission goal", "Administrative flow output met"],
        ["14-month state-board delay vs. 6-month license window", "Institutional bottleneck blocking skill use"],
        ["72% relocating to metro areas once ties expired", "Weak spatial retention outcome"],
        ["Adding spousal work permits and rural childcare credits", "Targeted evidence-based policy reform"],
      ],
    },
    check: {
      prompt: "A lawmaker proposes lengthening the employer tie from 3 years to 6 years with no changes to licensing delays or spousal work rules. What unintended risk does the outcome evidence point to?",
      choices: [
        "Longer restrictive ties without fixing licensing or family barriers may deter applicants outright",
        "Extending employer ties automatically accelerates foreign transcript review from 14 to 3 months",
        "Six-year rural employer ties eliminate metro hospital nursing vacancies statewide within one cycle",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any migration policy with a three-box chain: Intended Aim → Measured Flows & Outcomes → Specific Bottleneck Reform. Never stop at entry counts (how many crossed or received permits). Ask two deeper questions: Did migrants actually reach and remain in the intended sectors and places? And what unintended friction (licensing backlogs, housing gaps, tied-employer vulnerability, or family separation) undermined the rule? Your proposed reform should directly remove one documented bottleneck rather than restating the original rule louder.",
    transfer: {
      setting: "agricultural labor-corridor audit",
      prompt: "A seasonal farm-worker visa program expanded harvest output 18% over four years, yet labor audits found workplace heat-violation reports dropped 60% despite record summer heat waves because workers' legal status was tied strictly to one employer who could revoke sponsorship. Which single policy revision directly targets this documented flaw?",
      choices: [
        "Cut seasonal visa quotas in half so fewer farmworkers enter rural counties during peak summer",
        "Authorize visa portability across certified farms plus anonymous multilingual heat-safety lines",
        "Remove official summer temperature gauges from rural orchards so seasonal heat logs stay even",
      ],
      correct: 1,
    },
    show: {
      prompt: "A city's refugee-resettlement rental voucher program achieved 94% initial apartment placement within 30 days, yet a 24-month follow-up revealed 47% of households experienced secondary displacement after the 90-day voucher ended before adult English-and-credential courses finished. Which evaluation and reform recommendation best matches the data?",
      choices: [
        "The program met all housing goals since 94% initial placement confirms lasting stability across two years",
        "End initial rental placements completely and shift the housing budget into regional airport bus shuttles",
        "Initial placement worked, but the 90-day cliff fuels displacement; taper aid over 12 months with training",
      ],
      correct: 2,
      rubric: {
        what: "evaluating a migration policy using flow and retention outcomes and arguing for a targeted evidence-based adjustment",
        notYet: "Judges a migration policy by general opinion or raw admission numbers alone without examining downstream outcomes.",
        partly: "Identifies a gap between policy aims and recorded outcomes, needing support to design a targeted adjustment linked to the specific bottleneck.",
        yes: "Distinguishes admission volume from lived spatial outcomes, diagnoses concrete institutional bottlenecks, and defends a specific, proportional policy modification.",
      },
    },
  },

  "aivo.geography.11.join-attribute-data": {
    materials: "GIS attribute join tables, FIPS GEOID key checklists, and normalized rate calculation sheets",
    stimulus:
      "GIS Attribute-Join Audit — Four-County Broadband Access Layer\n• Map Polygons (`counties_geom`): Key field `GEOID` stored as 5-character text: '06001', '06013', '06075', '06081'.\n• Raw CSV Table (`broadband_raw.csv`): `GEOID` imported as integers (`6001`, `6013`, `6075`, `6081` — stripped leading zero!), contains duplicate year rows for `6075` (2023 & 2024), and includes an extra county `6085` absent from the map layer.\n• Cleaned 1-to-1 Join Table (2024 only, padded 5-char `GEOID`, 4/4 polygons matched):\n  – '06001': 30,000 unserved / 600,000 households → 5.0% unserved\n  – '06013': 36,000 unserved / 450,000 households → 8.0% unserved\n  – '06075': 14,000 unserved / 350,000 households → 4.0% unserved\n  – '06081': 25,000 unserved / 250,000 households → 10.0% unserved",
    teach:
      "Joining an external data table to map polygons is one of the most error-prone steps in GIS because tiny formatting mismatches create silent missing data or inflated counts. In the broadband audit, `counties_geom` stores FIPS keys as 5-character text (`'06001'`), whereas spreadsheet software stripped the leading zero in `broadband_raw.csv` (`6001`), causing a 0-of-4 join failure until the key is zero-padded back to text. Filtering `broadband_raw.csv` to 2024 prevents a one-to-many duplicate join on `'06075'`, and checking match counts confirms 4 of 4 polygons joined cleanly before computing any statistic. Once joined, deriving a normalized percentage flips the priority map: `'06013'` has the largest raw count (36,000 unserved), yet `'06081'` has the steepest unserved rate at 10.0% (25,000 / 250,000).",
    guided: {
      prompt: "Before calculating any broadband rates from `broadband_raw.csv`, which two join-hygiene steps must an analyst complete so all four polygons match accurately?",
      choices: [
        "Zero-pad the CSV key back to 5-character text ('06001', etc.) and filter to 2024 so '06075' has a single row",
        "Delete county '06081' from the polygon file and average 2023 and 2024 values inside the polygon perimeter field",
        "Convert polygon geometry coordinates into integer FIPS numbers so spreadsheet software sorts them alphabetically",
      ],
      correct: 0,
      hint: "Look closely at why the raw CSV failed to match text keys like '06001' and why '06075' appeared twice.",
    },
    practice: {
      prompt: "After completing the clean 1-to-1 join for 2024, which county ranks highest on the derived rate of unserved households, and why does that differ from ranking raw unserved counts?",
      choices: [
        "County '06013' leads on both raw unserved count (36,000) and derived household rate (12.0%)",
        "County '06081' leads on rate (10.0%), whereas '06013' leads on raw count (36,000) over a larger base",
        "County '06001' leads on derived rate (5.0%) because it encompasses 600,000 total census households",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each GIS table-join diagnostic issue to its direct consequence on the resulting thematic map.",
      pairs: [
        ["Spreadsheet strips leading zero from '06001' → 6001", "Type/format mismatch yields NULL unmatched polygons"],
        ["Two rows (2023 & 2024) share key '06075'", "One-to-many duplication risks double-counting or wrong year"],
        ["Extra row '06085' exists only in the CSV table", "Left join retains 4 study polygons and drops unmapped row"],
        ["Dividing unserved count by total households", "Normalizes polygon population size into a comparable rate"],
      ],
    },
    check: {
      prompt: "An analyst runs a join between `counties_geom` (4 polygons) and an uncleaned table, gets 5 output rows, and proceeds straight to mapping. What diagnostic red flag did the analyst miss?",
      choices: [
        "Joined polygon outputs always append one summary row storing statewide averages automatically",
        "Four county polygons legitimately expand into five rows whenever broadband rates surpass 8%",
        "Jumping from 4 to 5 rows signals an unintended one-to-many duplicate key match on '06075'",
      ],
      correct: 2,
    },
    reteach:
      "Run the 4-point Join Audit every time you attach a table to a map: (1) Key Type—are both sides identical strings (keeping leading zeros in FIPS/ZIP codes)? (2) Cardinality—is there strictly one CSV row per map unit (no duplicate years or multi-facility rows)? (3) Match Count—check `matched / total polygons` and inspect any NULL polygons immediately. (4) Derived Rate—once the join verifies 100% clean, divide your numerator (events, unserved homes) by the matching denominator (households, residents) from the same time period.",
    transfer: {
      setting: "census tract transit join",
      prompt: "A city planner joins a CSV of bus-pass sales to 120 census-tract polygons using neighborhood names rather than 11-digit `GEOID` strings. After joining, 19 polygons show NULL values because entries like 'St. Clair' and 'Saint Clair' or trailing spaces did not match. What is the most reliable fix?",
      choices: [
        "Standardize both files onto 11-digit text `GEOID` keys, re-join, and verify 120 of 120 matches",
        "Overwrite all 19 NULL polygons with zero values so the transit choropleth displays zero gaps",
        "Delete the 19 unmatched census tracts from the city polygon layer before computing ward rates",
      ],
      correct: 0,
    },
    show: {
      prompt: "You clean and join a 2024 wildfire-smoke ER visits table to two ZIP-code polygons (1-to-1 verified): ZIP 95814 records 18 visits across 15,000 residents, while ZIP 95823 records 48 visits across 80,000 residents. Which derived rate comparison accurately informs clinic staffing?",
      choices: [
        "ZIP 95823 faces the higher per-capita burden (16.0 per 10,000) versus ZIP 95814 (12.0 per 10,000)",
        "ZIP 95814 faces double the per-capita rate (12.0 vs. 6.0 per 10,000) despite fewer raw ER visits",
        "Both ZIP polygons record identical smoke ER rates (8.0 per 10,000) once residents are normalized",
      ],
      correct: 1,
      rubric: {
        what: "verifying attribute-table joins by key type and cardinality before deriving and comparing normalized spatial rates",
        notYet: "Computes numbers directly from unverified tables or ranks polygons by raw counts without normalizing by population.",
        partly: "Calculates a derived rate accurately from cleaned data, needing a cue to diagnose key-type or duplicate-row join errors beforehand.",
        yes: "Audits join keys, detects type mismatches and one-to-many duplicates, verifies match coverage, and derives accurate normalized rates across map units.",
      },
    },
  },

  "aivo.geography.11.model-hazard-risk": {
    materials: "coastal surge hazard maps, multi-factor risk matrices, and building-vulnerability lookup cards",
    stimulus:
      "Coastal Cyclone Risk Model — Barrier-Coast Municipalities Comparison\n• Risk Formula: Expected Annual Damaged-Home Index = Annual Hazard Probability (P) × Exposed Homes in 3 m Surge Zone (E) × Structural/Social Vulnerability Factor (V, 0–1).\n• Municipality A (Bayshore): P = 0.05 (1-in-20-yr storm surge); E = 1,200 homes; V = 0.60 (unreinforced ground-level timber homes, single low-lying bridge, 38% limited-mobility residents) → Risk Index = 0.05 × 1,200 × 0.60 = 36.0.\n• Municipality B (Headland Cove): P = 0.10 (1-in-10-yr storm surge — twice as frequent); E = 800 homes; V = 0.25 (elevated pilings, restored salt-marsh surge buffer, dual evacuation corridors) → Risk Index = 0.10 × 800 × 0.25 = 20.0.",
    teach:
      "In hazards geography, a natural event is not the same thing as disaster risk. Risk emerges from the multiplicative interaction of three distinct components: Hazard Likelihood (how probable the physical event is), Exposure (how many people, homes, or lifelines sit in its path), and Vulnerability (how fragile those assets and households are when struck). Comparing Bayshore and Headland Cove makes this clear: Headland Cove faces double the annual storm-surge probability (0.10 vs. 0.05), yet its overall Risk Index is substantially lower (20.0 vs. 36.0) because elevated pilings, salt-marsh buffers, and dual evacuation routes hold vulnerability to 0.25. Bayshore carries 80% greater risk (36.0) because high exposure (1,200 homes) combines with severe physical and social vulnerability (0.60).",
    guided: {
      prompt: "Using the coastal risk model, why does Bayshore receive a higher overall risk rating (36.0) than Headland Cove (20.0) even though Headland Cove faces twice the annual storm probability?",
      choices: [
        "Annual storm probability carries a smaller weight than building vulnerability in risk formulas",
        "Headland Cove sits well inland above the 3-meter coastal surge contour and has zero exposure",
        "Bayshore pairs more exposed homes (1,200 vs. 800) with far higher vulnerability (0.60 vs. 0.25)",
      ],
      correct: 2,
      hint: "Compare all three factors (P, E, and V) across Bayshore and Headland Cove rather than looking at storm frequency alone.",
    },
    practice: {
      prompt: "If Bayshore elevates homes and restores coastal wetlands—cutting its Vulnerability (V) from 0.60 down to 0.30 while P (0.05) and E (1,200) remain unchanged—what happens to Bayshore's Risk Index?",
      choices: [
        "Bayshore's Risk Index drops in half from 36.0 to 18.0, moving slightly below Headland Cove's 20.0",
        "Bayshore's Risk Index drops by 0.30 points from 36.0 to 35.7 because probability stayed constant",
        "Bayshore's Risk Index falls to 0.0 because wetland restoration eliminates coastal storm surges permanently",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each local factor from the coastal hazard dataset into the risk-model component it alters.",
      pairs: [
        ["1-in-10-year major storm surge return period (0.10)", "Hazard likelihood (P)"],
        ["1,200 residences built inside the 3 m surge floodplain", "Spatial exposure (E)"],
        ["Elevated pilings and restored salt-marsh wave buffer", "Physical vulnerability reduction (V)"],
        ["Single low bridge serving 38% limited-mobility residents", "Social and access vulnerability (V)"],
      ],
    },
    check: {
      prompt: "A county official argues that spending money on building codes cannot lower disaster risk because municipalities cannot change hurricane frequency. How does the P × E × V model refute that argument?",
      choices: [
        "Stricter local building codes cool nearshore ocean waters and directly lower annual hurricane formation",
        "Since risk is multiplicative, cutting exposure or vulnerability slashes expected harm even at fixed P",
        "Municipal planners can mathematically override storm probability by setting P equal to 1.0 in codes",
      ],
      correct: 1,
    },
    reteach:
      "Picture disaster risk as a three-legged stool: Probability × Exposure × Vulnerability. If you only look at a hazard map (Probability), you miss where people actually live (Exposure) and whether buildings and evacuation plans can absorb the shock (Vulnerability). A moderate-probability hazard hitting dense, fragile housing with one exit road often creates greater risk than a frequent hazard hitting sparse, well-engineered neighborhoods. Whenever you evaluate risk-reduction options, name exactly which leg—P, E, or V—the action lowers.",
    transfer: {
      setting: "seismic hazard mitigation board",
      prompt: "City X sits beside an active fault (annual strong-shaking probability = 0.04) with 2,000 base-isolated modern steel structures (vulnerability = 0.15). City Y faces half the shaking probability (0.02) across 2,500 unreinforced brick buildings (vulnerability = 0.70). Which city faces greater modeled seismic risk?",
      choices: [
        "City X, because proximity to the faster-slipping fault doubles annual earthquake probability",
        "Both cities carry equal seismic risk because higher probability in City X offsets higher brick counts in City Y",
        "City Y, because multiplying its probability, exposure, and fragility yields 35.0 compared with 12.0 in City X",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two foothill towns rate wildland-urban interface fire risk using Risk = P × E × V. Pine Creek has annual severe-fire probability 0.08, 500 homes in the ember zone, and vulnerability 0.50 (defensible-space ordinances and pressurized hydrants). Oak Ridge has probability 0.04, 900 ember-zone homes, and vulnerability 0.75 (wooden roofs, narrow dead-end lanes). Which ranking and rationale are accurate?",
      choices: [
        "Oak Ridge carries higher risk (27.0 vs. 20.0) as dense exposure and fragility outweigh lower probability",
        "Pine Creek carries higher risk (40.0 vs. 36.0) because twice the annual fire frequency dominates models",
        "Both foothill towns share an equal rating (23.5) once defensible-space clearing is averaged regionally",
      ],
      correct: 0,
      rubric: {
        what: "modeling and comparing place-specific hazard risk by integrating hazard likelihood, spatial exposure, and physical/social vulnerability",
        notYet: "Ranks places solely by physical event frequency without incorporating exposed assets or local vulnerability factors.",
        partly: "Computes a composite risk score correctly, needing prompting to explain how exposure or vulnerability shifts the ranking or guides mitigation.",
        yes: "Calculates and interprets multi-factor hazard risk accurately, explaining how exposure and vulnerability interact with likelihood to prioritize mitigation.",
      },
    },
  },

  "aivo.geography.11.model-land-scenarios": {
    materials: "parcel land-cover overlays, area-weighted runoff worksheets, and ecological-economic trade-off tables",
    stimulus:
      "Site Land-Use Model — 200-Hectare Riverfront Parcel (15-Year Scenario Comparison)\n• Baseline Parcel: 140 ha fallow floodplain pasture, 40 ha riparian woodland, 20 ha light industrial yard.\n• Scenario X (Logistics & Big-Box Park): 150 ha impervious roofs/asphalt (runoff coeff 0.85), 30 ha turf (0.25), 20 ha woodland (0.10) → Weighted Runoff Index = (150×0.85 + 30×0.25 + 20×0.10) / 200 = 0.685. Riparian habitat shrinks −50%, fragmenting 2 migratory bird corridors. Permanent jobs: 640 (avg wage $46,000/yr).\n• Scenario Y (Compact Mixed-Use Transit Hub + Floodplain Wetland Park): 60 ha compact mid-rise mixed-use with permeable plazas (runoff coeff 0.65), 100 ha restored floodplain marsh (0.05), 40 ha preserved woodland (0.10) → Weighted Runoff Index = (60×0.65 + 100×0.05 + 40×0.10) / 200 = 0.240. Contiguous habitat expands to 140 ha. Permanent jobs: 520 (avg wage $58,000/yr).",
    teach:
      "Modeling alternative land-use scenarios on the exact same parcel forces planners to quantify cross-system trade-offs across hydrology, habitat connectivity, and employment rather than chasing a single goal. On this 200-hectare riverfront site, Scenario X creates 120 more permanent jobs (640 vs. 520), yet paving 150 hectares drives the area-weighted runoff index up to 0.685—nearly triple Scenario Y's 0.240—increasing downstream flash-flood peaks while halving riparian woodland and severing bird corridors. Scenario Y clusters mid-rise workplaces and transit onto 60 hectares, yielding slightly fewer total positions (520) at higher average wages ($58,000 vs. $46,000) while restoring 100 hectares of sponge-like floodplain marsh. Transparent scenario modeling lets communities weigh water security, biodiversity, and jobs side by side.",
    guided: {
      prompt: "Comparing Scenario X and Scenario Y on the 200-hectare riverfront parcel, which quantitative trade-off emerges directly from the land-use model?",
      choices: [
        "Scenario X cuts stormwater runoff sharply while Scenario Y severs migratory riparian bird corridors",
        "Scenario X adds 120 more jobs, while Scenario Y slashes runoff ~65% (0.240) and expands habitat to 140 ha",
        "Scenario Y generates both higher permanent job totals and larger paved industrial area than Scenario X",
      ],
      correct: 1,
      hint: "Compare all three modeled outputs—Weighted Runoff Index, riparian/wetland habitat area, and job counts/wages—across Scenario X and Scenario Y.",
    },
    practice: {
      prompt: "Why does Scenario Y hold its parcel-wide runoff index down to 0.240 even though its 60-hectare mixed-use district has a relatively high runoff coefficient (0.65)?",
      choices: [
        "Compact mid-rise buildings convert rooftop stormwater directly into marsh habitat without drainage lines",
        "Area-weighted runoff formulas omit commercial districts whenever sites border navigable river channels",
        "Clustering buildings onto 30% of the parcel leaves 140 ha in low-runoff marsh (0.05) and woodland (0.10)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each land-use modeling choice on the 200-hectare parcel to its direct hydrological, ecological, or economic effect.",
      pairs: [
        ["Paving 150 ha of floodplain for logistics roofs and lots", "Raises weighted runoff index to 0.685"],
        ["Cutting riparian woodland from 40 ha to 20 ha", "Fragments two migratory bird corridors"],
        ["Restoring 100 ha of floodplain marsh beside 40 ha woods", "Creates 140 ha contiguous sponge habitat"],
        ["Building compact mid-rise transit hub on 60 ha", "Supports 520 higher-wage jobs with low footprint"],
      ],
    },
    check: {
      prompt: "A logistics developer offers to add 30 hectares of manicured turf grass to Scenario X instead of restoring floodplain marsh, claiming turf provides equal flood absorption. How do the model coefficients test that claim?",
      choices: [
        "Turf's coefficient (0.25) sheds five times more runoff than marsh (0.05) and lacks wetland habitat",
        "Manicured turf carries a higher runoff coefficient than asphalt (0.85), worsening downstream peaks",
        "Area-weighted runoff models cannot distinguish mowed turf lawns from deep-rooted floodplain marshes",
      ],
      correct: 0,
    },
    reteach:
      "Model any land-use choice on a fixed parcel by building a three-row ledger: Water (area-weighted runoff), Habitat (total hectares AND whether patches stay connected), and Livelihoods (job count, wage quality, and flood durability). Notice how spatial layout matters as much as total area: scattering development across an entire parcel fragments habitat and multiplies roads, whereas clustering density frees large contiguous blocks for flood storage and ecosystems.",
    transfer: {
      setting: "coastal mangrove zoning workshop",
      prompt: "A tropical estuary evaluates two 500-hectare coastal plans: Plan A clears 400 ha of mangroves for intensive export shrimp ponds (high short-term cash exports, rapid pond salinity/disease turnover in 8 years, severe storm-surge exposure); Plan B preserves 380 ha of mangroves with 120 ha of low-impact silvo-fisheries and ecotourism (moderate steady local income, intact nursery fisheries and cyclone buffering). What core trade-off does this scenario model show?",
      choices: [
        "Plan A maximizes long-term cyclone buffering while Plan B shuts down all commercial seafood harvests",
        "Plan A trades mangrove surge buffers for short-term export cash; Plan B trades peak cash for resilience",
        "Both estuary plans deliver identical storm-surge protection because earthen dikes match mangrove roots",
      ],
      correct: 1,
    },
    show: {
      prompt: "A county models two plans for 300 hectares of edge-of-town farmland: Plan 1 spreads 300 single-family homes on 1-hectare lots (12 km of new paved roads, 0 ha preserved farmland, high septic-nitrate runoff, 90 local service jobs); Plan 2 clusters 300 townhomes on 50 hectares beside an existing bus line and places 250 hectares under a permanent working-farm easement (2 km new roads, low runoff, 160 combined farm-and-retail jobs). Which conclusion synthesizes all three scenario dimensions?",
      choices: [
        "Plan 1 safeguards regional streams better because 1-hectare residential lots eliminate paved roads",
        "Plan 2 cuts regional housing supply by five-sixths in order to preserve agricultural pastureland",
        "Plan 2 fits the same 300 homes while cutting paving/runoff, saving 250 ha farmland, and adding jobs",
      ],
      correct: 2,
      rubric: {
        what: "modeling two land-use scenarios for the same site and quantifying trade-offs across hydrology, habitat, and employment",
        notYet: "Endorses one land-use option using only a single criterion (such as raw jobs or green space) without comparing multi-system effects.",
        partly: "Compares two of the three outcomes (water, habitat, jobs) accurately, needing a prompt to integrate spatial layout or quantitative runoff trade-offs.",
        yes: "Quantifies hydrological, ecological-connectivity, and employment outcomes across competing scenarios on the same site and explains spatial layout trade-offs clearly.",
      },
    },
  },

  "aivo.geography.11.run-cost-benefit": {
    materials: "multi-year cost-benefit ledgers, benefit-cost ratio sheets, and stakeholder incidence matrices",
    stimulus:
      "10-Year Cost-Benefit & Distributional Ledger — Urban Congestion Pricing + Bus Rapid Transit (BRT)\n• Capital Outlay (Year 0): $120 million (toll gantries + 28 km dedicated bus lanes, financed via green bonds).\n• Operating & Maintenance (Years 1–10): $10 million/yr × 10 = $100 million → Total 10-Year Cost = $220 million.\n• Quantified Annual Benefits (Years 1–10):\n  – Reduced asthma and PM2.5 health costs along inner-city corridor: $14 million/yr ($140M total).\n  – Commuter time savings and reliable freight delivery: $22 million/yr ($220M total).\n  – Total 10-Year Benefits = $360 million → Net Benefit = +$140 million (Benefit–Cost Ratio ≈ 1.64).\n• Distributional Incidence (Who Pays vs. Who Gains): Inner-city transit riders and schools gain cleaner air and faster BRT; outer-ring overnight shift workers earning $37,500/yr without off-peak transit pay $1,200/yr in tolls (3.2% of household income) unless toll revenue funds low-income rebates or overnight shuttles.",
    teach:
      "A rigorous environmental cost-benefit analysis (CBA) asks two essential questions: First, do total benefits across the project's multi-year horizon outweigh upfront capital and ongoing operating costs? Second, who actually pays the costs and who collects the benefits? In the Congestion Pricing + BRT ledger, adding Year-0 construction ($120M) and 10-year operations ($100M) gives $220M in costs against $360M in health and time-saving benefits—a strong +$140M net benefit (BCR ≈ 1.64). Yet that positive citywide sum conceals a sharp spatial inequity: outer-ring overnight shift workers without late-night buses absorb 3.2% of household income in tolls while inner-city residents capture immediate air-quality and transit gains. Pairing net-benefit math with distributional accounting lets policymakers design revenue rebates or off-peak shuttles so aggregate gains do not come on the backs of lower-wage commuters.",
    guided: {
      prompt: "Using the 10-year ledger, why is citing only the citywide +$140 million net benefit an incomplete evaluation of the congestion-pricing policy?",
      choices: [
        "The citywide surplus hides that overnight shift workers without buses pay $1,200/yr (3.2% of income)",
        "Year-0 capital construction costs should be excluded from multi-year operating expenses in public CBAs",
        "Reduced asthma and PM2.5 medical savings accrue solely in Year 0 before rapid bus service starts up",
      ],
      correct: 0,
      hint: "Look beyond the aggregate $360M minus $220M total and read the Distributional Incidence line.",
    },
    practice: {
      prompt: "Looking at the timing of cash flows in the BRT ledger, when does cumulative benefit ($36M/yr) first surpass total upfront capital plus cumulative operating costs ($120M + $10M/yr)?",
      choices: [
        "By Year 2, when cumulative gross benefits ($72M) exceed half of the upfront capital construction cost",
        "In Year 5, since net annual cash flow is +$26M/yr and 5 × $26M = $130M surpasses the $120M outlay",
        "Only after Year 10, because annual operating maintenance exceeds yearly benefits across every decade",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each line item from the Congestion Pricing + BRT ledger to its role in a full cost-benefit and equity analysis.",
      pairs: [
        ["$120M gantry and bus-lane build in Year 0", "Upfront capital cost"],
        ["$14M/yr avoided asthma and PM2.5 medical costs", "Non-market environmental health benefit"],
        ["$360M total benefits minus $220M total costs (+$140M)", "Aggregate 10-year net benefit"],
        ["3.2% income toll burden on overnight shift commuters", "Regressive spatial distributional impact"],
      ],
    },
    check: {
      prompt: "City council earmarks $20 million over 10 years from toll revenues to fund overnight feeder shuttles and low-income commuter credits. How does that redesign affect both net benefit and equity?",
      choices: [
        "It drives the entire transit program into a net financial deficit as total benefits drop below costs",
        "It increases inner-city asthma hospital visits by drawing heavier diesel freight through toll lanes",
        "Net benefit stays strongly positive (+$120M) while directly offsetting shift workers' regressive tolls",
      ],
      correct: 2,
    },
    reteach:
      "Build every environmental CBA in two tables side by side. Table 1 is the Timeline Ledger: list Year-0 capital costs, annual operating costs, and annual market + health benefits across all years to find net benefit and payback year. Table 2 is the Equity Matrix: list rows for each affected group (inner-city residents, suburban drivers, low-wage workers, local taxpayers) and mark who gains and who pays. A policy can pass Table 1 with flying colors and still fail fairness in Table 2 until compensation or targeted reinvestment balances the scales.",
    transfer: {
      setting: "energy transition budget hearing",
      prompt: "Retiring an aging coal power plant and building utility solar + battery storage yields +$420 million in 15-year net regional health and climate savings, yet wipes out 38% of one rural coal county's school-district tax base and 450 local mining jobs. Which CBA finding best advises state legislators?",
      choices: [
        "Regional net gains stay strong, so pair retirement with rural county tax-transition and retraining aid",
        "Localized rural county tax losses demonstrate that the solar shift yields a negative net regional BCR",
        "Statewide asthma cost reductions automatically replenish rural county school budgets without transfers",
      ],
      correct: 0,
    },
    show: {
      prompt: "A coastal municipality compares a $60M concrete seawall (20-year operating upkeep $10M; protects $110M in oceanfront homes; accelerates beach erosion costing neighboring public-beach tourism $35M) against managed retreat + dune restoration ($45M buyouts/dunes; upkeep $5M; avoids $90M in flood damage and preserves beach access). Which CBA synthesis is accurate?",
      choices: [
        "The seawall delivers higher aggregate net benefit (+$40M) even after counting neighboring beach losses",
        "Beach-erosion losses cut seawall net benefit to +$5M for few owners, while dune retreat nets +$40M broadly",
        "Both coastal strategies yield negative 20-year net totals because upfront outlays exceed tourist fees",
      ],
      correct: 1,
      rubric: {
        what: "conducting a multi-year environmental cost-benefit analysis that accounts for net totals, payback timing, and who pays versus who gains",
        notYet: "Cites a single upfront cost or headline benefit without summing multi-year totals or examining stakeholder distribution.",
        partly: "Computes aggregate net benefit accurately across years, needing prompting to evaluate distributional incidence or externalized costs.",
        yes: "Calculates multi-year costs, benefits, and net totals accurately while dissecting spatial/socioeconomic incidence to recommend equitable policy adjustments.",
      },
    },
  },

  "aivo.geography.11.test-historical-whatif": {
    materials: "1914 maritime shipping-lane maps, historical transcontinental rail networks, and port-tonnage ledgers",
    stimulus:
      "Historical Counterfactual Dossier — What If the Panama Canal (1914) Had Never Been Completed?\n• Physical Distance Reality (1914): Steamship voyage New York → San Francisco via Strait of Magellan ≈ 24,000 km (~60–70 days); via Panama Canal ≈ 9,500 km (~21–25 days, saving ~14,500 km).\n• Existing 1914 Transport Alternatives: U.S. transcontinental railroads (completed 1869–1893) carried high-value mail and manufactured goods across the Rockies/Sierra Nevada at far higher per-ton freight rates than ocean bulk shipping; the Panama & Tehuantepec isthmus railways handled limited cargo requiring costly double port transshipment.\n• Port & Strategic Geography: Bulk Pacific commodities (Chilean nitrates, Pacific Northwest timber, California canned produce) depended on cheap sea carriage; U.S. naval planners faced two-month fleet transfers around Cape Horn; southern-hemisphere ports (Valparaíso, Punta Arenas, Buenos Aires) functioned as vital coaling and repair stops on the Magellan route.",
    teach:
      "Testing a geographic 'what-if' (counterfactual) about the past is not creative fiction—it is disciplined spatial reasoning constrained strictly by the physical barriers, distances, and technologies that actually existed at that historical moment. Asking what would have followed if the Panama Canal had never opened in 1914 requires checking existing alternatives: U.S. transcontinental railways could carry passengers and high-value manufactures across North America, but mountainous grades made rail far costlier per ton than steamships for bulk timber, grain, and Chilean nitrates. Without the 14,500 km shortcut, Valparaíso and Punta Arenas would likely have retained far heavier coaling and entrepôt traffic, Gulf-to-Pacific bulk trade would have grown slower, and the U.S. Navy would have needed permanent dual-ocean fleets rather than shifting battleships rapidly between oceans.",
    guided: {
      prompt: "Anchored strictly to 1914 transport geography, which economic shift is best supported if the Panama Canal had never been completed?",
      choices: [
        "West Coast lumber mills and Chilean nitrate mines would have shifted immediately to cargo airplanes",
        "Transcontinental railways would have lowered Cape Horn ocean freight rates by flattening mountain passes",
        "Southern coaling ports like Valparaíso kept higher sea traffic while U.S. rails gained high-value cargo",
      ],
      correct: 2,
      hint: "Look at the existing 1914 alternatives in the dossier—bulk ocean freight around Magellan versus costly mountain rail freight.",
    },
    practice: {
      prompt: "Why would referencing 'rapid global air-freight logistics' to dismiss the impact of a missing 1914 Panama Canal weaken a historical counterfactual argument?",
      choices: [
        "Commercial air freight did not exist in 1914, breaking the rule of period-accurate technology",
        "Early 1914 biplanes were barred by maritime law from crossing the Panamanian mountain isthmus",
        "Air cargo costs far less per ton than ocean steamships for moving bulk lumber and nitrate ore",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each 1914 counterfactual claim by whether it is geographically grounded in period evidence or flawed by anachronism/barrier neglect.",
      pairs: [
        ["U.S. Navy requires larger permanent fleets in both oceans", "Grounded in 1914 distance and speed limits"],
        ["Bulk Pacific timber faces steeper Atlantic shipping costs", "Grounded in 1914 rail vs. steamship economics"],
        ["Interstate tractor-trailers replace coastal steamships by 1916", "Anachronistic — ignores 1914 infrastructure"],
        ["Isthmus rail carries unlimited bulk ore with zero delay", "Ignores double-transshipment bottlenecks"],
      ],
    },
    check: {
      prompt: "A classmate claims that without the Panama Canal, California's economy would have stayed completely isolated from New York in 1920. Which piece of 1914 geographic evidence requires qualifying that extreme claim?",
      choices: [
        "California harbors already linked straight to New York ports via the 1869 Suez Canal shortcut",
        "Transcontinental railroads and isthmus rail-ship routes already carried passengers and goods",
        "Early steamships rounding Cape Horn traveled faster than express trains crossing the Plains",
      ],
      correct: 1,
    },
    reteach:
      "Run any historical what-if through the three-gate Counterfactual Filter: Gate 1 (Period Tech)—use only vehicles, energy sources, and corridors that actually existed in that decade. Gate 2 (Physical Friction)—check which mountains, deserts, ocean currents, or port transshipments would absorb the diverted flows. Gate 3 (Plausible Magnitude)—avoid all-or-nothing absolutes ('complete collapse' or 'zero effect'); state specifically which routes gain traffic, which commodities get pricier, and which existing alternatives cushion the change.",
    transfer: {
      setting: "maritime history seminar",
      prompt: "Geographers test a counterfactual: What if the Suez Canal (1869) had never opened between the Mediterranean and Red Sea? Anchored in late-19th-century steamship and coaling geography, which spatial consequence is best supported?",
      choices: [
        "European-to-India steamship firms would have moved bulk silk onto overland Siberian pipelines by 1875",
        "Mediterranean harbors like Trieste and Marseille would have captured even higher Indian Ocean tonnage",
        "Cape Town and Mauritius coaling ports would have kept heavier traffic while Mediterranean ports slowed",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate this counterfactual: What if the St. Lawrence Seaway (1959) had never been deepened to let ocean-going vessels reach Great Lakes ports like Duluth and Chicago? Using 1959 North American transport geography (Mississippi barges, eastern railroads, Atlantic ports), which conclusion is best grounded?",
      choices: [
        "Midwest grain would have leaned more on Mississippi barges and eastern rail, curbing Duluth ocean tonnage",
        "Midwest grain exports would have ceased completely because no rails or inland barges linked to coastlines",
        "Ocean freighters would have shifted seamlessly onto 1959 Canadian highway convoys with zero transfer fees",
      ],
      correct: 0,
      rubric: {
        what: "testing historical geographic counterfactuals using period-accurate routes, physical barriers, and transport alternatives",
        notYet: "Speculates broadly about an alternate past or imports modern technologies that did not exist during the historical period.",
        partly: "Identifies one diverted trade flow plausibly, needing prompting to consider existing period substitutes or qualify absolute claims.",
        yes: "Evaluates historical counterfactuals strictly through period transport infrastructure, distance friction, and port/corridor trade-offs while avoiding anachronisms.",
      },
    },
  },

  // ─────────────────────────── GRADE 12 (17 skills) ───────────────────────────

  "aivo.geography.12.argue-place-distinctiveness": {
    materials: "comparative city dossiers, coastal topographic transects, and port-throughput reference tables",
    stimulus:
      "Comparative Place Dossier — Valparaíso, Chile vs. Callao, Peru (Pacific Port Cities)\n• Source 1 (Topographic & Urban Morphology Atlas, 2023): Valparaíso sits on a narrow coastal shelf (<400 m wide), forcing dense neighborhoods up 42 steep amphitheater hills (cerros) connected by 16 historic inclined funiculars (ascensores); Callao spreads across a broad, low-gradient alluvial plain continuous with metropolitan Lima.\n• Source 2 (South Pacific Port Throughput Ledger, 2024): Callao moves ~2.7 million TEUs/yr as Peru's primary container gateway, whereas Valparaíso handles ~0.8 million TEUs/yr alongside nearby San Antonio while anchoring UNESCO-designated heritage quarters and hillside public art.\n• Source 3 (Andean Coastal Risk & Census Audit, 2023): Both ports share Nazca–South American subduction earthquake risk, heavy container-truck congestion along waterfront arteries, and post-industrial service transitions.",
    teach:
      "Arguing what makes a place genuinely distinctive requires more than listing scenic adjectives—it demands a fair comparison against a peer place using multiple independent sources, paired with explicit boundaries on where the distinctiveness claim stops. Comparing Valparaíso with peer Pacific port Callao across three documented sources isolates real structural differences: Source 1 explains how Valparaíso's sub-400 m coastal shelf drove vertical hillside urbanism linked by 16 funiculars, unlike Callao's flat alluvial plain, while Source 2 contrasts Valparaíso's heritage-port niche (0.8M TEUs) with Callao's megaport scale (2.7M TEUs). Equally important, Source 3 establishes the argument's limits: Valparaíso is not uniquely immune to subduction-zone earthquakes or port-truck congestion, which it shares with Callao. Strong geographic arguments prove distinctiveness through controlled comparison and intellectual honesty.",
    guided: {
      prompt: "Using all three sources in the dossier, why does comparing Valparaíso with Callao strengthen an argument about Valparaíso's distinctiveness more than describing Valparaíso alone?",
      choices: [
        "Callao sits on the Atlantic coast, so pairing the two ports removes Pacific shipping from the argument",
        "A peer Pacific port controls for shared seismic and freight traits, isolating Valparaíso's hillside form",
        "Comparing two Andean ports lets geographers omit seismic risk and census audits that blur tourism claims",
      ],
      correct: 1,
      hint: "Think about what a fair comparison lets you separate: traits shared across Pacific Andean ports versus traits specific to Valparaíso.",
    },
    practice: {
      prompt: "Which evidence-based thesis statement accurately cites multiple dossier sources while stating an honest limit on Valparaíso's distinctiveness?",
      choices: [
        "Valparaíso stands completely apart from every Andean port because it faces zero subduction risk or waterfront truck congestion across all three sources",
        "Valparaíso and Callao remain functionally identical ports because both move containerized cargo along the Nazca–South American Pacific coast",
        "While sharing seismic risk and truck congestion (Source 3), Valparaíso stands apart in hillside funicular form (Source 1) and heritage niche (Source 2)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dossier element to its specific argumentative function in a Grade 12 place-distinctiveness essay.",
      pairs: [
        ["Sub-400 m shelf and 16 funiculars vs. Callao's flat plain", "Distinctive physical-urban morphology claim"],
        ["0.8M TEUs + UNESCO heritage vs. Callao's 2.7M TEUs", "Comparative economic-functional contrast"],
        ["Shared subduction earthquakes and waterfront congestion", "Explicit boundary qualifying the claim"],
        ["Citing atlas, port ledger, and census risk audit together", "Three-source evidence triangulation"],
      ],
    },
    check: {
      prompt: "A student submits a draft arguing that Valparaíso is distinctive solely because 'it has colorful painted houses and a lively harbor atmosphere,' citing one travel blog. What two upgrades does the argument require?",
      choices: [
        "Anchor the claim in a peer comparison across three empirical sources and state which regional traits overlap",
        "Add two additional travel blogs praising colorful hillsides while removing all numerical port-tonnage ledgers",
        "Compare Valparaíso against a landlocked mountain village so ocean harbor features look even more unusual",
      ],
      correct: 0,
    },
    reteach:
      "Build a place-distinctiveness argument with the C–T–L triangle: Fair Comparator, Three-Source Evidence, and Explicit Limit. First, pick a fair comparator (compare a Pacific port to another Pacific port, not to an inland desert town) so shared background traits cancel out. Second, cite three distinct empirical lenses—for instance physical site/morphology, economic function, and cultural/historical landscape. Third, write one candid qualifier sentence naming regional dynamics the two places share, proving your claim rests on evidence rather than boosterism.",
    transfer: {
      setting: "Gulf Coast regional symposium",
      prompt: "A student argues New Orleans is distinctive compared with peer Gulf port Mobile, Alabama, citing: (1) USGS elevation maps showing below-sea-level Mississippi delta basins inside ring levees, (2) USACE tonnage records linking New Orleans to the entire interior Mississippi River watershed, and (3) architectural/linguistic surveys of Creole and Afro-Caribbean neighborhoods. Which qualifying sentence appropriately states a limit on this claim?",
      choices: [
        "Mobile lacks historic Gulf port facilities and therefore cannot serve as a legitimate regional comparator for Louisiana",
        "Still, New Orleans shares hurricane surge, wetland loss, and petrochemical risks with peer Gulf Coast ports",
        "These three datasets confirm New Orleans remains insulated from economic shifts facing neighboring Gulf metros",
      ],
      correct: 1,
    },
    show: {
      prompt: "To argue what sets Rotterdam apart from peer North Sea port Antwerp using three sources—a Rhine-Meuse delta bathymetry chart, Eurostat bulk-and-container tonnage tables, and a post-1940 urban-reconstruction archive—which statement best synthesizes distinctiveness and its analytical limits?",
      choices: [
        "Rotterdam's deep-water North Sea channel and post-war skyline prove it shares zero Rhine trade links or climate pressures with Antwerp",
        "Rotterdam stands apart primarily because visitor surveys rate its modernist architecture more warmly than Antwerp's medieval port blocks",
        "Lock-free deep water, Europe's top bulk tonnage, and post-1940 rebuilding distinguish Rotterdam, yet both share Rhine hinterlands and EU shifts",
      ],
      correct: 2,
      rubric: {
        what: "composing a three-source comparative argument for place distinctiveness that identifies explicit evidentiary limits",
        notYet: "Relies on subjective impressions or single-source descriptions without a peer comparator or acknowledgment of shared regional traits.",
        partly: "Cites multiple concrete sources to contrast two peer places, needing prompting to articulate where the distinctiveness claim reaches its limits.",
        yes: "Synthesizes three empirical sources against a fair peer comparator to prove specific physical, economic, or cultural distinctiveness while candidly stating shared regional boundaries.",
      },
    },
  },

  "aivo.geography.12.brief-decision-makers": {
    materials: "precinct heat-emergency tables, executive one-page briefing templates, and confidence-rating legends",
    stimulus:
      "Decision-Maker Briefing Dataset — County Summer Cooling-Center Allocation ($450,000 Budget)\n• Audience: County Commissioners (5-minute agenda slot to fund immediate cooling centers before July heat wave).\n• Precinct 4 (East Mill): 48 heat-illness EMS calls per 10,000 residents; 31% homes lack central AC; 0 cooling centers within 15-min walk; Data Confidence = HIGH (complete address geocoding).\n• Precinct 7 (North Ridge): 14 heat-illness EMS calls per 10,000; 9% lack AC; 2 library cooling hubs; Data Confidence = HIGH.\n• Precinct 9 (River Flats): 29 heat-illness EMS calls per 10,000; 24% lack AC; 1 seasonal center; Data Confidence = MODERATE (22% of unhoused EMS records lacked exact street intersections, so true need may be higher).",
    teach:
      "Briefing elected officials, agency directors, or community boards demands translating complex GIS layers and statistical tables into plain-language, decision-ready recommendations—without hiding data uncertainty. Commissioners facing a five-minute vote on $450,000 do not need a lecture on geocoding algorithms; they need the bottom-line action up front, backed by crisp comparative metrics and a transparent caveat. Here, Precinct 4 clearly warrants primary immediate funding (48 heat EMS calls per 10,000, 31% without AC, zero walkable cooling hubs, high data confidence), while Precinct 9 merits secondary support plus improved street-intersection logging because 22% missing unhoused coordinates likely understate its true burden. Leading with a clear recommendation, pairing plain numbers with a visual map/table, and flagging uncertainty builds executive trust.",
    guided: {
      prompt: "Opening a 5-minute briefing for County Commissioners using this dataset, which recommendation lead communicates the spatial evidence most effectively?",
      choices: [
        "Fund Precinct 4 first (48 EMS calls/10k, 31% no AC, zero hubs), and reserve outreach aid for Precinct 9 where unlogged unhoused calls may hide need",
        "Delay all $450,000 cooling-center funding until next summer because Precinct 9's 22% incomplete street coordinates invalidate the entire county audit",
        "Divide the $450,000 evenly across Precincts 4, 7, and 9 so every commissioner secures an identical allocation regardless of neighborhood heat-call rates",
      ],
      correct: 0,
      hint: "Lead with the highest-confidence, highest-need action while honestly noting where missing records could hide additional need.",
    },
    practice: {
      prompt: "Why must the briefing explicitly mention that 22% of unhoused EMS logs in Precinct 9 lacked exact street intersections rather than quietly omitting that technical footnote?",
      choices: [
        "County commissioners are legally required to inspect raw GPS dispatch logs before approving emergency budgets",
        "Omitting that caveat could lead officials to misread Precinct 9's rate as complete and underfund outreach",
        "Noting missing street intersections proves Precinct 7 actually suffers higher heat mortality than Precinct 9",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each executive briefing component to the communication standard it satisfies for non-technical decision makers.",
      pairs: [
        ["Stating Precinct 4 priority in the opening sentence", "Action-first executive clarity"],
        ["Pairing a 3-row rate table with a walkable-access map", "Multi-format plain-language evidence"],
        ["Flagging 22% un-geocoded unhoused EMS records", "Transparent uncertainty disclosure"],
        ["Linking $450k budget choice to 48 vs. 14 calls/10k", "Decision-relevant quantitative trade-off"],
      ],
    },
    check: {
      prompt: "A draft memo replaces the plain-language Precinct table with four paragraphs of GIS jargon ('kernel density bandwidths, WGS84 datum transforms, Moran's I z-scores') and buries the Precinct 4 recommendation on page three. What core briefing flaw does this create?",
      choices: [
        "It leaves the briefing too brief to meet municipal public-record retention rules for county heat plans",
        "It inadvertently publishes private ambulance driver wage tables inside an open commissioner hearing",
        "Time-pressed officials cannot extract the funding choice or verify spatial gaps during their 5-minute vote",
      ],
      correct: 2,
    },
    reteach:
      "Structure any decision-maker brief with the B–E–C–N four-part frame: Bottom Line (what exact action should they take?), Evidence (two or three plain-language numbers anchored to a clean map or table), Caveat (where does the data leave room for doubt, and which way could that doubt tilt the result?), and Next Step (how will we verify impact or close the data gap?). Plain language never means dumbing down the geography—it means stripping jargon so the geographic evidence drives the decision.",
    transfer: {
      setting: "coastal town council hearing",
      prompt: "A planner briefs a town council on a 30-meter salt-marsh building setback. Which closing caveat best communicates scientific uncertainty without paralyzing council action?",
      choices: [
        "Even low-end curves flood 42 marsh lots by 2045 while higher melt widens risk, so adopt a 30 m setback now with a 2032 tide-gauge review",
        "Because 2050 sea-level forecasts carry a ±0.25 m error margin, marsh setbacks lack empirical backing and the council should waive zoning",
        "Hydrodynamic coastal mesh models confirm zero forecast error across 2050 blocks, guaranteeing permanent dry yards behind the 30 m setback",
      ],
      correct: 0,
    },
    show: {
      prompt: "A school superintendent has five minutes to choose which 10 diesel school buses to replace first with electric buses. Your data shows South Depot routes average 19.2 µg/m³ cabin PM2.5 and serve schools with 18% student asthma rates (complete sensor data), West Depot averages 9.1 µg/m³ (complete data), and East Depot has 14% asthma rates but 4 of 10 onboard air sensors malfunctioned. Which briefing statement is strongest?",
      choices: [
        "Replace 10 West Depot diesel buses first because complete sensor logs confirm West Depot runs smoothly with zero equipment faults",
        "Prioritize South Depot first (19.2 µg/m³ PM2.5, 18% asthma, full data), while fixing East Depot's four faulty sensors for Phase 2",
        "Postpone all electric school-bus purchases for two years until every depot records 100% continuous sensor readings across four seasons",
      ],
      correct: 1,
      rubric: {
        what: "briefing decision makers with a plain-language spatial recommendation backed by clear data and honest uncertainty caveats",
        notYet: "Presents raw technical jargon or an unsupported preference without linking metrics to a concrete decision or noting data limits.",
        partly: "Delivers a clear recommendation supported by accurate numbers, needing prompting to flag where missing or uncertain data affects confidence.",
        yes: "Leads with a clear, plain-language spatial recommendation backed by accessible comparative evidence and explicitly explains how data uncertainty shapes next steps.",
      },
    },
  },

  "aivo.geography.12.construct-own-regions": {
    materials: "standardized multi-variable continental tables, weighted-distance worksheets, and blank continental outline maps",
    stimulus:
      "Multi-Variable Regionalization Matrix — Six Sub-Regions of South America (Standardized 0–100 Scales)\n• Zone 1 (Northern Andes): Annual Precip = 78 | Mean Elevation = 92 | Urbanization = 74 | Forest Cover = 45\n• Zone 2 (Central Andes / Altiplano): Annual Precip = 24 | Mean Elevation = 96 | Urbanization = 68 | Forest Cover = 8\n• Zone 3 (Amazon Basin): Annual Precip = 95 | Mean Elevation = 10 | Urbanization = 38 | Forest Cover = 94\n• Zone 4 (Guiana Shield): Annual Precip = 88 | Mean Elevation = 28 | Urbanization = 42 | Forest Cover = 89\n• Zone 5 (Pampas / Río de la Plata): Annual Precip = 52 | Mean Elevation = 8 | Urbanization = 91 | Forest Cover = 12\n• Zone 6 (Patagonia): Annual Precip = 18 | Mean Elevation = 34 | Urbanization = 86 | Forest Cover = 14",
    teach:
      "Constructing an original regionalization of a continent is an explicit classification exercise: another geographer should be able to apply your variables, weights, and cutoff rules to the same table and reproduce the exact same map. Look at the standardized South America matrix: because all four indicators share a 0–100 scale, no single unit (like meters versus millimeters) silently overwhelms the rest. Yet how you weight variables reshapes continental borders dramatically. Weighting Elevation heavily (say 60%) fuses Zone 1 (92) and Zone 2 (96) into one High Andean Cordillera region; weighting Precipitation and Forest Cover equally splits humid, forested Northern Andes (78 precip, 45 forest) from arid Central Altiplano (24 precip, 8 forest) while grouping Amazon Basin (95, 94) with Guiana Shield (88, 89). Defending original regions means stating your repeatable rule and proving how sensitivity to weights shifts border zones.",
    guided: {
      prompt: "Using the standardized South America matrix, which two zones stay tightly grouped together under a moisture-and-forest regionalization (weighting Precip 50% + Forest 50%)?",
      choices: [
        "Zone 1 (Northern Andes: 92) and Zone 2 (Central Andes: 96), because both score above 90 on mean elevation",
        "Zone 5 (Pampas: 8) and Zone 3 (Amazon Basin: 10), because both occupy lowland plains below 15 on elevation",
        "Zone 3 (Amazon: 95, 94) and Zone 4 (Guiana Shield: 88, 89), because both score high on precip and forest",
      ],
      correct: 2,
      hint: "Look strictly at the Annual Precip and Forest Cover columns and find the pair whose scores match closely on both.",
    },
    practice: {
      prompt: "Why did the geographer standardize precipitation, elevation, urbanization, and forest cover onto a common 0–100 scale before grouping the six zones?",
      choices: [
        "Standardizing keeps large raw units (like 4,500 m elevation) from swamping 0–100 percentage scales",
        "Standardizing transforms every continental sub-region into an identical climate and landform profile",
        "Standardizing removes the obligation to state explicit variable weights when defending new divisions",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each weighting scheme applied to the South America matrix to the regional grouping it produces.",
      pairs: [
        ["60% Mean Elevation weight", "Groups Northern Andes (92) with Central Andes (96)"],
        ["50% Precip + 50% Forest Cover", "Groups Amazon Basin (95, 94) with Guiana Shield (88, 89)"],
        ["60% Urbanization weight", "Groups Pampas (91) with Patagonia (86)"],
        ["Equal 25% weight across all four indicators", "Separates humid Northern Andes from arid Altiplano"],
      ],
    },
    check: {
      prompt: "A peer draws continental regions freehand on a blank map 'where the landscapes feel different,' without recording cutoffs or weights. Why does this violate scientific regionalization standards?",
      choices: [
        "Scientific continental atlases must always divide landmasses into strictly four equal-area polygons",
        "Peers cannot replicate the divisions or test how changing variable weights shifts border assignments",
        "Freehand cartographic boundaries are forbidden from separating alpine chains from lowland rainforests",
      ],
      correct: 1,
    },
    reteach:
      "Build reproducible regions in four transparent steps: (1) Select 3–5 variables matched to your question (physical, economic, or human-environment); (2) Standardize every variable onto the same 0–100 or z-score scale so units stay fair; (3) State an explicit clustering rule or threshold (e.g., 'group contiguous zones within 15 points on weighted average'); and (4) Run a sensitivity check—double one variable's weight and document exactly which border zone switches region. Showing what shifts under new weights proves your regional map is a rigorous analytical model, not an arbitrary sketch.",
    transfer: {
      setting: "African continental planning lab",
      prompt: "Students regionalize Africa using four standardized variables: Aridity Index, GDP Share in Manufacturing, Median Age, and Coastal Port Access. Under an ecological weighting (Aridity 70%), the Sahel pairs with North African Sahara belts; under an economic-demographic weighting (Manufacturing + Median Age 70%), coastal North Africa pairs instead with Southern Africa's older, more industrialized economies. What does this sensitivity shift demonstrate?",
      choices: [
        "African national statistics are too inconsistent to support reproducible multi-variable classification",
        "Ecological aridity metrics must always outrank industrial and age variables when mapping continents",
        "Continental regions are purpose-driven models whose borders shift predictably as priorities change",
      ],
      correct: 2,
    },
    show: {
      prompt: "Looking back at the South America matrix, Zone 5 (Pampas: Precip 52, Elev 8, Urban 91, Forest 12) and Zone 6 (Patagonia: Precip 18, Elev 34, Urban 86, Forest 14) merge into one 'Southern Urbanized Cone' when Urbanization gets 60% weight, yet split into 'Temperate Grassland' vs. 'Arid Steppe' when Precipitation gets 60% weight. Which defense best justifies a repeatable regionalization?",
      choices: [
        "State the planning purpose upfront, publish exact 0–100 weights and cutoffs for replication, and flag Zone 5–6 as weight-sensitive",
        "Conceal the weighting sensitivity between Zones 5 and 6 so the continental map reads as permanent and universally settled across disciplines",
        "Discard precipitation and urbanization altogether and group South American zones alphabetically so no peer can contest the classification",
      ],
      correct: 0,
      rubric: {
        what: "constructing a reproducible multi-variable regionalization and defending how divisions respond to variable weighting",
        notYet: "Draws continental divisions impressionistically without standardized variables, repeatable rules, or weighting justification.",
        partly: "Applies multiple variables to group zones coherently, needing prompting to explain standardization or test sensitivity to changed weights.",
        yes: "Defines standardized multi-variable rules others can replicate, defends divisions by analytical purpose, and demonstrates explicitly how border zones shift under alternative weights.",
      },
    },
  },

  "aivo.geography.12.critique-development-indicators": {
    materials: "comparative UNDP/World Bank indicator profiles, Gini and IHDI lookup charts, and sub-national equity briefs",
    stimulus:
      "Comparative National Development Profiles (2024 Standardized Dataset)\n• Country Solara (Extractive Mineral & Oil Exporter): GDP per capita (PPP) = $34,200 | Gini Index = 0.56 (high inequality) | Life Expectancy = 70.4 yrs | Mean Years of Schooling = 7.8 | Female Secondary Completion = 52% | Per-Capita CO₂ = 14.2 t/yr.\n• Country Verda (Diversified Services & Agro-Processing): GDP per capita (PPP) = $18,900 | Gini Index = 0.31 (moderate-low inequality) | Life Expectancy = 79.1 yrs | Mean Years of Schooling = 11.4 | Female Secondary Completion = 91% | Per-Capita CO₂ = 3.1 t/yr.",
    teach:
      "Development is multidimensional—combining economic output, health, education, equity, gender inclusion, and ecological sustainability—so relying on any single headline indicator produces serious blind spots. Comparing Country Solara and Country Verda illustrates why geographers cross-check at least three indicators: Solara's GDP per capita ($34,200 PPP) is roughly 1.8 times higher than Verda's ($18,900), yet Solara trails Verda by 8.7 years in life expectancy, 3.6 years in mean schooling, and 39 percentage points in female secondary completion, while carrying steep income inequality (Gini 0.56) and 4.6× higher per-capita carbon emissions. Even composite metrics like the standard Human Development Index (HDI) miss within-country inequality and carbon overshoot unless paired with the Inequality-Adjusted HDI (IHDI), Gender Inequality Index (GII), and ecological footprint.",
    guided: {
      prompt: "Comparing Solara and Verda across the 2024 profile table, why does Solara's $34,200 GDP per capita give a misleading picture of typical household living conditions?",
      choices: [
        "Purchasing-power exchange formulas artificially double GDP per capita for states exporting manufactured electronics",
        "Gini 0.56 reveals concentrated export rents while health (70.4 yrs), schooling (7.8), and girls' education (52%) lag",
        "GDP per capita measures strictly unpaid household labor while excluding all oil, gas, and mineral extraction revenues",
      ],
      correct: 1,
      hint: "Compare Solara's income average against its Gini index, life expectancy, schooling, and female completion rates.",
    },
    practice: {
      prompt: "Suppose an analyst replaces GDP per capita with the standard Human Development Index (HDI: income + life expectancy + schooling). Which two major developmental blind spots from the Solara–Verda table would standard HDI STILL leave unmeasured?",
      choices: [
        "National average life expectancy at birth alongside mean years of formal adult schooling",
        "Purchasing-power currency adjustments alongside national gross domestic product per person",
        "Within-country income/gender gaps (Gini 0.56, 52% female) and per-capita carbon load (14.2 t)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each development indicator to what it successfully captures and the critical reality it still misses.",
      pairs: [
        ["GDP per capita (PPP)", "Measures average economic output; misses distribution and health"],
        ["Gini coefficient (0–1 scale)", "Captures income dispersion; omits absolute poverty level and health"],
        ["Standard HDI (income, health, schooling)", "Broadens beyond income; omits inequality and carbon overshoot"],
        ["Female secondary-school completion rate", "Tracks gender educational access; omits wage gaps and mortality"],
      ],
    },
    check: {
      prompt: "A trade advisor argues that because Verda has a low Gini index (0.31), Verda must be wealthier than Solara in total economic output per person. What conceptual error about the Gini index does that claim commit?",
      choices: [
        "Gini captures relative income spread, not total output—Verda's GDP/capita ($18,900) trails Solara's ($34,200)",
        "A lower Gini coefficient indicates steeper income concentration among top extractive resource firms nationwide",
        "Gini scores measure strictly rural primary-school attendance rather than household income dispersion patterns",
      ],
      correct: 0,
    },
    reteach:
      "Never judge a country's well-being with one gauge when you need a full dashboard. Remember the three classic traps of development metrics: (1) The Mean Trap—GDP per capita rises when a few extractive sectors boom even if most households stagnate (check Gini/IHDI); (2) The Domain Trap—economic output doesn't automatically translate into clinics, clean water, or girls' schools (check life expectancy, maternal health, schooling); and (3) The Sustainability & Scale Trap—national averages hide rural/urban divides and high-carbon overshoot (check sub-national data and per-capita CO₂).",
    transfer: {
      setting: "sub-national development audit",
      prompt: "Between 2015 and 2024, Country K's national GNI per capita climbed 35% and national literacy hit 92%, yet disaggregated provincial health surveys show child stunting rose from 28% to 34% in three remote upland provinces lacking paved clinics and clean water. Which indicator limitation does this reveal?",
      choices: [
        "National GNI per capita always falls whenever remote upland agricultural provinces face poor seasonal harvests",
        "National aggregates suffer from spatial averaging bias, hiding severe regional deprivation inside growing economies",
        "Adult literacy percentages cannot be calculated reliably whenever national GNI per capita climbs above 30%",
      ],
      correct: 1,
    },
    show: {
      prompt: "A finance ministry releases a report citing only a 22% ten-year rise in GNI per capita to declare 'broad-based, sustainable human development.' Which trio of counter-indicators best tests what the ministry's single metric could be hiding?",
      choices: [
        "Total container-port shipping tonnage, annual stock-exchange volume, and resort hotel occupancy rates",
        "National paved highway kilometers, central-bank gold holdings, and annual consumer smartphone sales",
        "Inequality-Adjusted HDI (or Gini/poverty), gender schooling/maternal metrics, and per-capita CO₂ load",
      ],
      correct: 2,
      rubric: {
        what: "evaluating national development with at least three complementary indicators and critiquing the blind spots of each metric",
        notYet: "Equates development strictly with GDP/GNI per capita or cites multiple indicators without identifying what any indicator overlooks.",
        partly: "Compares three development indicators accurately across countries, needing prompting to articulate specific blind spots of composite or distributional metrics.",
        yes: "Synthesizes economic, social, distributional, and environmental indicators to evaluate living conditions and pinpoints exact blind spots in each measure.",
      },
    },
  },

  "aivo.geography.12.critique-model-forecast": {
    materials: "hydrologic flood-model specification sheets, DEM resolution diagrams, and scenario sensitivity tables",
    stimulus:
      "Physical Model Stress Test — Red Cedar River 2050 100-Year Flood Forecast\n• Model Configuration: 1-D channel flow model using a 10 m digital elevation model (DEM), stationary 1970–2000 rainfall intensity curves, fixed 2020 watershed imperviousness (32%), and an unbroken-levee assumption across all three upstream levees.\n• Sensitivity Runs (Parcels Inundated in 100-Year Event):\n  – Baseline Model (stationary rain, 32% paved, intact levees): 410 parcels.\n  – Run B (+20% extreme-precipitation intensity under SSP2-4.5): 690 parcels (+68%).\n  – Run C (+20% extreme precipitation + projected +14% suburban pavement expansion): 980 parcels (+139%, more than double baseline).\n  – Note: No breach run was simulated for the 1962 earthen levee protecting Ward 3.",
    teach:
      "Physical geographic models—whether simulating river floods, sea-level surges, or wildfire plumes—are indispensable planning tools, yet every forecast output depends directly on the assumptions, spatial resolution, and boundary conditions chosen by the modeler. Stress-testing the Red Cedar River 2050 forecast exposes three major vulnerabilities hidden behind its crisp '410 parcels' headline: (1) Stationarity—assuming 1970–2000 rainfall statistics still hold in 2050 ignores warmer-atmosphere cloudburst intensification (jumping exposure to 690 parcels); (2) Frozen land cover—ignoring ongoing suburban paving misses additional runoff (pushing exposure to 980 parcels); and (3) Structural/resolution limits—a 10 m DEM smooths narrow drainage culverts, while assuming a 1962 earthen levee never fails omits high-consequence tail risk. Critiquing a physical model means separating robust conclusions from fragile assumption-driven ones.",
    guided: {
      prompt: "Examining the Red Cedar River sensitivity runs, which two modeling assumptions cause the Baseline forecast (410 parcels) to understate plausible 2050 flood exposure by more than half?",
      choices: [
        "Holding rainfall stationary at 1970–2000 curves and freezing pavement at 2020 levels (Run C hits 980)",
        "Calibrating the 1-D channel solver in metric meters instead of feet while omitting winter snow totals",
        "Extending the hydrologic simulation out to year 2050 while excluding municipal residential sewer bills",
      ],
      correct: 0,
      hint: "Compare Baseline (410 parcels) against Run B (690) and Run C (980) to identify the two assumptions whose relaxation drove the surge.",
    },
    practice: {
      prompt: "Why does using a 10 m DEM and excluding any levee-breach scenario create localized blind spots even inside Run C's higher 980-parcel estimate?",
      choices: [
        "10 m elevation grids exaggerate water depth across every residential backyard by a factor of ten",
        "10 m cells blur small culverts controlling ponding, while unbroken levees hide Ward 3 breach risk",
        "Earthen levees built in 1962 compact stronger each decade and eliminate floodplain tail uncertainty",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each modeling choice in the Red Cedar River study to the specific physical-forecast limitation it creates.",
      pairs: [
        ["Using 1970–2000 rainfall statistics for 2050", "Stationarity bias under changing climate"],
        ["Fixing watershed pavement at 2020 (32%)", "Omitted land-use runoff feedback"],
        ["Representing terrain with 10 m elevation pixels", "Coarse spatial resolution hiding micro-drainage"],
        ["Assuming 1962 earthen levees remain intact", "Unmodeled low-probability, high-impact tail risk"],
      ],
    },
    check: {
      prompt: "After viewing the stress test, a council member concludes: 'Since the model ranges from 410 to 980 parcels, physical flood models are useless and we should skip flood mapping altogether.' How should a geographer respond?",
      choices: [
        "Agree that any physical forecast producing a wide scenario range instead of one exact integer lacks planning value",
        "Suppress Sensitivity Runs B and C from public council packets so citizens review only the 410-parcel baseline map",
        "Use the 410–980 band strategically: protect the core 410 parcels now and target the outer 570 for stormwater and levees",
      ],
      correct: 2,
    },
    reteach:
      "Stress-test any physical forecast with four engineering questions: (1) Stationarity—does it assume past weather statistics still apply? (2) Coupled Human Change—did it freeze land use, pumping, or infrastructure growth? (3) Resolution—are grid cells fine enough to see the ditches, levees, or canyons that matter? (4) Edge Cases—what happens if a dam, levee, or wind shift breaks normal bounds? Remember: critiquing a model's limits does not mean discarding science—it shows which conclusions hold steady across scenarios and which depend heavily on sensitive inputs.",
    transfer: {
      setting: "coastal aquifer salinity review",
      prompt: "A groundwater-salinity model forecasts that municipal wells 3 km inland will remain freshwater through 2045, assuming steady 2018 pumping rates, average rainfall, and zero sea-level rise. Which stress test best probes the model's key assumptions?",
      choices: [
        "Stress-test multi-year drought pumping spikes plus 0.3–0.6 m sea-level rise to track saltwater advance",
        "Convert coastal monitoring-well depths from meters to feet while holding 2018 pumping and oceans fixed",
        "Shorten the municipal projection horizon to 2026 so sea-level rise and drought cycles stay out of range",
      ],
      correct: 0,
    },
    show: {
      prompt: "A regional agency publishes a single deterministic 2040 wildfire-smoke forecast map using 12 km grid cells, historical 1990–2010 wind patterns, and constant timber fuel loads, concluding Valley Town will stay 'low smoke.' Which critique best identifies the forecast's assumption limits?",
      choices: [
        "Regional smoke forecasts are unreliable strictly because 12 km grid cells measure air temperature instead of PM2.5",
        "Frozen fuels, past winds, and coarse 12 km pixels miss canyon smoke pooling, dead-timber buildup, and wind spread",
        "Historical 1990–2010 wind patterns automatically overstate 2040 valley smoke risk by omitting recent street trees",
      ],
      correct: 1,
      rubric: {
        what: "critiquing physical geographic model forecasts by auditing assumptions, spatial resolution, boundary limits, and sensitivity ranges",
        notYet: "Accepts a single model output as exact fact or dismisses models entirely without linking conclusions to specific assumptions.",
        partly: "Identifies one simplifying assumption in a physical forecast, needing prompting to trace how sensitivity runs or resolution limits alter planning decisions.",
        yes: "Audits stationarity, frozen land-use/boundary assumptions, resolution limits, and unmodeled tail risks, distinguishing robust findings from assumption-sensitive ones.",
      },
    },
  },

  "aivo.geography.12.defend-project-position": {
    materials: "four-source project evidence dossiers, stakeholder trade-off matrices, and rebuttal planning sheets",
    stimulus:
      "Four-Source Project Dossier — Proposed 'Desert Sun' 400 MW Utility Solar & Transmission Facility\n• Source 1 (State Grid ISO Forecast): Replaces aging gas peaking units, avoiding ~520,000 t CO₂/yr and preventing summer peak blackouts for 140,000 regional homes.\n• Source 2 (USFWS Ecological Survey): Developer's preferred 1,100 ha undisturbed creosote-desert mesa bisects a critical desert-tortoise movement corridor; an alternative 950 ha retired-fallow farmland parcel 18 km west has zero tortoise habitat and an adjacent high-voltage substation (+8% upfront interconnection/grading cost).\n• Source 3 (Tribal Historic Preservation Office Testimony): Undisturbed mesa holds documented ancestral trail segments; the retired farmland site avoids recorded cultural sites.\n• Source 4 (County Economic Development Office): Either site yields ~380 construction jobs and $3.4 million/yr in county school-district property tax revenue.",
    teach:
      "Defending a position on a contested environmental project at the Grade 12 level goes far beyond binary 'build it / ban it' slogans. A persuasive geographic recommendation synthesizes evidence from all four sources, selects the spatially smartest path, and directly answers the strongest counterargument. In the Desert Sun dossier, approving the undisturbed mesa ignores severe ecological and cultural-heritage losses (Sources 2 and 3), while rejecting utility solar outright sacrifices 520,000 t CO₂/yr in emissions reductions, grid reliability for 140,000 homes, and $3.4M/yr in school revenues (Sources 1 and 4). Defending conditional approval on the retired-farmland brownfield 18 km west integrates all four sources and directly rebuts the developer's +8% cost objection by weighing modest upfront grading against avoided wildlife litigation delays and permanent cultural-site preservation.",
    guided: {
      prompt: "Synthesizing all four sources in the Desert Sun dossier, which position statement delivers the strongest evidence-based recommendation?",
      choices: [
        "Approve the undisturbed creosote mesa immediately because grid decarbonization overrides tortoise habitat and tribal trails",
        "Reject the entire 400 MW solar proposal countywide so neither desert mesa habitat nor retired farmland undergoes grading",
        "Approve the 400 MW array on the 950 ha retired farmland parcel, capturing grid and tax gains while sparing tortoises and trails",
      ],
      correct: 2,
      hint: "Look for the spatial option that captures Sources 1 and 4 while resolving the documented harms in Sources 2 and 3.",
    },
    practice: {
      prompt: "The solar developer raises the strongest objection against moving to the retired-farmland alternative: 'Interconnection and site grading raise upfront capital cost by 8%.' Which rebuttal best answers this objection using dossier evidence?",
      choices: [
        "The +8% capital outlay keeps $3.4M/yr taxes, 380 jobs, and CO₂ cuts while avoiding wildlife delays and cultural loss",
        "Upfront grading and substation costs on retired farmland are legally excluded from utility investment rate filings",
        "Retired agricultural parcels 18 km west receive twice the solar irradiance per hectare of undisturbed desert mesas",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each source from the Desert Sun dossier to the specific evidence domain it contributes to a multi-source defense.",
      pairs: [
        ["520,000 t CO₂ avoided and peak power for 140k homes", "Climate mitigation and grid reliability"],
        ["Tortoise corridor vs. zero-habitat fallow parcel", "Ecological impact and spatial alternative"],
        ["Documented ancestral trails on undisturbed mesa", "Cultural-heritage stewardship and equity"],
        ["380 construction jobs and $3.4M/yr school taxes", "Local fiscal and livelihood benefits"],
      ],
    },
    check: {
      prompt: "A classmate defends rejecting the mesa by citing only Source 2 (desert tortoise) and Source 3 (ancestral trails), never mentioning Sources 1 or 4. Why does that weaken the essay's persuasiveness before county commissioners?",
      choices: [
        "Federal wildlife corridor surveys and tribal heritage testimony carry zero formal standing in county hearings",
        "Ignoring Sources 1 and 4 leaves blackout, CO₂, and school-tax objections unanswered instead of showing the fix",
        "County zoning commissioners evaluate utility solar permits strictly on job counts while ignoring wildlife data",
      ],
      correct: 1,
    },
    reteach:
      "Use the 4-Source Synthesis Grid before writing any contested-project defense: list each source's core metric in four boxes (e.g., Climate/Technical, Ecological, Cultural/Equity, Economic). Next, ask if a spatial mitigation or alternative site resolves key conflicts. Finally, draft your recommendation in three crisp moves: (1) Clear position + spatial condition, (2) Evidence from all four sources linked directly to local facts, and (3) Steel-manned objection + your direct rebuttal showing why your option outperforms the rival choice.",
    transfer: {
      setting: "estuarine port dredging hearing",
      prompt: "A port proposes deepening its ship channel by 3 meters. Four sources show: (1) +$180M/yr regional trade capacity, (2) dredged sediment contains legacy industrial metals threatening estuarine oyster reefs unless placed in sealed upland containment (+$24M), (3) larger ships could raise diesel exhaust in portside neighborhoods unless shore-power hookups are required, and (4) rival ports threaten to capture regional exports without deeper drafts. Which conditional position best integrates all four sources?",
      choices: [
        "Approve open-water dredge dumping without shore power so the port secures trade gains fast and skips the $24M fee",
        "Halt all commercial maritime freight across the estuary permanently to eliminate diesel exhaust and channel dredging",
        "Approve deepening conditioned on sealed upland containment and mandatory shore power, keeping trade while guarding reefs",
      ],
      correct: 2,
    },
    show: {
      prompt: "Four sources evaluate a proposed lithium-brine plant in an arid basin: (1) supplies domestic EV battery minerals cutting transport emissions, (2) traditional open evaporation ponds consume 45% of local freshwater recharge, whereas Direct Lithium Extraction (DLE) reinjects 90% of brine at 12% higher capital cost, (3) Indigenous pastoralists rely on basin springs fed by that aquifer, and (4) royalty sharing funds local clinics. Which defended position best answers the strongest objection?",
      choices: [
        "Require closed-loop DLE reinjection, aquifer stop triggers, and clinic royalties—answering the +12% cost via permit durability and spring survival",
        "Approve open evaporation ponds right away because domestic EV battery supply eliminates any need to safeguard basin springs or pastoralist rights",
        "Reject lithium extraction under every technology while setting aside Sources 1 and 4 because battery minerals come exclusively from overseas mines",
      ],
      correct: 0,
      rubric: {
        what: "defending a position on a contested environmental project by integrating at least four sources and answering the strongest counterargument",
        notYet: "Takes a one-sided stance backed by only one or two sources while ignoring rival evidence and feasible spatial mitigations.",
        partly: "Synthesizes multiple sources to support a reasonable stance, needing prompting to steel-man and directly answer the strongest objection.",
        yes: "Integrates evidence across four distinct sources into a clear, spatially grounded recommendation and directly addresses the strongest counterargument with realistic trade-offs.",
      },
    },
  },

  "aivo.geography.12.defend-risk-argument": {
    materials: "multi-sphere hazard overlays (lithosphere, hydrosphere, atmosphere/biosphere) and infrastructure-cascade diagrams",
    stimulus:
      "Multi-System Physical Risk Dossier — Pacific Northwest Coastal Valley\n• Lithosphere (Tectonic & Slope): Cascadia Subduction Zone M9.0 rupture probability ~15% over 50 yrs; 62% of regional highway bridges built pre-1975; waterlogged clay hillslopes face severe earthquake-triggered landslide blockage.\n• Hydrosphere (Tsunami & Riverine): Near-field tsunami run-up reaches 12 m in coastal bay town (3,400 residents; ~20-minute warning window); winter atmospheric-river storms also flood 180 river-bottom parcels roughly every 5–10 years.\n• Atmosphere & Biosphere (Heat, Drought & Wildfire): Summer vapor-pressure deficit climbed 24% since 1985; heat-stressed conifer mortality elevates severe August wildfire and smoke risk across 28,000 ha of wildland-urban interface (9,500 residents affected every 5–8 years).",
    teach:
      "Defending an argument about a region's single highest-priority physical risk requires weaving evidence from at least three Earth systems—lithosphere, hydrosphere, atmosphere, and biosphere—and showing how hazards cascade across systems to threaten lives and lifelines. In this Pacific Northwest valley, two competing priorities stand out: a Cascadia M9.0 earthquake-tsunami-landslide cascade (lower 50-year probability at ~15%, yet catastrophic fatalities within 20 minutes plus severed pre-1975 bridges isolating the entire coast) versus recurring atmospheric-biosphere WUI wildfires (higher 5–8-year frequency affecting 9,500 residents). A compelling Grade 12 priority defense explicitly weighs recurrence interval, irreversible fatality potential, and cross-system cascading—proving why your chosen hazard demands first attention without pretending the secondary hazards vanish.",
    guided: {
      prompt: "To defend the Cascadia earthquake-tsunami sequence as the valley's top priority risk, how do lithosphere and hydrosphere evidence interact to amplify potential harm?",
      choices: [
        "Summer drought across timber stands drains coastal ocean trenches and triggers winter atmospheric-river floods",
        "Rupture drives a 12 m tsunami in 20 minutes while collapsing pre-1975 bridges and clay slopes needed to evacuate",
        "Heavy winter atmospheric-river rain prevents seismic landslides by washing loose clay off hills before rupture",
      ],
      correct: 1,
      hint: "Trace how shaking in the lithosphere interacts with tsunami waves in the hydrosphere and unstable slopes/bridges simultaneously.",
    },
    practice: {
      prompt: "Suppose another analyst argues that August WUI wildfire—not the Cascadia earthquake—deserves first priority for near-term municipal action. Which cross-system evidence chain best supports that competing priority argument?",
      choices: [
        "Coastal conifer stands occupy flat barrier sandbars beyond the reach of 20-minute near-field tsunami waves",
        "Dense summer wildfire smoke cools regional vapor-pressure deficit back to 1985 baselines within 48 hours",
        "Higher atmospheric drying (+24%) stresses 28,000 ha of conifers, hitting 9,500 residents every 5–8 years",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each hazard mechanism from the Pacific Northwest valley dossier into its primary Earth system.",
      pairs: [
        ["Subduction rupture shaking pre-1975 bridges and clay slopes", "Lithosphere"],
        ["12 m coastal tsunami run-up and winter river floods", "Hydrosphere"],
        ["+24% summer vapor-pressure deficit drying valley air", "Atmosphere"],
        ["Drought-stressed conifer mortality across 28,000 ha WUI", "Biosphere"],
      ],
    },
    check: {
      prompt: "Why does a priority risk argument that compares probability, fatality window, and multi-system cascades outperform one that simply says 'earthquakes are scarier than fires'?",
      choices: [
        "Explicit probabilities, warning times, exposure, and system cascades give verifiable criteria to rank budgets",
        "Listing all four Earth systems guarantees federal mitigation grants will lower regional earthquake probability",
        "Subjective public fear polls deliver greater precision than bridge-age inventories and tsunami run-up depths",
      ],
      correct: 0,
    },
    reteach:
      "Defend a regional priority risk using the 3-Sphere Cascade Rubric: (1) Map at least three Earth systems contributing evidence (e.g., Lithosphere terrain/faults + Hydrosphere water/surge + Atmosphere/Biosphere weather/fuels); (2) Trace at least one cross-system cascade (how System A triggers or worsens damage in System B, like fire stripping biosphere roots → winter hydrosphere debris flows); and (3) Explicitly compare your top risk against the runner-up on frequency, warning time, and catastrophic irreversibility.",
    transfer: {
      setting: "Mediterranean foothill hazard panel",
      prompt: "In a steep semi-arid Mediterranean basin, planners weigh multi-year drought + chaparral wildfire + post-fire winter rainstorms. Which statement accurately traces a three-system physical cascade explaining why post-fire debris flows pose an acute regional priority?",
      choices: [
        "Winter storms cool nearshore ocean currents, immediately regrowing burned chaparral roots before mudslides start",
        "Drought fuels biosphere chaparral fires that seal soils, letting winter rains sweep steep slopes into debris flows",
        "Lithosphere tectonic uplift shuts down atmospheric drought cycles whenever coastal scrub biomes burn completely",
      ],
      correct: 1,
    },
    show: {
      prompt: "A low-lying Pacific coral-atoll nation defends sea-level rise and marine heatwaves as its existential priority risk using data from three Earth systems. Which argument integrates hydrosphere, lithosphere, and biosphere evidence most rigorously?",
      choices: [
        "Upper atmospheric jet streams alone govern coral-atoll risk because limestone islands hold no freshwater lenses or living reefs",
        "Submarine volcanic eruptions pose the sole atoll threat because porous limestone rises faster than global oceans each decade",
        "Rising seas push salt into porous limestone freshwater lenses while marine heatwaves bleach coral reefs that buffer storm waves",
      ],
      correct: 2,
      rubric: {
        what: "defending a region's priority physical risk by linking quantitative evidence and cascading interactions across at least three Earth systems",
        notYet: "Names a single hazard from one Earth system without citing cross-system evidence or weighing severity against competing regional risks.",
        partly: "Draws evidence from two or three Earth systems accurately, needing prompting to trace cross-system cascades or weigh frequency versus catastrophic impact.",
        yes: "Synthesizes concrete evidence across at least three Earth systems, traces cascading harm to people and lifelines, and justifies risk prioritization against runner-up hazards.",
      },
    },
  },

  "aivo.geography.12.design-gis-workflow": {
    materials: "GIS model-builder flowcharts, CRS projection reference cards, and vector-operation syntax guides",
    stimulus:
      "Reproducible GIS Workflow Specification — Siting Mobile Stroke-Response Clinics (Metro County)\n• Spatial Question: Which residential census block groups have >20% adults aged 65+ AND lie outside a 12-minute drive of an existing stroke-certified hospital?\n• Input Datasets (to be standardized in NAD83 / UTM Zone 15N meters):\n  1. `hospitals_pts` (point layer with attribute `stroke_cert` = 'Yes'/'No')\n  2. `road_network` (topological street centerlines with speed limits & one-way rules)\n  3. `block_groups` (polygon layer with 12-char text `GEOID`) + `acs_age65.csv` (table with `GEOID`, `pop_total`, `pop_65plus`)\n• Target Output: Prioritized polygon layer `underserved_senior_bgs` ranked by `pop_65plus` inside uncovered areas.",
    teach:
      "A reproducible GIS workflow reads like a scientific recipe: any other analyst given your raw layers and step-by-step sequence should produce the exact same output map. Designing this workflow for Metro County's stroke clinics requires four disciplined operations in strict logical order: (1) Project all vector layers into a metric projected coordinate reference system (NAD83 / UTM Zone 15N) so distance and road speeds calculate accurately; (2) Attribute-filter `hospitals_pts` to `stroke_cert = 'Yes'` before running a 12-minute Network Service Area along `road_network` (network drive time reflects actual streets and barriers, unlike raw straight-line circles); (3) Perform a verified 1-to-1 join of `acs_age65.csv` to `block_groups` on `GEOID`, compute `pct_65plus`, and filter `pct_65plus > 20`; and (4) Erase (spatial difference) the 12-minute service polygons from the filtered senior block groups to isolate underserved areas.",
    guided: {
      prompt: "In the stroke-clinic GIS workflow, why must `hospitals_pts` be filtered to `stroke_cert = 'Yes'` BEFORE building the 12-minute network service areas?",
      choices: [
        "Unfiltered clinics would falsely mark nearby blocks as covered and erase real stroke gaps",
        "Network service-area algorithms fail to execute whenever point layers hold over five sites",
        "Filtering after Erase automatically upgrades non-stroke clinics into certified trauma hubs",
      ],
      correct: 0,
      hint: "Trace what happens in the final Erase step if non-stroke clinics accidentally generate 12-minute 'covered' polygons.",
    },
    practice: {
      prompt: "Why does Step 2 specify a 12-minute Network Service Area along `road_network` rather than a simple 10-kilometer Euclidean Buffer circle around each stroke hospital?",
      choices: [
        "Euclidean buffers operate strictly on census polygon layers and cannot run on hospital point data",
        "Network analysis models real roads, rivers, one-way rules, and speeds governing ambulance travel",
        "Euclidean buffers strip joined census age attributes automatically wherever two circles intersect",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Order and match each GIS operation in the Metro County stroke-clinic workflow to its exact spatial transformation.",
      pairs: [
        ["Reproject layers to NAD83 / UTM Zone 15N", "Standardizes coordinates into metric planar units"],
        ["Select `stroke_cert = 'Yes'` + Network Service Area", "Generates realistic 12-minute ambulance coverage polygons"],
        ["Join `acs_age65.csv` on `GEOID` + filter `pct_65plus > 20`", "Identifies high-senior residential block groups"],
        ["Erase 12-min service polygons from high-senior polygons", "Outputs underserved block-group areas outside coverage"],
      ],
    },
    check: {
      prompt: "Suppose an analyst uses Intersect instead of Erase in Step 4 between the high-senior block groups and the 12-minute service polygons. What exact error appears in the output map?",
      choices: [
        "The output layer deletes all road centerlines and converts census polygons into unprojected latitude/longitude points",
        "The output map highlights rural farmland with zero residents instead of urban hospital districts",
        "Intersect returns areas ALREADY inside the 12-minute coverage zone—the exact opposite of the underserved gaps requested",
      ],
      correct: 2,
    },
    reteach:
      "Design any GIS workflow with the I–P–O–V blueprint: Inputs (exact layers, geometry types, and projected CRS), Preparation (reproject, clean attribute joins, attribute filters), Operations (named spatial tools in exact order: Buffer/Service Area, Overlay/Intersect/Erase, Raster Reclassify), and Verification (check CRS units, row counts, and whether the final output directly answers the spatial question—covered vs. uncovered!). Writing down exact field names and tool order guarantees reproducibility.",
    transfer: {
      setting: "urban stormwater GIS lab",
      prompt: "A city hydrologist asks: 'Which public parcels are suitable for bioswale rain gardens—requiring terrain slope < 8%, impervious cover > 60%, sandy-loam soil (Hydrologic Group A/B), and at least 10 meters clear of buried gas mains?' Which reproducible GIS workflow produces the exact candidate sites?",
      choices: [
        "Project to metric CRS → reclassify DEM slope (<8%) → intersect impervious (>60%) & soil A/B → buffer gas 10 m → Erase buffer",
        "Keep WGS84 geographic degrees → draw 10-degree buffers around gas mains → Union all soil and slope layers with no filtering",
        "Join soil-infiltration tables to gas polylines → compute a 12-minute drive area → export raw elevation pixels as site polygons",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review a colleague's GIS plan for finding low-income tracts outside a 10-minute walk of public parks: '1. Keep layers in unprojected WGS84 degrees; 2. Draw 0.8-unit buffers around all city buildings; 3. Intersect with census tracts; 4. Export map.' Which diagnosis pinpoints the workflow's fatal breaks and specifies the valid fix?",
      choices: [
        "The sequence is sound except Step 4 needs brighter green cartography so unprojected WGS84 degree buffers render as true circles",
        "Fix four breaks: project to metric CRS, filter low-income tracts, build 10-min walk sheds from parks (not buildings), and Erase",
        "Step 2 produces accurate park-access sheds if the 0.8-degree buffer expands to 80 degrees and intersects highway exits instead",
      ],
      correct: 1,
      rubric: {
        what: "designing a reproducible GIS workflow specifying projected CRS, input layers, ordered spatial operations, and expected output",
        notYet: "Lists broad topics or unsequenced map layers without naming coordinate standards, filtering steps, or appropriate spatial operations.",
        partly: "Selects mostly relevant layers and operations, needing prompting to correct step ordering, projected CRS units, or Erase vs. Intersect logic.",
        yes: "Specifies exact projected input layers, cleaned joins, attribute filters, ordered network/overlay operations, and verifiable output matching the spatial question.",
      },
    },
  },

  "aivo.geography.12.design-sustainability-plan": {
    materials: "municipal baseline dashboards, SMART-milestone planning matrices, and verification-protocol cards",
    stimulus:
      "Community Sustainability Baseline — Riverbend City (Pop. 115,000; 2025 Audit)\n• Mobility & Emissions: 74% single-occupancy vehicle (SOV) commute share | 14% transit/bike/walk | 12% carpool.\n• Canopy & Stormwater: 21% citywide tree canopy, but only 9% in Westside heat-island tracts | 18 combined-sewer overflow (CSO) storm events/yr.\n• Solid Waste: 32% landfill diversion rate | Food and organic waste accounts for 38% of landfilled tonnage.",
    teach:
      "A credible community sustainability plan transforms broad environmental wishes into an accountable spatial management system with four locked gears: (1) an empirical Baseline tied to real places, (2) a quantified, time-bound Target, (3) a concrete Action with an identifiable owner and budget lever, and (4) an independent Verification Metric that measures progress objectively. For Riverbend City, writing 'plant more trees soon' is unmeasurable and risks planting saplings only in already leafy parks. By contrast, setting a milestone to 'lift Westside tract canopy from 9% to 20% by 2032 through 2,400 native street-tree plantings/year plus residential maintenance stipends, verified via biennial aerial LiDAR canopy mapping' targets the documented heat disparity, names the exact policy lever, and guarantees verifiable accountability.",
    guided: {
      prompt: "Using Riverbend City's 2025 baseline audit, which solid-waste plan entry links baseline, quantified target, concrete action, and measurable verification properly?",
      choices: [
        "Inspire greener residential trash habits citywide by hanging motivational recycling posters inside municipal lobbies",
        "Declare 100% zero municipal landfill waste by next spring without monitoring residential or grocery hauling tonnage",
        "Lift diversion from 32% to 55% by 2030 via curbside organics and grocer composting, verified by scale-house tonnage",
      ],
      correct: 2,
      hint: "Notice that food/organic waste makes up 38% of landfilled tonnage—check which plan links that exact baseline to a time-bound number, an actionable policy, and a real measurement tool.",
    },
    practice: {
      prompt: "Why does setting Riverbend's canopy target specifically on Westside tracts (9% → 20% by 2032) outperform a purely citywide target (21% → 26%)?",
      choices: [
        "Citywide averages could be met by planting only in leafy hills, leaving Westside stuck at 9% canopy",
        "Aerial LiDAR canopy flights can only scan tree cover inside one neighborhood quadrant per fiscal year",
        "Lower Westside rainfall makes calculating an overall citywide canopy percentage mathematically invalid",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each component of Riverbend City's sustainability architecture to its role in measurable plan design.",
      pairs: [
        ["18 combined-sewer overflow events/yr in 2025", "Quantified baseline condition"],
        ["Cut CSO events to ≤6/yr by 2031", "Time-bound outcome target"],
        ["Install 40 street bioswales + green-roof rebates", "Assigned municipal implementation action"],
        ["Continuous outfall flow-sensor logs published yearly", "Independent progress verification metric"],
      ],
    },
    check: {
      prompt: "A city committee proposes measuring transit sustainability strictly by 'number of brochures mailed about bus routes' rather than commuting mode share and ridership counts. What monitoring error does that introduce?",
      choices: [
        "Mailing paper bus brochures directly increases combined-sewer overflows along municipal storm drains",
        "It tracks effort output (mailings) rather than real environmental outcomes (shifting 74% SOV trips)",
        "Commuter mode-share surveys violate census privacy law whenever city transit ridership exceeds 14%",
      ],
      correct: 1,
    },
    reteach:
      "Check every row of a community sustainability plan against the B–T–A–V lock: Baseline (exact starting number and neighborhood), Target (specific numeric milestone + year), Action (who builds, regulates, or funds what?), and Verification (independent measurement that cannot be gamed—like LiDAR canopy scans, landfill scale logs, metered water draw, or census mode share). If any of the four gears is missing—or if Verification measures effort instead of real-world outcomes—tighten the row before adopting the plan.",
    transfer: {
      setting: "agricultural basin water board",
      prompt: "An arid farming valley loses 120 million m³/yr of net groundwater overdraft (water table dropping 0.9 m/yr). Which sustainability-plan milestone best translates this priority into accountable action?",
      choices: [
        "Post voluntary 'Save Our Valley Water' billboards along state highways with zero metered pumping audits",
        "Halt all irrigated valley agriculture immediately next month without transition funds or well telemetry",
        "Cut overdraft from 120M to ≤20M m³ by 2035 via metered caps and recharge, audited by wells and GRACE",
      ],
      correct: 2,
    },
    show: {
      prompt: "Riverbend City aims to lower its 74% single-occupancy vehicle share while protecting low-income commuter access. Which plan element demonstrates complete B–T–A–V rigor?",
      choices: [
        "Cut SOV share from 74% to 60% by 2032 via 10-min BRT, bike lanes, and low-income passes, audited by ACS and fareboxes",
        "Pledge a cleaner, friendlier commuting network over the next decade funded whenever surplus road taxes accumulate",
        "Expand municipal parking decks downtown to smooth car traffic while hoping solo driving declines voluntarily over time",
      ],
      correct: 0,
      rubric: {
        what: "designing a community sustainability plan aligning quantified baselines, spatial equity targets, concrete policy actions, and outcome verification",
        notYet: "Offers aspirational environmental slogans without baselines, numeric milestones, responsible actions, or verifiable progress metrics.",
        partly: "Sets a clear quantified target linked to an action, needing prompting to address spatial equity or replace activity counts with outcome verification.",
        yes: "Constructs an accountable plan pairing disaggregated baselines with time-bound targets, concrete funding/policy levers, and independent outcome metrics.",
      },
    },
  },

  "aivo.geography.12.evaluate-global-agreement": {
    materials: "international environmental treaty matrices, NDC emissions-gap charts, and compliance-mechanism briefs",
    stimulus:
      "International Environmental Agreement Comparative Evaluation — Paris Agreement (2015) vs. Kigali Amendment (2016)\n• Kigali Amendment to the Montreal Protocol (HFC Phase-Down): Legally binding step-down schedules differentiated by development tier; backed by the Multilateral Fund providing upfront finance and cooling-tech transfer to developing states plus trade restrictions on non-parties; >98% reporting compliance.\n• Paris Agreement (Global Greenhouse-Gas Mitigation): Near-universal participation (195 parties) via self-set Nationally Determined Contributions (NDCs) and a 5-year Global Stocktake transparency review ('ratchet' mechanism); however, emission pledges carry no binding trade or financial sanctions, combined 2024 NDCs still project ~2.6–2.8 °C warming versus the 1.5–2.0 °C goal, and climate-finance transfers lag developing-country adaptation needs.",
    teach:
      "Evaluating an international environmental agreement means looking beyond celebratory signing ceremonies to inspect its institutional design: participation breadth, legal bindingness, independent verification, equity financing, and compliance incentives. Comparing the Kigali Amendment and the Paris Agreement exposes the core trade-off of global environmental governance. Paris achieved near-universal ratification (195 parties) by allowing self-determined pledges (NDCs), yet without binding sector enforcement or dependable climate-finance disbursements, aggregate pledges remain roughly 1 °C off the treaty's temperature target. By contrast, Kigali succeeded in phasing down hydrofluorocarbons by pairing clear binding timetables with Multilateral Fund technology financing and trade sanctions on non-compliant imports. Proposing a realistic treaty upgrade—such as verified satellite emissions monitoring coupled with binding climate-finance triggers or clean-tech trade clubs—strengthens institutional performance without assuming a non-existent world police force.",
    guided: {
      prompt: "Comparing the Paris Agreement and the Kigali Amendment in the dossier, which design feature explains why Kigali achieved high compliance without alienating developing economies?",
      choices: [
        "Kigali permanently exempted developing states from all national refrigerant reporting and cooling audits",
        "Kigali paired binding tiered schedules with Multilateral Fund grants/tech transfer and non-party trade rules",
        "Kigali relied solely on voluntary corporate cooling pledges with no statutory national reporting timelines",
      ],
      correct: 1,
      hint: "Examine the three institutional tools listed under the Kigali Amendment—especially how it balanced binding duties with support.",
    },
    practice: {
      prompt: "Why do global environmental geographers view the Paris Agreement's 195-party ratification rate as necessary but insufficient evidence of treaty effectiveness?",
      choices: [
        "Broad treaty ratification automatically blocks countries from updating national pledges every five years",
        "High global ratification counts primarily reflect small island states while excluding industrial nations",
        "Self-set pledges lack binding compliance penalties and track ~2.6–2.8 °C versus the 1.5–2.0 °C target",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each international treaty design mechanism to its primary governance effect.",
      pairs: [
        ["5-year Global Stocktake transparency review", "Exposes ambition gaps and builds diplomatic pressure"],
        ["Multilateral Fund technology and finance grants", "Enables developing-country compliance equitably"],
        ["Border trade restrictions on non-compliant goods", "Creates economic leverage against free-riding"],
        ["Voluntary self-set pledges without penalties", "Maximizes initial sign-ons but risks weak ambition"],
      ],
    },
    check: {
      prompt: "A student proposes 'improving the Paris Agreement by having the UN arrest leaders whose countries miss pledges.' Why does a policy analyst recommend sectoral trade standards and verifiable climate-finance compacts instead?",
      choices: [
        "Since sovereign states reject criminal arrest under climate pacts, realistic design uses trade rules, finance, and satellites",
        "Because international climate law already authorizes the UN Security Council to levy personal fines on cabinet ministers",
        "Because sectoral clean-tech standards and satellite monitoring operate without any participation from sovereign governments",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any international environmental pact using the 4-P Governance Audit: Participation (who signed?), Precision (are targets concrete and time-bound?), Proof (is monitoring independent—like satellites and inventories—or strictly self-reported?), and Payoffs/Penalties (does the pact finance capacity in lower-income states and deter free-riders through trade or aid rules?). When recommending one improvement, target the weakest P with a mechanism proven to work among sovereign states.",
    transfer: {
      setting: "high-seas biodiversity forum",
      prompt: "Under the UN High Seas Treaty (BBNJ), nations agreed to create marine protected areas covering 30% of international waters by 2030, yet many coastal developing states lack patrol vessels and satellite-tracking budgets to monitor distant-water illegal fishing fleets. Which single institutional upgrade best strengthens compliance?",
      choices: [
        "Cancel the 30% marine protection goal so distant-water fleets can harvest freely beyond coastal zones",
        "Pair open AIS/radar satellite tracking with a compliance fund and port landing bans on unverified fish",
        "Depend strictly on voluntary yearly letters from fishing firms confirming ships avoided marine zones",
      ],
      correct: 1,
    },
    show: {
      prompt: "An international treaty to cut transboundary methane emissions achieves 110 ratifications, yet five years later independent satellite inversions reveal global methane rose 4% because countries relied on outdated self-estimates and low-income producers lacked leak-repair financing. Which evaluation and proposed improvement is strongest?",
      choices: [
        "The treaty succeeded globally because 110 national ratifications surpass half of United Nations members across continents",
        "Dissolve the pact immediately because multilateral environmental treaties can never alter industrial energy emissions",
        "Self-estimates and unfunded gaps hurt outcomes; add satellite leak audits tied to repair grants and clean-gas import rules",
      ],
      correct: 2,
      rubric: {
        what: "evaluating an international environmental agreement's institutional design and track record and proposing a feasible structural improvement",
        notYet: "Judges a global pact solely on ratification count or proposes unrealistic enforcement unconnected to sovereign-state mechanisms.",
        partly: "Identifies one strength and one compliance gap in a treaty accurately, needing prompting to match a realistic institutional reform.",
        yes: "Evaluates participation, monitoring, financing, and incentive design against empirical track records and defends a realistic, targeted institutional improvement.",
      },
    },
  },

  "aivo.geography.12.forecast-region-futures": {
    materials: "20-year regional trend dossiers, aquifer-depletion charts, and branching-scenario matrices",
    stimulus:
      "20-Year Regional Trajectory Dossier — High Plains Aquifer Agricultural Belt (2025–2045)\n• Observed 2005–2025 Trends: Saturated aquifer thickness declined 0.6 m/yr across southern sub-basins (putting 35% of irrigation wells on pace to turn uneconomic by 2040); summer frost-free season lengthened +11 days; utility wind/solar land-lease revenue climbed +310%; rural K–12 school enrollment declined −14%.\n• Branch A (Business-as-Usual Pumping): Uncapped irrigation depletes southern wells rapidly, shrinking irrigated corn area −40% after 2038, accelerating farm consolidation and town population decline.\n• Branch B (Managed Transition & Diversification): Local groundwater-conservation districts adopt binding −25% pumping allocations, growers pivot toward drought-tolerant sorghum/winter wheat, and county wind-energy tax revenues fund rural clinics and broadband—extending aquifer usability past 2060.",
    teach:
      "Forecasting a region's 20-year future is disciplined conditional projection—never a single guaranteed fate. Grounding every claim in multi-decade empirical baselines anchors the trajectory: in the High Plains belt, 0.6 m/yr aquifer drawdown, +11 frost-free days, +310% renewable lease growth, and −14% school enrollment establish the physical and demographic momentum already underway. Because human policy choices and external shocks can bend that momentum, rigorous regional forecasters construct at least two structured branches—such as Business-as-Usual Pumping versus Managed Conservation and Energy Diversification—and explicitly name the inflection drivers (crop prices, conservation-district caps, or federal farm-bill subsidies) that would pivot the region from one path onto the other.",
    guided: {
      prompt: "Using the High Plains dossier, which 2045 forecast claim is directly grounded in observed 2005–2025 trend data?",
      choices: [
        "Uncapped 0.6 m/yr drawdown puts ~35% of southern wells at risk by 2040, forcing shifts out of corn",
        "Southern High Plains aquifers will recharge fully by 2035 because longer frost-free summers raise snowmelt",
        "Rural K–12 school rolls will double by 2040 because farm consolidation multiplies small family holdings",
      ],
      correct: 0,
      hint: "Trace the observed 0.6 m/yr drawdown and 35% well-depletion metric straight forward into the 2040s.",
    },
    practice: {
      prompt: "In the High Plains forecast, what role do binding groundwater-district pumping caps and county wind-energy tax revenues play in comparing Branch A and Branch B?",
      choices: [
        "They demonstrate that physical climate trends exert zero lasting influence on semi-arid farm towns",
        "They act as institutional inflection drivers capable of shifting the region off depletion inertia",
        "They guarantee that irrigated corn acreage will expand 40% above 2025 levels in southern basins",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each statement from the High Plains 2025–2045 dossier by its role in conditional regional forecasting.",
      pairs: [
        ["Aquifer declined 0.6 m/yr and school rolls fell −14%", "Observed multi-decade baseline trend"],
        ["Uncapped pumping cuts irrigated corn −40% after 2038", "Business-as-usual projected branch"],
        ["Binding −25% caps + drought crops extend aquifer past 2060", "Managed-policy alternative branch"],
        ["Sharp spike or drop in federal conservation-reserve funding", "External inflection driver shifting paths"],
      ],
    },
    check: {
      prompt: "A classmate submits a 2045 High Plains forecast declaring with 100% certainty: 'Every town in the region will become an abandoned ghost town by 2045.' Which two empirical facts from the dossier challenge that deterministic claim?",
      choices: [
        "Aquifer drawdown already reversed completely and rural K–12 school enrollment rose +14% from 2005 to 2025",
        "High Plains farm cooperatives can easily pump Gulf of Mexico water uphill across plains at minimal cost",
        "Surging +310% renewable leases and proven dryland-crop transitions offer realistic paths stabilizing towns",
      ],
      correct: 2,
    },
    reteach:
      "Write every 20-year regional forecast using the T–B–P structure: Trends (cite 3–4 concrete 10–20-year data trends across environment, economy, and demography), Branches (sketch a realistic continuation path AND a plausible adaptation/disruption path), and Pivots (name the specific policy decisions, resource thresholds, or global price shocks that determine which branch unfolds). Grounded forecasts distinguish high-confidence inertia (like depleting aquifers or aging populations) from genuinely open policy forks.",
    transfer: {
      setting: "Arctic maritime policy forecast",
      prompt: "Over 2005–2025, Arctic September sea ice shrank ~12%/decade, summer shipping transits tripled, and coastal permafrost thaw damaged 22% of northern airstrips and pipelines. Forecasting the Arctic corridor to 2045, which statement pairs grounded trends with a credible inflection factor?",
      choices: [
        "Summer sea shipping will likely grow through 2045 while permafrost thaw strains ports, with polar insurance or Indigenous compacts steering routes",
        "Complete loss of Arctic winter ice by 2030 will replace the Panama Canal entirely while halting all coastal permafrost subsidence across northern ports",
        "Because 2005–2025 records reveal zero lasting Arctic sea-ice retreat, polar freight volumes will remain frozen at 1990 baselines through 2045",
      ],
      correct: 0,
    },
    show: {
      prompt: "A coastal river delta shows 20-year trends of +4 mm/yr relative sea-level rise, −30% upstream sediment delivery due to new dams, and +65% growth in aquaculture exports alongside rising saltwater intrusion into rice paddies. Which 2045 regional forecast best satisfies Grade 12 forecasting standards?",
      choices: [
        "By 2045, the entire coastal delta will transform into an arid alpine desert because commercial shrimp exports pump ocean water out of regional estuaries",
        "By 2045, sediment loss and sea rise will push salinity inland—shrinking rice and growing aquaculture unless dam flushing and mangrove polders intervene",
        "By 2045, freshwater rice paddies will expand seaward naturally because coastal resort towers and seawalls stabilize subsiding river-delta mud plains",
      ],
      correct: 1,
      rubric: {
        what: "forecasting 20-year regional trajectories grounded in empirical trends while identifying conditional inflection drivers",
        notYet: "Makes speculative single-line predictions unconnected to observed multi-decade trends or ignores factors that could alter the trajectory.",
        partly: "Extends current physical or demographic trends coherently over 20 years, needing prompting to articulate alternative branches or pivot drivers.",
        yes: "Anchors 20-year projections tightly to documented environmental, economic, and demographic trends while specifying concrete policy or market pivots that branch outcomes.",
      },
    },
  },

  "aivo.geography.12.forecast-urban-futures": {
    materials: "metro age-cohort pyramids, housing-permit spatial maps, and mid-century urban scenario worksheets",
    stimulus:
      "Mid-Century Metro Outlook (2025–2050) — Suncrest Metropolitan Statistical Area (Pop. 2.1 Million)\n• Demographic Drivers: Working-age net domestic in-migration (+28,000/yr) supplies 68% of growth; natural increase (births minus deaths) fell from +14,000/yr (2010) to +5,200/yr (2024); residents aged 65+ projected to climb from 15% (2025) to 24% (2050).\n• Economic & Spatial Structure: 62% of recent job expansion clusters in healthcare, logistics, and semiconductor fabrication along the northern ring road; 78% of new housing permits are low-density fringe single-family lots, pushing median home-price-to-income ratio from 3.4 to 5.8 and extending peak commute times +19%.\n• Resource & Policy Constraints: Regional river compact caps new suburban water hookups after 2034 unless infill water-recycling and compact zoning cut per-household outdoor use by 30%.",
    teach:
      "Forecasting a metropolitan area to mid-century means linking demographic engines (migration, natural increase, and age-cohort shifts) directly to economic geography and physical infrastructure limits. In Suncrest MSA, continuing toward 2.9 million residents by 2050 is NOT automatic: because natural increase has already slowed to +5,200/yr, future growth depends overwhelmingly on sustaining +28,000/yr net in-migration. Yet fringe-only single-family zoning (78% of permits) is simultaneously pushing home prices to 5.8× income, lengthening ring-road commutes +19%, and colliding with a 2034 regional water cap. Meanwhile, the 65+ cohort will climb from 15% to 24% regardless of migration, reshaping healthcare and accessible transit needs. Building a conditional metro outlook explicitly links demographic and economic data to the zoning, housing, and water choices that will steer 2050 outcomes.",
    guided: {
      prompt: "Based on the Suncrest MSA dataset, why is sustained population growth toward 2.9 million by 2050 highly sensitive to housing affordability and water policy?",
      choices: [
        "High annual natural increase (+14,000/yr) guarantees sustained metro growth even if net in-migration hits zero",
        "Semiconductor and healthcare employers are legally barred from hiring staff living inside compact infill homes",
        "With 68% of growth from migration and slower births, 5.8× prices and the 2034 water cap could curb newcomers",
      ],
      correct: 2,
      hint: "Compare the two sources of population growth (in-migration vs. natural increase) against the housing-price ratio and 2034 water cap.",
    },
    practice: {
      prompt: "Which demographic shift in Suncrest MSA is largely 'baked in' by existing age cohorts—requiring municipal adaptation by 2050 even under slower-growth scenarios?",
      choices: [
        "Rising 65+ share (15% to 24%), lifting demand for accessible transit, infill homes, and healthcare",
        "An immediate doubling of public elementary enrollments across outer-fringe single-family subdivisions",
        "Complete disappearance of regional healthcare and logistics hiring along the northern freeway ring",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Suncrest MSA trend to the mid-century spatial consequence it implies if current policies persist unchanged.",
      pairs: [
        ["78% fringe single-family permits + northern job ring", "Auto congestion (+19% commute) and jobs-housing mismatch"],
        ["Home-price-to-income ratio rising from 3.4 to 5.8", "Risk of slower working-age in-migration"],
        ["65+ cohort rising from 15% to 24% by 2050", "Higher demand for eldercare and walkable transit access"],
        ["2034 water cap requiring −30% outdoor use", "Binding physical limit favoring compact water-wise infill"],
      ],
    },
    check: {
      prompt: "An urban planner writes a 2050 Suncrest outlook assuming constant 2024 in-migration (+28,000/yr) while ignoring the 2034 water compact and 5.8× home prices. How should a reviewer strengthen that outlook?",
      choices: [
        "Replace current census migration tables with historic 1950 streetcar maps so projected growth stays smooth",
        "Add conditional branches comparing compact water-wise infill against water-capped sprawl and slower growth",
        "Omit the 65+ age-cohort projections because older residents exert minimal impact on transit or healthcare",
      ],
      correct: 1,
    },
    reteach:
      "Forecast any metro area to mid-century with the 3-Engine Dashboard: (1) Demography (natural increase + migration + aging cohorts), (2) Jobs–Housing Spatial Fit (where are jobs clustering versus where are permits built, and what happens to prices and commutes?), and (3) Infrastructure & Ecological Ceilings (water, transit capacity, flood/heat exposure). Always separate high-certainty demographic momentum (aging cohorts already alive today) from conditional paths governed by zoning, affordability, and resource rules.",
    transfer: {
      setting: "post-industrial metro planning summit",
      prompt: "An East Asian manufacturing metro (pop. 1.6 million) records low fertility (1.05 births/woman), net youth out-migration to the national capital, 31% of residents already aged 65+, and high-speed rail linking its downtown core to national markets. Which 2050 urban forecast is best supported by these demographic and economic conditions?",
      choices: [
        "Rapid low-density suburban sprawl will expand highway beltways 40% to serve surging young-family car commuters across outer counties",
        "Total metro population will double before 2050 strictly through natural birth surpluses despite steady youth departures to the capital",
        "Population will likely shrink and age, favoring compact rail-hub reuse and eldercare unless migration or remote work lifts youth retention",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate three 2050 forecasts for Harbor City (pop. 1.4M; strong port/biotech job growth, shrinking birth rates, severe coastal flood exposure on east docks, tight greenbelt limiting outward sprawl). Which outlook integrates demographic, economic, and spatial conditions most rigorously?",
      choices: [
        "Port and biotech jobs can lift growth toward ~1.65M if upland infill and elevated docks proceed; stalled housing or flood insurance spikes would curb migration",
        "Harbor City will automatically hit 3.0 million residents by 2050 because coastal port metros double every quarter-century regardless of flood risk or greenbelts",
        "Because local birth rates dipped slightly, Harbor City will shed 100% of its port and biotech workforce within one decade and revert to low-density farmland",
      ],
      correct: 0,
      rubric: {
        what: "forecasting mid-century metropolitan change grounded in demographic cohorts, economic structure, land-use constraints, and explicit conditions",
        notYet: "Projects linear city growth or decline from a single headline statistic without integrating demographic cohorts, jobs-housing balance, or resource constraints.",
        partly: "Connects demographic and job trends accurately to 2050 urban form, needing prompting to specify conditions or constraints that could alter the path.",
        yes: "Synthesizes migration, age-cohort inertia, economic clustering, housing affordability, and infrastructure ceilings into a conditional mid-century metro outlook.",
      },
    },
  },

  "aivo.geography.12.judge-cooperation-case": {
    materials: "transboundary treaty case profiles, dispute-resolution flowcharts, and institutional-durability rubrics",
    stimulus:
      "International Cooperation Case Study — Indus Waters Treaty (1960, India & Pakistan) vs. Fragile Basin Pacts\n• Institutional Architecture (Indus Waters Treaty): Divided six basin rivers clearly (three eastern rivers to India, three western rivers to Pakistan with strict non-consumptive run-of-river hydropower design limits for upstream India); launched with World Bank technical mediation and transition funding; established a Permanent Indus Commission for mandatory annual hydrological data exchange and a tiered dispute ladder (Commission → Neutral Expert → Court of Arbitration).\n• 60+ Year Track Record & Emerging Stress: Survived three major wars and decades of bilateral tension because both sides gained predictable allocations and clear technical remedies. However, Himalayan glacier retreat, surging irrigation/energy demand, and disagreements over which dispute tier to invoke now test static 1960 volume formulas that lack climate-variability clauses.",
    teach:
      "Why do some cross-border resource agreements survive wars while others collapse during their first dry summer? Judging an international cooperation case requires dissecting both incentives (what each partner concretely gains by complying) and institutional machinery (how flows are measured and how disputes are settled before escalating into crisis). The 1960 Indus Waters Treaty endured over six decades across three wars because clear physical allocations, upfront World Bank infrastructure financing, mandatory Permanent Commission data exchange, and a tiered technical arbitration ladder kept water engineering insulated from broader political conflict. Yet honest case evaluation also spots emerging cracks: static 1960 flow rules did not anticipate 21st-century glacier retreat or groundwater depletion, showing why enduring treaties need adaptive climate clauses alongside dispute mechanisms.",
    guided: {
      prompt: "According to the Indus Waters Treaty case study, which institutional features best explain why the pact held together through three major wars between India and Pakistan?",
      choices: [
        "Complete absence of hydrological gauging or technical contact between upstream and downstream river engineers",
        "Clear allocations, World Bank launch funding, mandatory data exchange, and a tiered technical dispute ladder",
        "Unilateral military administration of all six Himalayan tributaries by a permanent UN peacekeeping force",
      ],
      correct: 1,
      hint: "Look closely at the Institutional Architecture bullet to identify the combination of shared incentives and structured technical mechanisms.",
    },
    practice: {
      prompt: "What structural limitation now threatens the long-term durability of the 1960 Indus Waters Treaty even though its historic dispute machinery proved unusually resilient?",
      choices: [
        "The original 1960 treaty text forgot to specify which rivers lay in the eastern versus western basin",
        "World Bank transition grants required both riparian countries to abolish irrigated farming permanently",
        "Static 1960 quotas lack climate-variability clauses for glacier retreat, shifting monsoons, and demand",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each design attribute of a transboundary agreement by whether it strengthens treaty endurance or increases breakdown risk.",
      pairs: [
        ["Mandatory real-time streamgauge data exchange", "Strengthens trust and endurance"],
        ["Tiered Neutral Expert and arbitration dispute ladder", "Strengthens peaceful conflict resolution"],
        ["Static fixed-volume quotas with zero drought triggers", "Increases climate-stress friction"],
        ["Unverified upstream metering with no joint commission", "Increases noncompliance and breakdown risk"],
      ],
    },
    check: {
      prompt: "A student argues that transboundary river treaties endure ONLY when neighboring countries are already close political allies. How does the Indus Waters Treaty case disprove that generalization?",
      choices: [
        "India and Pakistan kept complying across three wars, showing mutual stakes and technical rules outlast rivalry",
        "India and Pakistan maintained zero border conflicts from 1960 to 2020, confirming political alliance drove compliance",
        "The Indus Waters Treaty actually collapsed completely in 1965 and never resumed annual hydrologic data sharing",
      ],
      correct: 0,
    },
    reteach:
      "Judge any international cooperation case with the I–M–A–F durability test: Incentives (do ALL partners gain tangible benefits—water security, flood protection, power, or financing?), Monitoring (is hydrological or emissions data shared transparently and independently verifiable?), Arbitration (is there a step-by-step technical path to resolve disputes before politics hijack them?), and Flexibility (can quotas adjust proportionally during droughts or climate shifts?). Strong pacts score high across all four; failing pacts almost always break on missing verification, one-sided gains, or rigid rules.",
    transfer: {
      setting: "European watershed governance review",
      prompt: "After severe 1970s industrial chemical spills turned the Rhine River ecologically dead, Switzerland, France, Germany, and the Netherlands strengthened the International Commission for the Protection of the Rhine (ICPR) with continuous cross-border alarm stations, binding EU water-quality directives, and shared municipal drinking-water restoration targets—restoring salmon runs by the 2000s. Why did this cooperation succeed?",
      choices: [
        "Only the Netherlands depended on Rhine river flows, allowing upstream states to ignore chemical rules",
        "Shared drinking-water stakes paired with real-time alert stations and binding EU water enforcement",
        "Alpine headwater glaciers vanished in the 1980s, forcing all upper-Rhine chemical plants to relocate",
      ],
      correct: 1,
    },
    show: {
      prompt: "Three neighboring states signed a brief 2012 transboundary aquifer memo pledging 'fair groundwater sharing,' yet the pact stalled by 2022 after upstream agricultural cities doubled deep-well pumping while refusing well metering, and downstream border towns lacked any joint commission or arbitration body to challenge the drawdown. Which case diagnosis identifies the root causes of failure and the most durable fix?",
      choices: [
        "Deep transboundary groundwater aquifers can never be managed internationally because underground water tables do not respond to pumping caps",
        "The 2012 groundwater memo collapsed strictly because signatory governments omitted coastal container shipping lanes from their aquifer rules",
        "Vague text, unmetered pumping, and no arbitration caused failure; fix with joint metering, percentage drought caps, recharge funds, and arbitration",
      ],
      correct: 2,
      rubric: {
        what: "evaluating why international geographic cooperation endures or breaks down based on partner incentives, monitoring, arbitration, and climate adaptability",
        notYet: "Attributes treaty success or breakdown solely to general goodwill or hostility without analyzing institutional incentives or dispute rules.",
        partly: "Identifies one institutional strength or weakness accurately, needing prompting to connect monitoring, mutual gains, and adaptive flexibility together.",
        yes: "Judges cross-border cooperation systematically by analyzing reciprocal benefits, transparent data verification, dispute-resolution design, and adaptive capacity under environmental change.",
      },
    },
  },

  "aivo.geography.12.present-spatial-findings": {
    materials: "traceable map-and-table brief templates, colorblind-safe legend guides, and accessible verbal-summary checklists",
    stimulus:
      "Traceable Spatial Presentation Audit — Metro Maternal-Care Access Study (2025)\n• Source Map M-1: 15-minute public-transit isochrones around all 9 county obstetric clinics (colorblind-safe sequential palette + bold boundary patterns).\n• Source Table T-2 (42 Census Tracts): Tracts 18, 19, and 24 average 34 minutes by transit to the nearest obstetric clinic (county median = 11 minutes) and record 19.4% late prenatal care (county median = 6.2% of live births).\n• Verbal Spatial Summary Included: Text summary naming exact tract IDs, cardinal corridor location (Southeast Industrial Belt), exact transit times, denominators, and a note that spatial co-occurrence shows strong association rather than sole proof of causation.",
    teach:
      "Presenting a spatial analysis to a real audience requires making every single conclusion traceable and accessible. A listener—including a stakeholder using a screen reader, colorblind visual display, or printed table—must be able to verify exactly which map layer or table row backs every sentence you say. In the Metro Maternal-Care study, a traceable presentation never just waves at a red blob on a slide and says 'the southeast is struggling'; instead, it pairs each claim directly with Map M-1 and Table T-2 ('In Tracts 18, 19, and 24 along the Southeast Industrial Belt, average transit time reaches 34 minutes versus the 11-minute county median [Map M-1], coinciding with 19.4% late prenatal care versus 6.2% countywide [Table T-2]'). Providing exact units, denominators, accessible verbal spatial descriptions, and honest correlation-versus-causation language turns raw GIS output into trustworthy public evidence.",
    guided: {
      prompt: "Which presentation slide bullet best applies the traceable spatial-findings standard to the Metro Maternal-Care dataset?",
      choices: [
        "Tracts 18, 19, and 24 (Southeast) average 34-min clinic transit vs. 11-min median (Map M-1) and 19.4% late care vs. 6.2% (Table T-2)",
        "The bright red polygons in the lower right corner prove beyond doubt that slow city buses alone cause late prenatal care countywide",
        "Several southern residential areas look moderately distant from obstetric clinics on the slide map, suggesting further review could help",
      ],
      correct: 0,
      hint: "Check for exact tract IDs, units/denominators, explicit links to Map M-1 and Table T-2, and disciplined language that avoids overclaiming causation.",
    },
    practice: {
      prompt: "Why does pairing Map M-1 with Table T-2 and a plain-text verbal spatial summary (naming Tracts 18, 19, and 24 and cardinal directions) improve presentation rigor for ALL audiences?",
      choices: [
        "Plain-text verbal summaries replace maps entirely so public audiences never inspect geographic layers",
        "Screen-reader, colorblind, and general audiences can independently verify exact tracts and metrics",
        "Attaching a tract table automatically converts cross-sectional association into proven causation",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each spatial presentation practice to the communication failure it prevents.",
      pairs: [
        ["Citing '(Map M-1)' and '(Table T-2)' after each claim", "Prevents untraceable assertions detached from data"],
        ["Stating 'minutes by transit' and '% of live births'", "Prevents ambiguous denominators and scale confusion"],
        ["Including structured verbal location text + alt-tables", "Prevents color-only or visual-only accessibility barriers"],
        ["Distinguishing spatial association from sole causation", "Prevents overclaiming beyond cross-sectional evidence"],
      ],
    },
    check: {
      prompt: "A presenter tells the health board: 'Look at the green and red areas here—this proves long bus rides directly cause 19.4% late prenatal care.' Identify BOTH presentation flaws in that sentence.",
      choices: [
        "It cites excessive census tract codes while neglecting animated slide transitions during the health board briefing",
        "It conceals total county birth figures and plots 15-minute driving speeds rather than regional aviation routes",
        "It uses inaccessible color-only cues without Map M-1/Table T-2 links AND overclaims association as sole causation",
      ],
      correct: 2,
    },
    reteach:
      "Audit every slide or spoken claim with the L–U–A–C Traceability Check: Link (does the claim name its exact Map/Table ID and geographic unit?), Units (are denominators clear—per 10,000, % of births, transit minutes?), Access (could someone who cannot see red/green colors still follow every location and comparison through patterns, tables, and crisp verbal geography?), and Calibration (does the phrasing match what the spatial evidence proves—association vs. causation?).",
    transfer: {
      setting: "neighborhood parks-equity town hall",
      prompt: "Presenting urban-canopy findings to neighborhood residents, a student shows a map and says, 'As you can see in purple, East Side lacks shade.' How should the student revise that statement so residents can verify and use the finding?",
      choices: [
        "Cite Map C-2 and Table P-1: East Side Tracts 4–7 average 11% canopy vs. 36% citywide, prioritizing Oak Ave for trees",
        "Keep 'purple lacks shade' unchanged while switching the basemap to black so purple polygons stand out more vividly",
        "Recite all 42 raw decimal latitude-and-longitude polygon corners aloud without naming East Side tracts or canopy rates",
      ],
      correct: 0,
    },
    show: {
      prompt: "A regional housing analyst prepares an executive summary from Map H-3 (eviction rates per 100 renter households) and Table H-4 (median rent burden by ZIP code). Which excerpt makes every spatial conclusion traceable, accessible, and methodologically honest?",
      choices: [
        "The bright orange polygons downtown prove conclusively that landlord policy alone explains every eviction filing across the metro area",
        "East inner-ring ZIPs 44104 and 44108 log 9.8 and 8.9 evictions/100 renters vs. 3.4 median (Map H-3) with >54% rent burden (Table H-4)",
        "Map H-3 displays elevated eviction counts across parts of the east side, while Table H-4 lists housing metrics showing affordability matters",
      ],
      correct: 1,
      rubric: {
        what: "presenting spatial analysis clearly by linking every claim to exact maps, tables, units, accessible verbal descriptions, and calibrated conclusions",
        notYet: "Makes general visual remarks ('the red area is bad') without linking claims to numbered tables/maps, units, or accessible verbal geography.",
        partly: "Cites accurate numbers alongside a map, needing prompting to include accessible verbal/table traceability or qualify correlation versus causation.",
        yes: "Pairs every spatial claim with explicit map/table references, clear units and denominators, accessible location descriptions, and disciplined evidentiary phrasing.",
      },
    },
  },

  "aivo.geography.12.run-capstone-inquiry": {
    materials: "client-scope charters, end-to-end capstone workflow trackers, and deliverable audit rubrics",
    stimulus:
      "Capstone Client Brief — Tri-County Food Bank Mobile-Pantry Route Redesign\n• Real Client & Question: Operations Director asks where to deploy two weekday refrigerated vans to maximize reach into rural census tracts with >18% food insecurity and >16 km (10 mi) from a full-service supermarket.\n• End-to-End Capstone Pipeline:\n  1. Scope & Constraints: Confirm van hours, ADA-accessible level parking, power hookups, and weekly capacity with Food Bank staff.\n  2. Data & Hygiene: Combine USDA Food Access tracts, Feeding America insecurity estimates, county road-speed network, and community-center host audits; verify 11-digit text `GEOID` 1-to-1 joins.\n  3. Spatial Analysis: Network drive-time overlay + location-allocation (maximal coverage within 15-min drive) selects 6 weekday host sites covering 78% of target households (up from 44% under legacy sites).\n  4. Ground-Truthing & Limits: Inspect host lots physically; disclose 18-month data lag and exclusion of seasonal farmworker camps.\n  5. Client Deliverable: Ranked 6-site schedule, before/after coverage map, fuel-budget trade-off table, and 6-month attendance review trigger.",
    teach:
      "Completing a geography capstone means carrying an authentic spatial problem end to end—from clarifying a real client's constraints to delivering an actionable recommendation they can actually implement Monday morning. Notice how every stage of the Tri-County Food Bank capstone feeds the next: Stage 1 locks real operational limits (ADA parking, van hours) so GIS never recommends an unusable roadside shoulder; Stage 2 verifies clean `GEOID` joins across USDA and local survey tables; Stage 3 runs network maximal-coverage analysis proving household reach rises from 44% to 78%; Stage 4 ground-truths sites and transparently discloses an 18-month data lag plus seasonal worker gaps; and Stage 5 delivers a concrete route schedule, coverage map, and 6-month evaluation trigger. Skipping scope alignment, data cleaning, or ground-truthing breaks the chain between spatial math and real-world impact.",
    guided: {
      prompt: "In the Tri-County Food Bank capstone, why did Stage 1 (confirming ADA parking, van hours, and power hookups with staff) have to occur BEFORE running Stage 3's GIS location-allocation model?",
      choices: [
        "GIS location-allocation tools fail to load road networks until parking lot widths appear in map titles",
        "Clarifying client constraints removes any need to verify 11-digit census `GEOID` table joins in Stage 2",
        "Operational constraints filter eligible sites so GIS selects usable ADA lots rather than gravel shoulders",
      ],
      correct: 2,
      hint: "Think about what happens if a GIS algorithm picks the mathematically central intersection in a tract, only for the van to arrive and find sloped gravel with no ADA access.",
    },
    practice: {
      prompt: "Why does Stage 4's disclosure—that food-insecurity estimates lag by 18 months and omit seasonal farmworker camps—make the Stage 5 recommendation MORE useful to the Food Bank director?",
      choices: [
        "It prompts staff to add seasonal partner outreach and a 6-month attendance check so missed camps get served",
        "It demonstrates that raising household reach from 44% to 78% offers zero real gain over legacy routes",
        "It transfers legal responsibility for refrigerated van upkeep onto USDA Food Access Research Atlas authors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each capstone stage from the Mobile-Pantry project to the primary quality risk it prevents.",
      pairs: [
        ["Stage 1: Client operational constraint interview", "Prevents recommending unusable or non-ADA host lots"],
        ["Stage 2: 11-digit text `GEOID` join audit", "Prevents silent NULL tracts distorting need maps"],
        ["Stage 3: 15-min network maximal-coverage model", "Prevents ad-hoc site choices leaving 56% unreached"],
        ["Stage 4–5: Ground-truth + 6-month ridership trigger", "Prevents stale data from locking in mismatched routes"],
      ],
    },
    check: {
      prompt: "A capstone team skips Stage 4 ground-truthing and delivers a 30-page academic paper explaining location-allocation math, without a site schedule or fuel-cost comparison. Why would the Food Bank client view this deliverable as incomplete?",
      choices: [
        "Academic papers are too rigorous to display rural census-tract coverage maps for nonprofit logistics",
        "Clients need verified host sites, a usable schedule, cost trade-offs, and a review trigger—not theory",
        "Location-allocation math cannot guide refrigerated food vans until federal highway funds are granted",
      ],
      correct: 1,
    },
    reteach:
      "Manage any geography capstone with the 5-Link Client Chain: (1) Clarify Client Question & Real Constraints → (2) Assemble & Audit Clean Spatial Data → (3) Execute Aligned Spatial Analysis → (4) Ground-Truth & Document Limitations → (5) Deliver Decision-Ready Recommendation + Evaluation Trigger. Test your finished capstone by asking one brutal question: 'Could our actual client execute Step 1 of this recommendation next month using only our brief, map, and table?' If not, tighten the deliverable.",
    transfer: {
      setting: "municipal urban-forestry capstone",
      prompt: "A city arborist asks a senior capstone team where to plant 1,200 shade trees next autumn to cool low-canopy walking corridors near public schools. Which capstone sequence carries the inquiry cleanly from question to client-ready recommendation?",
      choices: [
        "Choose the city's prettiest parks visually → buy 1,200 saplings → skip utility checks → hand the arborist a textbook essay on photosynthesis",
        "Download global 1 km forest rasters → skip street-corridor heat maps → advise planting shade trees across paved elementary basketball courts",
        "Confirm wire/species rules with the arborist → overlay LiDAR canopy, heat, school walks, and utility buffers → ground-truth curbs → deliver budget & map",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review a capstone draft for a county emergency manager asking which rural volunteer fire stations need upgraded water-tender trucks: The team mapped population density only, ignored hydrant coverage and road grades, skipped interviewing fire chiefs, and recommended buying six $400,000 trucks without budget options. Which revision plan turns this into a complete capstone?",
      choices: [
        "Scope budgets with fire chiefs, join hydrants, slopes, wildfire risk, and response times, ground-truth water access, and give phased options",
        "Retain population density as the sole map layer because rural wildfire suppression never depends on hydrants, road slopes, or county budgets",
        "Delete the truck purchase recommendation entirely and deliver an archival history of 19th-century county volunteer firehouses to the manager",
      ],
      correct: 0,
      rubric: {
        what: "executing an end-to-end spatial capstone inquiry from client-scoped question through audited analysis and ground-truthed recommendation",
        notYet: "Jumps from a broad topic to a generic recommendation without scoping client constraints, auditing spatial data, or validating feasibility.",
        partly: "Completes coherent GIS data collection and analysis, needing prompting to ground-truth sites, document limits, or tailor deliverables to client constraints.",
        yes: "Integrates client scoping, verified spatial data, aligned analysis, physical ground-truthing with candid limitations, and an actionable decision-ready deliverable.",
      },
    },
  },

  "aivo.geography.12.synthesize-region-systems": {
    materials: "four-sphere transect diagrams (lithosphere, atmosphere, hydrosphere, biosphere) and watershed elevation profiles",
    stimulus:
      "Four-System Documented Regional Profile — California Central Valley & Sierra Nevada Transect\n• Landforms (Lithosphere): Asymmetric Sierra Nevada granitic fault-block uplift (crest >4,000 m) flanks a deep alluvial trough filled with fertile mountain-eroded sediment.\n• Climate (Atmosphere): Moist winter Pacific westerlies ascend the western Sierra slope, creating heavy orographic precipitation and deep snowpack (1,500–2,000 mm/yr) while casting a stark rain shadow (<200 mm/yr) across the southern valley floor and eastern Great Basin.\n• Water (Hydrosphere): High-elevation snowpack acts as a delayed natural reservoir, releasing spring/early-summer melt into the Sacramento and San Joaquin rivers that recharge valley aquifers and maintain freshwater outflow through the Bay-Delta estuary.\n• Ecosystems (Biosphere): Elevation and moisture belts stack valley vernal pools, oak savannas, mixed conifers, and alpine meadows—sustaining Pacific Flyway wetlands now tightly altered as warmer winters shift snow to winter rain and agricultural diversions lower delta flows.",
    teach:
      "Synthesizing a region's physical geography means explaining how landforms, climate, water, and ecosystems actively shape one another—never reciting four disconnected textbook paragraphs. Across the Sierra Nevada–Central Valley transect, every arrow connects: tectonic uplift (lithosphere) built a 4,000-meter barrier directly across moist Pacific westerlies (atmosphere), forcing orographic lift that piles up winter snowpack on western slopes and starves the leeward rain shadow. That snowpack governs hydrology (hydrosphere) by storing winter moisture until dry summer months, feeding fertile alluvial valleys and estuary marshes (biosphere). Pull on a single thread—such as winter warming shifting high-elevation snow to rain—and the cascade ripples across every system: faster winter flood spikes, reduced summer river flow, stressed aquifer recharge, and shrinking Pacific Flyway wetland habitat.",
    guided: {
      prompt: "In the Sierra Nevada–Central Valley transect, which causal chain accurately links all four Earth systems in sequence?",
      choices: [
        "High alpine meadows push moist Pacific winds downward, building granite ridges that block rivers from the bay",
        "Fault-block uplift forces Pacific air into snowpack whose spring melt feeds valley rivers, aquifers, and biomes",
        "Seasonal valley vernal pools cool Pacific currents, lifting granite mountain crests 4,000 meters each winter",
      ],
      correct: 1,
      hint: "Follow the physical flow west to east across the transect: Lithosphere barrier → Atmosphere lift → Hydrosphere storage/runoff → Biosphere habitats.",
    },
    practice: {
      prompt: "According to the documented profile, how does an atmospheric shift—warmer winters causing more Sierra precipitation to fall as rain instead of snow—cascade through the hydrosphere and biosphere?",
      choices: [
        "It erases the eastern Great Basin rain shadow by lowering the 4,000-meter granitic Sierra Nevada crest",
        "It expands late-summer snowmelt storage, enlarging valley vernal pools and Pacific Flyway marshes yearly",
        "It shrinks snow storage, driving sharper winter floods, drier summer flows, and stressed delta marshes",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each cross-system interaction in the Sierra–Central Valley transect to the specific pair of Earth systems interacting.",
      pairs: [
        ["4,000 m Sierra crest lifts Pacific westerlies into snow", "Lithosphere → Atmosphere"],
        ["Spring snowmelt recharges alluvial valley aquifers", "Atmosphere/Hydrosphere → Lithosphere"],
        ["Mountain erosion fills valley floor with fertile sediment", "Hydrosphere/Lithosphere → Biosphere"],
        ["Reduced summer delta outflow stresses migratory marshes", "Hydrosphere → Biosphere"],
      ],
    },
    check: {
      prompt: "A student writes a regional profile with four neat headings (Landforms, Climate, Water, Ecosystems), listing accurate facts under each heading without a single sentence explaining how one affects another. Why does this profile fall short of geographic synthesis?",
      choices: [
        "Isolated facts treat Earth systems as silos instead of tracing how relief, climate, water, and biota interact",
        "Documented regional profiles should omit mountain landforms and report strictly endangered animal counts",
        "Organizing a regional report under four clear section headers violates USGS watershed profile standards",
      ],
      correct: 0,
    },
    reteach:
      "Turn four disconnected fact lists into a genuine synthesis using the Four-Sphere Interaction Web: place Landforms, Climate, Water, and Ecosystems at the four corners of a box and draw labeled causal arrows between them (at least four distinct arrows, naming the exact physical process on each arrow—such as 'orographic lift,' 'alluvial deposition,' 'snowmelt timing,' or 'root stabilization'). Then test your synthesis with a perturbation question: 'If climate warms or water shifts, what happens at the other three corners?'",
    transfer: {
      setting: "South Asian delta synthesis brief",
      prompt: "Examine the Ganges–Brahmaputra–Meghna Delta profile: Himalayan tectonic uplift and glacial erosion supply vast river silt; summer monsoon circulation dumps intense seasonal rain; braided rivers deposit fertile low-lying alluvial islands; and coastal Sundarbans mangrove forests trap sediment and buffer cyclone storm surges. Which statement synthesizes all four systems accurately?",
      choices: [
        "Coastal Sundarbans mangrove roots drive Himalayan uplift, halting summer monsoon rainfall across Bengal",
        "Himalayan uplift and monsoons drive silt-rich floods building delta islands that support storm-buffering mangroves",
        "Near sea level, delta landforms and monsoon winds operate independently of river silt and coastal mangroves",
      ],
      correct: 1,
    },
    show: {
      prompt: "A senior drafts a four-system synthesis of the Andean Altiplano and coastal Atacama Desert. Which paragraph truly synthesizes lithosphere, atmosphere, hydrosphere, and biosphere interactions rather than listing isolated facts?",
      choices: [
        "The Andes are steep tall mountains, the Atacama Desert is very dry, Lake Titicaca holds freshwater, and Andean flamingos live near highland salt flats",
        "Coastal Atacama rainfall averages under 15 mm/yr while Andean peaks exceed 6,000 m, proving arid winds directly govern tectonic uplift rates across Chile",
        "Andean uplift and cold Humboldt air block moisture, forming salt flats whose rare snowmelt springs feed bofedal wetlands sustaining vicuñas and flamingos",
      ],
      correct: 2,
      rubric: {
        what: "synthesizing causal interactions among landforms, climate, water, and ecosystems in a documented regional profile",
        notYet: "Lists isolated physical facts under separate headings without explaining how landforms, climate, water, and ecosystems influence one another.",
        partly: "Connects two or three Earth systems causally with documented details, needing prompting to integrate all four systems or trace system-wide perturbations.",
        yes: "Synthesizes documented evidence across all four Earth systems through explicit causal mechanisms and demonstrates how a shift in one system cascades through the rest.",
      },
    },
  },

  "aivo.geography.12.weigh-geospatial-ethics": {
    materials: "mobility-tracking privacy briefs, k-anonymity geomasking diagrams, and geospatial governance checklists",
    stimulus:
      "Geospatial Ethics Audit — Municipal 'Smart Commute' Crowd-Sensing Mobility Platform\n• Current Practice: A city transport agency partners with a private vendor collecting 1-second GPS coordinates and timestamps from 65,000 opt-out commuters to tune traffic lights. Raw trajectory logs are stored indefinitely and licensed to third-party data brokers after replacing user names with a persistent Device ID.\n• Documented Privacy & Equity Harm: Research confirms that as few as four spatiotemporal points (overnight home cluster, morning clinic/workplace, evening worship or shelter visit) uniquely re-identify >90% of individuals even without names—exposing visits to medical clinics, domestic-violence shelters, union halls, or protests to stalking, surveillance, or discriminatory insurance pricing.\n• Candidate Safeguards: Technical geomasking/aggregation (spatial grid ≥500 m, k-anonymity suppressing cells with <15 users, trimming first/last 300 m of every trip) AND governance limits (informed opt-in consent, automatic 24-hour deletion of raw pings after corridor aggregation, contractual ban on broker resale).",
    teach:
      "Fine-grained geospatial data carries unique ethical risks because where a person sleeps, works, seeks medical care, and gathers reveals intimate identity even when their name is deleted. In the Smart Commute audit, stripping names while leaving a persistent Device ID and 1-second GPS tracks creates an illusion of anonymity: just four routine location-time points uniquely re-identify over 90% of commuters and can endanger vulnerable residents visiting shelters, clinics, or civic gatherings. Ethical geospatial stewardship pairs concrete technical safeguards (spatial aggregation, k-anonymity suppression of sparse cells, and trip-endpoint trimming) with binding governance safeguards (informed opt-in consent, strict purpose limitation, rapid raw-data deletion, and zero third-party resale)—delivering traffic-timing benefits without turning public mobility into permanent surveillance.",
    guided: {
      prompt: "In the Smart Commute audit, why does replacing commuter names with a persistent Device ID fail to protect individual privacy in raw 1-second GPS logs?",
      choices: [
        "Four routine location-time points (home, work, clinic) uniquely re-identify >90% of people without names",
        "Persistent vendor Device IDs always embed each commuter's legal home street address in plain text format",
        "Traffic-signal computers reject GPS coordinates unless legal names stay attached to every movement ping",
      ],
      correct: 0,
      hint: "Focus on what the Documented Privacy Harm bullet says about how easily recurring home/work/clinic coordinates pinpoint one specific person.",
    },
    practice: {
      prompt: "Which pair of safeguards—one technical and one governance—preserves corridor traffic-timing value while genuinely lowering re-identification and resale harm?",
      choices: [
        "Store raw 1-second pings indefinitely on a passworded server and notify riders on page 40 of terms of use",
        "Trim trip ends and aggregate to k≥15 segments, PLUS enforce opt-in consent, 24-hr deletion, and no resale",
        "Publish raw Device IDs on an open municipal dashboard so commuters can review their own routes voluntarily",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each geospatial privacy practice from the audit to its actual ethical effect.",
      pairs: [
        ["Stripping names while keeping raw GPS + static Device ID", "Pseudonymization only; high re-identification risk"],
        ["Trimming first/last 300 m and applying k≥15 aggregation", "Technical geomasking protecting home and sparse trips"],
        ["Deleting raw coordinates 24 hrs after corridor summary", "Data-minimization governance safeguard"],
        ["Licensing opt-out commuter tracks to third-party brokers", "Purpose creep exposing vulnerable visits to harm"],
      ],
    },
    check: {
      prompt: "A vendor argues: 'If we suppress road segments with fewer than 15 commuters (k-anonymity) and delete raw pings after 24 hours, the city cannot optimize rush-hour traffic lights.' How should a GIS ethicist evaluate that objection?",
      choices: [
        "Concede that signal optimization requires logging individual driveways and licensing broker profiles",
        "Cancel all municipal traffic-light timing permanently since every aggregated count identifies drivers",
        "Refute it: signal timing needs busy-corridor flow rates, not home endpoints, static IDs, or long storage",
      ],
      correct: 2,
    },
    reteach:
      "Evaluate any geospatial data practice with the W–R–S Ethics Framework: Who could be harmed or exposed (especially vulnerable groups—patients, unhoused residents, Indigenous sacred sites, endangered wildlife, renters in informal settlements)? Re-identification test (could overlaying coordinates with public address parcels reveal who or what is there, even without names?). And Two Safeguards—always propose BOTH a Technical layer (spatial coarsening, k-anonymity, endpoint trimming, differential noise) AND a Governance layer (informed community consent, strict purpose limits, short retention, resale bans).",
    transfer: {
      setting: "humanitarian drone-mapping ethics board",
      prompt: "An NGO plans to publish ultra-high-resolution (5 cm) drone orthomosaics of an informal coastal settlement online to coordinate flood relief, plus exact GPS pins of rare medicinal plants harvested by local Indigenous stewards. What dual ethical risk does open raw publication create, and which two safeguards mitigate it?",
      choices: [
        "Open pins risk eviction targeting and poaching; pair community FPIC access tiers with coarsened public coordinates",
        "High-resolution drone maps carry zero ethical risk once street signs blur while exact house roofs and plants show",
        "Cancel all flood-relief mapping permanently because aerial imagery can never be shared safely with rescue agencies",
      ],
      correct: 0,
    },
    show: {
      prompt: "A regional transit agency wants to release an open dataset of smart-card tap-on/tap-off trips so university researchers can study bus equity. Raw logs contain unique card IDs, exact stop timestamps, and fare-discount type (youth, disability, low-income). Which pair of safeguards best balances open research utility with rider protection?",
      choices: [
        "Swap card IDs for sequential numbers (User_1, User_2) while keeping exact timestamps so daily commuter habits stay intact",
        "Bin flows into 30-min/cluster k≥15 cells without static IDs, PLUS ban re-identification and delete raw links after 7 days",
        "Publish full raw smart-card logs only during summer breaks and post a webpage notice requesting users not re-identify riders",
      ],
      correct: 1,
      rubric: {
        what: "evaluating re-identification and equity harms in geospatial data practices and designing complementary technical and governance safeguards",
        notYet: "Assumes stripping user names or adding passwords prevents location re-identification or recommends vague caution without concrete safeguards.",
        partly: "Identifies who could be exposed by location tracking accurately, needing prompting to pair both a technical geomasking safeguard and a governance safeguard.",
        yes: "Diagnoses spatiotemporal re-identification and vulnerable-group exposure accurately and specifies complementary technical (geomasking/k-anonymity) and governance (consent/retention/purpose) safeguards.",
      },
    },
  },
};
