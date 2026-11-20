/**
 * Wave 4 lesson sources — geography-g9-10 (Grades 9–10, k12w2-geography-9-12, Atlas).
 * Authored per skill against the Wave 4 manifest for Grades 9 (17 skills) and 10 (17 skills)
 * with concrete geospatial datasets, balanced answer keys per grade, and R11–R15 compliance.
 */
export const lessons = {
  // ─────────────────────────── GRADE 9 (17 skills) ───────────────────────────

  "aivo.geography.9.analyze-biodiversity-gradient": {
    materials: "latitudinal biodiversity data sheets, insolation-precipitation overlays, and Pleistocene ice-sheet extent maps",
    stimulus:
      "Biogeography Transect — Vascular Plant & Amphibian Richness by Latitude\n• Yasuní Basin, Ecuador (1°S, humid tropical): 2,274 solar kWh/m²/yr | 3,100 mm rain | unglaciated for >10 Myr | 1,100 tree spp./ha, 150 amphibian spp.\n• Sahara Erg, Algeria (23°N, arid subtropical): 2,410 solar kWh/m²/yr | 45 mm rain | arid-humid cycles | 14 plant spp./ha, 2 amphibian spp.\n• Southern Appalachians, USA (36°N, humid temperate): 1,580 solar kWh/m²/yr | 1,450 mm rain | unglaciated Pleistocene refuge | 95 tree spp./ha, 52 amphibian spp.\n• Boreal Shield, Quebec (52°N, subarctic): 1,140 solar kWh/m²/yr | 820 mm rain | scraped by ice sheets until 10,000 yr ago | 12 tree spp./ha, 8 amphibian spp.",
    teach:
      "The latitudinal diversity gradient describes the broad pattern in which species richness increases from the poles toward the equator, yet no single factor explains every site. Two major hypotheses compete and interact: the energy-water hypothesis links intense year-round solar insolation plus abundant moisture to higher net primary productivity, while the historical climate-stability hypothesis emphasizes that tropical lowlands escaped repeated Pleistocene glacial scouring and therefore accumulated lineages over millions of years. Comparing all four sites tests both mechanisms at once: the Sahara receives even more solar radiation than Yasuní (2,410 vs. 2,274 kWh/m²/yr) yet supports minimal biodiversity because moisture is missing, whereas the unglaciated Southern Appalachians preserve far more amphibian species than formerly glaciated Quebec.",
    guided: {
      prompt: "Using the four-site transect, which comparison most directly refutes the claim that high solar radiation alone generates tropical species richness?",
      choices: [
        "The Sahara receives more annual solar energy than Yasuní yet supports only 14 plant species per hectare due to extreme aridity",
        "The Boreal Shield receives less annual rainfall than Yasuní while experiencing subfreezing winter soil temperatures",
        "The Southern Appalachians sit north of the Sahara yet maintain moderate seasonal rainfall across mountain ridges",
      ],
      correct: 0,
      hint: "Look for two sites where the one with higher solar kWh/m²/yr actually has far fewer species because another key input is scarce.",
    },
    practice: {
      prompt: "How does comparing the Southern Appalachians (36°N) with Quebec's Boreal Shield (52°N) support the historical climate-stability explanation alongside modern energy differences?",
      choices: [
        "Both mid- and high-latitude sites remained buried under continental glaciers until the Holocene began",
        "The unglaciated Appalachian refuge allowed amphibian lineages to persist without ice-sheet extirpation",
        "Quebec receives higher annual rainfall than the Appalachians, which washes amphibian eggs from streams",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each piece of transect evidence to the biogeographic mechanism it best illustrates.",
      pairs: [
        ["High solar input combined with 3,100 mm rainfall sustaining year-round plant growth", "Energy-water productivity"],
        ["Continuous forest cover across Yasuní for over ten million years without ice cover", "Long-term climate stability"],
        ["Ice-sheet scouring in Quebec ending only 10,000 years ago, resetting colonization", "Pleistocene glacial disturbance"],
        ["2,410 kWh/m²/yr insolation paired with 45 mm rain yielding sparse desert flora", "Moisture constraint on energy"],
      ],
    },
    check: {
      prompt: "A researcher claims that latitude predicts species richness with uniform precision across every biome. Which evidence from the dataset most effectively qualifies that claim?",
      choices: [
        "Yasuní at 1°S records 1,100 tree species per hectare across warm lowland rainforest canopies",
        "Boreal Quebec at 52°N hosts 12 tree species per hectare following recent deglaciation",
        "Subtropical Algeria at 23°N lies closer to the equator than the Appalachians yet holds far fewer species",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating why biodiversity peaks near the equator, separate present-day fuel from deep-time history. Present-day fuel requires BOTH solar energy and liquid water—sunlight without rain creates a desert like the Sahara, not a rainforest. Deep-time history asks how long ecosystems stayed uninterrupted: equatorial rainforests and mid-latitude refugia escaped continental ice sheets, giving speciation millions of extra years to outpace extinction.",
    transfer: {
      setting: "Marine biology field symposium",
      prompt: "Oceanographers find far more coral-reef fish species in the warm, geologically persistent Indo-Pacific Coral Triangle than in the equally tropical eastern Atlantic off West Africa, where Pleistocene cooling shrank shallow reefs. Which conclusion aligns with that finding?",
      choices: [
        "Historical climate stability helps explain biodiversity gaps between equally sunlit tropical waters",
        "Solar angle at the equator differs sharply between the Indian Ocean and the Atlantic Ocean",
        "Tropical ocean fish richness depends exclusively on modern sea-surface salinity rather than history",
      ],
      correct: 0,
    },
    show: {
      prompt: "An ecology team compares two humid mountain ranges at 10°N and 48°N and must write a rigorous explanation for the 10°N range's fivefold higher bird richness. Which synthesis weighs both leading explanations accurately?",
      choices: [
        "Attribute the difference solely to warmer July air temperatures without mentioning glaciation or water",
        "Combine higher year-round energy-moisture productivity at 10°N with uninterrupted speciation free of Pleistocene ice sheets",
        "Conclude that 48°N mountains lack sufficient rainfall to sustain any nesting bird populations in summer",
      ],
      correct: 1,
      rubric: {
        what: "weighing energy-water availability and long-term climate stability to explain latitudinal biodiversity gradients",
        notYet: "Cites latitude or warmth as a single vague cause without linking empirical solar, moisture, or glacial-history evidence.",
        partly: "Explains either energy-water productivity or Pleistocene climate stability clearly, while overlooking how exceptions such as arid subtropics test each claim.",
        yes: "Integrates quantitative energy-moisture evidence and long-term glacial stability while using regional exceptions to qualify the gradient.",
      },
    },
  },

  "aivo.geography.9.analyze-boundary-dispute": {
    materials: "historical river-channel overlays, bilateral treaty excerpts, and borderland parcel maps",
    stimulus:
      "Territorial Dispute Brief — The Chamizal Tract (El Paso, Texas / Ciudad Juárez, Chihuahua, 1852–1963)\n• 1848–1852 Treaty Baseline: The Treaty of Guadalupe Hidalgo fixed the U.S.–Mexico boundary along the deepest navigable channel (thalweg) of the Rio Grande, surveyed in 1852.\n• Geomorphic Shift (1852–1864): Severe floods cut southward into the Mexican bank; an 1864 flood shifted the river channel rapidly south, leaving 630 acres (the Chamizal Tract) on the northern U.S. side of the new channel.\n• United States Claim: Invoked the doctrine of slow accretion, arguing gradual alluvial erosion moved the legal boundary southward with the river's thalweg.\n• Mexico Claim: Cited the doctrine of avulsion—sudden flood-driven channel shifts do not transfer sovereignty—anchoring its claim to the surveyed 1852 channel.",
    teach:
      "Political geographers dissect territorial disputes by mapping competing claims onto physical geography and legal doctrines rather than treating borders as fixed lines. Rivers make notoriously unstable international boundaries because meandering and flooding reshape channels over decades. In the Chamizal dispute between the United States and Mexico, both governments read the exact same 1848 treaty through contrasting geomorphic interpretations: Washington argued gradual bank erosion (accretion) carried the border south with the shifting thalweg, whereas Mexico City presented flood records showing abrupt channel jumping (avulsion), which under international law leaves sovereignty anchored to the historic 1852 channel.",
    guided: {
      prompt: "In the Chamizal case brief, what specific physical-geography distinction separated the United States claim from Mexico's claim?",
      choices: [
        "Whether mountain snowpack in Colorado or desert rainfall in Chihuahua supplied most Rio Grande water",
        "Whether the Rio Grande shifted southward through gradual accretion or sudden flood-driven avulsion",
        "Whether the 1852 treaty surveyors measured river elevation from the Pacific Ocean or Gulf of Mexico",
      ],
      correct: 1,
      hint: "Compare the two river-change terms cited in the U.S. claim and the Mexican claim.",
    },
    practice: {
      prompt: "Why did a 1963 diplomatic settlement ultimately construct a concrete-lined canal along the agreed Rio Grande boundary between El Paso and Ciudad Juárez?",
      choices: [
        "To expand deep-draft ocean cargo shipping from the Gulf of Mexico directly into western Texas",
        "To divert all seasonal river flow into underground municipal reservoirs beneath downtown Juárez",
        "To lock the channel's geometry in place so future floods could not reignite sovereignty disputes",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each feature of the Chamizal dispute to its geographic or legal role in the conflict.",
      pairs: [
        ["Deepest navigable river channel named in the 1848 treaty", "Thalweg boundary rule"],
        ["Gradual grain-by-grain bank erosion moving a channel slowly", "Accretion basis for U.S. claim"],
        ["Sudden 1864 flood cutting a brand-new southward course", "Avulsion basis for Mexican claim"],
        ["630-acre urban parcel stranded north of the relocated channel", "Disputed Chamizal territory"],
      ],
    },
    check: {
      prompt: "A boundary analyst maps the 1852 Rio Grande channel alongside the 1864 channel. Which geographic evidence best supports Mexico's arbitration position?",
      choices: [
        "Dated eyewitness surveys documenting an abrupt flood cut-off that severed intact parcels overnight",
        "Property tax receipts collected by El Paso municipal offices during the late nineteenth century",
        "Satellite imagery demonstrating that arid floodplains experience higher summer evaporation rates",
      ],
      correct: 0,
    },
    reteach:
      "Every territorial dispute combines a spatial feature with competing interpretations of how that feature creates rights. Always identify three elements on the map: the physical or human feature at stake, State A's geographic argument, and State B's geographic argument. With river boundaries, slow erosion shifts the border with the water, whereas sudden flood avulsion freezes the legal border along the abandoned channel—so proving the pace of river change directly decides the claim.",
    transfer: {
      setting: "Arctic maritime law briefing",
      prompt: "Two Arctic nations claim overlapping seabed oil rights north of their coasts: Nation A draws an equidistant median line from both shorelines, while Nation B argues an underwater ridge is a natural geologic extension of its continental shelf. What makes this dispute structurally parallel to the Chamizal case?",
      choices: [
        "Both nations reject international treaties and rely solely on coastal fishing traditions from prior centuries",
        "Each state anchors its territorial claim to a different geographic measurement rule applied to the same terrain",
        "Both conflicts stem from rapid seasonal ice melt altering deep-ocean shipping lanes every winter",
      ],
      correct: 1,
    },
    show: {
      prompt: "Two neighboring states dispute a high-elevation border valley: State North claims the line follows the mountain watershed divide, whereas State South claims the line follows the highest peak-to-peak ridge—leaving a 90 km² grazing basin between them. Which summary accurately frames both claims?",
      choices: [
        "State North relies on historical census totals while State South cites regional highway distances",
        "Both states use identical topographic criteria but disagree over whether pastures qualify as arable land",
        "Each state applies a distinct physical criterion—hydrologic drainage divide versus summit crest—that diverges on the map",
      ],
      correct: 2,
      rubric: {
        what: "mapping competing territorial claims and explaining the physical or legal geography behind each side's case",
        notYet: "Summarizes the conflict as a general political disagreement without naming the distinct geographic basis for each side's claim.",
        partly: "Identifies both countries' competing claims on the map while explaining the physical-geography rationale for only one side.",
        yes: "Clearly articulates both competing boundary claims and links each directly to its underlying geomorphic, spatial, or legal criterion.",
      },
    },
  },

  "aivo.geography.9.analyze-exposure-inequity": {
    materials: "census-tract hazard overlays, PM2.5 monitoring tables, and per-capita rate worksheets",
    stimulus:
      "Environmental Justice Overlay — Harbor Metro Air Quality & Pediatric Asthma (Annual Data)\n• Portside Tract: 8,000 residents | 3 diesel freight corridors | Mean PM2.5: 16.4 µg/m³ | 72 asthma ER visits (90 per 10,000)\n• Eastgate Tract: 12,000 residents | 2 freight corridors + rail yard | Mean PM2.5: 14.8 µg/m³ | 84 asthma ER visits (70 per 10,000)\n• Millbrook Tract: 20,000 residents | 1 arterial road | Mean PM2.5: 10.2 µg/m³ | 80 asthma ER visits (40 per 10,000)\n• Crestview Tract: 15,000 residents | No freight routes, 42% tree canopy | Mean PM2.5: 7.1 µg/m³ | 30 asthma ER visits (20 per 10,000)",
    teach:
      "Environmental-justice geographers analyze uneven hazard exposure by overlaying physical pollution layers with demographic and health tables, then normalizing counts by population. Raw counts alone can mislead: Millbrook logs 80 pediatric asthma emergency visits compared to Portside's 72, which might make Millbrook look worse at first glance. Dividing visits by each tract's population reverses that impression—Portside's rate of 90 visits per 10,000 residents is more than double Millbrook's 40 per 10,000 and 4.5 times Crestview's 20 per 10,000, tracking closely alongside diesel freight corridors and elevated PM2.5 concentrations.",
    guided: {
      prompt: "Looking at the Harbor Metro overlay table, why does Portside show a more severe neighborhood health burden than Millbrook despite recording fewer total asthma ER visits?",
      choices: [
        "Portside contains a larger total residential land area than Millbrook and Crestview combined",
        "Millbrook residents travel to suburban clinics outside the metro area for emergency asthma care",
        "Portside's 72 visits occur among only 8,000 residents, yielding 90 per 10,000 versus Millbrook's 40 per 10,000",
      ],
      correct: 2,
      hint: "Compare each tract's asthma visit rate per 10,000 residents rather than stopping at raw visit counts.",
    },
    practice: {
      prompt: "Which spatial pattern is directly supported by combining the infrastructure, air-quality, and normalized health columns in the Harbor Metro table?",
      choices: [
        "Tracts intersected by multiple diesel freight corridors experience both higher PM2.5 levels and higher per-capita asthma rates",
        "Neighborhoods with the highest total resident counts invariably record the worst fine-particulate air quality",
        "Tree canopy cover above 40% completely eliminates all respiratory emergency visits across metropolitan tracts",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Harbor Metro analytical step to its purpose in an exposure-inequity investigation.",
      pairs: [
        ["Overlaying diesel freight corridors onto residential census tracts", "Identifying spatial proximity to hazard sources"],
        ["Dividing annual asthma ER visits by tract population and scaling to 10,000", "Normalizing counts for fair tract comparison"],
        ["Comparing Portside's 16.4 µg/m³ PM2.5 against Crestview's 7.1 µg/m³", "Quantifying environmental exposure disparity"],
        ["Checking whether low-income blocks sit disproportionately downwind of rail yards", "Testing socioeconomic distribution of risk"],
      ],
    },
    check: {
      prompt: "A city press release cites raw totals to argue that Millbrook (80 visits) needs diesel-mitigation filters ahead of Portside (72 visits). What analytical flaw undermines that recommendation?",
      choices: [
        "It omits seasonal pollen counts from rural counties bordering the northern edge of Harbor Metro",
        "It compares raw case counts across unequal populations, masking Portside's far higher per-capita rate and PM2.5 exposure",
        "It uses annual average PM2.5 measurements instead of recording single-hour morning rush-hour peaks",
      ],
      correct: 1,
    },
    reteach:
      "When checking whether a pollution burden falls unevenly across neighborhoods, always run a two-step test. First, inspect the spatial overlap between hazard sources (freight highways, smelters, floodplains) and residential blocks. Second, convert raw totals into rates per 1,000 or 10,000 residents so a crowded low-risk neighborhood does not disguise a smaller, heavily exposed neighborhood bearing twice the per-person harm.",
    transfer: {
      setting: "County flood-recovery hearing",
      prompt: "After a river flood, County North (population 40,000) reports 120 damaged basements, while County South (population 5,000) reports 90 damaged basements. Which statement reports the exposure pattern accurately after accounting for population?",
      choices: [
        "County North suffered worse per-household flood intensity because its raw total is 30 basements higher",
        "Both counties experienced identical flood exposure because damage totals stayed near one hundred homes",
        "County South endured six times the per-capita damage rate (180 vs. 30 per 10,000 residents)",
      ],
      correct: 2,
    },
    show: {
      prompt: "A municipal planner maps heat-stroke clinic visits across three districts: District R (pop. 10,000, 35 visits, 8% tree canopy), District S (pop. 30,000, 45 visits, 26% canopy), and District T (pop. 15,000, 15 visits, 39% canopy). Which finding accurately reports the inequity pattern?",
      choices: [
        "District R carries the highest burden at 35 visits per 10,000 residents—more than twice District S's 15 and triple District T's 10—aligning with minimal canopy",
        "District S carries the highest burden because 45 total clinic visits exceed District R's 35 visits and District T's 15 visits",
        "Tree canopy shows no measurable alignment with heat risk because District T still recorded 15 summer visits",
      ],
      correct: 0,
      rubric: {
        what: "detecting uneven neighborhood hazard exposure and verifying the pattern using population-normalized rates",
        notYet: "Relies solely on raw counts or isolated anecdotes without comparing hazard intensity across tracts or adjusting for population size.",
        partly: "Identifies which neighborhood lies closest to a hazard source while leaving per-capita rate calculations incomplete.",
        yes: "Accurately pairs spatial hazard overlays with population-normalized rates to document and explain neighborhood exposure disparities.",
      },
    },
  },

  "aivo.geography.9.apply-demographic-transition": {
    materials: "Demographic Transition Model curves, vital-rate country tables, and natural-increase calculators",
    stimulus:
      "National Vital-Rate Panel — Crude Birth Rate (CBR) & Crude Death Rate (CDR) per 1,000 Population\n• Country A: CBR 38 (steady from 40) | CDR 9 (down from 18 twenty years ago) | RNI: +2.9%/yr\n• Country B: CBR 20 (down from 34 twenty years ago) | CDR 6 (steady) | RNI: +1.4%/yr\n• Country C: CBR 11 (steady) | CDR 9 (steady) | RNI: +0.2%/yr\n• Country D: CBR 8 (down from 13) | CDR 12 (up from 9 due to older age structure) | RNI: -0.4%/yr",
    teach:
      "The Demographic Transition Model (DTM) tracks how societies shift from high birth and death rates to low vital rates as sanitation, medicine, urbanization, and women's education expand. Rather than looking at a single snapshot alone, demographers inspect both current levels and twenty-year trajectories to calculate the Rate of Natural Increase: RNI = (CBR − CDR) ÷ 10 percent. Country A sits in Stage 2 because its death rate plummeted from 18 to 9 while its birth rate stayed high at 38, opening a wide gap (+2.9% growth); Country B is in Stage 3 as falling fertility narrows the gap; Country C sits in low-stationary Stage 4; and Country D has entered Stage 5, where an aging population lifts CDR above CBR and creates natural decrease (−0.4%).",
    guided: {
      prompt: "Using the vital-rate panel, which evidence places Country A firmly in Stage 2 of the Demographic Transition Model rather than Stage 3?",
      choices: [
        "Its death rate dropped sharply from 18 to 9 per 1,000 while its birth rate remained elevated near 38",
        "Its birth rate fell by 14 points over two decades while its death rate stabilized near 6 per 1,000",
        "Its death rate recently rose above its birth rate because elderly cohorts outnumber young families",
      ],
      correct: 0,
      hint: "In Stage 2, medical and sanitation gains lower mortality first, while fertility has not yet begun a sustained decline.",
    },
    practice: {
      prompt: "Why has Country D's Crude Death Rate risen from 9 to 12 per 1,000 even though its hospitals and sanitation rank among the strongest in the dataset?",
      choices: [
        "Recent rural-to-urban migration eliminated public vaccination programs in industrial provinces",
        "Decades of very low birth rates created a large elderly share of the population, raising crude mortality",
        "Demographic Stage 5 countries automatically revert to pre-industrial infant mortality rates",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each country's vital-rate trajectory from the panel to its corresponding stage on the Demographic Transition Model.",
      pairs: [
        ["CBR steady at 38, CDR plunging from 18 to 9 (RNI +2.9%)", "Stage 2: Rapid early expansion"],
        ["CBR dropping from 34 to 20, CDR low at 6 (RNI +1.4%)", "Stage 3: Decelerating growth"],
        ["CBR 11 and CDR 9 holding steady near balance (RNI +0.2%)", "Stage 4: Low stationary"],
        ["CBR 8 below aging-driven CDR 12 (RNI -0.4%)", "Stage 5: Natural population decline"],
      ],
    },
    check: {
      prompt: "A student calculates Country B's Rate of Natural Increase as +14% by subtracting CDR (6) from CBR (20). What unit error caused that miscalculation?",
      choices: [
        "The student forgot to add net international immigration to the crude birth rate before subtracting",
        "The student should have divided CBR by CDR instead of finding the difference between the two rates",
        "CBR and CDR are measured per 1,000 people, so dividing their difference by 10 converts it to +1.4%",
      ],
      correct: 2,
    },
    reteach:
      "Read the Demographic Transition Model like a two-line story over time: the death-rate line drops first (Stage 2), creating a wide gap and fast growth; then the birth-rate line follows downward (Stage 3), narrowing the gap; next both lines sit low and nearly parallel (Stage 4); finally, if birth rates sink below replacement for decades, an older population nudges crude death rates above birth rates (Stage 5). Always divide (CBR − CDR) by 10 to express RNI as a percentage.",
    transfer: {
      setting: "UN population briefing",
      prompt: "A Southeast Asian nation reports CBR falling from 31 to 17 per 1,000 over 25 years as secondary schooling for girls expanded, while CDR stays near 7 per 1,000 (RNI +1.0%). Which DTM stage and justification match this record?",
      choices: [
        "Stage 3, because sustained fertility decline is actively closing the gap above an already low death rate",
        "Stage 2, because any positive natural increase above zero indicates high pre-transition fertility",
        "Stage 1, because agricultural employment still persists alongside modern urban clinics",
      ],
      correct: 0,
    },
    show: {
      prompt: "Two countries both show an RNI near +0.2%: Country X has CBR 42 and CDR 40, whereas Country Y has CBR 10 and CDR 8. Why must a geographer place them at opposite ends of the DTM?",
      choices: [
        "Country X belongs in Stage 4 due to low growth, while Country Y belongs in Stage 2 due to low mortality",
        "Country X reflects high-stationary Stage 1 volatility, whereas Country Y reflects low-stationary Stage 4 stability",
        "Both belong in Stage 4 because identical natural-increase rates guarantee matching age structures",
      ],
      correct: 1,
      rubric: {
        what: "placing countries on the Demographic Transition Model using CBR, CDR, RNI calculations, and multi-decade trends",
        notYet: "Assigns DTM stages using growth rate alone or confuses Stage 2 mortality decline with Stage 3 fertility decline.",
        partly: "Places countries into accurate DTM stages from current CBR and CDR values, needing guidance to explain twenty-year trends or aging-driven Stage 5 mortality.",
        yes: "Computes RNI accurately and justifies each country's DTM placement using both vital-rate levels and directional change over time.",
      },
    },
  },

  "aivo.geography.9.apply-models-history": {
    materials: "1890s Iowa rail-town spacing maps, Christaller hexagonal overlays, and 15th-century printing-press diffusion maps",
    stimulus:
      "Historical Geography Comparison — Applying Spatial Models to Past Patterns\n• Case 1 (1890s Iowa Rail Towns — Central Place Theory): Small grain-elevator depots sat ~12–16 km apart (one-day wagon round-trip range); county-seat hubs with banks and courts sat ~45–55 km apart. Deviations: towns bunched tightly along river crossings and diagonal trunk railways rather than forming uniform hexagons.\n• Case 2 (European Printing Presses, 1455–1490 — Spatial Diffusion): After Mainz (1455), presses opened by 1470 in distant major trade hubs—Venice, Paris, Rome, and Basel—before reaching smaller German towns only 60 km from Mainz.",
    teach:
      "Geographic models simplify complex landscapes to test why historical patterns emerged where they did—and inspecting where a model misses is just as revealing as seeing where it fits. Walter Christaller's Central Place Theory explains the regular spacing of 1890s Iowa prairie towns through threshold (minimum population needed to support a service) and range (distance farmers would travel by wagon), predicting closely spaced grain towns nested inside wider county-seat trade areas. Yet real topography and diagonal rail lines warped those ideal hexagons. Likewise, Europe's early printing press bypassed nearby small villages to leapfrog first into distant commercial capitals like Venice and Paris, illustrating hierarchical diffusion before contagious spread filled surrounding towns.",
    guided: {
      prompt: "In Case 2, what historical evidence shows that Europe's printing press spread primarily by hierarchical diffusion rather than pure contagious diffusion during 1455–1470?",
      choices: [
        "Paper mills operated exclusively along Alpine river valleys between southern Germany and northern Italy",
        "Major commercial centers like Venice and Paris adopted presses before smaller towns located much closer to Mainz",
        "Every town within 60 kilometers of Mainz built a print shop within five years of the Gutenberg Bible",
      ],
      correct: 1,
      hint: "Compare whether distant major hubs adopted printing earlier than nearby smaller settlements.",
    },
    practice: {
      prompt: "In Case 1, why did 1890s county seats with banks and district courts sit roughly 45–55 km apart while local grain depots sat only 12–16 km apart?",
      choices: [
        "Federal railroad charters prohibited building two courthouses inside the same river watershed",
        "Iowa farmers harvested grain only once every four years, reducing demand for nearby storage",
        "Specialized services required a larger customer threshold and justified longer occasional trips than daily grain hauling",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each historical observation from the case brief to the geographic model concept it illustrates.",
      pairs: [
        ["One-day wagon distance setting 12–16 km spacing between grain depots", "Central place range"],
        ["Large regional population needed to sustain a specialized bank or court", "Central place threshold"],
        ["River valleys and diagonal rail tracks distorting ideal hexagonal spacing", "Model limitation on real terrain"],
        ["Presses jumping from Mainz directly to Venice, Paris, and Rome", "Hierarchical diffusion"],
      ],
    },
    check: {
      prompt: "A historian argues Central Place Theory failed completely in 1890s Iowa because towns did not form geometrically perfect hexagons. How would a geographer respond?",
      choices: [
        "The model succeeded in explaining nested town-size spacing while departures highlight real transport corridors and rivers",
        "Central Place Theory applies solely to twentieth-century metropolitan subways and cannot describe rural farming belts",
        "Perfect hexagons always appear on historical maps once counties adjust their political boundaries",
      ],
      correct: 0,
    },
    reteach:
      "Treat a geographic model as a baseline hypothesis, never a rigid photograph of reality. Step one: match the model's core rule to the historical record (such as wagon range explaining small-town spacing, or hub-to-hub leaps signaling hierarchical diffusion). Step two: flag where real physical terrain, rail junctions, or local politics bend the ideal geometry—those deviations pinpoint the extra historical forces at work.",
    transfer: {
      setting: "Historical epidemiology seminar",
      prompt: "During the 1918 influenza pandemic, outbreaks struck major Atlantic and Midwest rail-hub cities days before appearing in rural counties directly adjacent to the initial port city, and then radiated outward along country roads. Which diffusion sequence matches this historical record?",
      choices: [
        "Relocation diffusion followed by complete containment along coastal river valleys",
        "Hierarchical diffusion linking major transport hubs first, followed by contagious spread into surrounding rural towns",
        "Uniform isotropic expansion moving at an equal daily pace in every compass direction",
      ],
      correct: 1,
    },
    show: {
      prompt: "Applying Central Place Theory to 1880s Kansas wheat towns, a student finds small elevator stops spaced ~14 km apart along flat plains, larger market towns ~50 km apart, and an unexpected cluster of three depots packed 5 km apart at a river-ferry crossing. Which analysis captures both fit and mismatch?",
      choices: [
        "Reject the model outright because the three river-crossing depots violate hexagonal symmetry across the entire state",
        "Claim the three river-crossing depots prove farmers refused to travel farther than 5 km anywhere in Kansas",
        "Credit range and threshold for explaining the 14 km and 50 km plains hierarchy, while citing break-of-bulk river transport for the local cluster",
      ],
      correct: 2,
      rubric: {
        what: "applying spatial models such as central place theory or diffusion to historical evidence while noting model limits",
        notYet: "Names a model without linking its mechanism to historical spacing or ignores clear exceptions in the historical map.",
        partly: "Matches historical spacing or spread to a geographic model accurately while omitting why real physical or transport features caused deviations.",
        yes: "Uses model mechanisms (threshold, range, hierarchical vs. contagious spread) to explain historical patterns and explicitly accounts for real-world deviations.",
      },
    },
  },

  "aivo.geography.9.build-future-scenarios": {
    materials: "ten-year groundwater trend charts, county land-use ledgers, and scenario early-warning matrices",
    stimulus:
      "Regional Baseline — High Plains County Trend Ledger (2015–2025)\n• Aquifer saturated thickness: falling 0.45 m/year (roughly 18 years of high-volume pumping left under current irrigation)\n• Agricultural land: 62% center-pivot irrigated corn; 38% dryland wheat and pasture\n• Utility-scale wind & solar leases: grew 180% since 2018, contributing 24% of local school-district tax revenue\n• Demographics: public school enrollment down 4% over the decade; town median age rose from 38 to 43",
    teach:
      "Geographers do not predict a single inevitable future; they construct multiple plausible scenarios from the same empirical trends so communities can recognize which trajectory is unfolding early enough to act. Starting from High Plains County's 2015–2025 ledger—a dropping water table alongside surging renewable-energy leases—two contrasting futures emerge. In Scenario A (Managed Dryland & Energy Transition), growers adopt strict pumping caps, shift toward drought-tolerant crops, and reinvest wind-solar tax revenues into rural broadband and regional clinics; in Scenario B (Abrupt Depletion & Contraction), unrestrained pumping exhausts shallow wells, farm insolvencies accelerate, and school consolidation triggers faster youth out-migration. Naming distinct early-warning indicators lets planners monitor which path is taking hold.",
    guided: {
      prompt: "Using the High Plains County baseline ledger, which early-warning indicator during 2026–2029 would signal that Scenario B (Abrupt Depletion & Contraction) is gaining momentum?",
      choices: [
        "Local irrigators vote to meter groundwater wells and cut seasonal pumping allocations by 15%",
        "Regional electric co-ops sign ten-year transmission upgrades supporting additional solar leases",
        "Annual water-table decline steepens past 0.60 m/year while shallow irrigation wells go dry and farm auctions double",
      ],
      correct: 2,
      hint: "Look for a measurable physical and economic signal showing accelerating resource exhaustion rather than managed adaptation.",
    },
    practice: {
      prompt: "Why do geographers anchor both contrasting scenarios to the exact same 2015–2025 county baseline trends instead of inventing different starting facts for each future?",
      choices: [
        "Holding baseline conditions constant isolates how policy choices, prices, and water thresholds steer one place down diverging paths",
        "Using identical starting figures proves that groundwater depletion and demographic shifts will produce the same outcome regardless of policy",
        "County statistical agencies prohibit planners from modeling renewable-energy revenue alongside irrigation records",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each observable 2027 county trend into the High Plains scenario it warns planners is emerging.",
      pairs: [
        ["Voluntary groundwater-district metering cuts aquifer drawdown to 0.15 m/year", "Scenario A: Managed transition"],
        ["High-school graduating class shrinks 18% after two local grain elevators close", "Scenario B: Depletion and contraction"],
        ["Drought-tolerant sorghum and solar-lease royalties stabilize county tax receipts", "Scenario A: Managed transition"],
        ["Irrigation well pumps drop below intake depth across one-third of western parcels", "Scenario B: Depletion and contraction"],
      ],
    },
    check: {
      prompt: "A planning intern proposes 'average July sunshine hours remain high' as an early-warning sign separating Scenario A from Scenario B. Why does that indicator fail to distinguish the two futures?",
      choices: [
        "High Plains solar radiation occurs only during winter months when center-pivot corn is dormant",
        "Sunny July weather happens in both futures and does not signal whether water use or tax diversification is shifting",
        "Meteorological stations refuse to publish sunshine totals alongside county aquifer depth reports",
      ],
      correct: 1,
    },
    reteach:
      "Strong geographic scenarios work like a fork in a highway. Before the fork lies shared baseline data—actual water-table trends, tax sources, and enrollment shifts. After the fork, each branch tells a coherent story driven by specific human decisions or physical thresholds. A useful early-warning sign must be measurable, timely, and exclusive to one branch—if it would appear equally in both futures, it cannot tell planners which road the community has taken.",
    transfer: {
      setting: "Mountain resort town council",
      prompt: "A ski-dependent mountain town sees winter snowpack falling 12% per decade while summer mountain-biking visits grew 45% in five years. Planners sketch Scenario 1 (Four-Season Trail & Remote-Work Hub) and Scenario 2 (Winter-Revenue Bust & Vacancy). Which pair names a valid, distinct warning sign for each scenario?",
      choices: [
        "Both scenarios: annual mountain elevation measurements remaining constant at the summit",
        "Scenario 1: steeper winter snowfall drops; Scenario 2: higher July trailhead parking occupancy",
        "Scenario 1: summer lodging tax overtakes January receipts; Scenario 2: two anchor lodges default after consecutive short ski seasons",
      ],
      correct: 2,
    },
    show: {
      prompt: "A coastal port city faces rising container automation (+30% automated cranes) and 3 mm/yr sea-level rise. Which proposal builds two rigorous scenarios with diagnostic warning signs from those exact baseline trends?",
      choices: [
        "Path 1 (Resilient Logistics Retraining — sign: port tech-training placements and raised quay approvals); Path 2 (Displaced Workforce & Flood Disruption — sign: dockworker unemployment spikes and recurring king-tide terminal closures)",
        "Path 1 (Zero Sea-Level Rise by 2030 — sign: tidal gauges shut down); Path 2 (Instant Port Closure — sign: shipping lanes shift inland)",
        "Path 1 (Unchanged Port Operations — sign: cargo ships keep arriving); Path 2 (Same Port Operations — sign: summer humidity remains elevated)",
      ],
      correct: 0,
      rubric: {
        what: "building two plausible diverging future scenarios from shared current trends and naming diagnostic warning signs for each",
        notYet: "Describes only one linear forecast or offers vague warning signs that could occur equally under either future.",
        partly: "Drafts two distinct plausible futures from baseline data while pairing them with generic indicators that do not cleanly separate the trajectories.",
        yes: "Constructs two evidence-grounded diverging scenarios from shared baseline trends and defines measurable, distinct early-warning signs for each path.",
      },
    },
  },

  "aivo.geography.9.critique-regionalization": {
    materials: "world regional boundary maps, linguistic-climate-economic attribute tables, and regionalization critique cards",
    stimulus:
      "Regionalization Audit — Testing the Label 'Middle East and North Africa (MENA)'\n• Shared traits grouped well: Predominantly arid/semi-arid climates across much of the Sahara and Arabian Peninsula; historic overland and Mediterranean trade links; wide use of Arabic across 18+ states.\n• Internal contrasts obscured: Major non-Arabic national languages (Turkish in Türkiye, Persian/Farsi in Iran, Hebrew in Israel, Amazigh and Kurdish across multiple states); alpine/humid highland climates in northern Iran and Anatolia; sharp economic divide between high-income hydrocarbon exporters (Qatar, UAE) and lower-income agricultural or diversified economies (Yemen, Morocco, Egypt).\n• Boundary ambiguity: Different atlases variously include or exclude Türkiye, Sudan, Mauritania, and Cyprus depending on whether they prioritize religion, climate, language, or geopolitics.",
    teach:
      "Regions are analytical mental constructs invented by geographers, governments, and organizations to organize spatial information—not permanent lines etched into Earth's crust. Critiquing a common regionalization such as 'Middle East and North Africa (MENA)' requires testing what the label groups accurately alongside what it distorts or leaves out. MENA effectively highlights broad arid-zone water challenges and historic trans-regional trade networks, yet it blurs major linguistic differences (grouping Persian-speaking Iran and Turkish-speaking Türkiye with Arabic-speaking states), conceals sharp wealth gaps between oil-exporting Gulf states and agricultural economies, and even carries a Eurocentric name ('Middle East' relative to Western Europe).",
    guided: {
      prompt: "According to the MENA regionalization audit, what is a key limitation of using the single label 'MENA' when studying national economic structures?",
      choices: [
        "It lumps capital-rich hydrocarbon exporters like Qatar together with lower-income agricultural and service economies like Morocco and Yemen",
        "It separates every coastal Mediterranean country into an entirely different continental classification system",
        "It excludes every Arabic-speaking state located west of the Nile River delta from regional economic statistics",
      ],
      correct: 0,
      hint: "Look under 'Internal contrasts obscured' for the economic differences hidden inside the umbrella label.",
    },
    practice: {
      prompt: "Why do two reputable world atlases disagree on whether to include Türkiye, Sudan, or Cyprus inside a 'Middle East' regional map?",
      choices: [
        "National borders in southwestern Asia shift across continents every time census boundaries update",
        "Different mapmakers prioritize different grouping criteria—such as geopolitics, language families, climate, or trade blocs",
        "Cartographic projections prevent placing both Mediterranean islands and Red Sea states on one page",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each feature of the 'MENA' regionalization as a strength it groups well or a limitation it masks.",
      pairs: [
        ["Highlighting shared arid-basin water scarcity and desalination policy needs", "Grouped well by MENA"],
        ["Treating Turkish-, Persian-, Hebrew-, and Kurdish-speaking populations as linguistically uniform", "Masked or poorly grouped"],
        ["Tracing historic caravan and maritime trade linkages connecting North Africa and Southwest Asia", "Grouped well by MENA"],
        ["Averaging wealthy Gulf oil monarchies with import-dependent agrarian economies", "Masked or poorly grouped"],
      ],
    },
    check: {
      prompt: "A geography class wants to compare water-management treaties across arid river basins from Morocco to Iraq, while another class wants to map Indo-European versus Afro-Asiatic language families. How should each class judge the MENA label?",
      choices: [
        "Both classes should abandon all regional categories because no map boundary is ever 100% homogeneous",
        "Both classes should use identical MENA borders since physical hydrography and language families always coincide",
        "The water-policy class finds MENA largely useful, whereas the language-family class must redraw borders because Persian and Kurdish differ from Arabic",
      ],
      correct: 2,
    },
    reteach:
      "Always evaluate a named region by asking: 'Useful for what purpose?' Every regional boundary highlights one theme while flattening others. First name the criteria the region captures cleanly (climate, trade corridor, or treaty bloc); next name specific outlier places or internal divisions that break the generalization; finally note whether shifting the analytical purpose requires switching to a different regional framework such as 'Southwest Asia' or 'Arab League.'",
    transfer: {
      setting: "Global journalism editorial meeting",
      prompt: "An international news desk plans a series on rainforest biodiversity using the single regional label 'Latin America.' Which critique identifies both what the label groups well and what it groups poorly for that story?",
      choices: [
        "It reflects shared Iberian colonial languages well, yet groups arid Patagonia, Andean tundra, and tropical Amazonia under one ecological umbrella",
        "It isolates every Spanish-speaking nation accurately while excluding Brazil's Portuguese-speaking Amazon basin automatically",
        "It matches tropical rainforest distribution precisely because every country south of the Rio Grande shares equatorial rainfall",
      ],
      correct: 0,
    },
    show: {
      prompt: "A policy institute evaluates using the regional term 'Sub-Saharan Africa' in a report on coastal port logistics. Which critique demonstrates mature geographic reasoning?",
      choices: [
        "Conclude the label is flawless because all 46 states share identical terrain, GDP levels, and deep-water port access",
        "Note that it captures shared tropical-latitudinal transport links while hiding huge contrasts between landlocked Sahel states, industrialized South Africa, and Indian Ocean island economies",
        "Reject the label strictly because the Sahara Desert spans fewer than three African countries on physical maps",
      ],
      correct: 1,
      rubric: {
        what: "critiquing a common world regionalization by weighing what it groups effectively against what internal variation or outliers it obscures",
        notYet: "Accepts or dismisses a regional label broadly without tying its usefulness to a specific map purpose or concrete outlier places.",
        partly: "Identifies either shared features captured by a regional label or notable internal exceptions, without connecting fit to analytical purpose.",
        yes: "Evaluates a named region against a specific analytical purpose, naming both coherent groupings and concrete linguistic, physical, or economic outliers obscured by the label.",
      },
    },
  },

  "aivo.geography.9.evaluate-farm-systems": {
    materials: "watershed water-budget tables, agricultural system scorecards, and soil organic-matter diagrams",
    stimulus:
      "Watershed Agriculture Brief — Semi-Arid Cimarron River Basin\n• Basin constraints: 360 mm annual rainfall; snowpack-fed reservoir allows a sustainable irrigation draw of at most 320 mm/season; sandy loam topsoil prone to wind erosion.\n• System X (Flood-Irrigated Monoculture Maize): Yield 11.2 metric tons/ha | Irrigation demand 640 mm/season | Soil organic matter 1.3% (declining) | Nitrate runoff 28 kg/ha/yr.\n• System Y (No-Till Drip Sorghum–Chickpea Rotation): Yield 7.4 metric tons/ha | Irrigation demand 210 mm/season | Soil organic matter 3.5% (rising) | Nitrate runoff 5 kg/ha/yr.",
    teach:
      "Evaluating farming systems geographically means matching agronomic performance to the physical limits of a specific watershed rather than chasing maximum short-term tonnage alone. In the semi-arid Cimarron River Basin, System X produces higher immediate grain tonnage (11.2 vs. 7.4 t/ha), yet its 640 mm irrigation draw doubles the basin's sustainable 320 mm allocation, depletes soil organic matter to 1.3%, and leaks 28 kg/ha of nitrates into downstream aquifers. System Y trades off peak per-hectare tonnage for long-term hydrologic viability—staying comfortably below the 320 mm water cap (210 mm), rebuilding moisture-holding soil humus through no-till residue and nitrogen-fixing chickpeas, and slashing nitrate runoff by over 80%.",
    guided: {
      prompt: "Comparing System X and System Y against the Cimarron River Basin's hydrologic limit, what quantitative trade-off makes System Y the stronger regional fit?",
      choices: [
        "System Y delivers a higher annual grain tonnage per hectare while requiring zero rainfall across the growing season",
        "System Y accepts 3.8 t/ha less peak yield in exchange for staying under the 320 mm sustainable water budget and improving soil organic matter",
        "System Y eliminates all fertilizer inputs while expanding flood-irrigation canals across sandy loam ridges",
      ],
      correct: 1,
      hint: "Weigh the yield difference (11.2 vs. 7.4 t/ha) directly against the basin's 320 mm sustainable irrigation cap and soil trends.",
    },
    practice: {
      prompt: "Why does including chickpeas in System Y's rotation alongside no-till residue improve both soil health and downstream water quality?",
      choices: [
        "Chickpeas require deep flood-basin standing water that dilutes agricultural runoff before it leaves fields",
        "No-till planting removes all crop stubble after harvest so winter winds smooth sandy loam furrows",
        "Nitrogen-fixing legumes and undisturbed surface residue boost organic matter, curb erosion, and cut synthetic nitrate leaching",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each metric from the Cimarron Basin farm comparison to the sustainability criterion it evaluates.",
      pairs: [
        ["640 mm vs. 210 mm seasonal extraction compared against a 320 mm cap", "Watershed water demand"],
        ["11.2 vs. 7.4 metric tons of harvested grain per hectare", "Short-term crop yield"],
        ["1.3% declining vs. 3.5% rising soil organic matter under no-till cover", "Long-term soil health"],
        ["28 kg/ha vs. 5 kg/ha annual nitrate leaching into river tributaries", "Downstream water-quality impact"],
      ],
    },
    check: {
      prompt: "A grower argues System X must be chosen because 11.2 t/ha beats 7.4 t/ha on gross harvest output. Which basin-scale rebuttal directly addresses that argument?",
      choices: [
        "Drawing 640 mm from a 320 mm renewable water budget rapidly empties the reservoir, making 11.2 t/ha impossible to sustain over a decade",
        "Sorghum and chickpeas always sell for triple the global market price of irrigated maize in every export port",
        "Flood irrigation prevents nitrate compounds from dissolving in sandy soils during summer storms",
      ],
      correct: 0,
    },
    reteach:
      "When comparing two farming systems for a watershed, build a three-column matrix: Yield, Soil Health, and Water Demand. Never judge a system in isolation from its environment—a water-intensive crop that thrives in a humid river delta can bankrupt an arid watershed. Explicitly state the trade-off: name what the winning system gives up (such as peak year-one tonnage) and prove why preserving soil structure and staying inside the water budget yields higher cumulative food security.",
    transfer: {
      setting: "Tropical highland watershed board",
      prompt: "On steep volcanic slopes with 2,400 mm annual rain, coffee growers compare sun-grown cleared plantations (high yield, 42 t/ha/yr topsoil erosion) against shade-grown terraced agroforestry (18% lower yield, 3 t/ha/yr erosion, intact stream flow). Which recommendation best fits this watershed?",
      choices: [
        "Select sun-grown cleared plantations because heavy tropical rainfall instantly replaces eroded volcanic topsoil each season",
        "Adopt shade-grown terraced agroforestry, accepting an 18% yield trade-off to prevent catastrophic slope erosion and stream siltation",
        "Install deep groundwater drip wells because 2,400 mm of annual rainfall creates severe desert water scarcity",
      ],
      correct: 1,
    },
    show: {
      prompt: "A humid lowland valley with abundant river recharge (1,200 mm/yr rain) but severe downstream dead-zone algae blooms evaluates Intensive Synthetic-Fertilizer Row Cropping (high yield, heavy phosphorus runoff) versus Cover-Cropped Strip-Till Rotation (8% lower yield, 75% less phosphorus runoff, deeper root structure). Which argument fits this region?",
      choices: [
        "Choose intensive row cropping because abundant rainfall ensures soil phosphorus never leaves level fields",
        "Eliminate all grain farming immediately because any 8% yield difference prevents regional food production",
        "Recommend cover-cropped strip-till rotation because the modest 8% yield trade-off sharply curbs nutrient pollution while preserving soil structure in a wet watershed",
      ],
      correct: 2,
      rubric: {
        what: "evaluating competing farming systems on yield, soil health, and water demand to justify a watershed-specific fit",
        notYet: "Picks one farming system using a single metric such as highest yield without addressing watershed water limits or soil impacts.",
        partly: "Compares two systems across yield, soil, and water metrics while omitting an explicit trade-off argument tailored to local watershed constraints.",
        yes: "Weighs yield, soil health, and hydrologic limits quantitatively and defends a watershed-appropriate system while acknowledging its specific trade-offs.",
      },
    },
  },

  "aivo.geography.9.explain-commons-problem": {
    materials: "open-access fishery payoff tables, quota-management policy briefs, and EEZ maritime boundary maps",
    stimulus:
      "Shared-Resource Brief — Eastern Pacific Open-Ocean Yellowfin Tuna Fishery\n• Biological renewal ceiling: 60,000 metric tons/year keeps spawning biomass stable.\n• Open-access outcome: 120 international vessels each haul an average of 750 metric tons/year = 90,000 metric tons/year (50% above sustainable renewal). Any captain who cuts catch voluntarily loses immediate income while rival fleets capture the unharvested fish.\n• Policy Trial — Regional Catch Shares (ITQs) & Spawning Closures: Member nations set a 54,000-ton total allowable catch divided into tradable vessel quotas tracked by satellite vessel monitoring (VMS). Result after 6 years: spawning biomass rose 34%, though small artisanal boats struggled to afford quota leases and non-signatory distant-water vessels still poached outside patrol zones.",
    teach:
      "A tragedy of the commons occurs when a shared, rival resource lacks enforceable access limits, creating a rational trap for individual users. In the open-ocean yellowfin tuna fishery, every boat captures 100% of the profit from an extra ton of fish while sharing the biological cost of stock depletion across all 120 vessels—so individually sensible choices add up to a 90,000-ton harvest that exceeds the 60,000-ton renewal ceiling by 50%. Real-world responses such as Regional Catch Shares (Individual Transferable Quotas, or ITQs) combined with satellite monitoring align individual incentives with stock recovery, yet geographers also evaluate their limits: quota costs can squeeze out small local fishers, and open-ocean enforcement remains difficult against non-signatory fleets.",
    guided: {
      prompt: "In the open-access phase of the tuna fishery brief, why does a single captain acting rationally still accelerate the collapse of the shared stock?",
      choices: [
        "Open-ocean tuna captains lack sonar equipment capable of estimating the weight of their own daily catch",
        "International maritime treaties legally require every vessel to harvest at least 750 metric tons annually",
        "Each boat receives all revenue from extra fish it catches while the cost of shrinking stock is spread across 120 competing vessels",
      ],
      correct: 2,
      hint: "Compare who receives the immediate benefit of catching extra tuna versus who absorbs the long-term cost of depletion.",
    },
    practice: {
      prompt: "How did setting a 54,000-ton cap under Individual Transferable Quotas (ITQs) with satellite tracking change vessel incentives compared with open access?",
      choices: [
        "Guaranteeing each quota holder a fixed share of a capped harvest removed the incentive to overharvest before rival boats arrived",
        "Eliminating all seasonal spawning closures allowed fleets to fish continuously across every coastal nursery",
        "Raising total fleet harvests from 90,000 tons to 120,000 tons increased export prices for artisanal boats",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each detail from the Eastern Pacific tuna brief as a driver of the commons problem, a strength of the ITQ response, or a remaining governance challenge.",
      pairs: [
        ["120 open-access vessels harvesting 90,000 tons against a 60,000-ton renewal rate", "Driver of commons depletion"],
        ["54,000-ton total allowable catch paired with satellite VMS monitoring lifting biomass 34%", "Strength of the policy response"],
        ["Small artisanal fishers priced out when quota leases consolidate among industrial fleets", "Equity trade-off of ITQs"],
        ["Non-signatory vessels fishing illegally beyond national patrol jurisdictions", "High-seas enforcement gap"],
      ],
    },
    check: {
      prompt: "A commentator claims the 34% rebound in spawning biomass proves ITQ catch shares solved every problem in the tuna fishery. Which evidence from the brief requires a more balanced evaluation?",
      choices: [
        "Spawning biomass grew because natural tuna reproduction exceeded 54,000 metric tons per year",
        "Quota consolidation burdened small artisanal boats and non-signatory vessels still evaded high-seas patrols",
        "Satellite vessel monitoring operates continuously across open-ocean shipping lanes day and night",
      ],
      correct: 1,
    },
    reteach:
      "A commons problem is NOT caused by users ignoring math—it happens because open-access rules pay each user privately for taking more while charging everyone collectively when the pool shrinks. To evaluate any real fix (such as catch quotas, community co-management, or marine reserves), check three tests: Does it cap total extraction below renewal? Can agencies monitor and enforce compliance across borders? And who gains or loses access under the new rules?",
    transfer: {
      setting: "Groundwater basin governance forum",
      prompt: "Forty ranches pump from one shared unregulated aquifer; each rancher who cuts pumping alone loses crop income while neighbors draw the saved water anyway. The basin adopts metered pumping caps with community-monitored water banks, slowing drawdown by 60%—though new young farmers cannot easily buy water rights. Which evaluation matches this outcome?",
      choices: [
        "The aquifer is not a commons because individual ranches hold private deeds to the surface soil above the water",
        "Metered caps worsened the commons problem by encouraging every ranch to pump twice as much each summer",
        "Metered caps curtailed over-extraction by tying private allocations to a shared limit, while creating an entry-barrier equity trade-off",
      ],
      correct: 2,
    },
    show: {
      prompt: "An international commission weighs two proposals for a shrinking shared cod stock (renewal: 40,000 t/yr; current open-access catch: 68,000 t/yr): Proposal 1 relies on voluntary pledges; Proposal 2 sets enforceable 35,000 t/yr community-allocated quotas with onboard observers and reserves 25% for local small boats. Which assessment is most rigorous?",
      choices: [
        "Proposal 2 addresses the open-access incentive trap through a sub-renewal enforceable cap while protecting artisanal access, whereas voluntary pledges leave defectors rewarded",
        "Proposal 1 works better because every fishing captain naturally cuts catch below 40,000 tons once informed of the renewal figure",
        "Neither proposal changes incentives because biological renewal rates rise automatically whenever open-access catch increases",
      ],
      correct: 0,
      rubric: {
        what: "explaining why rational individual choices degrade an open-access commons and evaluating strengths and limits of a governance fix",
        notYet: "Blames resource decline solely on individual ignorance without explaining the open-access incentive structure or evaluating policy trade-offs.",
        partly: "Explains the open-access incentive trap clearly while evaluating a management rule along only one dimension (biological recovery or equity).",
        yes: "Explains how private gain plus shared depletion drives overuse and rigorously evaluates a real governance rule on effectiveness, enforcement, and equity.",
      },
    },
  },

  "aivo.geography.9.explain-soil-formation": {
    materials: "soil-horizon profile diagrams, CLORPT factor cards, and regional climate-geology overlays",
    stimulus:
      "Pedology Profile Comparison — Two Contrasting Soil Horizons\n• Profile 1 (Kansas Tallgrass Prairie — Mollisol): Parent rock: calcareous windblown loess | Climate: 720 mm rain/yr, cold winters, warm summers | Organisms: dense fibrous perennial prairie grasses and burrowing earthworms -> Result: 55 cm dark organic-rich A horizon retaining calcium and soluble nutrients.\n• Profile 2 (Amazon Lowland Rainforest — Oxisol): Parent rock: deeply weathered Precambrian granite shield | Climate: 2,600 mm rain/yr, 27°C year-round | Organisms: rapid fungal and microbial breakdown -> Result: thin 4 cm litter layer over intensely leached red iron- and aluminum-oxide clay (most ecosystem nutrients sit in living trees, not the soil).",
    teach:
      "Soil scientists explain why soil profiles differ from place to place through five interacting factors summarized as CLORPT—climate, organisms, relief (topography), parent material, and time. Comparing a Kansas prairie Mollisol with an Amazon rainforest Oxisol shows why lush forests do not automatically sit atop thick, fertile soils. On the temperate prairie, calcium-rich loess rock, seasonal winter freezes that slow decay, and deep fibrous grass roots build a 55 cm humus-rich A horizon. In the humid equatorial basin, warm year-round temperatures speed microbial decay while 2,600 mm of rain leaches soluble minerals downward out of ancient weathered granite, leaving nutrient-poor red oxide clays beneath a razor-thin organic mat.",
    guided: {
      prompt: "Using the two pedology profiles, why does the Kansas grassland develop a 55 cm organic-rich topsoil while the far lusher Amazon rainforest holds only a 4 cm litter layer?",
      choices: [
        "Cold winters slow decay and deep prairie grass roots enrich loess, whereas intense tropical heat and 2,600 mm rain rapidly decompose and leach nutrients",
        "Prairie winds blow nutrient-rich volcanic ash from eastern mountains across Kansas every spring while blocking rain from reaching the Amazon",
        "Amazon rainforest trees lack fungal decomposers, leaving granite bedrock bare beneath shallow surface roots",
      ],
      correct: 0,
      hint: "Contrast how temperature, rainfall leaching, and organism root turnover behave differently in Profiles 1 and 2.",
    },
    practice: {
      prompt: "Based on Profile 2, what happens to soil fertility within a few years if Amazon Oxisol forest is cleared and burned for permanent row-crop pasture?",
      choices: [
        "Deep calcium reserves inside ancient Precambrian granite rapidly rise to replace cleared rainforest litter",
        "Because most nutrients resided in living biomass rather than leached red clay, heavy rain quickly washes away remaining ash fertility",
        "Removing canopy shade cools tropical soils enough to build a 55 cm prairie Mollisol within five rainy seasons",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pedology observation to the primary soil-forming factor (climate, organisms, or parent rock) acting in that profile.",
      pairs: [
        ["2,600 mm annual rainfall flushing soluble base minerals out of upper horizons", "Climate (leaching and temperature)"],
        ["Fibrous prairie roots and burrowing worms mixing dark humus 55 cm deep", "Organisms (biological mixing)"],
        ["Calcareous windblown loess supplying abundant calcium carbonate minerals", "Parent rock (mineral substrate)"],
        ["Year-round 27°C warmth accelerating microbial breakdown of fallen leaves", "Climate (leaching and temperature)"],
      ],
    },
    check: {
      prompt: "A student inspects a deep, black temperate soil and concludes that parent rock alone dictates whether any soil becomes fertile. Which two-profile contrast counters that claim?",
      choices: [
        "Windblown loess occurs exclusively on mountain peaks above the snowline in both hemispheres",
        "Granite bedrock always dissolves completely within fifty years regardless of annual precipitation",
        "Even identical rock weathers differently when heavy tropical rainfall leaches bases away versus moderate rain retaining humus under grass roots",
      ],
      correct: 2,
    },
    reteach:
      "Think of every soil profile as a recipe cooked by three main partners over time: parent rock provides the raw mineral ingredients, climate controls the rate at which water washes minerals away and warmth decomposes plant matter, and organisms supply roots, leaf litter, and decomposers. Whenever you compare two soil columns, cite at least two contrasts—such as moderate rain plus grass roots building dark Mollisols versus heavy equatorial leaching plus rapid decay leaving red Oxisols.",
    transfer: {
      setting: "Agricultural extension workshop",
      prompt: "Farmers compare two soils formed over similar limestone bedrock: a semi-arid Utah plateau (280 mm rain, sparse sagebrush) with a pale, shallow topsoil and hard white calcium crust near the surface, versus an Illinois woodland-prairie border (950 mm rain, dense grasses) with deep dark topsoil. What explains the contrast?",
      choices: [
        "Limited rainfall and sparse vegetation in Utah reduce organic buildup and allow upward evaporation to precipitate surface calcium crusts",
        "Limestone bedrock contains no calcium minerals in Illinois while holding excess metallic iron in Utah",
        "Cold Illinois winters prevent rain from infiltrating limestone, trapping all clay particles on the surface",
      ],
      correct: 0,
    },
    show: {
      prompt: "A soil survey contrasts a boreal spruce-forest Spodosol (acidic pine needles, cool wet climate over sandy glacial outwash, pale bleached E horizon) against a volcanic Andean Andisol (porous mineral-rich volcanic ash, mild moist highlands, thick dark humus). Which explanation accurately cites parent rock, climate, and organisms?",
      choices: [
        "Both profiles differ strictly because boreal forests grow at lower elevations than volcanic ash plains",
        "Acidic spruce needles and wet leaching over quartz sand bleach the Spodosol, whereas mineral-rich volcanic ash and moderate highland warmth build dark, fertile Andisol",
        "Pine needles neutralize soil acidity in boreal sands while Andean rainfall dissolves all volcanic ash before roots can anchor",
      ],
      correct: 1,
      rubric: {
        what: "explaining how climate, organisms, and parent rock interact to produce contrasting soil profiles",
        notYet: "Attributes differences between soil profiles to a single vague factor without citing horizon evidence or rock-climate-organism interactions.",
        partly: "Connects climate or parent material to horizon color and depth while leaving out how biological activity alters nutrient retention.",
        yes: "Synthesizes climate, organisms, and parent rock across two concrete contrasts to account for distinct soil horizons and fertility.",
      },
    },
  },

  "aivo.geography.9.frame-spatial-question": {
    materials: "municipal GIS layer catalogs, spatial-inquiry framing templates, and neighborhood heat-island briefs",
    stimulus:
      "Municipal GIS Scoping Brief — Summer Heat Emergencies in Metro Valley\n• Community concern: Emergency dispatchers recorded a 48% surge in July heat-exhaustion calls over the past five summers.\n• Available city & federal GIS layers:\n  1. Land-surface temperature (LST) thermal satellite raster (30 m resolution)\n  2. Street-tree canopy & impervious-surface polygon layer\n  3. Public library, transit-hub, and cooling-center point layer\n  4. Street-network pedestrian routing layer\n  5. Census block-group table (median income, residents age 65+, households without air conditioning)\n  6. Historical downtown monument plaques point layer",
    teach:
      "Geographic inquiry starts by converting a broad civic complaint into a focused spatial question—one that asks where a phenomenon concentrates, why it occurs in those locations, and what mapped layers are required to test the explanation. Saying 'summers are too hot in Metro Valley' is a general observation, not a spatial question. Reframing it as 'Which residential block groups combine daytime surface temperatures above 38°C, high shares of seniors without air conditioning, and walking distances over 800 m from cooling centers?' defines measurable variables and pinpoints the exact GIS layers needed—thermal raster, street network, cooling-center points, and demographic block groups—while excluding irrelevant layers such as historical plaques.",
    guided: {
      prompt: "Which reformulation turns Metro Valley's summer heat concern into the most actionable spatial question for GIS analysis?",
      choices: [
        "Why do residents across Metro Valley prefer indoor recreation whenever July afternoons grow humid?",
        "Which residential block groups combine extreme land-surface heat, high senior or AC-lacking shares, and poor walking access to cooling centers?",
        "How many total days above 35°C occurred across the entire state during the previous fifty years?",
      ],
      correct: 1,
      hint: "Choose the question that specifies location units (block groups), measurable physical/social traits, and distance relationships.",
    },
    practice: {
      prompt: "To determine where new public cooling centers would reduce emergency heat calls most effectively, which combination of layers from the brief is essential—and which layer can be omitted?",
      choices: [
        "Essential: monument plaques and tree canopy only; omit census demographics because heat affects every building identically",
        "Essential: thermal satellite raster alone; omit street networks and cooling-center points to keep the map uncluttered",
        "Essential: thermal raster, census vulnerability table, cooling-center points, and pedestrian street network; omit monument plaques",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Metro Valley GIS layer to the specific analytical question it answers inside the heat-equity study.",
      pairs: [
        ["30 m thermal land-surface temperature raster", "Where do urban heat islands peak during July afternoons?"],
        ["Census block-group age 65+ and no-AC table", "Which neighborhoods house residents most physiologically vulnerable?"],
        ["Cooling-center points paired with street-network routing", "Who lives beyond a safe walking distance from relief sites?"],
        ["Tree-canopy and impervious-surface polygon layer", "Which physical land-cover features intensify local surface heat?"],
      ],
    },
    check: {
      prompt: "A student team loads only the thermal satellite raster and cooling-center points, skipping the census vulnerability table and pedestrian street network. What blind spot will their map leave behind?",
      choices: [
        "It cannot tell whether a hot zone is an uninhabited parking lot or a senior neighborhood cut off by an uncrossable highway",
        "It prevents satellite sensors from measuring afternoon temperatures over concrete roof surfaces accurately",
        "It forces the GIS software to convert all cooling-center point markers into county-wide average polygons",
      ],
      correct: 0,
    },
    reteach:
      "Build a strong spatial question with a three-part checklist: (1) Place unit—what map scale or boundary are we comparing (census blocks, intersections, watersheds)? (2) Spatial pattern or relationship—what overlap or distance gap are we testing? (3) Required layers—what specific physical, infrastructure, and demographic datasets answer that question directly without adding distracting layers?",
    transfer: {
      setting: "High-school student transit committee",
      prompt: "Students complain that after-school bus riders feel unsafe waiting in winter darkness. Which spatial question and GIS layer set converts that concern into a concrete mapping investigation?",
      choices: [
        "Ask how many total buses the district owns, using only regional highway speed-limit polygons",
        "Ask which school bus stops with high student boarding counts lack functional streetlamps and marked crosswalks, layering stop counts, lighting inventory, and crosswalk locations",
        "Ask whether winter sunset occurs earlier in December than June, using statewide time-zone boundary maps",
      ],
      correct: 1,
    },
    show: {
      prompt: "A riverfront town wants to investigate rising basement seepage after heavy rainstorms. Which pairing defines a rigorous spatial question and selects the exact GIS layers needed to investigate it?",
      choices: [
        "Question: Have regional storms grown wetter since 1980? Layers: state highway billboards, regional airport flight corridors, and county museum point markers",
        "Question: Which residents report disliking damp basements? Layers: voter registration rolls, municipal recreation calendars, and public library circulation logs",
        "Question: Which low-lying parcels combine aging storm mains and high impervious cover where seepage clusters? Layers: elevation model, storm drains, impervious cover, and 311 flood reports",
      ],
      correct: 2,
      rubric: {
        what: "reframing a local issue into a testable spatial question and selecting the exact GIS data layers required to investigate it",
        notYet: "States a broad non-spatial complaint or lists generic maps without matching specific data layers to measurable spatial variables.",
        partly: "Writes a place-based question while naming only physical or only demographic layers needed to evaluate the issue completely.",
        yes: "Crafts a precise, testable spatial question specifying spatial units and relationships, paired with a justified set of physical, infrastructure, and demographic GIS layers.",
      },
    },
  },

  "aivo.geography.9.interpret-satellite-image": {
    materials: "multispectral Landsat scene sheets, true-color vs. false-color NIR keys, and aerial interpretation guides",
    stimulus:
      "Remote-Sensing Scene Log — 30 m Landsat & High-Res Aerial Quadrant Metadata (Late July)\n• Quadrant NW: Irregular, mottled dark-green texture in true color; bright crimson in near-infrared (NIR) false color; branched dendritic stream valleys with no straight boundaries.\n• Quadrant NE: Crisp geometric rectangles and 800 m-diameter circles; alternating bright NIR crimson (irrigated crops) and pale tan (harvested stubble) squares aligned to section roads.\n• Quadrant SE: Tight rectilinear street grid; bright gray-white high-reflectance rooftops and dark asphalt highways; very low NIR response except one narrow linear park strip.\n• Quadrant SW: Smooth, winding ribbon appearing dark navy in true color and near-black in NIR false color because liquid water absorbs near-infrared energy.",
    teach:
      "Remote-sensing analysts classify Earth's land cover from satellite imagery by combining visual pattern clues—shape, size, texture, and shadow—with spectral reflectance across visible and near-infrared (NIR) bands. Healthy dense vegetation reflects NIR energy strongly, glowing bright red in standard false-color composites, whereas clear water absorbs NIR and appears nearly black. In our late-July scene, Quadrant NW's irregular boundaries, mottled canopy texture, and bright NIR signature mark natural forest; Quadrant NE's razor-sharp rectangles and circular center-pivot fields reveal commercial cropland; Quadrant SE's rectilinear street grid and low-NIR impervious roofs indicate dense urban area; and Quadrant SW's smooth, NIR-absorbing channel identifies a meandering river.",
    guided: {
      prompt: "In the remote-sensing scene log, which combined visual and spectral clues distinguish Quadrant NE's cropland from Quadrant NW's forest?",
      choices: [
        "Quadrant NE absorbs all near-infrared energy like deep ocean channels while Quadrant NW reflects pure white asphalt",
        "Quadrant NE shows branched dendritic stream networks without roads while Quadrant NW contains circular irrigated fields",
        "Quadrant NE exhibits crisp geometric rectangles and 800 m circles with mixed harvest colors, whereas Quadrant NW displays irregular mottled canopy",
      ],
      correct: 2,
      hint: "Both healthy crops and forests reflect strong NIR, so focus on shape, boundary regularity, and texture differences.",
    },
    practice: {
      prompt: "Why does the meandering river in Quadrant SW appear almost completely black in a near-infrared (NIR) false-color satellite composite?",
      choices: [
        "Liquid water absorbs near-infrared wavelengths strongly rather than reflecting them back to the satellite sensor",
        "River water reflects far more near-infrared radiation than healthy green leaves, overloading the dark filter",
        "Satellite optical sensors shut down automatically whenever orbital tracks pass over coastal floodplains",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each visual and spectral clue from the July satellite scene to the land-cover class it identifies.",
      pairs: [
        ["Irregular mottled canopy, dendritic streams, high continuous NIR reflectance", "Natural forest"],
        ["Geometric squares and 800 m center-pivot circles with harvest color shifts", "Irrigated cropland"],
        ["Rectilinear street grid, bright impervious roofs, low NIR reflectance", "Dense urban built-up area"],
        ["Smooth winding channel appearing dark navy in true color and near-black in NIR", "Open river water"],
      ],
    },
    check: {
      prompt: "An analyst looks at a true-color August image where a harvested wheat field looks pale tan and misclassifies it as an urban parking lot. Which additional cue helps separate bare cropland from urban pavement?",
      choices: [
        "Bare cropland always absorbs 100% of visible blue light, making every wheat parcel look bright emerald",
        "Checking multi-date seasonal imagery and spatial geometry reveals large regular field parcels that green up in spring without street grids or rooftops",
        "Urban parking lots always form 800-meter-wide circles bordered by meandering irrigation canals",
      ],
      correct: 1,
    },
    reteach:
      "When reading an aerial or satellite scene, work through four quick clues in order: Shape (human-made areas have straight lines, grids, or exact circles; natural forests and rivers curve irregularly), Texture (forest crowns look coarse and mottled; plowed fields and calm water look smooth), Spectral signature (healthy plants glow strong in near-infrared; water goes black; concrete stays flat gray), and Seasonal timing (cropland changes color dramatically between planting and harvest).",
    transfer: {
      setting: "Wildfire recovery mapping lab",
      prompt: "Comparing May and October false-color NIR satellite images of a mountain valley, an analyst sees a 12 km² irregular patch flip from bright crimson with mottled texture in May to charcoal gray-brown with zero NIR reflectance in October, bordered by unchanged crimson forest. What land-cover change occurred?",
      choices: [
        "Urban developers paved a rectilinear suburban subdivision with paved streets across steep cliffs in four months",
        "Farmers installed geometric center-pivot sprinklers to convert highland forest into irrigated alfalfa circles",
        "A wildfire burned natural forest canopy, destroying chlorophyll and removing the irregular patch's NIR reflectance",
      ],
      correct: 2,
    },
    show: {
      prompt: "A satellite tile of a coastal delta shows three zones: Zone 1 has crisp parallel rectangular grids and bright gray roofs with low NIR; Zone 2 has smooth dark NIR-absorbing braided channels; Zone 3 has irregular rough-textured crimson NIR patches bordering the channels. Which classification identifies all three accurately?",
      choices: [
        "Zone 1: urban built-up area; Zone 2: braided river water; Zone 3: natural riparian forest or wetland canopy",
        "Zone 1: natural coastal forest; Zone 2: irrigated cropland circles; Zone 3: paved interstate highway interchanges",
        "Zone 1: harvested wheat fields; Zone 2: urban parking decks; Zone 3: exposed desert granite bedrock",
      ],
      correct: 0,
      rubric: {
        what: "identifying land-cover types from aerial or satellite imagery using shape, texture, repeating patterns, and spectral reflectance",
        notYet: "Guesses land-cover labels from color alone without citing shape, texture, grid geometry, or spectral behavior.",
        partly: "Identifies two land-cover classes accurately from visual patterns while misreading seasonal bare fields or water reflectance.",
        yes: "Distinguishes forest, cropland, urban built-up land, and water accurately by integrating shape, texture, seasonal context, and NIR reflectance.",
      },
    },
  },

  "aivo.geography.9.map-cultural-realms": {
    materials: "world cultural-realm base maps, language-religion-architecture overlay sheets, and transition-zone case briefs",
    stimulus:
      "Cultural Transition-Zone Brief — Two Major Realm Boundaries\n• Boundary 1 (The Sahel — North Africa / Sub-Saharan Africa): Rather than an abrupt divide along state borders, the Sahel belt from Senegal to Sudan blends Arabic and Islam from trans-Saharan trade with Niger-Congo and Nilo-Saharan languages, West African earthen mosque architecture (e.g., Djenné), and pastoral-agricultural livelihoods.\n• Boundary 2 (U.S.–Mexico Borderlands — Anglo-America / Latin America): Politically sharp along the Rio Grande, yet culturally porous across twin metro areas (El Paso–Juárez, San Diego–Tijuana) where bilingual Spanish-English signage, Mexican-American architectural motifs, cross-border family ties, and binational commerce extend hundreds of kilometers north and south of the treaty line.",
    teach:
      "Cultural realms are macro-regions defined by shared historical trajectories, dominant language families, religious traditions, and built landscapes—yet cartographers must qualify every boundary they draw. Unlike sovereign borders patrolled by customs posts, cultural boundaries behave as gradual transition zones where traits overlap and blend. Justifying a boundary between North Africa and Sub-Saharan Africa across the Sahel uses clear linguistic and climate-livelihood shifts, while qualifying it acknowledges centuries of Islamic scholarship and trans-Saharan trade linking Timbuktu to Cairo; similarly, drawing the Anglo-American/Latin American boundary near the U.S.–Mexico border requires noting bilingual borderland communities stretching well across both sides.",
    guided: {
      prompt: "Why do geographers describe the Sahel as a cultural transition zone rather than a razor-sharp border separating North Africa from Sub-Saharan Africa?",
      choices: [
        "Trans-Saharan trade and migration blended Arabic, Islam, local African language families, and distinctive Sahelian architecture across a wide belt",
        "No national political borders exist anywhere between Senegal and Sudan on modern reference maps",
        "Saharan rainfall patterns shift the equator northward across West Africa every winter monsoon season",
      ],
      correct: 0,
      hint: "Examine how traits from both realms coexist and mix across the Sahel belt in Boundary 1.",
    },
    practice: {
      prompt: "What geographic evidence supports drawing a broad cultural-realm distinction near the U.S.–Mexico border while still qualifying that line on the map?",
      choices: [
        "Complete absence of Spanish speakers north of the Rio Grande and total absence of English trade south of it",
        "Dominant national legal-linguistic systems diverge across the border, yet bilingual signage, family networks, and architecture overlap hundreds of kilometers across twin metros",
        "Continental mountain ranges block every highway and rail crossing between California and Baja California",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each mapping detail as evidence justifying a broad cultural-realm boundary or evidence qualifying overlapping identities.",
      pairs: [
        ["Predominance of Spanish civic institutions south of the border versus English legal systems north", "Justifies broad realm boundary"],
        ["Bilingual El Paso–Juárez commercial corridors and cross-border family communities", "Qualifies overlapping transition zone"],
        ["Shift from Mediterranean-Saharan Arabic core toward Niger-Congo linguistic majority southward", "Justifies broad realm boundary"],
        ["West African earthen mosques such as Djenné blending Islamic faith with Sahelian masonry", "Qualifies overlapping transition zone"],
      ],
    },
    check: {
      prompt: "A textbook prints thick solid black lines separating world cultural realms with no shading or legend note. What misconception does that cartographic design risk teaching readers?",
      choices: [
        "That cultural realms cover smaller geographic areas than individual metropolitan neighborhoods",
        "That international ocean shipping routes never cross between neighboring continental realms",
        "That languages, religions, and cultural identities halt abruptly at crisp walls without blending or minority communities",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you map world cultural realms, do two things at once: justify your broad boundary and blur its edges honestly. To justify the line, cite at least two macro-scale cultural indicators (such as dominant language family, historical colonial or trade imprint, or architectural landscape). To qualify the line, shade a transition zone and name concrete overlapping communities—such as the Sahel or the U.S.–Mexico borderlands—showing that cultural identity grades across space rather than snapping off at a fence.",
    transfer: {
      setting: "Museum cartography curation team",
      prompt: "Curators mapping the boundary between the Slavic/Eastern European realm and Western/Central Europe consider placing a shaded band across western Ukraine, Poland, and the Baltic states. Why is a shaded transition band more accurate than a single rigid ink line?",
      choices: [
        "Historical shifts in empires, alphabets, religious traditions, and languages created overlapping cultural landscapes across that corridor",
        "Topographic maps show no major rivers or highways anywhere between Warsaw, Vilnius, and Kyiv",
        "European national borders follow uniform latitude lines that never intersect linguistic communities",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student maps the boundary between South Asia and Southeast Asia along Myanmar's western highlands. Which legend annotation best justifies the placement while qualifying cultural overlap?",
      choices: [
        "State that Indian and Southeast Asian cultures never exchanged religions, scripts, or maritime trade goods across the Bay of Bengal",
        "Cite shifts from Indo-Aryan/Dravidian linguistic cores toward Tibeto-Burman and Tai-Kadai realms, while shading a transition zone noting shared Buddhist heritage and cross-border ethnic groups",
        "Claim the boundary exists solely because Myanmar belongs to a separate tectonic plate disconnected from Eurasia",
      ],
      correct: 1,
      rubric: {
        what: "delineating world cultural realms with evidence-backed boundary justifications while qualifying gradual transition zones and overlapping identities",
        notYet: "Draws sharp cultural boundaries as absolute walls without citing cultural criteria or acknowledging mixed borderland communities.",
        partly: "Justifies broad cultural realm boundaries using language or religion while overlooking how transition zones blend overlapping identities.",
        yes: "Supports realm boundary placements with multi-trait cultural evidence and explicitly qualifies boundaries as porous transition zones with concrete regional examples.",
      },
    },
  },

  "aivo.geography.9.reframe-news-spatially": {
    materials: "current-events dispatch excerpts, Where–Why-There–Who-Affected graphic organizers, and corridor network maps",
    stimulus:
      "News Dispatch — 'Riverbend Rail Bridge Closed 14 Weeks After Flood Pier Scour'\n• Event summary: Heavy spring runoff scoured sediment beneath Pier 3 of the 1928 Riverbend Rail Bridge, forcing an emergency 14-week closure of the region's only double-track river crossing.\n• Local site facts: Upstream sand-and-gravel dredging 2 km above the bridge sped river velocity around the outer meander bend where Pier 3 sits.\n• Corridor facts: 18,000 daily commuters ride the commuter rail line (35% from lower-income Eastbank apartments without cars); upstream grain elevators ship 40% of county wheat across this bridge to coastal export terminals.",
    teach:
      "Geographers read breaking news through a disciplined three-question spatial lens: Where is the event unfolding across space? Why did it happen in that particular location? And who is affected unevenly as impacts ripple outward? In the Riverbend Rail Bridge dispatch, asking 'where' maps both the physical crossing and the wider commuter-and-freight corridor it anchors; asking 'why there' links Pier 3's vulnerability directly to outer-bend river velocity intensified by upstream gravel dredging 2 km away; and asking 'who is affected' traces uneven burdens—from car-free Eastbank rail riders facing two-hour bus detours to inland wheat farmers absorbing higher trucking rates.",
    guided: {
      prompt: "Using the Riverbend news dispatch, which question applies the geographic 'Why there?' lens rather than merely restating the headline?",
      choices: [
        "How many total weeks did engineers estimate repairs to the 1928 rail bridge will require?",
        "How did outer-bend stream velocity and upstream gravel dredging 2 km above the bridge concentrate pier scour at this exact crossing?",
        "Which television networks broadcast live morning interviews beside the barricaded commuter train station?",
      ],
      correct: 1,
      hint: "Look for the question connecting site-specific physical geography and nearby human modification to the failure location.",
    },
    practice: {
      prompt: "Why does applying the 'Who is affected?' spatial lens require mapping communities well beyond the immediate riverbanks beneath the closed bridge?",
      choices: [
        "Bridge closures only disrupt anglers standing directly beside Pier 3 during morning runoff peaks",
        "Federal rail statutes prohibit newspaper reporters from interviewing residents inside Eastbank apartments",
        "Network bottlenecks ripple across both car-free urban commuters and distant inland wheat shippers tied to the same corridor",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each geographic inquiry question about the Riverbend Bridge dispatch into its matching spatial-framing pillar.",
      pairs: [
        ["Which rail lines, stations, and export ports depend on this single double-track river crossing?", "Where? (spatial extent and network)"],
        ["How did upstream gravel dredging accelerate erosion against Pier 3 on the outer meander bend?", "Why there? (site and process)"],
        ["Which car-free Eastbank neighborhoods and inland grain cooperatives face the steepest detour costs?", "Who is affected? (uneven spatial impact)"],
        ["Where are alternative river bridges located relative to overloaded detour highways?", "Where? (spatial extent and network)"],
      ],
    },
    check: {
      prompt: "A reporter writes a follow-up framing the story purely as 'an unlucky freak flood hitting an old bridge.' What vital geographic insight does that framing miss?",
      choices: [
        "It misses how human sand-and-gravel dredging upstream and outer-bend hydraulics interacted with a single-point transport chokepoint",
        "It misses the historical names of the architects who sketched the bridge railings in 1928",
        "It misses the exact weight of stainless steel bolted onto modern commuter passenger cars",
      ],
      correct: 0,
    },
    reteach:
      "Turn any news headline into a map investigation in three steps. First, map the footprint (Where does the event sit, and what connected routes or basins link to it?). Second, diagnose site and situation (Why did this happen at this specific bend, coast, or corridor?). Third, trace unequal human geography (Who absorbs the highest cost, and who has alternatives?). Together, Where + Why There + Who Is Affected turns headlines into genuine geographic analysis.",
    transfer: {
      setting: "Regional journalism podcast",
      prompt: "A news story reports that a major semiconductor water-cooling plant paused production during a drought in central Arizona. Which set of questions best reframes this story spatially?",
      choices: [
        "Which consumer laptop brands purchase the factory's silicon chips, and what exterior paint finishes did local builders select for the cleanroom facility?",
        "Where does the plant draw water, why was it sited in a desert metro hub, and which local irrigators and global assembly hubs feel the shortage?",
        "How many electrical engineers hold doctoral degrees at the firm, and in what calendar year did the company first list shares on national stock exchanges?",
      ],
      correct: 1,
    },
    show: {
      prompt: "Breaking news: 'Wildfire smoke cancels outdoor work across three downwind states 600 km from a mountain forest fire.' Which complete set of spatial questions captures Where, Why There, and Who Is Affected?",
      choices: [
        "How loud were fire sirens, how tall are pine trees in national parks, and which radio stations aired weather alerts?",
        "What date did the fire begin, how many fire trucks arrived on day one, and what is the state's official flower?",
        "Where did the plume drift across airsheds, why did prevailing westerlies and valley inversions trap smoke 600 km downwind, and which outdoor farmworkers and asthma-prone neighborhoods lacked indoor filtration?",
      ],
      correct: 2,
      rubric: {
        what: "reframing a current news event into structured geographic questions addressing where, why there, and who is affected",
        notYet: "Asks factual trivia or non-spatial recall questions about a news story without linking location, causal geography, and uneven human impacts.",
        partly: "Frames spatial location or uneven human effects clearly while omitting why physical or network geography produced the event at that specific site.",
        yes: "Reframes a current event coherently across all three spatial pillars—footprint/network (where), site/process causation (why there), and uneven stakeholder effects (who is affected).",
      },
    },
  },

  "aivo.geography.9.show-nested-regions": {
    materials: "multi-scale zoom cards (1:24,000 to 1:50,000,000), Port of Tacoma nested-region profiles, and watershed-trade overlays",
    stimulus:
      "Multi-Scale Site Profile — Port of Tacoma Tideflats, Washington (47.27°N, 122.41°W)\n• Local Scale (1:24,000): Puyallup River delta watershed, industrial maritime zoning district, and Puyallup Tribe treaty fishing waters—governed by city zoning, port commissioners, and tribal co-management.\n• National Scale (1:5,000,000): U.S. Pacific Northwest intermodal gateway linking West Coast deep-water terminals via transcontinental Class I railroads to Midwest distribution centers—shaped by federal rail/customs policy.\n• Global Scale (1:50,000,000): Node on the Trans-Pacific container shipping rim connecting East Asian manufacturing ports to North America, sitting simultaneously along the Pacific Ring of Fire subduction seismic belt.",
    teach:
      "Every single coordinate on Earth sits nested inside overlapping regions at local, national, and global scales—like concentric zoom lenses where each scale exposes different processes and decision-makers. Zooming into the Port of Tacoma Tideflats at local scale reveals salmon habitat, tidal mudflats, municipal zoning, and Puyallup tribal treaty waters. Zooming out to national scale reframes the exact same dock as a federal customs gateway feeding transcontinental freight rail to Chicago. Zooming to global scale places that pier inside both the Trans-Pacific container economy and the Cascadia subduction zone of the Pacific Ring of Fire—proving that analyzing a site at only one scale misses crucial forces acting upon it.",
    guided: {
      prompt: "Examining the Port of Tacoma multi-scale profile, which geographic relationship becomes visible ONLY when zooming out from the local tideflats scale to the global scale?",
      choices: [
        "Municipal zoning rules dividing container yards from adjacent neighborhood parks along the Puyallup estuary",
        "Treaty salmon fishing rights shared across the lower Puyallup River delta",
        "The port's dual position inside Trans-Pacific container shipping networks and the Pacific Ring of Fire tectonic belt",
      ],
      correct: 2,
      hint: "Check the 1:50,000,000 global-scale entry to see processes operating across the entire ocean basin.",
    },
    practice: {
      prompt: "Why could a planner studying seismic preparedness at the Port of Tacoma not rely solely on global-scale tectonic maps without adding local-scale layers?",
      choices: [
        "Global maps identify the Ring of Fire subduction belt, while local-scale layers pinpoint soft tideflat fill soils, bridge piers, and emergency access roads",
        "Global tectonic maps exclude the entire western coastline of Washington State from Pacific Ocean charts",
        "Local-scale zoning ordinances control the rate at which oceanic tectonic plates subduct beneath North America",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Assign each geographic process affecting the Port of Tacoma (47.27°N, 122.41°W) to the spatial scale at which it primarily operates.",
      pairs: [
        ["Puyallup River estuary restoration and city industrial-buffer zoning", "Local scale"],
        ["Federal customs clearance and transcontinental Class I freight rail corridors to Chicago", "National scale"],
        ["East Asian factory output shifting container vessel volumes across the Pacific", "Global scale"],
        ["Cascadia subduction zone along the circum-Pacific Ring of Fire", "Global scale"],
      ],
    },
    check: {
      prompt: "A classmate says a place can belong to only one region at a time, so calling Tacoma part of the 'Pacific Rim' contradicts calling it part of the 'Puyallup Watershed.' Why is that reasoning mistaken?",
      choices: [
        "Watersheds disappear on maps once a port builds deep-water container cranes along its shoreline",
        "Regions nest and overlap across scales—one location participates simultaneously in a local watershed, a national freight corridor, and a global trade rim",
        "The Pacific Rim includes only mid-ocean islands and excludes every mainland port city in North America",
      ],
      correct: 1,
    },
    reteach:
      "Practice the 'Three-Zoom Rule' on any exact map pin: Zoom 1 (Local) asks what neighborhood, watershed, or municipal zone surrounds the site; Zoom 2 (National) asks what domestic highway/rail corridor, federal policy region, or national market connects it; Zoom 3 (Global) asks what planetary biome, tectonic belt, or international trade network incorporates it. Changing scale changes the question you can answer—without ever moving the pin.",
    transfer: {
      setting: "State economic development summit",
      prompt: "An analyst profiles a single semiconductor plant outside Austin, Texas across nested scales: local Edwards Aquifer recharge zone and county tax district; national U.S. Sun Belt tech corridor and interstate logistics grid; global silicon-wafer supply chain linking Taiwan and European lithography firms. Which insight follows from this nested profile?",
      choices: [
        "County zoning officials alone control global wafer pricing and East Asian lithography supply",
        "Global trade networks erase local groundwater recharge limits beneath the factory site",
        "A single factory decision simultaneously interacts with local aquifer rules, national labor migration, and global trade bottlenecks",
      ],
      correct: 2,
    },
    show: {
      prompt: "A geography student places the Port of Rotterdam (51.9°N, 4.5°E) inside nested regions across three scales. Which profile accurately nests local, national/continental, and global scales for that single site?",
      choices: [
        "Local: Rhine-Meuse estuary polder and port district; National/Continental: Dutch flood system and EU rail corridor; Global: North Atlantic maritime hub and sea-level rise system",
        "Local: North Atlantic transoceanic shipping lanes; National/Continental: Rotterdam neighborhood street grid; Global: municipal canal lock gates and harbor bicycle paths",
        "Local: European Union parliamentary district; National/Continental: North Atlantic subtropical ocean gyre; Global: a single municipal passenger ferry pier along the Maas",
      ],
      correct: 0,
      rubric: {
        what: "showing how one geographic site belongs simultaneously to nested local, national, and global regions and what each scale reveals",
        notYet: "Lists places at a single scale or scrambles local, national, and global processes without linking them to one consistent site.",
        partly: "Assigns a single site to nested local, national, and global regions accurately while leaving implicit what distinct forces each scale exposes.",
        yes: "Nests one concrete site coherently across local, national, and global scales and explains how shifting scale reveals distinct processes and actors.",
      },
    },
  },

  "aivo.geography.9.trace-energy-circulation": {
    materials: "global circulation cross-sections, Hadley-Ferrel-Polar cell diagrams, and Coriolis deflection models",
    stimulus:
      "Global Atmospheric Circulation Dataset — Latitudinal Pressure & Precipitation Transect\n• 0° Equator (ITCZ): Direct overhead insolation -> intense surface heating -> warm moist air rises -> Equatorial Low Pressure -> adiabatic cooling & heavy rain (~2,400 mm/yr).\n• ~30°N & 30°S (Subtropical Highs): Upper-level air from the equator cools, diverges poleward, and sinks -> compressive warming & dry clear skies -> major desert belts (Sahara, Outback, ~180 mm/yr).\n• Surface Return Flow (30° -> 0°): Air moves along the surface back toward equatorial low pressure; Earth's eastward rotation (Coriolis effect) deflects flow to the right in the Northern Hemisphere (Northeast Trade Winds) and to the left in the Southern Hemisphere (Southeast Trade Winds).\n• Mid-Latitude Surface Flow (30° -> 60°): Air moving poleward from Subtropical Highs deflects eastward into the Mid-Latitude Westerlies.",
    teach:
      "Earth's prevailing wind belts and global desert-and-rainforest zones are powered by unequal solar heating combined with planetary rotation. Near the equator, direct overhead sunlight heats air so strongly that warm, moisture-laden air rises—creating the equatorial low-pressure trough (ITCZ) where rising air cools and drops roughly 2,400 mm of annual rainfall. High in the troposphere, that dried air spreads poleward and sinks around 30°N and 30°S, forming Subtropical Highs whose sinking, warming air suppresses clouds and explains Earth's great subtropical deserts. As surface air flows back out of those high-pressure belts, the Coriolis effect bends winds to the right in the Northern Hemisphere and left in the Southern Hemisphere, generating the Trade Winds and Mid-Latitude Westerlies.",
    guided: {
      prompt: "Tracing the Hadley cell model in the dataset, why do Earth's largest subtropical deserts—such as the Sahara and Australian Outback—cluster near 30°N and 30°S?",
      choices: [
        "Dry upper-troposphere air carried poleward from the equator sinks near 30° latitude, warming under compression and suppressing cloud formation",
        "Subtropical latitudes receive less annual sunlight than the North Pole, freezing atmospheric moisture before rain can form",
        "Equatorial mountain ranges physically block all surface winds from ever reaching 30° north or south latitude",
      ],
      correct: 0,
      hint: "Follow the vertical motion of air at 30°N and 30°S in the dataset—does air rise or sink there, and what does sinking do to clouds?",
    },
    practice: {
      prompt: "If Earth's rotation deflects moving air to the right in the Northern Hemisphere, why do surface winds blowing from the 30°N Subtropical High toward the 0° Equatorial Low arrive from the northeast rather than due north?",
      choices: [
        "Ocean currents push continental air masses directly southward along meridian lines without curving",
        "Facing southward toward the equator, a rightward Coriolis deflection curves the southward airflow toward the west, creating Northeast Trade Winds",
        "Equatorial heating pulls air directly from west to east across every latitude belt regardless of hemisphere",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each latitude zone or atmospheric mechanism from the circulation model to its direct climatic or wind outcome.",
      pairs: [
        ["Intense solar heating lifting moist air at 0° Equator (ITCZ)", "Equatorial low pressure and heavy rainfall"],
        ["Sinking dry air warming by compression near 30°N and 30°S", "Subtropical high pressure and arid belts"],
        ["Surface air moving from 30°N toward 0° deflected right by Coriolis", "Northeast Trade Winds"],
        ["Surface air moving from 30°N toward 60°N deflected right by Coriolis", "Mid-Latitude Westerlies"],
      ],
    },
    check: {
      prompt: "A diagram reverses the Hadley cell arrows so that air sinks at the equator and rises at 30°N. Which real-world observation immediately exposes that error?",
      choices: [
        "Mid-latitude storm tracks cross the North Atlantic moving generally from west to east",
        "Polar regions experience six months of continuous twilight during winter solstice",
        "Equatorial basins like the Amazon and Congo receive heavy convective rainfall while 30°N belts host arid deserts",
      ],
      correct: 2,
    },
    reteach:
      "Link solar energy to global winds in four causal steps: (1) Direct equatorial sunlight heats surface air so it rises (Low Pressure = wet); (2) Air spreads poleward aloft and sinks around 30°N/S (High Pressure = dry); (3) Surface winds always flow out of High Pressure toward Low Pressure; (4) Earth's spin adds Coriolis deflection—bend right in the Northern Hemisphere and left in the Southern Hemisphere—turning straight north-south arrows into diagonal Trade Winds and Westerlies.",
    transfer: {
      setting: "Trans-Atlantic sailing navigation course",
      prompt: "Sixteenth-century ships sailing from Spain to the Caribbean dropped south near 20°N to catch steady westward winds, then sailed north near 40°N to ride eastward winds back to Europe. Which pair of wind belts powered that two-way Atlantic loop?",
      choices: [
        "Northeast Trade Winds heading west near 20°N, and Mid-Latitude Westerlies heading east near 40°N",
        "Polar Easterlies heading west near 20°N, and Southeast Trade Winds heading east near 40°N",
        "Equatorial Doldrums heading west near 20°N, and Antarctic Circumpolar winds heading east near 40°N",
      ],
      correct: 0,
    },
    show: {
      prompt: "A meteorology student must trace why southern Chile (45°S) receives prevailing onshore winds from the west while coastal Peru (12°S) lies in the path of winds blowing from the southeast. Which explanation traces pressure zones and Southern Hemisphere Coriolis deflection accurately?",
      choices: [
        "Coriolis deflects Southern Hemisphere air to the right, bending all tropical and mid-latitude winds due north",
        "From the 30°S Subtropical High, equatorward air deflects left into Southeast Trade Winds near 12°S, while poleward air deflects left into Mid-Latitude Westerlies near 45°S",
        "Rising warm air at 30°S draws surface air inward from both the South Pole and the Equator simultaneously",
      ],
      correct: 1,
      rubric: {
        what: "tracing how unequal solar heating creates pressure zones and how Coriolis deflection bends surface flows into global wind belts",
        notYet: "Lists wind-belt names without connecting rising/sinking air to unequal solar heating, pressure gradients, or rotational deflection.",
        partly: "Connects equatorial heating to pressure belts accurately while reversing Southern or Northern Hemisphere Coriolis deflection.",
        yes: "Traces the full causal chain from unequal solar insolation through rising/sinking Hadley circulation, pressure belts, and hemisphere-specific Coriolis deflection.",
      },
    },
  },

  "aivo.geography.9.trace-supply-chain": {
    materials: "global value-chain flow maps, commodity-stage ledgers, and comparative-advantage cards",
    stimulus:
      "Global Supply-Chain Ledger — Electric-Vehicle Lithium-Ion Battery Pack (Four-Country Path)\n• Stop 1 — Western Australia (Extraction): Open-pit hard-rock spodumene mining; comparative role: rich mineral endowment and automated bulk port export (~9% of final battery pack value).\n• Stop 2 — Eastern China (Chemical Refining & Cell Fabrication): Converts raw spodumene into battery-grade lithium hydroxide and manufactured cathodes/cells; comparative role: clustered chemical refining infrastructure, scale economies, and cathode suppliers (~52% of pack value).\n• Stop 3 — Nuevo León, Mexico (Module & Pack Assembly): Assembles imported cells into thermal-managed vehicle packs; comparative role: skilled assembly labor, USMCA tariff-free access, and highway/rail proximity to North American auto plants (~14% of pack value).\n• Stop 4 — United States (Software R&D, Vehicle Integration & Retail): Integrates packs into EVs with battery-management firmware and consumer warranty networks (~25% of pack value).",
    teach:
      "Modern manufacturing rarely happens inside one country; instead, firms split production into a global supply chain—an international division of labor where each country captures a specialized stage based on resources, infrastructure, labor costs, or trade rules. Tracing an electric-vehicle battery pack across four stops illustrates the 'smile curve' of value added: Australia extracts bulk lithium ore (~9% of final value) thanks to geology; China captures over half the value (~52%) through concentrated chemical refining and cathode factories; Mexico assembles heavy finished packs (~14%) close to North American rail lines and USMCA tariff rules; and U.S. firms capture high-margin engineering software, vehicle integration, and retail (~25%).",
    guided: {
      prompt: "Looking at the EV battery supply-chain ledger, why does final pack assembly locate in Nuevo León, Mexico rather than staying at the mine mouth in Western Australia?",
      choices: [
        "Nuevo León contains the world's largest open-pit spodumene ore reserves directly beneath highway corridors",
        "Assembling bulky finished packs in Mexico leverages skilled assembly labor, USMCA tariff-free trade rules, and short overland shipping to North American auto plants",
        "Western Australian ocean ports prohibit loading manufactured automotive electronics onto container vessels",
      ],
      correct: 1,
      hint: "Compare the location advantages listed under Stop 3 against shipping finished heavy battery packs across the entire Pacific.",
    },
    practice: {
      prompt: "Which risk is most directly exposed by Stop 2's 52% share of value-added processing inside Eastern China's chemical-refining cluster?",
      choices: [
        "Australian mines immediately run out of hard-rock spodumene whenever Chinese cathode plants expand",
        "North American retail buyers refuse to purchase electric vehicles that rely on digital battery firmware",
        "A disruption—such as export restrictions, power outages, or port closures—at a single concentrated refining bottleneck ripples across all downstream assembly plants",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each country along the EV battery supply chain to its primary geographic role in turning raw ore into a finished car.",
      pairs: [
        ["Western Australia — open-pit spodumene mining and bulk port export", "Primary raw-material extraction"],
        ["Eastern China — lithium hydroxide refining and cathode cell factories", "Specialized industrial processing hub"],
        ["Nuevo León, Mexico — assembling modules near USMCA auto corridors", "Near-market manufacturing assembly"],
        ["United States — battery software R&D, vehicle integration, and retail", "High-value design and consumer market"],
      ],
    },
    check: {
      prompt: "A student says raw-material exporters earn the largest share of profits because nothing can be built without their minerals. How does the battery ledger complicate that assumption?",
      choices: [
        "Australia holds the indispensable ore yet captures only ~9% of final pack value, whereas specialized chemical refining, software R&D, and integration capture far larger shares",
        "Raw spodumene miners in Australia earn zero export income because refining clusters pay only for finished automobiles",
        "Mineral extraction always generates 75% of final product value once bulk freight rates are subtracted",
      ],
      correct: 0,
    },
    reteach:
      "Follow any cross-border product like a four-stop relay race: (1) Extraction happens where nature put the raw input; (2) Processing clusters where specialized energy, chemical plants, and supplier networks cut unit costs; (3) Assembly sites balance labor skill, trade-bloc tariffs, and proximity to bulky final markets; (4) Design, software, and retail capture high value in major consumer economies. Naming each country's specific geographic advantage explains why the chain crosses borders rather than staying in one place.",
    transfer: {
      setting: "International trade classroom brief",
      prompt: "A running shoe's supply chain moves across four nations: petrochemical synthetic rubber from South Korea, labor-intensive stitching in Vietnam, ocean freight logistics via Singapore, and ergonomic design and branding in Oregon, USA. Which stop plays the same geographic role as Nuevo León in the EV battery ledger?",
      choices: [
        "Oregon, USA, because software and branding depend strictly on nearby mineral deposits",
        "Vietnam, because it specializes in cost-competitive assembly turning imported components into finished goods",
        "South Korea, because refining synthetic rubber is identical to final retail marketing",
      ],
      correct: 1,
    },
    show: {
      prompt: "Trace a specialty chocolate bar: Côte d'Ivoire harvests cacao beans (low value share, equatorial climate), Netherlands ports grind and press cocoa butter (industrial processing/port hub), Switzerland blends and packages luxury bars (capital-intensive branding and precision food processing), and European/North American supermarkets retail it. Which synthesis accurately explains this three-plus-country chain?",
      choices: [
        "Every country performs identical farming tasks, differing only in the route distance trucks travel to regional grocery shelves",
        "Switzerland grows tropical cacao outdoors while Côte d'Ivoire operates Europe's largest ocean container port",
        "Tropical climate anchors raw cacao harvesting in Côte d'Ivoire, port-industrial scale drives Dutch grinding, and specialized branding/processing captures higher value in Switzerland before consumer retail",
      ],
      correct: 2,
      rubric: {
        what: "tracing a product's multi-country supply chain and explaining each stop's geographic role, comparative advantage, and value-added share",
        notYet: "Names countries along a trade route without explaining what transformation happens at each stop or why that work locates there.",
        partly: "Maps three or more stops and names each stage's physical task while omitting the geographic advantages or value-added differences across stops.",
        yes: "Traces transformations across three or more countries accurately and links each stop's specialized role to resources, infrastructure, trade access, or value-added position.",
      },
    },
  },

  // ─────────────────────────── GRADE 10 (17 skills) ───────────────────────────

  "aivo.geography.10.analyze-coastal-processes": {
    materials: "multi-date shoreline transect maps, longshore-drift vector diagrams, and watershed sediment-budget worksheets",
    stimulus:
      "Coastal Sediment-Budget Case — Cape Shoal Barrier Island (2004 vs. 2024 Surveys)\n• Wave & Current Regime: Prevailing storm and swell waves arrive obliquely from the northeast, driving net southward longshore drift along the oceanfront.\n• Engineering Interventions: A 140 m stone groin was built across the beach in 2006; in 2008, a hydroelectric dam 35 km up the Cedar River cut fluvial sand delivery to the coast from 140,000 m³/yr to 56,000 m³/yr (−60%).\n• Dated Beach-Width Transects (2004 -> 2024):\n  - Station N2 (400 m north of groin): 42 m -> 70 m (+28 m accretion)\n  - Station N1 (100 m north of groin): 38 m -> 74 m (+36 m accretion)\n  - Station S1 (150 m south of groin): 40 m -> 18 m (−22 m erosion)\n  - Station S2 (600 m south of groin): 41 m -> 25 m (−16 m erosion)",
    teach:
      "A coastline acts as an open sediment budget where beach width grows only when sand inputs from rivers and updrift beaches exceed losses from waves and currents. When waves strike a shoreline at an oblique angle, swash runs up diagonally while gravity pulls backwash straight seaward, creating a zigzag conveyor called longshore drift. At Cape Shoal, northeast waves push sand southward along the barrier island, so building the 2006 stone groin trapped moving sand on its northern updrift side (+36 m at N1) while starving beaches immediately downdrift to the south (−22 m at S1). Simultaneously, the 2008 Cedar River dam cut regional sand input by 60%, placing the entire coastal cell into long-term deficit even beyond the groin's local shadow.",
    guided: {
      prompt: "Using the 2004 and 2024 Cape Shoal transect measurements, what spatial pattern directly confirms that net longshore drift flows southward rather than northward?",
      choices: [
        "All four stations north and south of the stone groin widened evenly by more than 25 meters after 2006",
        "Stations S1 and S2 south of the groin gained sand while Stations N1 and N2 north of the groin narrowed sharply",
        "Sand piled up +28 m to +36 m on the northern updrift side of the groin while beaches shrank −16 m to −22 m on the southern downdrift side",
      ],
      correct: 2,
      hint: "A groin blocks longshore drift like a fence across a sand conveyor—sand accumulates on the side sediment arrives from and erodes on the starved side.",
    },
    practice: {
      prompt: "Beyond local sand trapping by the 2006 groin, how does the 2008 Cedar River dam 35 km inland alter Cape Shoal's overall sediment budget?",
      choices: [
        "Dam turbines pump offshore ocean sand northward over the groin during winter low tides",
        "Trapping river sediment in the reservoir cuts regional sand supply by 60%, intensifying net shoreline retreat across the coastal cell",
        "Hydroelectric dams lower coastal wave heights enough to halt longshore drift completely within two years",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each physical or engineered factor at Cape Shoal to its effect on the coastal sediment budget.",
      pairs: [
        ["Oblique northeast waves driving swash diagonally up the foreshore", "Generates southward longshore sand transport"],
        ["2006 stone groin interrupting littoral drift across the surf zone", "Causes updrift accretion north and downdrift erosion south"],
        ["2008 Cedar River dam dropping fluvial sand from 140,000 to 56,000 m³/yr", "Reduces regional sediment input by 60%"],
        ["Station S1 narrowing from 40 m to 18 m over twenty years", "Documents downdrift sediment deficit"],
      ],
    },
    check: {
      prompt: "A beachfront homeowner south of the groin proposes building a second stone groin 300 m south of the first to rescue Station S1. What downdrift consequence does sediment-budget analysis predict?",
      choices: [
        "The second groin may trap some local sand immediately north of itself while shifting intensified erosion farther south toward Station S2 and beyond",
        "The second groin generates brand-new quartz sand chemically from seawater, replacing the Cedar River's lost sediment",
        "Adding a second groin reverses prevailing northeast Atlantic wind patterns so longshore drift flows northward",
      ],
      correct: 0,
    },
    reteach:
      "Read every multi-date coastal map with a two-part ledger: Transport Direction and Total Supply. First find where sand piled up against a jetty or groin—that tells you the updrift direction sediment is coming from, while the shrinking beach on the far side is downdrift. Second check upstream sources (rivers, eroding bluffs): cutting a river's sand load with a dam shrinks the whole coastal cell's budget, meaning hard structures only redistribute a shrinking pile of sand.",
    transfer: {
      setting: "Coastal highway engineering briefing",
      prompt: "Aerial imagery from 1995 and 2020 along a Pacific coast harbor shows a new breakwater extending seaward: beaches 200 m west of the breakwater widened by 32 m, beaches 200 m east retreated 26 m toward a coastal highway, and a lagoon mouth to the east silted closed less often. What net transport direction and mechanism explain this shift?",
      choices: [
        "Westward longshore drift blocked by the breakwater, starving beaches west of the harbor entrance",
        "Tidal fluctuations raising sea level exclusively along the eastern half of the harbor breakwater",
        "Eastward longshore drift intercepted on the western updrift side, depriving eastern beaches of replenishment sand",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two dated maps of Spit Point (2000 and 2025): a sand spit grew 450 m northward into a bay, southern headland cliffs retreated 14 m, and no rivers enter the bay. Which sediment-budget synthesis explains why sand accumulated at the northern tip while the southern coast lost land?",
      choices: [
        "Southward currents carried sand away from the bay tip to rebuild southern headland cliffs each winter",
        "Wave erosion of southern headland cliffs supplied sediment that northward longshore drift transported and deposited onto the growing northern spit",
        "Rising groundwater pushed buried sand upward at the northern tip without any alongshore wave movement",
      ],
      correct: 1,
      rubric: {
        what: "analyzing multi-date shoreline surveys to explain coastal accretion, erosion, longshore drift direction, and sediment-budget inputs",
        notYet: "Describes beach widening or narrowing in isolation without connecting wave-driven longshore drift or sediment supply changes.",
        partly: "Identifies updrift accretion and downdrift erosion around a structure while overlooking watershed-scale supply losses such as river dams.",
        yes: "Uses multi-date shoreline data to establish net longshore drift direction and connects local structural trapping to broader sediment-budget inputs and deficits.",
      },
    },
  },

  "aivo.geography.10.analyze-resource-dependence": {
    materials: "national commodity export tables, fiscal-revenue time series, and economic-vulnerability chain organizers",
    stimulus:
      "Single-Commodity Economy Ledger — Copper Export Shock (Zambia Modeled Dataset, 2011–2016)\n• 2011: Copper price $8,800/t | Copper share of exports: 74% | State mining revenue: $1,200M | Public health & rural roads capital budget: $940M\n• 2013: Copper price $7,300/t | Copper share of exports: 70% | State mining revenue: $960M | Public health & rural roads capital budget: $850M\n• 2016: Copper price $4,840/t (−45% from 2011) | Copper share of exports: 68% | State mining revenue: $540M (−55% from 2011) | Public health & rural roads capital budget: $620M (−34%)\n• Household channel: As copper foreign-exchange inflows shrank, the national currency depreciated 48%, raising domestic prices for imported fuel, clinic supplies, and staple fertilizer.",
    teach:
      "Countries whose export earnings and public budgets hinge on a single primary commodity—such as copper, crude oil, or cocoa—experience severe macroeconomic vulnerability known as resource dependence. In the 2011–2016 copper ledger, a 45% global price drop from $8,800 to $4,840 per metric ton slashed state mining revenues by 55% (from $1,200M to $540M) because corporate profits and royalties fell simultaneously. That global price shock rapidly reached ordinary households through two distinct channels: first, fiscal contraction trimmed public health and rural-road capital budgets by $320M (−34%); second, shrinking foreign-currency inflows triggered a 48% currency depreciation that inflated household prices for imported fuel, medicine, and fertilizer.",
    guided: {
      prompt: "Tracing the 2011–2016 copper dataset, through which two concrete channels did a global commodity price drop reach ordinary households and public services?",
      choices: [
        "Mining revenue plunged 55% forcing a $320M cut in health/road budgets, while a 48% currency depreciation drove up imported fuel and medicine costs",
        "Copper exports rose above 95% of national trade, eliminating all taxes on rural clinics and paving new regional highways",
        "Global buyers switched permanently from copper wiring to domestic agricultural crops, doubling rural household wages overnight",
      ],
      correct: 0,
      hint: "Follow both the public-budget column ($940M to $620M) and the household currency-depreciation note in the ledger.",
    },
    practice: {
      prompt: "Why did state mining revenue fall by a steeper percentage (−55%) than the copper price itself (−45%) between 2011 and 2016?",
      choices: [
        "National export share dropped from 74% to 68%, automatically erasing all corporate income taxes on non-mining sectors",
        "Copper mines doubled their physical export tonnage in 2016, causing world shipping prices to collapse to zero",
        "Fixed mine-operating costs kept expenses high while revenues fell, squeezing taxable mining profits faster than headline metal prices",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Order and match each stage of a commodity-price shock to its economic mechanism in a single-resource economy.",
      pairs: [
        ["Global copper price falling 45% from $8,800/t to $4,840/t", "External market shock"],
        ["State mining royalties and profit taxes shrinking from $1,200M to $540M", "Fiscal revenue contraction"],
        ["Health and rural-road capital budgets cut by $320M over five years", "Public-service impact"],
        ["48% currency depreciation inflating imported fuel, fertilizer, and clinic supplies", "Household cost-of-living channel"],
      ],
    },
    check: {
      prompt: "An analyst notices copper's share of total exports dipped from 74% to 68% in 2016 and celebrates that the economy has successfully diversified. Why does the ledger caution against that conclusion?",
      choices: [
        "A 68% single-commodity share proves that domestic tourism now generates four-fifths of national government revenue",
        "Copper's lower export share mainly reflected its 45% price collapse shrinking copper earnings rather than rapid growth in manufacturing or services",
        "Export shares above 60% always disappear once a country experiences currency depreciation against trading partners",
      ],
      correct: 1,
    },
    reteach:
      "Trace a single-resource shock as a four-link domino chain: (1) Global price or reserve fall -> (2) Export earnings and foreign currency shrink -> (3) Government royalties drop AND the local currency weakens -> (4) Public services (clinics, roads, schools) face budget cuts while households pay more for imported food, fuel, and medicine. Also guard against a common trap: a commodity's percentage share of exports can dip simply because its price crashed—always check dollar totals and non-resource output before claiming diversification.",
    transfer: {
      setting: "Sovereign wealth fund panel",
      prompt: "An oil-exporting nation (82% of exports from crude oil) saves 30% of boom-year oil royalties into a diversified stabilization fund and invests in food-processing and solar manufacturing. When crude oil drops 40% five years later, how do these policies change the household impact compared with an unbuffered exporter?",
      choices: [
        "Stabilization-fund withdrawals cushion clinic and school budgets while non-oil exports soften currency depreciation and import inflation",
        "Saving oil royalties forces global crude prices to stay above $100 per barrel regardless of international demand",
        "Building food-processing plants eliminates all need for foreign currency or imported industrial spare parts",
      ],
      correct: 0,
    },
    show: {
      prompt: "Country K relies on natural gas for 78% of exports and 61% of state revenue. Over three years, proven gas reserves decline 25% due to field depletion even as global gas prices stay flat; state gas revenue falls from $4.0B to $2.9B and municipal water-system maintenance drops 28%. Which analysis accurately explains this dataset?",
      choices: [
        "Because global gas prices stayed flat, Country K's budget decline cannot be linked to single-resource dependence",
        "Reserves depletion automatically boosts export revenue by making domestic pipelines easier to operate",
        "Reserve depletion can trigger the same fiscal-to-public-service squeeze as a price crash when one resource dominates state budgets and exports",
      ],
      correct: 2,
      rubric: {
        what: "tracing how a price drop or reserve decline in a single-export economy transmits through fiscal budgets and exchange rates to public services and households",
        notYet: "Notes that commodity prices fell without linking export concentration to government revenue, exchange rates, or household impacts.",
        partly: "Traces either the government budget channel or the currency-inflation channel clearly while misreading export-share shifts or ignoring policy buffers.",
        yes: "Traces quantitative export and revenue data through both fiscal and household channels, distinguishing price/volume shocks from true economic diversification.",
      },
    },
  },

  "aivo.geography.10.analyze-supranational-region": {
    materials: "supranational treaty summaries, EU Single Market vs. Eurozone maps, and centripetal-centrifugal comparison tables",
    stimulus:
      "Supranational Regional Audit — The European Union (27 Member States; 20 in Eurozone)\n• Binding Centripetal Mechanisms:\n  - Single Market eliminates tariffs and harmonizes product standards, driving over 60% of member-state exports to fellow EU partners.\n  - Schengen Zone allows passport-free labor and freight movement across most internal borders.\n  - Cohesion Funds transfer billions from wealthier northern/western regions to modernize rail, broadband, and water systems in newer eastern/southern members.\n• Recurring Centrifugal Strains:\n  - Shared Eurozone monetary policy (one European Central Bank interest rate) without a unified fiscal treasury creates friction when inflation or debt hits economies unevenly.\n  - Border-state migration pressure falls disproportionately on Mediterranean entry countries (Italy, Greece, Spain) under asylum processing rules.\n  - Domestic voters and governments periodically contest perceived loss of national sovereignty over environmental, judicial, or agricultural regulations.",
    teach:
      "A supranational organization is a regional alliance in which three or more sovereign states voluntarily pool selected powers to gain collective economic, security, or regulatory leverage they could not achieve alone. Analyzing a bloc like the European Union requires weighing centripetal forces (what binds members together) against centrifugal strains (what pulls member priorities apart). Tariff-free intra-bloc trade (>60% of exports), harmonized standards, Schengen freight mobility, and Cohesion Fund infrastructure transfers create deep interdependence, yet pooling sovereignty also generates predictable structural friction: a single central-bank interest rate fits booming and indebted economies awkwardly, external border costs land unevenly on frontline coastal states, and uniform regulations collide with national political identities.",
    guided: {
      prompt: "In the European Union regional audit, which institutional mismatch explains why Eurozone monetary policy frequently creates strain among member states?",
      choices: [
        "Each Eurozone country prints its own separate paper currency while refusing to trade goods across internal borders",
        "Twenty countries share one central-bank interest rate without sharing a unified fiscal budget to cushion asymmetric economic downturns",
        "The European Central Bank bars northern European states from selling manufactured goods to southern Mediterranean markets",
      ],
      correct: 1,
      hint: "Examine the first bullet under 'Recurring Centrifugal Strains' to spot what is unified versus what remains separate.",
    },
    practice: {
      prompt: "What geographic role do EU Cohesion Funds play in maintaining political support across a 27-nation bloc with wide income gaps?",
      choices: [
        "They redistribute investment toward infrastructure and broadband in lower-income regions so newer members share tangible benefits of integration",
        "They impose punitive internal tariffs on exports leaving wealthier northern manufacturing corridors",
        "They replace national parliamentary elections with centralized municipal councils appointed in Brussels",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each feature of the European Union audit as a centripetal force binding members or a centrifugal strain pulling member priorities apart.",
      pairs: [
        ["Eliminating tariffs and harmonizing standards across >60% intra-bloc exports", "Centripetal force (binds bloc)"],
        ["Cohesion Fund transfers modernizing rail and water networks in lower-income regions", "Centripetal force (binds bloc)"],
        ["Asymmetric asylum processing burdens concentrated on Mediterranean entry states", "Centrifugal strain (divides bloc)"],
        ["Disputes between national governments and EU courts over regulatory sovereignty", "Centrifugal strain (divides bloc)"],
      ],
    },
    check: {
      prompt: "A student argues that because Schengen eliminates routine internal border checks, external border geography no longer matters inside the European Union. Which evidence from the audit counters that claim?",
      choices: [
        "Every EU member state shares an identical length of open Atlantic Ocean coastline",
        "Removing internal customs barriers forced all 27 states to adopt identical national official languages",
        "Open internal borders heighten tensions over who funds and manages external entry points such as Italy, Greece, and Spain",
      ],
      correct: 2,
    },
    reteach:
      "Every supranational bloc—from the EU to ASEAN, Mercosur, or the African Continental Free Trade Area—lives inside a permanent tug-of-war between integration gains and sovereignty trade-offs. Build a two-column balance sheet: on the Left (Centripetal), list concrete rules that lower friction or share benefits (tariff removal, common inspection standards, shared infrastructure funds); on the Right (Centrifugal), pinpoint asymmetric costs (one policy fitting unequal economies poorly, uneven border burdens, or domestic pushback against shared rules).",
    transfer: {
      setting: "Trade-policy seminar",
      prompt: "In the United States–Mexico–Canada Agreement (USMCA), zero-tariff supply chains let auto parts cross borders multiple times before final assembly, boosting continental competitiveness—yet rules requiring 75% North American content and higher Mexican auto-wage floors sparked tense disputes among member governments. Which analysis interprets USMCA accurately?",
      choices: [
        "USMCA eliminates all political borders and merges the three countries into one common currency union",
        "Integrated cross-border manufacturing binds the three economies together, while differing wage structures and domestic-content rules generate recurring negotiation strains",
        "USMCA proves regional trade agreements cannot operate unless member countries share identical GDP per capita",
      ],
      correct: 1,
    },
    show: {
      prompt: "Ten Southeast Asian nations in ASEAN maintain low intra-regional tariffs and joint disaster-response coordination while strictly upholding non-interference in each member's domestic politics—making consensus slow during regional maritime or transboundary haze crises. Which evaluation captures what holds ASEAN together and what strains it?",
      choices: [
        "Trade integration and sovereign non-interference keep diverse members aligned, while consensus rules weaken rapid enforcement when cross-border disputes or haze arise",
        "Strict non-interference guarantees swift binding military enforcement whenever one member's forest fires send smoke into neighboring states",
        "Low tariffs automatically erase all development gaps and maritime disputes among the ten ASEAN states",
      ],
      correct: 0,
      rubric: {
        what: "analyzing a supranational trade bloc by explaining both the institutional mechanisms binding members and the geographic or political asymmetries straining them",
        notYet: "Describes a trade bloc purely as harmonious cooperation or purely as conflict without linking specific charter rules to shared gains and uneven costs.",
        partly: "Identifies concrete binding trade rules or concrete tensions accurately while omitting how geographic or economic asymmetries generate those strains.",
        yes: "Balances specific institutional centripetal forces against concrete asymmetric centrifugal strains using regional evidence and trade-off reasoning.",
      },
    },
  },

  "aivo.geography.10.apply-buffer-analysis": {
    materials: "GIS distance-buffer overlays, scaled compass dividers, and parcel-distance attribute tables",
    stimulus:
      "GIS Buffer Attribute Table — Interstate 90 Freight Corridor (500 m Inclusive Buffer: distance <= 500 m)\n• Site A (Oakview Apartments): 180 m from highway | 85 households\n• Site B (River Elementary School): 310 m from highway | 0 households (420 students)\n• Site C (Cedar Duplexes): 490 m from highway | 40 households\n• Site D (Maple Rowhomes): 500 m from highway | 60 households\n• Site E (Birch Condos): 520 m from highway | 75 households\n• Site F (Pine Senior Living): 240 m from highway | 55 households\n• Site G (Hilltop Estates): 680 m from highway | 90 households\n• Site H (Westbrook Courts): 740 m from highway | 110 households",
    teach:
      "Buffer analysis is a core GIS proximity operation that draws a fixed-distance zone around a point, line, or polygon—such as a highway, river, or clinic—and counts every mapped feature falling inside that band. Accuracy depends on enforcing the inclusion threshold consistently: under a 500 m inclusive buffer (`<= 500 m`) along Interstate 90, five sites qualify—Oakview (180 m), Pine Senior Living (240 m), River Elementary (310 m), Cedar Duplexes (490 m), and Maple Rowhomes sitting right on the boundary at 500 m—totaling 240 residential households plus one elementary school. Birch Condos (520 m), Hilltop Estates (680 m), and Westbrook Courts (740 m) lie outside the band. Geographers also recognize buffer limits: a straight-line Euclidean buffer measures air distance (useful for noise or exhaust plumes), whereas walking access requires street-network distance.",
    guided: {
      prompt: "Applying the inclusive 500 m buffer rule (`<= 500 m`) to the Interstate 90 table, how many mapped sites and how many total residential households lie inside the buffer?",
      choices: [
        "4 sites and 180 residential households, excluding Maple Rowhomes because it sits exactly at 500 m",
        "6 sites and 315 residential households, including Birch Condos because 520 m is close to 500 m",
        "5 sites (including River Elementary) and 240 residential households across Sites A, C, D, and F",
      ],
      correct: 2,
      hint: "Check every site with distance <= 500 m (A, B, C, D, F) and sum only the household counts for those qualifying sites.",
    },
    practice: {
      prompt: "Suppose budget cuts force the city to fund sound-wall window retrofits only inside a tighter 300 m inclusive buffer (`<= 300 m`). How many residential households qualify, and which major non-residential site drops out?",
      choices: [
        "200 households qualify across Sites A, C, and F; Maple Rowhomes drops out",
        "140 households qualify across Oakview (85) and Pine Senior Living (55); River Elementary (310 m) drops out",
        "240 households still qualify because sound walls protect every home within half a kilometer automatically",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each site from the Interstate 90 GIS table according to which distance band it falls into.",
      pairs: [
        ["Oakview Apartments (180 m) and Pine Senior Living (240 m)", "Inside 300 m inner buffer"],
        ["River Elementary (310 m), Cedar Duplexes (490 m), and Maple Rowhomes (500 m)", "Between 301 m and 500 m band"],
        ["Birch Condos (520 m) sitting 20 m beyond the threshold", "Outside 500 m buffer"],
        ["Hilltop Estates (680 m) and Westbrook Courts (740 m)", "Outside 500 m buffer"],
      ],
    },
    check: {
      prompt: "A city planner uses a 500 m straight-line circular buffer around a train station to claim that residents of a neighborhood 350 m straight east across a fenced freight yard have a 5-minute walk. Why is a straight-line buffer flawed for that task?",
      choices: [
        "Straight-line Euclidean buffers ignore physical barriers like fenced rail tracks that force pedestrians onto much longer street-network detours",
        "Straight-line circular buffers work only for linear features like highways and cannot be drawn around point features",
        "GIS software cannot calculate distances shorter than one kilometer across urban neighborhoods",
      ],
      correct: 0,
    },
    reteach:
      "Execute a GIS buffer count in three clean steps: (1) Lock the rule—is the cutoff strictly less than `<` or inclusive `<=`? (2) Filter every feature row against that number without rounding nearby misses (520 m is outside a 500 m band, whereas 500 m stays inside an inclusive band); (3) Sum the exact attribute asked (feature count versus household sum) and double-check whether straight-line air distance fits the physical process (noise, smoke) or whether a street-network buffer is needed (walking to transit).",
    transfer: {
      setting: "Watershed riparian setback review",
      prompt: "A county proposes a 100 m inclusive riparian no-fertilizer buffer (`<= 100 m`) along Willow Creek. Mapped farm parcels sit at these closest distances to the creek bank: Parcel 1 (45 m, 18 acres), Parcel 2 (95 m, 24 acres), Parcel 3 (100 m, 12 acres), Parcel 4 (115 m, 30 acres), Parcel 5 (160 m, 22 acres). How many parcels and total acres fall inside the rule?",
      choices: [
        "2 parcels totaling 42 acres, because Parcel 3 touches the 100 m outer edge",
        "4 parcels totaling 84 acres, because Parcel 4 is only 15 meters past the boundary",
        "3 parcels (Parcels 1, 2, and 3) totaling 54 acres",
      ],
      correct: 2,
    },
    show: {
      prompt: "Emergency managers map a 400 m inclusive flood evacuation buffer (`<= 400 m`) around a levee breach: Cluster W (120 m, 65 homes), Cluster X (390 m, 45 homes), Cluster Y (410 m, 80 homes), Cluster Z (260 m, 50 homes). Which report gives the exact buffer count and notes an important boundary caution?",
      choices: [
        "4 clusters and 240 homes fall inside because Cluster Y at 410 m rounds down to 400 m automatically",
        "3 clusters (W, X, Z) totaling 160 homes fall inside the 400 m buffer, while planners should monitor Cluster Y (410 m, 80 homes) closely since floodwater does not stop cleanly at a GIS line",
        "2 clusters (W and Z) totaling 115 homes fall inside because Cluster X at 390 m is too close to the outer rim",
      ],
      correct: 1,
      rubric: {
        what: "applying a fixed distance buffer rule accurately to count affected features/households and interpreting boundary or distance-type limitations",
        notYet: "Misapplies the distance threshold, drops boundary-edge features inconsistently, or sums excluded rows into the buffer count.",
        partly: "Counts qualifying sites and sums households accurately inside the buffer without recognizing boundary sensitivity or Euclidean vs. network limits.",
        yes: "Applies the distance rule accurately to count features and sum attributes while critically interpreting boundary-edge features and straight-line vs. network geometry.",
      },
    },
  },

  "aivo.geography.10.classify-adapt-mitigate": {
    materials: "climate-action portfolio cards, regional hazard profiles, and Adaptation–Mitigation–Dual sorting matrices",
    stimulus:
      "Regional Climate Action Portfolio — Four Contrasting Geographies\n• Region 1 (Low-Lying Coastal Delta, Bangladesh / Mekong): Faces storm-surge salinity intrusion into rice paddies and rising king tides.\n• Region 2 (Coal-Heavy Industrial Metro, Midwest / Ruhr): High per-capita CO2 emissions from coal power plants and diesel freight corridors.\n• Region 3 (Semi-Arid Irrigated Valley, Central Valley / Murray-Darling): Shrinking snowpack, multi-year drought, and extreme summer heatwaves.\n• Region 4 (Tropical & Boreal Peatland Basin, Indonesia / Scotland): Drained peat soils releasing massive stored carbon while worsening downstream dry-season fires and floods.",
    teach:
      "Climate geography separates two distinct yet complementary responses: mitigation reduces or removes the greenhouse-gas emissions driving global warming, whereas adaptation reduces a specific place's vulnerability and exposure to climate hazards already unfolding. Matching actions to local geography is critical: a coal-heavy industrial metro achieves the greatest mitigation impact by retiring coal units for utility-scale renewables and electrifying freight rail, whereas a low-lying coastal delta facing immediate saltwater intrusion prioritizes adaptation such as salt-tolerant rice varieties and cyclone shelters. Some nature-based solutions deliver dual co-benefits—rewetting drained peatlands or restoring coastal mangroves locks away carbon (mitigation) while buffering communities from fires and storm surge (adaptation).",
    guided: {
      prompt: "Using the four-region portfolio, which strategy is correctly classified as adaptation and well-matched to Region 1 (low-lying coastal delta)?",
      choices: [
        "Introducing salt-tolerant rice cultivars and elevating freshwater village wells above storm-surge levels",
        "Replacing coal-fired steel smelters with green-hydrogen electric arc furnaces across inland factories",
        "Mandating zero-emission electric commuter rail across high-elevation mountain passes",
      ],
      correct: 0,
      hint: "Adaptation lowers local harm from climate impacts like saltwater storm surge rather than targeting global emissions.",
    },
    practice: {
      prompt: "Why does rewetting drained peatlands in Region 4 qualify as a rare dual-benefit (mitigation plus adaptation) geographic strategy?",
      choices: [
        "Draining peat bogs permanently traps methane underground while creating dry paved evacuation highways",
        "Peatland rewetting applies solely to arid deserts where annual precipitation falls below 100 millimeters",
        "Restoring waterlogged soils halts peat oxidation and locks up carbon (mitigation) while curbing peat fires and regulating watershed floods (adaptation)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each regional climate response as primarily mitigation, primarily adaptation, or a dual-benefit action.",
      pairs: [
        ["Retiring coal power plants in Region 2 for wind, solar, and grid batteries", "Mitigation (cuts emissions)"],
        ["Installing drip irrigation and planting drought-hardy crops in Region 3", "Adaptation (reduces local hazard exposure)"],
        ["Elevating hospital backup generators and transit substations above flood lines", "Adaptation (reduces local hazard exposure)"],
        ["Restoring coastal mangrove belts that sequester carbon and dampen storm surges", "Dual benefit (mitigation + adaptation)"],
      ],
    },
    check: {
      prompt: "A city planner in Region 3 classifies 'building shaded misting canopies at bus stops during 44°C heatwaves' as climate mitigation. How should a geographer correct that classification?",
      choices: [
        "Bus-stop shade structures increase regional solar radiation absorption and accelerate global warming",
        "Shaded bus shelters protect commuters from heat harm (adaptation) without reducing the atmospheric greenhouse gases driving warming (mitigation)",
        "Only national parliaments can fund adaptation, whereas municipal transit agencies exclusively run mitigation projects",
      ],
      correct: 1,
    },
    reteach:
      "Ask one sharp test question to classify any climate action: 'Does this mainly shrink the global cause (greenhouse gases in the air), or does it shield local people and infrastructure from the local consequence (floods, heat, drought)?' Shrinks the cause = Mitigation (clean power, transit electrification, methane capture). Shields from local harm = Adaptation (seawalls, salt-tolerant crops, heat alerts, drip irrigation). Does both cleanly = Dual benefit (urban tree canopies shading heat islands while storing carbon, or restored mangroves/peatlands).",
    transfer: {
      setting: "Island nation climate finance summit",
      prompt: "A small Pacific atoll nation emits less than 0.01% of global CO2 yet faces saltwater seepage into its freshwater lens and eroding coastal roads. Which funding balance matches its geographic reality?",
      choices: [
        "Direct primary immediate investment into adaptation—rainwater cisterns, elevated roads, and reef-buffered shorelines—while supporting clean microgrids to cut costly diesel imports",
        "Spend 100% of funds replacing local bicycles with solar cars because the atoll's own emissions drive global sea-level rise",
        "Avoid all adaptation engineering because cutting global emissions eliminates existing sea-level rise within twelve months",
      ],
      correct: 0,
    },
    show: {
      prompt: "A state climate board reviews two proposals: Action P converts a regional coal-and-diesel freight network to renewable-powered electric rail; Action Q redesigns coastal storm drains and installs tidal backflow valves in flood-prone neighborhoods. Which evaluation classifies and matches both actions accurately?",
      choices: [
        "Action P is adaptation for coastal deltas; Action Q is mitigation that lowers global atmospheric carbon concentrations",
        "Both Action P and Action Q are purely adaptation measures because both involve repairing physical infrastructure",
        "Action P is mitigation targeting major industrial-transport emissions, whereas Action Q is adaptation lowering local neighborhood flood exposure",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing climate mitigation from adaptation (and dual-benefit measures) and matching strategies to regional hazards and emission profiles",
        notYet: "Confuses actions that lower local hazard damage with actions that reduce greenhouse gases, or pairs strategies mismatched to a region's profile.",
        partly: "Classifies mitigation and adaptation accurately on clear single examples while overlooking dual-benefit actions or regional fit.",
        yes: "Accurately distinguishes mitigation, adaptation, and dual-benefit responses and defends region-specific matches grounded in local hazards and emissions.",
      },
    },
  },

  "aivo.geography.10.classify-distribution-pattern": {
    materials: "point-distribution map cards, spatial-pattern diagnostic keys, and regional land-survey overlays",
    stimulus:
      "Spatial Distribution Map Logs — Three Regional Feature Layers (1:100,000 Scale)\n• Map A (Biotech Research Labs in Metro East): 34 of 38 laboratories pack tightly inside a 3 km radius surrounding a flagship medical university and teaching hospital, leaving outer suburbs nearly empty.\n• Map B (Dryland Wheat Farmsteads in Western Kansas): 48 farm headquarters sit spaced evenly ~1.6 km apart across flat square-mile sections laid out under the 1785 Public Land Survey System (Township and Range).\n• Map C (Service Towns & Oasis Villages in Lower Valley): 22 settlements form a narrow ribbon aligned continuously along a perennial river canal and parallel single-track freight railway flanked by arid cliffs.",
    teach:
      "Geographers classify mapped point distributions into three fundamental geometric patterns—clustered (agglomerated), dispersed (uniform/regular), and linear—and treat each geometry as a clue pointing toward underlying human or physical processes. Map A's tight biotech cluster reflects agglomeration economies: labs pay high rents to share specialized university talent, venture investors, and clinical trials within walking distance. Map B's evenly spaced farmsteads show a dispersed distribution driven by uniform land-parcel geometry (square-mile Township-and-Range tracts) and equal access to flat arable soil. Map C's ribbon of oasis towns illustrates a linear distribution constrained by a narrow water and transport corridor.",
    guided: {
      prompt: "Comparing the three spatial distribution logs, which pattern classification and causal explanation match Map A (Biotech Research Labs)?",
      choices: [
        "Dispersed pattern caused by zoning laws requiring every medical laboratory to occupy a full square-mile farm parcel",
        "Clustered pattern driven by agglomeration economies—sharing specialized university researchers, hospital trials, and lab suppliers",
        "Linear pattern forced by steep canyon walls channeling biotech buildings along a single irrigation canal",
      ],
      correct: 1,
      hint: "Look at how tightly 34 of 38 labs pack around one anchor hub in Map A and why specialized firms pay to sit side by side.",
    },
    practice: {
      prompt: "Why do Map B's western Kansas farmsteads display an unusually regular dispersed distribution (~1.6 km spacing) rather than clustering around a single hilltop?",
      choices: [
        "Square-mile Township-and-Range land surveys and uniform flat soils distributed homesteads evenly so each farm sat directly on its fields",
        "Severe river floods washed away every town located within ten kilometers of county roads",
        "High-speed urban subway lines connected rural wheat silos into a single dense metropolitan ring",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each mapped real-world distribution to its geometric spatial pattern and primary geographic cause.",
      pairs: [
        ["34 biotech startups grouped within 3 km of a research hospital", "Clustered — agglomeration around shared talent"],
        ["Wheat farmsteads spaced ~1.6 km apart across square-mile prairie sections", "Dispersed — uniform parcel geometry and land access"],
        ["Oasis towns strung along a river canal and freight rail spine", "Linear — alignment to water and transport corridor"],
        ["Gas stations and motels spaced sequentially along an interstate highway", "Linear — alignment to water and transport corridor"],
      ],
    },
    check: {
      prompt: "A map shows fire hydrants spaced precisely every 150 meters along a single straight avenue through an otherwise undeveloped pine forest. Why could changing map scale shift how an observer describes that pattern?",
      choices: [
        "Map scale changes never affect point patterns because hydrants automatically rearrange when maps zoom out",
        "At street scale the hydrants form a dispersed grid covering the entire pine forest uniformly",
        "Zoomed tightly along the road they look regularly spaced (dispersed along a line), whereas zoomed to the whole forest they form a narrow linear band",
      ],
      correct: 2,
    },
    reteach:
      "Never stop at naming a spatial pattern—always pair Shape + Cause. Clustered (tightly bunched knots) usually signals agglomeration benefits, shared anchor infrastructure, or localized resources like mineral veins. Dispersed (spread evenly with wide gaps) signals competition for land/customers, uniform survey grids, or homogeneous farmland. Linear (beads on a string) signals alignment along rivers, coastlines, valleys, fault springs, or transport corridors.",
    transfer: {
      setting: "Retail site-planning studio",
      prompt: "A GIS layer of independent coffee roasters across a metro area shows 26 shops packed into two walkable arts districts while a separate layer of rural grain elevators forms a straight southeast line across three counties. Which classifications and explanations fit these two layers?",
      choices: [
        "Coffee roasters are dispersed to maximize farmland; grain elevators are clustered around one downtown university",
        "Coffee roasters are clustered to capture dense pedestrian foot traffic and specialty niches; grain elevators are linear because they trace a historic freight rail corridor",
        "Both layers are randomly scattered with no relationship to urban foot traffic or freight infrastructure",
      ],
      correct: 1,
    },
    show: {
      prompt: "An archaeologist maps three feature layers across an arid basin: (1) ancient stone watchtowers spaced evenly 4 km apart along a flat frontier plain, (2) pottery kilns grouped densely beside one clay pit, and (3) caravan wells forming a curving arc along a mountain foothill spring line. Which classification names all three patterns and causes accurately?",
      choices: [
        "(1) Dispersed for overlapping visual coverage; (2) Clustered beside localized clay raw material; (3) Linear tracing the foothill spring-line water corridor",
        "(1) Linear following a highway; (2) Dispersed to prevent smoke overlap; (3) Clustered inside a circular city plaza",
        "(1) Clustered at one mountain pass; (2) Linear along a trade road; (3) Dispersed uniformly across barren sand dunes",
      ],
      correct: 0,
      rubric: {
        what: "classifying mapped spatial distributions as clustered, dispersed, or linear and proposing evidence-based geographic causes",
        notYet: "Labels map patterns inconsistently or offers generic causes unrelated to the observed geometry of points.",
        partly: "Classifies clustered, dispersed, and linear distributions accurately on maps while giving vague or incomplete causal explanations.",
        yes: "Accurately classifies clustered, dispersed, and linear point distributions, pairs each with a plausible spatial mechanism, and accounts for scale effects.",
      },
    },
  },

  "aivo.geography.10.compare-density-totals": {
    materials: "district population-area tables, arithmetic vs. physiological density worksheets, and choropleth map pairs",
    stimulus:
      "Regional Population & Area Comparison Table — Four Administrative Districts\n• District North: 420,000 residents | 1,400 km² total area | 700 km² arable land\n• District Harbor: 180,000 residents | 150 km² total area | 30 km² arable land\n• District Valley: 540,000 residents | 2,700 km² total area | 1,800 km² arable land\n• District Ridge: 90,000 residents | 300 km² total area | 45 km² arable land",
    teach:
      "Comparing raw population totals across districts of unequal physical size creates optical illusions—a huge sprawling province can hold more people yet feel far emptier than a compact coastal district. Arithmetic population density (total population ÷ total land area) puts places on a fair spatial footing: District Valley holds the largest raw population (540,000) yet has the lowest density (540,000 ÷ 2,700 = 200 people/km²), whereas District Harbor holds only 180,000 people yet packs 1,200 people/km² (180,000 ÷ 150)—six times denser than Valley! Going deeper, physiological density (population ÷ arable land) exposes food-land pressure: District North and District Ridge share identical arithmetic density (300/km²), yet Ridge's steep terrain puts 2,000 people per arable km² versus North's 600.",
    guided: {
      prompt: "Calculating arithmetic population density (people ÷ total km²) from the four-district table, which district is the most densely populated and which is the least densely populated?",
      choices: [
        "Most dense: District Valley (540,000 residents); Least dense: District Ridge (90,000 residents)",
        "Most dense: District North (420/km²); Least dense: District Harbor (180/km²)",
        "Most dense: District Harbor (1,200 people/km²); Least dense: District Valley (200 people/km²)",
      ],
      correct: 2,
      hint: "Divide each district's resident count by its total km² rather than ranking by raw population.",
    },
    practice: {
      prompt: "District North (420,000 / 1,400 km²) and District Ridge (90,000 / 300 km²) share the exact same arithmetic density of 300 people/km². What hidden contrast appears when you compute physiological density (people ÷ arable km²)?",
      choices: [
        "District North faces triple the farmland pressure of District Ridge because North has more total residents",
        "District Ridge bears far steeper farmland pressure at 2,000 people per arable km² compared with District North's 600 people per arable km²",
        "Both districts also share identical physiological density because arable land always equals half of total area",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each regional planning decision to whether raw population totals, arithmetic density, or physiological density is the best metric to guide it.",
      pairs: [
        ["Ordering the exact number of winter flu vaccine doses needed for District Valley", "Raw population total"],
        ["Deciding whether District Harbor can support frequent light-rail transit stops", "Arithmetic population density"],
        ["Measuring how heavily District Ridge's residents strain limited local cropland", "Physiological population density"],
        ["Allocating total legislative seats proportional to resident headcount", "Raw population total"],
      ],
    },
    check: {
      prompt: "A civic blog publishes a shaded choropleth map using raw population totals and shades District Valley (540,000) dark red as 'severely overcrowded' while leaving District Harbor (180,000) pale yellow. Why is that map misleading?",
      choices: [
        "Shading raw totals over unequal areas exaggerates large sprawling districts (200/km²) and hides compact crowded districts (1,200/km²)",
        "Choropleth maps can display only physical elevation data and are prohibited from shading human population figures",
        "District Valley actually contains fewer total people than District Harbor once arable hectares are subtracted",
      ],
      correct: 0,
    },
    reteach:
      "Pick your denominator based on the question you are answering. Need to buy supplies, ballots, or vaccine doses? Use raw population totals—every person needs one unit regardless of district area. Need to judge crowding, transit feasibility, or choropleth shading across unequal territories? Divide population by total land area (arithmetic density). Need to evaluate pressure on local food-growing soil in mountainous or desert nations like Egypt or Japan? Divide population by arable land (physiological density).",
    transfer: {
      setting: "State emergency logistics office",
      prompt: "County Pine has 240,000 residents across 8,000 km² (30/km²), while County Bay has 160,000 residents across 200 km² (800/km²). Officials must both (a) ship one emergency radio per household and (b) decide where a single 2 km-radius walk-in cooling shelter reaches more residents. Which metric guides each decision?",
      choices: [
        "Use arithmetic density for shipping radios and raw population totals for siting the walk-in cooling shelter",
        "Use arithmetic density for both tasks because raw totals never help emergency logistics planners",
        "Use raw totals (more radios to Pine) for household supplies, and arithmetic density (800/km² in Bay) for walk-in shelter reach",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two island nations: Nation M has 6,000,000 people across 30,000 km² (6,000 km² arable); Nation N has 2,400,000 people across 4,000 km² (2,000 km² arable). Which calculation and comparison accurately weighs raw totals against both density types?",
      choices: [
        "Nation M is denser than Nation N on every measure because 6,000,000 is larger than 2,400,000",
        "Nation M has the larger raw total (6M vs. 2.4M), yet Nation N has triple the arithmetic density (600 vs. 200/km²) and slightly higher physiological density (1,200 vs. 1,000/arable km²)",
        "Nation M and Nation N share identical arithmetic density of 400 people/km² once island coastlines are normalized",
      ],
      correct: 1,
      rubric: {
        what: "calculating arithmetic and physiological population densities accurately and explaining when density outperforms raw totals (and vice versa)",
        notYet: "Confuses raw population totals with crowding or miscalculates people-per-square-kilometer ratios.",
        partly: "Computes arithmetic densities accurately while omitting when raw totals remain superior or how physiological density uncovers land-use constraints.",
        yes: "Computes arithmetic and physiological densities accurately and justifies clearly when normalized density versus raw population totals fits a geographic comparison.",
      },
    },
  },

  "aivo.geography.10.compare-mental-maps": {
    materials: "paired resident sketch-map accounts, Lynch five-element keys (paths, edges, districts, nodes, landmarks), and activity-space sheets",
    stimulus:
      "Paired Mental-Map Accounts — Same 12-Block Downtown District (Riverfront City)\n• Account A (Hospital Nurse, Daily Bus Commuter): Draws the central bus transfer hub, pedestrian crosswalks with curb ramps, the 24-hour pharmacy, hospital courtyard entrances, and steep icy sidewalks in sharp detail; enlarges the four blocks between the bus stop and clinic; omits interstate exit ramps, one-way loading alleys, and parking garages.\n• Account B (Regional Delivery Van Driver, Suburban Resident): Draws interstate off-ramps, the low 3.1 m railroad overpass, one-way service alleys, commercial loading docks, and fuel stations with exact turn geometry; shrinks the hospital block to a small rectangle; omits the pedestrian plaza, public library, and bus shelters.",
    teach:
      "A mental map (cognitive map) is the internalized spatial representation a person carries in mind, shaped continuously by their daily activity space, travel mode, routine purposes, and perceived barriers. Comparing two people's accounts of the exact same 12 downtown blocks reveals that neither sketch is 'broken'—each maps selective spatial intelligence. The bus-commuting nurse magnifies pedestrian nodes, transit transfers, and sidewalk hazards (Kevin Lynch's paths, nodes, and landmarks) directly tied to walking safely to shifts, while leaving highway logistics blank; the suburban delivery driver maps interstate portals, low-clearance edges, and loading alleys precisely while compressing pedestrian civic spaces outside their driving route.",
    guided: {
      prompt: "Comparing Account A and Account B of Riverfront City's downtown, what explains why the nurse omitted interstate ramps while the delivery driver omitted the pedestrian plaza and library?",
      choices: [
        "Each person's mental map emphasizes features tied to their travel mode, daily routes, and routine tasks while filtering out spaces outside their activity space",
        "The bus commuter lives in a different city than the delivery driver and sketched an unrelated neighborhood by mistake",
        "Municipal zoning laws forbid delivery drivers from viewing public libraries or pedestrian sidewalks during business hours",
      ],
      correct: 0,
      hint: "Connect what each sketch magnifies or leaves blank directly to how that person moves through downtown and what tasks they perform.",
    },
    practice: {
      prompt: "In Account B, why does the delivery driver mark the 3.1-meter railroad overpass prominently even though the hospital nurse never mentions it?",
      choices: [
        "The railroad overpass sits twenty kilometers outside Riverfront City's downtown district",
        "Pedestrians on buses cannot see overhead railroad bridges when traveling along city avenues",
        "The low bridge acts as a critical physical barrier ('edge') that restricts tall commercial delivery vans along their route",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each detail from the two Riverfront City mental maps to the cognitive-geography element or factor it demonstrates.",
      pairs: [
        ["Central bus transfer plaza where multiple commuter routes meet", "Node (key transit junction)"],
        ["Low 3.1 m railroad overpass blocking tall box trucks", "Edge (route barrier)"],
        ["Nurse drawing the four clinic-to-bus blocks far larger than true scale", "Scale distortion from daily activity space"],
        ["Distinct features emphasized by walking/transit versus commercial van driving", "Influence of mobility mode on perception"],
      ],
    },
    check: {
      prompt: "A city planning intern dismisses Account A as inaccurate because the nurse drew the four blocks near the hospital twice as large as the warehouse district. How should a senior geographer interpret that distortion?",
      choices: [
        "Remove all resident mental maps from public outreach because human sketches never match satellite coordinate grids",
        "Treat the enlarged clinic corridor as valuable evidence of high daily foot-traffic salience and pedestrian priorities along those blocks",
        "Conclude that the warehouse district physically shrank after new bus transfer hubs opened downtown",
      ],
      correct: 1,
    },
    reteach:
      "When comparing two mental maps of the same place, never grade one sketch against a GIS street grid as 'right' or 'wrong.' Instead run a three-part comparison: (1) Shared anchors—which prominent landmarks or paths appear on both maps? (2) Divergent details and scale—what does Person A enlarge or omit compared to Person B? (3) Geographic cause—link those differences straight back to activity space, mobility mode (bus, wheelchair, bike, truck), work schedule, or safety concerns.",
    transfer: {
      setting: "High-school campus accessibility audit",
      prompt: "Two students sketch the same high-school campus: a student who uses a motorized wheelchair maps every elevator, automatic door button, smooth curb ramp, and crowded narrow hallway bottleneck, whereas a cross-country runner sketches exterior stair shortcuts, track gates, and athletic fields while omitting elevators. What insight does pairing both mental maps give school planners?",
      choices: [
        "Reveals invisible mobility barriers and critical accessible paths that standard floor plans or single-perspective audits routinely overlook",
        "Proves that students walking up exterior stairs have superior spatial memory to students navigating elevators",
        "Shows that school campuses should delete athletic fields from official emergency evacuation maps",
      ],
      correct: 0,
    },
    show: {
      prompt: "Planners collect mental maps of a coastal town from a year-round commercial fisher (highlights tide channels, boatyard cranes, bait shop, storm flood markers; leaves out resort hotels) and a weekend tourist (highlights boardwalk cafes, beach parking lots, lighthouse; leaves out working docks). Which explanation analyzes their differences rigorously?",
      choices: [
        "The fisher forgot where the beach lies, while the tourist intentionally hid industrial docks from the survey",
        "Both sketches reflect identical activity spaces because both people visited the exact same shoreline latitude",
        "Contrasting economic purposes and residency duration shape each person's activity space—anchoring the fisher to working maritime infrastructure and the tourist to leisure landmarks",
      ],
      correct: 2,
      rubric: {
        what: "comparing two mental maps of the same area and explaining differences in landmarks, scale, and omissions through mobility mode, routes, and purposes",
        notYet: "Judges one mental map as flawed against an official street map without explaining why different people emphasize different features.",
        partly: "Lists concrete differences between two accounts accurately while offering only general guesses rather than linking them to routes, travel modes, or purposes.",
        yes: "Systematically compares inclusions, omissions, and scale distortions across two accounts and links them directly to activity space, mobility mode, and lived purpose.",
      },
    },
  },

  "aivo.geography.10.compare-urban-models": {
    materials: "Burgess concentric-zone diagrams, Hoyt sector wedges, Harris-Ullman multiple-nuclei overlays, and city transect profiles",
    stimulus:
      "Urban Structure Transect Audit — Portview Metro (Population 1.4 Million)\n• Central Business District (CBD): Historic waterfront finance offices and transit hub.\n• Industrial Corridor: Heavy warehouses, chemical plants, and older worker rowhomes stretch continuously 14 km northwest following the freight rail line and river canal—not wrapping all sides of downtown.\n• High-Income Residential Wedge: Estate neighborhoods extend 16 km northeast up breezy coastal bluffs along a tree-lined parkway.\n• Suburban Tech & Medical Edge City: A separate high-rise office, biotech, and shopping cluster sits 18 km west at an interstate beltway interchange, generating its own reverse-commute traffic independent of the downtown CBD.",
    teach:
      "Urban geographers test classic land-use models against real cities as competing hypotheses rather than assuming one diagram fits everywhere. Ernest Burgess's Concentric Zone Model predicts neat circular rings radiating outward by bid-rent and age of housing (CBD -> transition zone -> working-class -> middle-class -> commuter ring). Homer Hoyt's Sector Model improves on circles where transport corridors and amenities steer land use into pie-shaped wedges—matching Portview's 14 km northwest rail-river industrial wedge and northeast bluff high-income corridor far better than Burgess's rings. Yet even Hoyt's single-CBD sector diagram breaks down at Portview's western beltway interchange, where a standalone tech-and-medical edge city confirms Harris and Ullman's Multiple Nuclei Model.",
    guided: {
      prompt: "Testing Burgess's Concentric Zone Model against Hoyt's Sector Model on Portview Metro, which mapped feature favors the Sector Model over concentric rings?",
      choices: [
        "All industrial factories wrap uniformly 360 degrees around the historic waterfront downtown at an exact 3 km radius",
        "Industry extends 14 km northwest along freight rail and canal corridors while high-income estates follow a 16 km northeast coastal-bluff wedge",
        "Every commuter in Portview travels exclusively by foot into the downtown waterfront each morning",
      ],
      correct: 1,
      hint: "Look for wedge-shaped corridors anchored to rail lines, rivers, or scenic parkways rather than uniform circles around the CBD.",
    },
    practice: {
      prompt: "Even though Hoyt's Sector Model fits Portview's industrial and bluff corridors better than concentric rings, where does the Sector Model itself break down in the transect audit?",
      choices: [
        "It assumes a single dominant downtown CBD and cannot account for the standalone tech-and-medical edge city 18 km west at the beltway interchange",
        "It forbids placing industrial corridors beside navigable river canals or freight railways",
        "It requires high-income neighborhoods to sit directly downwind of heavy chemical plants",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each land-use pattern in Portview Metro to the urban structure model that best explains it.",
      pairs: [
        ["Bid-rent land prices peaking at the central waterfront office hub and dropping outward", "Concentric Zone Model (Burgess)"],
        ["Heavy manufacturing stretching 14 km northwest along rail and canal spines", "Sector Model (Hoyt)"],
        ["High-income residences expanding outward along a scenic northeast coastal bluff wedge", "Sector Model (Hoyt)"],
        ["Standalone biotech and retail edge city booming 18 km west at an interstate beltway node", "Multiple Nuclei Model (Harris–Ullman)"],
      ],
    },
    check: {
      prompt: "A student tests Burgess's 1925 Chicago model on a rapidly growing post-1970 Sun Belt city like Phoenix or Atlanta and finds low-density highway office parks scattered across five suburban freeway junctions. Why does Burgess's model fit poorly there?",
      choices: [
        "Sun Belt cities lack commercial offices, residential neighborhoods, and retail shopping centers",
        "Burgess's model was designed strictly for medieval walled European towns without rail lines",
        "Automobile-era freeways, affordable suburban land, and decentralized job nodes broke the single-center streetcar assumptions of 1925 rings",
      ],
      correct: 2,
    },
    reteach:
      "Compare urban structure models like a three-step diagnostic test on any real city map: (1) Check Concentric Rings—do housing age and density still step down broadly from the historic CBD? (2) Check Sectors—do railways, rivers, highways, or scenic ridges pull factories and affluent housing into outward wedges? (3) Check Multiple Nuclei—have airports, universities, or beltway interchanges spawned independent job centers? Pointing out BOTH where the stronger model fits AND where real geography breaks it is peak AP urban analysis.",
    transfer: {
      setting: "Metropolitan transit planning workshop",
      prompt: "In a Latin American metropolis (following the Griffin–Ford model), an elite commercial spine runs outward from the historic central plaza to a suburban mall, flanked by high-income residential sectors, while self-built informal settlements ring the steep outer periphery. How does testing North American concentric rings against this city reveal a key regional inversion?",
      choices: [
        "Latin American metropolises lack central business districts, commercial retail spines, and outer peripheral housing rings across every elevation band",
        "North American concentric rings put affluent suburbs farthest out, whereas many Latin American cities pair elite central spines with lower-income peripheral rings",
        "North American and Latin American cities display identical socioeconomic income gradients radiating outward across every concentric ring from the central plaza",
      ],
      correct: 1,
    },
    show: {
      prompt: "Auditing a real port city, a team finds: (a) a dense downtown harbor core; (b) warehouses stretching east along a rail valley; (c) affluent homes climbing west along mountain views; and (d) an independent aerospace-airport hub 20 km south. Which conclusion evaluates competing models most rigorously?",
      choices: [
        "Hoyt's Sector Model beats Burgess's rings by explaining the rail-industrial and mountain-view wedges, yet breaks down at the independent southern airport hub—requiring Multiple Nuclei to complete the explanation",
        "Burgess's Concentric Zone Model explains every neighborhood flawlessly because harbor cities always form uniform circular rings",
        "All urban models are useless because real cities combine both rail lines and airports within twenty kilometers",
      ],
      correct: 0,
      rubric: {
        what: "comparing competing urban structure models (concentric, sector, multiple nuclei) against real neighborhood data and pinpointing where each model fits or breaks down",
        notYet: "Forces one classic diagram onto a city map without comparing competing models or acknowledging clear neighborhood exceptions.",
        partly: "Identifies which urban model fits a city's dominant layout better while overlooking where that winning model still fails to explain polycentric or physical features.",
        yes: "Tests competing urban models systematically against neighborhood transect evidence, explaining both the better-fitting model and the specific real-world features where it breaks down.",
      },
    },
  },

  "aivo.geography.10.conduct-field-survey": {
    materials: "standardized field-tally clipboards, intersection base maps, and spatial-sampling protocol cards",
    stimulus:
      "Urban Field Survey Log — Downtown Pedestrian Count (Identical 15-Minute Windows, Clear Weather)\n• Protocol: Trained observers stood at fixed sightlines on Tuesday & Thursday at 8:15 a.m. and 4:15 p.m., tallying every person crossing the curb line.\n• Corner A (Light-Rail Station Entrance): Tue AM 140 | Tue PM 164 | Thu AM 144 | Thu PM 168 -> Mean: 154 per 15 min\n• Corner B (Unmarked Mid-Block Arterial): Tue AM 22 | Tue PM 30 | Thu AM 26 | Thu PM 34 -> Mean: 28 per 15 min (half crossed mid-block without signals)\n• Corner C (High School & Public Library): Tue AM 120 | Tue PM 136 | Thu AM 116 | Thu PM 140 -> Mean: 128 per 15 min\n• Corner D (Industrial Warehouse Cul-de-Sac): Tue AM 10 | Tue PM 14 | Thu AM 12 | Thu PM 16 -> Mean: 13 per 15 min",
    teach:
      "Primary geographic fieldwork generates original spatial data that maps cannot reveal from satellite imagery alone—provided observers apply a strict, standardized counting rule across every site. In this downtown pedestrian survey, holding observation length (15 minutes), weather, sightlines, and commute times constant allows valid site-to-site comparison: mapped proportional symbols clearly cluster heavy weekday rush-hour foot traffic at the Light-Rail Station (mean 154) and High School–Library hub (mean 128), while flagging safety risk at Corner B where half of walkers cross mid-block without signals. Equally vital is honoring the survey's sampling limits: two clear weekday commute windows cannot prove weekend market foot traffic or rainy-winter totals.",
    guided: {
      prompt: "Why did the survey team require every observer to count for an identical 15-minute window at 8:15 a.m. and 4:15 p.m. on Tuesday and Thursday rather than letting each observer pick any convenient hour?",
      choices: [
        "City ordinances prohibit pedestrians from walking past Corner D before 8:15 a.m. on weekdays",
        "Counting at different times would inflate Corner D's industrial pedestrian numbers above the light-rail station",
        "Standardizing duration, timing, and weather isolates genuine location differences instead of confusing time-of-day peaks with spatial patterns",
      ],
      correct: 2,
      hint: "Think about what happens to a cross-site comparison if one corner is counted during school dismissal and another during an empty mid-morning lull.",
    },
    practice: {
      prompt: "Which conclusion is well-supported by mapping the four-corner field survey results, without overclaiming beyond the data collected?",
      choices: [
        "Saturday farmer's-market shoppers completely avoid Corner C and crowd into Corner D's warehouse cul-de-sac",
        "Weekday rush-hour foot traffic concentrates heavily at transit and civic-school nodes (Corners A and C), while Corner B shows frequent unsignalized mid-block crossings",
        "Annual pedestrian deaths across the entire state occur exclusively along industrial warehouse cul-de-sacs",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each methodological step or limitation in the downtown foot-traffic survey to its fieldwork principle.",
      pairs: [
        ["Fixing exact curb sightlines and 15-minute timers across all four intersections", "Standardized collection protocol"],
        ["Plotting means (154, 28, 128, 13) as scaled circles over street intersections", "Proportional-symbol spatial mapping"],
        ["Noting that Tuesday/Thursday dry commute tallies omit weekends and storms", "Temporal sampling limitation"],
        ["Recording unsignalized mid-block crossings alongside raw headcounts at Corner B", "Qualitative behavioral context"],
      ],
    },
    check: {
      prompt: "One observer counted cyclists riding on the street at Corner A while another observer counted only walkers on the sidewalk at Corner C. How does that inconsistency damage the final map?",
      choices: [
        "Inconsistent inclusion rules introduce observer bias, making Corner A's count artificially higher and invalidating direct cross-site comparison",
        "Including cyclists automatically converts a proportional-symbol map into a regional topographic contour chart",
        "Sidewalk counts and street counts always equal identical numbers across every urban intersection",
      ],
      correct: 0,
    },
    reteach:
      "A trustworthy geographic field survey rests on three pillars: (1) Common Rule—every observer uses the exact same definition of what counts, the same duration, and matched time windows; (2) Spatial Mapping—plot your averages on a base map beside land uses (transit stops, schools, factories) to spot why counts cluster; (3) Honest Scope—state clearly what your mapped pattern supports (such as weekday commute demand) and what extra sampling (weekends, night, winter) would be needed before generalizing further.",
    transfer: {
      setting: "Campus storm-drain litter audit",
      prompt: "A high-school geography class maps plastic litter along four campus paths using a 50-meter tape and a shared rule counting only items larger than a bottle cap after lunch on Monday and Wednesday: Cafeteria Walkway averaged 46 pieces, Bus Loop averaged 39, Science Courtyard averaged 6, and Track Bleachers averaged 28. Which claim stays disciplined to this survey?",
      choices: [
        "Evening community athletic events generate 90% of all plastic litter accumulating inside the Science Courtyard every week",
        "Weekend track spectators never bring disposable beverage bottles onto the Track Bleachers during regional meets",
        "After-lunch litter clusters around food and transit hubs, supporting added waste bins along the Cafeteria Walkway and Bus Loop",
      ],
      correct: 2,
    },
    show: {
      prompt: "Students count occupied bike-rack spaces across five neighborhood parks at 10:00 a.m. on two sunny Saturdays and map three times more bikes at lakeside trail parks than interior residential parks. A councilor asks if this proves commuters ride bikes to work through the lakeside parks on Mondays. How should the team reply?",
      choices: [
        "Confirm that sunny Saturday morning leisure counts automatically measure Monday morning commuter flows accurately",
        "Explain that the map supports weekend recreational cycling demand along the lakeside trail, while answering Monday commuter demand requires adding weekday rush-hour counts under the same protocol",
        "Discard the Saturday park survey completely because geographic fieldwork can measure only Monday weekday commutes",
      ],
      correct: 1,
      rubric: {
        what: "designing or interpreting a standardized multi-site field survey, mapping results accurately, and honoring sampling scope and observer-bias limits",
        notYet: "Draws broad claims beyond the sampled times or overlooks inconsistent counting rules across observation sites.",
        partly: "Applies a uniform counting protocol and maps site differences clearly while omitting temporal sampling boundaries or observer-bias checks.",
        yes: "Enforces a consistent counting rule across sites, interprets mapped spatial patterns against nearby land uses, and cleanly separates supported claims from sampling limits.",
      },
    },
  },

  "aivo.geography.10.diagram-cycle-coupling": {
    materials: "coupled carbon-water watershed diagrams, peatland-profile overlays, and biogeochemical feedback cards",
    stimulus:
      "Coupled Biogeochemical Landscape — Boreal Peatland & Temperate Forest Watershed\n• Natural Coupling 1 (Stomatal & Photosynthetic Link): Forest trees draw soil water upward via transpiration while opening leaf stomata to absorb atmospheric CO2; drought forces stomata shut, simultaneously cutting transpiration and carbon uptake.\n• Natural Coupling 2 (Hydrologic Carbon Transport & Anoxic Storage): Waterlogged peat wetlands block oxygen from reaching dead moss, locking centuries of organic carbon underground, while watershed streams dissolve and carry organic carbon (DOC) to rivers and estuaries.\n• Human Perturbation A (Agricultural Wetland Drainage): Ditching a peatland drops the water table, exposing buried peat to air -> rapid microbial oxidation flips the wetland from a carbon sink into a major CO2 source while speeding downstream storm runoff.\n• Human Perturbation B (Watershed Clear-Cutting): Removing upland forest canopy cuts evapotranspiration, spikes flashy stream erosion, and flushes stored soil carbon rapidly into river channels.",
    teach:
      "Earth's carbon and water cycles do not run on separate tracks; they are tightly coupled across every watershed so that altering water movement immediately reroutes carbon flows. Inside living trees, transpiration and photosynthesis share the exact same leaf pores (stomata): when drought limits soil water, forests absorb less atmospheric carbon. Across soils and wetlands, high water tables keep peat oxygen-starved so carbon stays locked underground for millennia, while flowing streams carry dissolved organic carbon seaward. Human land-use shifts disrupt both cycles simultaneously—draining a peatland for farmland lowers water storage and exposes ancient peat to oxygen (turning a sink into a CO2 source), while clear-cutting upland slopes cuts evapotranspiration and washes soil carbon into floodwaters.",
    guided: {
      prompt: "Using the watershed coupling profile, how does Human Perturbation A (draining a boreal peatland with ditches) alter BOTH the water cycle and the carbon cycle at the same point?",
      choices: [
        "Lowering the water table speeds flashy storm runoff while exposing buried peat to oxygen, triggering microbial decay that releases stored carbon as CO2",
        "Ditching increases standing wetland water depth while freezing all underground microbes so carbon storage doubles",
        "Agricultural drainage halts rainfall over the entire watershed while converting dissolved river carbon into solid granite bedrock",
      ],
      correct: 0,
      hint: "Trace what happens to both water storage and buried oxygen-starved peat once ditches lower the water table.",
    },
    practice: {
      prompt: "During a severe multi-month summer drought across a temperate forest watershed, how does stomatal coupling link water stress directly to atmospheric carbon levels?",
      choices: [
        "Drought widens tree stomata continuously, doubling photosynthesis while pulling deep groundwater from bedrock",
        "Dry soils stop river erosion so completely that forest trees absorb triple their normal atmospheric CO2",
        "Trees close leaf stomata to conserve water, which reduces both transpiration back to the air and photosynthetic CO2 uptake from the atmosphere",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each coupled watershed process to the exact water-carbon interaction it illustrates.",
      pairs: [
        ["Leaf stomata balancing moisture loss against atmospheric CO2 intake", "Biological transpiration–photosynthesis link"],
        ["Waterlogged anoxic peat soils slowing decay for thousands of years", "Hydrologic control of soil carbon storage"],
        ["Ditching wetlands so oxygen reaches peat while storm runoff surges", "Human drainage altering both cycles"],
        ["Clear-cutting slopes, cutting evapotranspiration and flushing soil carbon into streams", "Human deforestation altering both cycles"],
      ],
    },
    check: {
      prompt: "A student draws the water cycle on the left page and the carbon cycle on the right page with zero arrows connecting them. Which two concrete arrows must be added to fix the diagram?",
      choices: [
        "Arrows linking deep ocean tectonic plates directly to urban subway tunnels and wind turbines",
        "Arrows showing soil moisture controlling plant CO2 uptake via stomata, and water-table depth/runoff governing peat oxidation and dissolved carbon transport",
        "Arrows showing rainfall condensing directly out of pure carbon dioxide gas without water vapor",
      ],
      correct: 1,
    },
    reteach:
      "To trace water-carbon coupling across any landscape, mark three contact points where one cycle turns a dial on the other: (1) Leaves—water availability controls stomata, which control CO2 uptake; (2) Wetlands—standing water starves microbes of oxygen so dead plants lock up carbon instead of rotting into CO2; (3) Rivers—runoff washes dissolved organic carbon from soils toward coasts. Then mark how human actions like draining marshes or clear-cutting watersheds strike those exact contact points.",
    transfer: {
      setting: "Arctic permafrost research station",
      prompt: "As Arctic warming thaws ice-rich permafrost, meltwater pools into sunken thermokarst lakes while drained ridges dry out and expose ancient frozen organic soils to microbes. How does this thaw illustrate coupled water-carbon feedbacks?",
      choices: [
        "Changing frozen water into liquid drainage rearranges moisture and oxygen in thawed soils, releasing trapped CO2 and methane that intensify further warming",
        "Thawing ice turns Arctic soil water into solid carbon crystals that prevent any greenhouse gases from escaping",
        "Permafrost thaw affects only local river temperatures and leaves soil carbon reservoirs completely untouched",
      ],
      correct: 0,
    },
    show: {
      prompt: "A river-basin planner must diagram two human alterations to coupled water-carbon flows: (1) reforesting degraded pasture slopes and (2) paving an upstream floodplain marsh into a warehouse park. Which comparison traces both water and carbon consequences accurately?",
      choices: [
        "Both projects raise storm runoff equally and leave atmospheric carbon exchange completely unchanged",
        "Paving the marsh increases plant carbon sequestration while reforesting slopes exposes peat to oxygen and speeds erosion",
        "Reforestation restores canopy transpiration, slows runoff, and builds biomass carbon uptake, whereas paving the marsh destroys floodwater retention and eliminates wetland carbon storage",
      ],
      correct: 2,
      rubric: {
        what: "diagramming mechanistic links between the water and carbon cycles and pinpointing how two human land-use alterations reshape both flows",
        notYet: "Describes water movement and carbon movement separately without tracing how hydrologic changes alter carbon uptake, storage, or export.",
        partly: "Explains one water-carbon link accurately (such as forest photosynthesis or runoff) while omitting how a second human perturbation shifts both cycles.",
        yes: "Clearly traces multiple water-carbon coupling points (stomata, anoxic wetlands, runoff export) and accurately explains how two human activities reshape both flows.",
      },
    },
  },

  "aivo.geography.10.evaluate-coastal-defense": {
    materials: "coastal defense decision matrices, storm-surge attenuation profiles, and shoreline zoning maps",
    stimulus:
      "Shoreline Defense Comparison — Bayport Estuary (250 Low-Lying Homes, Compact Fishing Harbor, Highway Causeway; +0.5 m Sea-Level Rise by 2060)\n• Option A — Reinforced Concrete Seawall (2.2 km):\n  - Cost: $42M build + $1.8M/yr upkeep | Footprint: narrow 4 m strip (fits tight harbor wharves, zero home buyouts)\n  - Protection: immediate vertical wave barrier for downtown piers; however, reflected wave energy scours seaward beaches/marshes and causes severe flood damage if extreme surge overtops the wall.\n• Option B — Restored Salt-Marsh Living Shoreline & Setback Levee:\n  - Cost: $19M build + $6M voluntary buyouts of 18 frontline lots ($25M total) + $0.4M/yr upkeep | Footprint: requires 120 m wide coastal buffer\n  - Protection: absorbs ~55% of storm-surge wave energy, naturally accretes sediment to adjust to moderate sea-level rise, and restores shellfish nurseries; takes 5–7 years for marsh roots to reach full strength.",
    teach:
      "Evaluating coastal protection designs requires scoring hard engineered structures ('gray infrastructure') against nature-based buffers ('green infrastructure') across clear criteria: upfront and lifecycle cost, available land footprint, ecological trade-offs, who gets protected versus displaced, and resilience to sea-level rise. In Bayport Estuary, Option A's concrete seawall shields tight harbor docks immediately without land buyouts, yet costs $42M, scours seaward marshes through wave reflection, and fails catastrophically if overtopped. Option B's restored salt marsh and setback levee costs far less ($25M including 18 voluntary buyouts), dampens wave energy while rebuilding shellfish habitat, yet needs 120 m of width and 5–7 years to mature—explaining why coastal planners increasingly combine hybrid designs matched to each shoreline segment.",
    guided: {
      prompt: "Weighing Option A against Option B across Bayport Estuary's criteria, why might the town struggle to deploy Option B's salt-marsh living shoreline directly in front of the compact commercial fishing docks?",
      choices: [
        "Salt-marsh grasses grow exclusively on steep inland mountain cliffs far above sea level",
        "The living shoreline requires a 120-meter-wide setback buffer that tight working harbor docks lack, whereas a seawall fits inside a narrow 4-meter footprint",
        "Restored salt marshes cost twice as much upfront as the $42M concrete seawall and destroy local shellfish nurseries",
      ],
      correct: 1,
      hint: "Compare each option's physical footprint requirement against the compact space available at the working fishing harbor.",
    },
    practice: {
      prompt: "What long-term physical advantage does Option B's restored salt marsh hold over Option A's rigid concrete seawall as sea level rises +0.5 m through 2060?",
      choices: [
        "Marsh plants trap incoming sediment to accrete vertically and dissipate wave energy, whereas a rigid wall reflects waves, scours beaches, and faces overtopping",
        "Salt marshes eliminate high tides permanently across the entire Atlantic estuary within two seasons",
        "Concrete seawalls naturally grow taller each decade by absorbing dissolved limestone from ocean waves",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each design attribute from Bayport Estuary's decision matrix to the coastal protection option it characterizes.",
      pairs: [
        ["Fits a tight 4 m waterfront footprint with zero immediate property buyouts", "Concrete seawall (Option A)"],
        ["Reflects wave energy seaward, scouring adjacent beaches and marsh flats", "Concrete seawall (Option A)"],
        ["Absorbs ~55% of wave energy, accretes sediment, and restores shellfish habitat", "Salt-marsh living shoreline (Option B)"],
        ["Requires 120 m setback width, 18 voluntary buyouts, and 5–7 years to mature", "Salt-marsh living shoreline (Option B)"],
      ],
    },
    check: {
      prompt: "A resident argues Bayport should pick a single uniform solution for the entire 2.2 km shoreline so every block gets treated identically. Why does a spatial hybrid recommendation often outperform a one-size-fits-all choice?",
      choices: [
        "Federal engineers outlaw building seawalls shorter than ten kilometers anywhere along estuaries",
        "Hybrid designs eliminate all construction expenses and require zero ongoing maintenance budgets",
        "Matching a reinforced bulkhead to space-constrained harbor docks while restoring living salt marshes along wide residential and causeway stretches lowers cost and wave scour",
      ],
      correct: 2,
    },
    reteach:
      "Compare coastal defense designs with a five-criteria scorecard: (1) Lifecycle Cost, (2) Land Footprint & Displacement (who stays or relocates?), (3) Protection Timing & Overtopping Risk, (4) Downdrift/Ecological Impact, and (5) Adaptability to Future Sea-Level Rise. Concrete walls buy narrow-footprint immediate defense at high cost and downdrift scour; wetland buffers deliver cheaper, wave-absorbing resilience and habitat where space allows. Always specify WHICH people and shoreline stretches each design protects.",
    transfer: {
      setting: "Tropical coastal tourism town board",
      prompt: "A resort bay faces coral-reef bleaching and seasonal cyclone surges. Hotel owners debate pouring a concrete breakwater wall right along the sand beach versus funding offshore artificial reef-crest restoration paired with coastal dune-grass setbacks. Which evaluation weighs criteria fairly?",
      choices: [
        "Concrete walls preserve sandy swimming beaches permanently because vertical concrete absorbs storm waves without causing seaward beach scour",
        "Reef restoration plus dune setbacks lowers wave energy and protects the beach ecosystem, though it matures slowly and needs beachfront setbacks",
        "Offshore artificial reef structures halt cyclone storm surges instantaneously overnight while requiring zero beachfront setback adjustments",
      ],
      correct: 1,
    },
    show: {
      prompt: "Bayport's town council asks for your final advisory brief weighing Option A ($42M seawall) vs. Option B ($25M marsh + 18 voluntary buyouts) for protecting the harbor, 250 homes, and highway causeway. Which recommendation demonstrates complete criteria-based geographic evaluation?",
      choices: [
        "Pair a reinforced bulkhead along tight harbor docks with Option B's marsh-and-setback levee and voluntary buyouts along residential stretches, cutting cost and scour while planning for the 5–7 year maturation window",
        "Build Option A's $42M concrete seawall along all 2.2 km because vertical walls guarantee zero future flooding even if extreme storm surges overtop the wall crest and scour seaward marshes",
        "Defer both coastal defense projects indefinitely because 250 low-lying homes, the fishing harbor, and the highway causeway can adapt naturally to +0.5 m sea-level rise without structural or wetland protection",
      ],
      correct: 0,
      rubric: {
        what: "evaluating competing coastal protection designs (hard structures vs. wetland buffers) against explicit cost, footprint, equity, and sea-level criteria",
        notYet: "Endorses seawalls or wetlands based on preference alone without weighing footprint limits, costs, ecological side effects, or who is protected.",
        partly: "Compares cost and ecological impacts of seawalls and wetlands accurately while omitting who bears buyouts, maturation delays, or tight harbor space constraints.",
        yes: "Evaluates gray and green coastal defenses rigorously across cost, space, equity, ecology, and sea-level adaptability to justify a site-matched advisory recommendation.",
      },
    },
  },

  "aivo.geography.10.evaluate-policy-spatially": {
    materials: "municipal BRT route maps, 400-meter walk-shed polygons, and ward-level car-free demographic tables",
    stimulus:
      "Spatial Policy Equity Audit — Proposed Bus Rapid Transit (BRT) Line (Service Rule: <= 400 m street walk to station)\n• Ward 1 (Downtown Core): 25,000 residents | 21,000 inside 400 m (84% served) | 22% car-free households\n• Ward 2 (Eastside Apartments): 30,000 residents | 5,400 inside 400 m (18% served) | 42% car-free households\n• Ward 3 (University Corridor): 20,000 residents | 15,200 inside 400 m (76% served) | 28% car-free households\n• Ward 4 (West Hills): 15,000 residents | 9,300 inside 400 m (62% served) | 8% car-free households\n• Citywide aggregate: 50,900 of 90,000 residents (56.6%) served inside the 400 m walk-shed.",
    teach:
      "A public policy can look impressive in a citywide summary while still producing glaring spatial inequity on the map. Evaluating a transit expansion or zoning ordinance spatially means pairing an explicit service-access rule (here, living within a 400-meter street walk of a Bus Rapid Transit station) with ward-level demographic need. Although the proposed BRT route serves 56.6% of all 90,000 residents citywide—including 84% of Downtown and 62% of auto-oriented West Hills—mapping access against car-free rates exposes a stark mismatch: Ward 2 (Eastside Apartments) has both the city's largest population (30,000) and highest car-free share (42%), yet only 18% of its residents (5,400) fall inside the service rule, leaving 24,600 Eastside residents outside the corridor's reach.",
    guided: {
      prompt: "Examining the BRT equity audit table, which spatial mismatch undermines the claim that the proposed corridor serves transit-dependent residents fairly?",
      choices: [
        "Ward 1 Downtown achieves 84% station coverage despite housing 25,000 total urban residents",
        "Citywide aggregate coverage reaches 56.6% across all four municipal wards combined",
        "Ward 2 has the largest population (30,000) and highest car-free share (42%), yet only 18% of its residents fall within the 400 m service walk-shed",
      ],
      correct: 2,
      hint: "Compare each ward's percentage served against its share of car-free households to find who depends most on transit yet gets the least access.",
    },
    practice: {
      prompt: "Based on the 400 m service rule in the table, exactly how many residents in Ward 2 (Eastside Apartments) remain outside the proposed BRT corridor's reach?",
      choices: [
        "5,400 residents remain outside because 18% represents the unserved population share",
        "24,600 residents (82% of Ward 2's 30,000 residents) remain beyond the 400 m walk-shed",
        "12,600 residents remain outside because only car-free households count toward walk-shed totals",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each metric or critique from the BRT spatial policy audit to its analytical role.",
      pairs: [
        ["Living within a 400 m street-network walk of a BRT station", "Operational spatial service rule"],
        ["50,900 of 90,000 city residents (56.6%) served overall", "Citywide aggregate summary"],
        ["Ward 2's 42% car-free share paired with only 18% station access", "Spatial equity mismatch"],
        ["Adding an Eastside branch line or frequent feeder shuttles into Ward 2", "Targeted spatial policy revision"],
      ],
    },
    check: {
      prompt: "Transit officials argue the route is equitable because it serves 62% of West Hills (Ward 4) and 76% of the University Corridor (Ward 3). What flaw in that justification does overlaying car-free rates expose?",
      choices: [
        "High coverage in Ward 4 primarily serves households where 92% already own cars, while leaving the city's largest transit-dependent ward largely unserved",
        "University students never ride public buses and therefore should be removed from municipal walk-shed calculations",
        "Serving 56.6% of total city residents guarantees that every ward enjoys equal transit commuting times",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any public policy spatially in four steps: (1) State the exact geographic access rule (walk distance, zoning parcel boundary, clinic radius); (2) Map who falls inside versus outside that rule across neighborhoods; (3) Overlay a need indicator (car-free households, lower-income blocks, rent-burdened tracts) to test whether coverage matches need; (4) Propose a concrete geographic redesign—like rerouting a branch or adding feeder stops—to close the specific spatial gap you uncovered.",
    transfer: {
      setting: "City zoning board hearing",
      prompt: "A city passes an affordable-housing zoning rule allowing fourplex apartments within 500 m of public parks. Spatial audit shows 78% of park-buffer parcels lie in high-land-cost hillside districts with strict historic preservation blocks, while flat transit corridors near job centers remain locked in single-family zoning. What does this spatial evaluation reveal?",
      choices: [
        "Public parks prevent fourplex construction because apartment buildings cannot legally stand near trees",
        "Every renter in the city immediately gains affordable transit-linked housing under the park-buffer rule",
        "The geographic eligibility boundary misses flat transit-and-job corridors where new housing is actually buildable and accessible",
      ],
      correct: 2,
    },
    show: {
      prompt: "A county opens two weekend mobile health clinics under a 'within 5 km drive' rule: Clinic 1 sits near an affluent highway mall serving 90% of North County (4% uninsured); Clinic 2 sits at an empty fairground serving 25% of South County (29% uninsured). Which policy evaluation accurately uses spatial access and need?",
      choices: [
        "Keep both sites unchanged because North County's 90% coverage lifts the countywide access average above 55%",
        "Document the spatial gap leaving 75% of high-uninsured South County beyond 5 km, and relocate Clinic 2 to a central South County transit or community-center hub",
        "Eliminate the 5 km distance metric completely because rural residents do not face travel barriers to clinics",
      ],
      correct: 1,
      rubric: {
        what: "evaluating a public policy spatially by applying an explicit service rule to map who gains access, who remains excluded, and how coverage aligns with neighborhood need",
        notYet: "Judges a policy from citywide averages or abstract goals without mapping neighborhood access against demographic need.",
        partly: "Identifies which wards fall inside or outside a service rule accurately while omitting overlay comparisons against transit-dependent or underserved need.",
        yes: "Applies the spatial service rule quantitatively across sub-areas, exposes mismatches between coverage and demographic need, and recommends targeted spatial adjustments.",
      },
    },
  },

  "aivo.geography.10.explain-enso-effects": {
    materials: "Pacific SST anomaly maps, Walker circulation cross-sections, and multi-continent El Niño rainfall-temperature tables",
    stimulus:
      "Strong El Niño Teleconnection Dataset — Composite Departures vs. 30-Year Neutral Baseline (1997–98 & 2015–16)\n• Equatorial Pacific Driver: Easterly trade winds weaken or reverse -> warm western Pacific surface water surges eastward toward Peru/Ecuador (SST +3.2°C) -> deep warm cap suppresses cold nutrient-rich Humboldt upwelling.\n• South America: Coastal Peru & Ecuador rainfall +240% (severe floods, anchoveta fishery collapse); Eastern Amazon Basin rainfall −32% (drought & wildfire risk).\n• Asia & Oceania: Indonesia & Eastern Australia rainfall −48%, mean max temp +1.6°C (severe drought, crop loss, peatland smoke).\n• North America: Southern California & U.S. Gulf Coast winter rainfall +65%; Pacific Northwest & Northern Plains winter temp +2.4°C (thin mountain snowpack).\n• Regional Exception: Central Europe winter rainfall and temperature show weak, inconsistent departures because North Atlantic circulation (NAO) frequently overrides Pacific teleconnections.",
    teach:
      "El Niño–Southern Oscillation (ENSO) is a coupled ocean-atmosphere cycle in the tropical Pacific whose shifting warm water reshapes atmospheric jet streams—and therefore weather—across multiple continents via teleconnections. Under neutral conditions, trade winds pile warm water near Indonesia and pull cold, nutrient-rich water upward off Peru. During a strong El Niño, weakened trade winds let warm water slosh eastward across the Pacific: atmospheric convection migrates east, drenching arid coastal Peru (+240% rain) while collapsing its cold-water fishery, leaving Indonesia and eastern Australia parched (−48% rain), and steering wet winter storm tracks across Southern California and the U.S. Gulf Coast (+65%). Critically, geographers also check exceptions—even within South America, the eastern Amazon dries (−32%), while Central Europe shows no reliable single El Niño signal.",
    guided: {
      prompt: "Tracing the coupled ocean-atmosphere dataset, why does a single strong El Niño simultaneously trigger flooding along coastal Peru (+240% rain) and severe drought across Indonesia and eastern Australia (−48% rain)?",
      choices: [
        "Weakened Pacific trade winds let warm surface water and rising moist convection shift eastward from the western Pacific toward South America",
        "Earth's axial tilt reverses for twelve months, placing Indonesia in polar winter while shifting Peru to the North Pole",
        "Eastern Australian mountain ranges physically block warm South American ocean currents from entering the Indian Ocean",
      ],
      correct: 0,
      hint: "Follow where the warm surface pool—and therefore rising rainy air—moves once easterly Pacific trade winds weaken.",
    },
    practice: {
      prompt: "Beyond rainfall shifts, why did coastal Peru's anchoveta fishing industry suffer a major collapse during strong El Niño years in the dataset?",
      choices: [
        "Floodwaters from the Andes froze coastal Pacific surface temperatures below 0°C for six months",
        "Heavy Pacific shipping traffic permanently relocated anchoveta schools to eastern Australian reefs",
        "A thick cap of warm eastward-flowing surface water suppressed cold nutrient-rich upwelling that normally fuels marine plankton",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each regional anomaly from the strong El Niño dataset to its continent and physical pattern.",
      pairs: [
        ["Coastal Peru rainfall +240% alongside suppressed cold ocean upwelling", "South America — eastern Pacific warming impact"],
        ["Indonesia and eastern Australia rainfall −48% with drought and fire risk", "Asia/Oceania — western Pacific subsidence"],
        ["Southern California winter rain +65% with warmer Northern Plains (+2.4°C)", "North America — shifted winter jet stream"],
        ["Central Europe showing weak, inconsistent winter signals across events", "Regional exception dominated by North Atlantic flow"],
      ],
    },
    check: {
      prompt: "A news graphic claims 'El Niño makes the entire Southern Hemisphere wet and the entire Northern Hemisphere dry.' Which evidence directly refutes that oversimplification?",
      choices: [
        "Coastal Peru lies north of the equator while Southern California sits inside the Antarctic circle throughout Northern Hemisphere winters",
        "Southern Hemisphere Australia (−48%) and eastern Amazon (−32%) dry severely while Northern Hemisphere California and the Gulf Coast turn +65% wetter",
        "El Niño anomalies change deep ocean temperatures strictly beneath the Pacific equator and never alter continental rainfall totals anywhere",
      ],
      correct: 1,
    },
    reteach:
      "Picture the equatorial Pacific as a giant bathtub tilted by trade winds. Normally winds push warm, rainy water west toward Indonesia while cold nutrient water rises off Peru. During El Niño, the winds relax and warm water sloshes east—dragging heavy rain eastward to Peru, leaving Indonesia and eastern Australia dry, and bending North America's winter jet stream south so California and the Gulf soak while northern states stay mild. Always cite concrete departures on at least two continents AND note that not every place fits one simple rule (such as Central Europe or the drying eastern Amazon).",
    transfer: {
      setting: "Global agricultural commodities desk",
      prompt: "In June, ocean buoys across the eastern equatorial Pacific record sea-surface temperatures +2.6°C above normal and weakening trade winds, forecasting a strong El Niño winter. Which pair of multi-continent risk preparations matches historical teleconnections?",
      choices: [
        "Pre-position drought-relief grain reserves in eastern Australia and Indonesia while reinforcing flood-drainage basins in coastal Peru and Southern California",
        "Prepare for record blizzard snowpacks across the Northern U.S. Plains while expecting heavy monsoon floods across central Indonesia",
        "Expand Peruvian anchoveta harvest quotas by 200% because warmer surface water boosts deep cold-water upwelling",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare weather logs from a strong El Niño winter across three sites: Site 1 (Lima, Peru: heavy floods, +210% rain), Site 2 (Queensland, Australia: severe pasture drought, −44% rain), and Site 3 (Warsaw, Poland: near-average winter rain, +3%). Which explanation accounts accurately for all three sites?",
      choices: [
        "All three sites contradict El Niño science because Pacific events must raise rainfall by +200% at every station worldwide",
        "Warsaw's +3% departure proves that Pacific sea-surface temperatures had no connection to Peru or Queensland",
        "Eastward Pacific warming explains strong opposite teleconnections in Peru (wetter) and Queensland (drier), while Poland exemplifies a regional exception where North Atlantic patterns dominate locally",
      ],
      correct: 2,
      rubric: {
        what: "explaining how El Niño shifts rainfall and temperature across at least two continents using anomaly data while recognizing regional exceptions",
        notYet: "Describes El Niño as uniform global warming or universal rain without linking Pacific trade-wind shifts to contrasting continental anomalies.",
        partly: "Explains Pacific warming and accurate anomalies on two continents while ignoring opposite sub-continental signals or non-fitting regional exceptions.",
        yes: "Links weakened trade winds and eastward warm-water shifts to concrete multi-continent rainfall/temperature anomalies and accurately distinguishes places that fit versus exceptions.",
      },
    },
  },

  "aivo.geography.10.probe-region-averages": {
    materials: "disaggregated county indicator tables, box-plot spread cards, and MAUP/scale-aggregation briefs",
    stimulus:
      "Regional Disaggregation Audit — 'Tri-River Economic Region' (5 Equal-Population Counties, 40,000 Residents Each)\n• Regional Summary Statistic Published in State Report: Average Median Household Income = $68,000 | Average High-Speed Broadband Access = 82%\n• Underlying County-Level Data:\n  - Metro Core County: Income $96,000 | Broadband 95%\n  - Tech Suburb County: Income $104,000 | Broadband 97%\n  - Riverport County: Income $52,000 | Broadband 78%\n  - Timber County: Income $44,000 | Broadband 69%\n  - High-Valley County: Income $44,000 | Broadband 71%",
    teach:
      "A regional average compresses diverse communities into a single headline figure—and geographers probe inside that summary to check whether it truly represents most sub-areas or disguises sharp internal inequality. In the Tri-River Economic Region, the published averages ($68,000 household income and 82% broadband) are arithmetically exact across five equal-size counties, yet NOT ONE SINGLE COUNTY sits close to $68,000! Two affluent metropolitan counties ($96,000 and $104,000; 95%–97% broadband) pull the regional mean dramatically upward, masking three lower-income rural and post-industrial counties ($44,000–$52,000; 69%–78% broadband). Treating the regional average as representative of every resident commits the ecological fallacy—and can disqualify struggling sub-areas from targeted funding.",
    guided: {
      prompt: "Inspecting the five-county disaggregation table, why does the Tri-River Region's $68,000 average household income mislead policymakers about typical living conditions inside the region?",
      choices: [
        "The state agency made an arithmetic error when summing the five county medians and dividing by five",
        "No county actually sits near $68,000—two wealthy metro counties ($96k–$104k) mask three counties earning $44k–$52k, hiding a $60,000 internal gap",
        "Every county in the region earns strictly above $68,000 once suburban broadband rates are factored in",
      ],
      correct: 1,
      hint: "Compare the $68,000 regional average directly against each individual county's income in the table.",
    },
    practice: {
      prompt: "Suppose a federal broadband grant excludes any region whose average broadband coverage exceeds 80%. How does using the Tri-River regional average (82%) produce an inequitable policy outcome?",
      choices: [
        "Metro Core (95%) and Tech Suburb (97%) lift the regional mean to 82%, disqualifying Timber (69%), High-Valley (71%), and Riverport (78%) despite severe rural gaps",
        "Excluding the region saves federal funds because 82% coverage confirms every rural county already has universal fiber internet",
        "Using county-level data would lower Metro Core's broadband rate from 95% down to 69% automatically",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each statistical observation from the Tri-River audit to the geographic data concept it exemplifies.",
      pairs: [
        ["$68,000 mean income disguising a $44,000-to-$104,000 bimodal county split", "Internal disparity hidden by regional average"],
        ["Assuming a Timber County resident earns $68,000 because the region averages $68,000", "Ecological fallacy"],
        ["Reporting minimum, maximum, interquartile range, and county maps beside the mean", "Disaggregated spatial reporting"],
        ["Grant eligibility flipping when boundaries switch from 5-county region to individual counties", "Aggregation / MAUP scale effect"],
      ],
    },
    check: {
      prompt: "When DOES a regional mean summarize its sub-areas faithfully without hiding serious internal differences?",
      choices: [
        "Whenever the region spans at least ten million square kilometers across multiple climate zones",
        "Whenever the highest sub-area value is at least triple the lowest sub-area value in the dataset",
        "When individual sub-area values cluster tightly around the regional mean with a small range and no sharp bimodal split",
      ],
      correct: 2,
    },
    reteach:
      "Never take a regional average at face value—always ask two probe questions: (1) Spread: What are the lowest and highest sub-areas hidden inside this mean? (2) Distribution: Do most places cluster near the average, or are two opposite extremes averaging out into a 'phantom middle' where nobody actually lives? Whenever a policy allocates grants, clinics, or school funding, disaggregating down to counties or census tracts exposes who the regional headline left behind.",
    transfer: {
      setting: "State public-health briefing",
      prompt: "A six-district mountain state celebrates a statewide maternal-care distance average of 18 km to the nearest hospital. Disaggregated county data show two urban districts average 4 km and 6 km, while four rural mountain districts average 24 km, 25 km, 25 km, and 24 km. Which finding probes the state average accurately?",
      choices: [
        "The 18 km state average proves rural mountain residents live within an easy 18 km drive of maternity care",
        "Urban proximity (4–6 km) drags the state mean downward, hiding the fact that all four rural mountain districts sit 24–25 km from care",
        "The state arithmetic mean is mathematically wrong because (4+6+24+25+25+24) ÷ 6 equals 35 km",
      ],
      correct: 1,
    },
    show: {
      prompt: "A national tourism report states that Coastal Province enjoys a comfortable 'average annual rainfall of 900 mm.' Checking four equally weighted sub-zones reveals Windward Slopes (2,100 mm), North Coast (1,100 mm), Leeward Valley (220 mm), and Rain-Shadow Basin (180 mm). Which evaluation best explains what the regional average hides?",
      choices: [
        "Extreme rain-shadow contrast between wet Windward Slopes (2,100 mm) and arid Leeward basins (180–220 mm) averages out to 900 mm—a figure describing none of the sub-zones and hiding desert water stress",
        "Every sub-zone receives enough rainfall for rain-fed wetland rice farming because 900 mm is the provincial average",
        "The provincial average understates moisture in the Rain-Shadow Basin because 180 mm exceeds 900 mm in winter",
      ],
      correct: 0,
      rubric: {
        what: "probing whether regional summary statistics mask internal spatial variation by comparing disaggregated sub-area data",
        notYet: "Accepts a regional average as descriptive of all component areas without inspecting sub-area spread or outlier districts.",
        partly: "Points out high and low sub-areas inside a regional average while omitting how the distortion affects real-world policy or interpretation.",
        yes: "Uses disaggregated sub-area numbers to quantify internal spread, exposes 'phantom averages' and ecological fallacy, and explains concrete planning consequences.",
      },
    },
  },

  "aivo.geography.10.project-population-change": {
    materials: "ten-year cohort population pyramids, age-shifting transparencies, and dependency-ratio service worksheets",
    stimulus:
      "National Population Pyramid Table — Country V (2025 Baseline, 10-Year Age Cohorts, Total = 45.0 Million)\n• Ages 0–9: 3.2 million (shrinking base from sustained low fertility ~1.3 children/woman)\n• Ages 10–19: 5.4 million\n• Ages 20–29: 6.1 million\n• Ages 30–39: 6.8 million\n• Ages 40–49: 7.5 million\n• Ages 50–59: 8.4 million (largest cohort bulge)\n• Ages 60+: 7.6 million\n• 10-Year Projection Assumption (2025 -> 2035): Each 10-year cohort shifts up one bracket (with modest age-specific mortality), while continuing low fertility adds ~2.8 million births into the new 0–9 bracket.",
    teach:
      "A population pyramid is a built-in time machine: because nearly every ten-year-old alive today will be a twenty-year-old ten years from now (adjusted for modest mortality and migration), geographers can project a country's age structure one decade forward simply by sliding each 10-year cohort up one rung. Advancing Country V's 2025 cohorts to 2035 reveals two dramatic planning consequences: first, today's massive 50–59 bulge (8.4M) moves into retirement ages 60–69, driving a steep surge in pension obligations and geriatric healthcare demand; second, today's tiny 0–9 base (3.2M) becomes 2035's 10–19 secondary-school cohort—41% smaller than today's 5.4M teenagers—forcing school consolidations and tightening the supply of future entry-level workers.",
    guided: {
      prompt: "Sliding Country V's 2025 cohorts forward one decade to 2035, what major shift occurs in the 10–19 secondary-school age group?",
      choices: [
        "The 10–19 group expands from 5.4 million to 8.4 million as older workers return to high school",
        "Today's 3.2 million children aged 0–9 move into ages 10–19, shrinking the secondary-school cohort by roughly 2.2 million (−41%) from today's 5.4 million",
        "The 10–19 cohort remains permanently locked at 5.4 million because national pyramids never change shape over ten years",
      ],
      correct: 1,
      hint: "Find which 2025 age bracket will become 10–19 years old in 2035, then compare its size against today's 5.4 million.",
    },
    practice: {
      prompt: "Which two simultaneous service and fiscal pressures will Country V's 2035 government confront as the 8.4M cohort (50–59 in 2025) ages into 60–69 while new 20–29 labor entrants shrink?",
      choices: [
        "Surging pension and elder-healthcare costs paired with a shrinking ratio of working-age taxpayers supporting each retiree",
        "Severe overcrowding across elementary classrooms paired with an oversupply of entry-level teenage factory workers",
        "Elimination of all elder-care spending paired with rapid expansion of maternity hospitals across rural towns",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each 2025-to-2035 cohort movement in Country V's pyramid to its most likely public-service or labor-market consequence.",
      pairs: [
        ["3.2M children (0–9 in 2025) replacing 5.4M teens in ages 10–19", "Secondary-school under-enrollment and classroom consolidation"],
        ["8.4M adults (50–59 in 2025) moving into ages 60–69", "Sharp surge in pension payouts and geriatric clinic demand"],
        ["5.4M teens (10–19 in 2025) replacing 6.1M adults in ages 20–29", "Tightening entry-level workforce and skills shortages"],
        ["Low fertility adding only ~2.8M new births into 2035 ages 0–9", "Further contraction in elementary-school demand by 2045"],
      ],
    },
    check: {
      prompt: "A municipal planner in Country V proposes borrowing funds in 2025 to construct twelve brand-new large high schools scheduled to open in 2035. Why does the 10-year cohort projection warn against that investment?",
      choices: [
        "Building new high schools automatically raises a country's total fertility rate above 4.0 children per woman",
        "Population pyramids cannot estimate teenage enrollment ten years ahead because future teenagers have not been born yet",
        "The 0–9 cohort already born in 2025 (3.2M) guarantees high-school demand will drop steeply by 2035 unless massive youth immigration occurs",
      ],
      correct: 2,
    },
    reteach:
      "Think of aging a population pyramid like moving passengers up one escalator step every ten years: today's 0–9 bar becomes next decade's 10–19 bar, today's 10–19 becomes 20–29, and today's 50–59 becomes 60–69. Because the children who will fill high schools in ten years are ALREADY BORN today, cohort projections give remarkably reliable forecasts for school space, job-market entry, and retirement funding—just remember to check whether big migration flows or mortality shocks could modify the steps.",
    transfer: {
      setting: "National ministries budget forecast",
      prompt: "Unlike Country V, rapidly growing Country W has a wide pyramid base in 2025: ages 0–9 = 14.0M, ages 10–19 = 11.2M, ages 20–29 = 8.4M, ages 50–59 = 2.6M. Projecting Country W forward to 2035, which two consequences should planners prioritize?",
      choices: [
        "Closing half of secondary schools and converting classrooms into retirement homes for a shrinking labor force",
        "Expanding secondary-school capacity for 14M incoming teens and accelerating job-creation/vocational training as 11.2M youth enter the 20–29 labor market",
        "Cutting water and housing infrastructure because youthful cohorts shrink automatically when they reach age twenty",
      ],
      correct: 1,
    },
    show: {
      prompt: "Country Z's 2025 pyramid shows a sharp single-decade 'baby boom' spike at ages 10–19 (9.0M), flanked by smaller cohorts at ages 0–9 (5.0M) and ages 20–29 (6.2M). Projecting forward to 2035, which pair of consequences accurately traces that moving wave?",
      choices: [
        "By 2035 the 9.0M wave hits ages 20–29—spiking starter-housing and first-job demand—while 5.0M children entering ages 10–19 drop high-school enrollment sharply below 2025 levels",
        "By 2035 high-school enrollment rises to 14.0M while entry-level housing demand disappears across major cities",
        "By 2035 the 9.0M cohort enters retirement age 65+ while elementary demand triples overnight",
      ],
      correct: 0,
      rubric: {
        what: "projecting population pyramid cohorts forward one decade accurately and inferring two concrete economic or public-service consequences",
        notYet: "Treats current cohort sizes as static over ten years or confuses which age bracket moves into school, labor, or retirement rungs.",
        partly: "Shifts cohort bars up one decade accurately while naming only one vague consequence for schools, labor markets, or pensions.",
        yes: "Projects 10-year age cohorts accurately forward and derives two concrete, well-reasoned service, labor, or fiscal consequences from changing cohort sizes.",
      },
    },
  },

  "aivo.geography.10.run-site-selection": {
    materials: "weighted suitability matrices, GIS overlay criteria cards, and sensitivity-test calculators",
    stimulus:
      "Weighted Site-Selection Matrix — Proposed Regional Community Health Clinic (Raw Scores: 1 = Poor to 5 = Excellent)\n• Site Alpha (Downtown Rail Hub): Transit Access = 5 | Unserved Population Need = 3 | Flood-Safe Land Cost = 2\n• Site Beta (Eastside Commercial Plaza): Transit Access = 4 | Unserved Population Need = 5 | Flood-Safe Land Cost = 3\n• Site Gamma (Outer Highway Bypass): Transit Access = 1 | Unserved Population Need = 2 | Flood-Safe Land Cost = 5\n• Baseline Health-Board Weights: Transit Access 30% (0.30) | Unserved Need 50% (0.50) | Land Cost 20% (0.20)\n  -> Weighted Totals: Alpha = 5(0.3)+3(0.5)+2(0.2) = 3.4 | Beta = 4(0.3)+5(0.5)+3(0.2) = 4.3 | Gamma = 1(0.3)+2(0.5)+5(0.2) = 2.3\n• Sensitivity Test (Budget-First Weights: Transit 10% [0.10] | Unserved Need 20% [0.20] | Land Cost 70% [0.70])\n  -> Weighted Totals: Alpha = 2.5 | Beta = 3.5 | Gamma = 4.0",
    teach:
      "GIS site-selection analysis ranks candidate locations for a real facility—such as a clinic, fire station, or solar farm—using Multi-Criteria Decision Analysis (MCDA): multiplying each site's criterion score by explicit stakeholder weights summing to 100% (1.00). Under the health board's equity-centered baseline weights (50% unserved need, 30% transit, 20% cost), Site Beta wins cleanly at 4.3 over Alpha (3.4) and Gamma (2.3). Yet rigorous geographers NEVER stop at the first ranking—they run a sensitivity test to see whether shifting priorities flips the winner. When weights pivot to budget-first (70% land cost), cheap remote Site Gamma leaps from last place (2.3) to first place (4.0), revealing transparently how stakeholder values drive spatial decisions.",
    guided: {
      prompt: "Under the health board's baseline weights (Transit 30%, Unserved Need 50%, Land Cost 20%), which site ranks first and what weighted score confirms its lead?",
      choices: [
        "Site Beta (Eastside Commercial Plaza) ranks first with a weighted score of 4.3, outscoring Site Alpha (3.4) and Site Gamma (2.3)",
        "Site Alpha (Downtown Rail Hub) ranks first with a score of 5.0 because its Transit Access score is highest",
        "Site Gamma (Outer Highway Bypass) ranks first with a score of 5.0 because it has the cheapest flood-safe land",
      ],
      correct: 0,
      hint: "Multiply each site's three scores by 0.30, 0.50, and 0.20, then sum them to compare the final weighted rankings.",
    },
    practice: {
      prompt: "What crucial planning insight does the budget-first sensitivity test (Transit 10%, Need 20%, Cost 70%) reveal about the clinic decision?",
      choices: [
        "Sensitivity testing proves Site Beta remains first place under every conceivable combination of weights",
        "Changing criterion weights leaves all weighted totals identical because raw 1–5 scores stay fixed",
        "Shifting priority heavily to land cost flips the winning site from accessible Site Beta (3.5) to remote Site Gamma (4.0), proving weights must reflect public mission transparently",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each component of the clinic site-selection study to its methodological role in weighted spatial analysis.",
      pairs: [
        ["Assigning 0.50 to Unserved Need, 0.30 to Transit, and 0.20 to Cost (summing to 1.00)", "Explicit stakeholder criterion weighting"],
        ["Computing 4(0.30) + 5(0.50) + 3(0.20) = 4.3 for Site Beta", "Weighted suitability scoring"],
        ["Re-running scores under a 70% cost weight to see if the winner flips to Gamma", "Sensitivity analysis"],
        ["Rejecting Site Gamma for public health despite its 5 on cost due to 1 on transit", "Documented mission trade-off"],
      ],
    },
    check: {
      prompt: "A county commissioner asks why planners bother computing weighted averages instead of simply summing unweighted raw scores (Alpha = 10, Beta = 12, Gamma = 8). How does weighted MCDA improve decision quality?",
      choices: [
        "Unweighted raw scores are mathematically impossible to add when more than two candidate locations are compared",
        "Unweighted sums silently assume all criteria matter equally (33.3% each), whereas explicit weights align rankings with stated priorities and expose trade-offs",
        "Weighted averages always guarantee that the lowest-cost land parcel wins every public facility ranking",
      ],
      correct: 1,
    },
    reteach:
      "Run a clean site-selection matrix in four transparent steps: (1) Score every real site on the same scale (such as 1 to 5) across defined geographic criteria; (2) Assign weights that reflect community priorities and sum to 1.00 (100%); (3) Multiply score × weight per criterion and add across each row to rank #1, #2, #3; (4) Run one sensitivity test—change a top priority weight and check whether the winner holds steady or flips, so decision-makers see exactly which trade-off drives the outcome.",
    transfer: {
      setting: "School district bus-depot siting",
      prompt: "A school district ranks two electric bus-depot lots on Grid Power Capacity (weight 60%) and Route Centrality (weight 40%): Lot X scores 5 on Power and 3 on Centrality; Lot Y scores 2 on Power and 5 on Centrality. Which lot wins under baseline weights, and what happens if weights shift to 30% Power and 70% Centrality?",
      choices: [
        "Lot X wins initially (4.2 vs. 3.2), while shifting weights to 30% Power / 70% Centrality flips the winner to Lot Y (4.1 vs. 3.6)",
        "Lot Y wins initially (4.1 vs. 3.6), while shifting weights flips the winner to Lot X (4.2 vs. 3.2)",
        "Lot X wins initially (5.0 vs. 2.0) and stays in first place after shifting weights (4.2 vs. 3.6)",
      ],
      correct: 0,
    },
    show: {
      prompt: "A city ranks two solar-microgrid sites on Sun Exposure (weight 50%), Substation Distance (weight 30%), and Flat Land Cost (weight 20%): Site North scores Sun 5, Substation 4, Cost 2; Site South scores Sun 4, Substation 2, Cost 5. Which presentation reports the baseline ranking and a sensitivity test accurately?",
      choices: [
        "Baseline: Site South wins (4.1 vs. 3.6); Sensitivity: raising Cost to 60% flips the winner to Site North",
        "Baseline: Both sites tie at 3.5 under every weighting scheme because both raw score totals equal 11",
        "Baseline: Site North wins at 4.1 over Site South's 3.6; Sensitivity: shifting Cost to 60% (Sun 20%, Substation 20%) flips the winner to Site South (4.2 vs. 3.0)",
      ],
      correct: 2,
      rubric: {
        what: "running a weighted multi-criteria site-selection study accurately, presenting the ranked outcome, and testing sensitivity when weights shift",
        notYet: "Picks a facility site using one criterion or arithmetic errors without applying weights summing to 100% or testing weight sensitivity.",
        partly: "Computes baseline weighted rankings accurately across candidate sites while omitting a sensitivity check showing whether shifting priorities alters the winner.",
        yes: "Computes weighted suitability rankings accurately, defends the winning site against stated criteria, and demonstrates via sensitivity analysis whether shifting weights flips the outcome.",
      },
    },
  },
};
