/**
 * K12-9 Wave 4 authored skill-lesson source: High School Science Grade 9 (Part B)
 * (`science-g9b`, 32 NGSS HS skills compiled with `science-g9a` into
 * `science-g9-lessons-fall-2026`).
 *
 * High-school NGSS inquiry lessons for Spark covering Biology (biodiversity
 * mitigation engineering, group-behavior survival trade-offs, chromosomal
 * pedigree questioning, meiotic and mutational sources of heritable variation,
 * Mendelian and Hardy-Weinberg trait probability, convergent lines of common
 * ancestry, the four drivers of natural selection, quantitative allele-shift
 * tracking, environment-dependent adaptation, lineage expansion/speciation/
 * extinction under habitat change, and metapopulation conservation modeling),
 * Chemistry (periodic trends from valence electron configurations, reaction
 * product prediction from outer-shell states, bulk properties and electrical
 * interparticle forces, bond-enthalpy energy ledgers, collision-theory kinetics,
 * Le Chatelier equilibrium optimization, stoichiometric conservation of mass,
 * and nuclear fission/fusion/radioactive decay), and Physics (1D conservation
 * of momentum, impulse-momentum crash-force reduction, Newton gravitation and
 * Coulomb inverse-square laws, electromagnetism and Faraday induction,
 * molecular structure-property materials engineering, macroscopic vs particle
 * kinetic and potential energy accounting, energy-conversion device iteration,
 * closed-system thermal calorimetry and the Second Law, electric and magnetic
 * field energy changes, digital vs analog signal noise immunity, wave vs photon
 * light models, radiation-absorption claim evaluation, and wave-based sensing
 * and communication devices).
 */

export const lessons = {
  // =========================================================================
  // BIOLOGY — ECOLOGY, HEREDITY, & EVOLUTION (11 skills)
  // =========================================================================

  "ngss.hs-ls2-7": {
    materials: "highway wildlife-corridor blueprint, amphibian crossing tally table, and turbidity meter log",
    stimulus:
      "Cedar River 4-Lane Highway Wildlife Crossing Engineering Trials (Annual Monitoring)\nBaseline (unmitigated roadway): Wildlife vehicle collisions = 184/yr | Amphibian seasonal crossings = 12 | Adjacent vernal-pool turbidity = 68 NTU | North-South genetic gene flow = isolated\nDesign A (1.2 m corrugated steel pipe culvert + riprap): Collisions = 112/yr | Amphibian crossings = 45 | Turbidity = 54 NTU | Capital cost = $190,000 | Dry dark floor avoided by deer and salamanders\nDesign B (14 m bottomless arch underpass + 2.4 m directional guide fencing + vegetated swale buffer): Collisions = 18/yr (-90.2%) | Amphibian crossings = 290 | Turbidity = 14 NTU | Capital cost = $740,000 | Natural moist soil substrate\nDesign C (reflective roadside markers + flashing wildlife warning signs): Collisions = 161/yr | Amphibian crossings = 14 | Turbidity = 66 NTU | Capital cost = $35,000",
    teach:
      "Mitigating human harm to biodiversity requires treating habitat protection as an iterative engineering problem evaluated against measurable ecological and social constraints. In the Cedar River highway project, baseline traffic severed Pacific chorus frogs, spotted salamanders, and black-tailed deer from breeding wetlands while washing road sediment into vernal pools. Comparing prototypes shows why a single low-cost fix can miss biological needs: narrow dark pipe culverts deter both large mammals and moisture-dependent amphibians, whereas a wide bottomless arch lined with native soil, paired with directional fencing and vegetated swales, cuts collisions from 184 to 18 per year and lowers runoff turbidity from 68 to 14 NTU. Refining a habitat plan means examining monitoring evidence across multiple species, water quality, and budget limits rather than relying on assumptions.",
    guided: {
      prompt:
        "According to the Cedar River Wildlife Crossing Trials, why did Design B outperform Design A for spotted salamanders and deer despite costing more upfront?",
      choices: [
        "Its wide bottomless arch preserved moist soil while guide fencing steered wildlife and bioswales cut runoff",
        "Its steel floor reflected headlights into the adjacent vernal pool so nocturnal amphibians avoided crossing altogether",
        "Its higher capital cost financed daily crews to hand-carry breeding salamanders across all four highway lanes",
      ],
      correct: 0,
      hint: "Compare the physical features and monitoring metrics (collisions, crossings, and turbidity) listed under Design A and Design B.",
    },
    practice: {
      prompt:
        "A county review board argues that Design C should be chosen because it costs only $35,000. Which quantitative critique from the dataset directly challenges that recommendation?",
      choices: [
        "Design C eliminated 90.2% of highway roadkill but pushed adjacent vernal-pool turbidity past 100 NTU during spring storms",
        "Design C cut collisions by just 23/yr while amphibian crossings stayed at 14 and turbidity held at 66 NTU",
        "Design C exceeded the county budget ceiling while keeping black-tailed deer two kilometers away from highway pavement",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mitigation component in the Cedar River underpass plan to the specific ecological pressure it addresses.",
      pairs: [
        ["2.4 m directional guide fencing", "Channels mammals toward the safe underpass instead of onto highway lanes"],
        ["Bottomless arch with native soil floor", "Preserves moist substrate and open sightlines required by amphibians and deer"],
        ["Vegetated roadside bioswale buffer", "Traps road-surface silt and lowers vernal-pool turbidity from 68 to 14 NTU"],
        ["Pre- and post-construction camera counts", "Provides empirical monitoring data to verify or refine the corridor design"],
      ],
    },
    check: {
      prompt:
        "After Design B opens, biologists discover that heavy winter salt spray near the western entrance still reduces frog crossings on icy nights. What engineering refinement best addresses this new monitoring evidence?",
      choices: [
        "Remove the directional guide fencing along both lanes so amphibians can cross highway pavement during winter thaws",
        "Pave the interior floor of the bottomless arch with smooth asphalt so melting de-icing brine drains directly into the pool",
        "Switch winter maintenance near the arch to low-salinity grit and extend the western runoff diversion berm",
      ],
      correct: 2,
    },
    reteach:
      "Designing a solution that protects biodiversity means matching physical modifications to how real organisms move, breed, and survive. Looking only at price tags leads planners toward cheap warning signs that barely budge roadkill numbers, whereas looking only at one large animal species can miss amphibians sensitive to dry metal pipes or murky runoff. In Cedar River, pairing natural soil continuity, fencing, and sediment filtration solved mortality, habitat fragmentation, and water quality simultaneously. When follow-up monitoring uncovers a fresh bottleneck like road salt, engineers iterate on the plan using the new evidence.",
    transfer: {
      setting: "coastal port dredging mitigation",
      prompt:
        "A port authority must deepen a shipping channel next to an eelgrass nursery used by juvenile salmon. Early trials show open-bucket dredging buries 62% of eelgrass under suspended silt. Which design refinement best reduces biodiversity harm while keeping the channel operational?",
      choices: [
        "Deploy silt curtains around a closed environmental bucket and schedule dredging outside salmon migration",
        "Double dredging volume with wider open buckets so resuspended harbor mud disperses across neighboring tidal reefs",
        "Replace natural eelgrass shoots with smooth painted concrete mats that cannot hold suspended estuarine sediment",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A city must choose between two stormwater plans draining into a trout stream: Plan 1 routes runoff directly through smooth concrete storm pipes ($120,000, peak stream temperature +4.5 °C, macroinvertebrate richness drops 48%); Plan 2 builds terraced rain gardens and permeable pavement ($260,000, peak temperature +0.4 °C, richness drops 5%). Which evidence-based evaluation is strongest?",
      choices: [
        "Plan 1 is ecologically preferable because smooth concrete pipes flush warm summer stormwater downstream before soil microbes react",
        "Plan 2 protects stream biodiversity by cooling and filtering runoff, and phasing priority sub-basins manages its higher cost",
        "Both designs produce equivalent aquatic biodiversity because concrete storm pipes and rain gardens carry identical annual rainfall",
      ],
      correct: 1,
      rubric: {
        what: "Evaluate and refine engineering solutions that reduce human impacts on ecosystems and biodiversity using multi-metric evidence",
        notYet: "Selects a mitigation plan solely on initial cost or single-factor assumptions without referencing species, habitat, or water-quality monitoring data.",
        partly: "Identifies the stronger biodiversity design from trial metrics, needing one cue to propose an evidence-based refinement balancing ecological and practical constraints.",
        yes: "Evaluates trade-offs across quantitative biodiversity metrics and constraints, and proposes targeted design refinements grounded in monitoring evidence.",
      },
    },
  },

  "ngss.hs-ls2-8": {
    materials: "meerkat behavioral field log, group-size survival graph, and foraging energy balance cards",
    stimulus:
      "Kalahari Meerkat Cooperative Group-Size Field Study (5-Year Monitoring, 42 Clans)\nSmall Clan (n = 3 adults): Individual vigilance share = 38% of foraging day | Pup survival to 90 days = 42% | Mean adult energy intake = 310 kcal/day | Parasite burden = Low\nMedium Clan (n = 12 adults): Individual vigilance share = 11% of foraging day | Pup survival to 90 days = 81% | Mean adult energy intake = 445 kcal/day | Parasite burden = Moderate\nLarge Clan (n = 28 adults): Individual vigilance share = 9% of foraging day | Pup survival to 90 days = 76% | Mean adult energy intake = 355 kcal/day | Parasite burden = High\nBehavior Logged: Rotating upright sentinels sound distinct alarm barks for aerial hawks versus ground jackals while helpers babysit pups at the burrow.",
    teach:
      "Many animal species live in coordinated groups because cooperation can raise an individual's odds of surviving predators and rearing offspring—yet group living also carries measurable ecological costs. In the Kalahari meerkat dataset, expanding from 3 to 12 adults lets clan members rotate sentinel watch, cutting each individual's vigilance load from 38% to 11% of the day so adults gather 445 kcal instead of 310 kcal and nearly double pup survival from 42% to 81%. However, pushing clan size to 28 adults triggers diminishing vigilance gains alongside heavier local food competition (intake dips to 355 kcal/day) and high parasite transmission, nudging pup survival back down to 76%. Weighing empirical field evidence shows that group behaviors evolve whenever survival and reproductive benefits outweigh density-dependent trade-offs.",
    guided: {
      prompt:
        "Inspect the Kalahari Meerkat Field Study. How does belonging to a 12-adult clan improve both individual energy intake and reproductive success compared with a 3-adult clan?",
      choices: [
        "Twelve adults drive every aerial hawk and ground jackal permanently out of the territory so scanning ceases",
        "Each adult hunts twice as many nocturnal hours after sunset when daytime desert raptors cannot spot burrows",
        "Rotating sentinels cut scanning from 38% to 11%, boosting foraging to 445 kcal/day and pup survival to 81%",
      ],
      correct: 2,
      hint: "Compare individual vigilance share, daily caloric intake, and 90-day pup survival between the n = 3 and n = 12 rows.",
    },
    practice: {
      prompt:
        "Why does the dataset show lower adult caloric intake (355 kcal/day) and slightly lower pup survival (76%) in 28-adult clans than in 12-adult clans?",
      choices: [
        "Crowded clans suffer tighter foraging competition and heavier parasite loads, outweighing small vigilance gains",
        "Meerkats in 28-adult clans abandon distinct alarm calls entirely once more than twenty individuals share one burrow",
        "Sentinels in 28-adult clans spend 38% of every daylight hour scanning overhead, leaving too few hours to dig prey",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each collective animal behavior to the primary survival or reproductive mechanism it provides.",
      pairs: [
        ["Rotating meerkat sentinel barks", "Early predator detection with reduced individual vigilance cost"],
        ["Atlantic herring synchronized schooling", "Predator confusion and individual dilution risk during attacks"],
        ["African wild dog relay pack pursuit", "Capture of large swift prey that a lone hunter cannot subdue"],
        ["Emperor penguin winter huddling rotation", "Reduced surface-to-volume heat loss in extreme Antarctic cold"],
      ],
    },
    check: {
      prompt:
        "A skeptic claims that sentinel meerkats act purely out of individual disadvantage because standing on a mound exposes the guard first. Which evidence from behavioral ecology best evaluates whether sentinel duty still enhances inclusive and individual fitness?",
      choices: [
        "Sentinels never consume insects on days they take guard shifts and remain physiologically sterile for life",
        "Sentinels guard while well fed near bolt-holes, spot hawks earliest, and shield closely related pups",
        "Desert raptors routinely ignore lone foraging meerkats and target only burrows housing fewer than four adults",
      ],
      correct: 1,
    },
    reteach:
      "Group behavior is never automatically 'bigger is always better'—it is a balance sheet of survival benefits minus crowding costs. Moving from a tiny 3-member clan to a mid-sized 12-member clan pays huge dividends: shared lookout duty means more calories per animal and safer pups. Moving from 12 to 28 members barely improves vigilance (11% down to 9%) while adding crowded feeding patches and more parasites. Evaluating evidence for group behavior means comparing individual survival, offspring survival, and crowding trade-offs across group sizes.",
    transfer: {
      setting: "pelagic marine schooling study",
      prompt:
        "Marine biologists track juvenile Atlantic herring exposed to predatory cod in large tanks: solitary herring suffered 68% capture rate, schools of 40 herring suffered 14% per-fish capture rate, and overcrowded schools of 400 in low-oxygen water suffered 34% mortality from hypoxia and slow evasion. What conclusion fits these data?",
      choices: [
        "Schooling provides zero measurable protection against predatory cod regardless of tank volume or group size",
        "Per-fish mortality declines linearly without limit as larger herring schools crowd into the same coastal water",
        "Mid-sized schooling cuts predation via confusion and dilution, until extreme crowding adds hypoxia costs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Field counts of cliff swallows show colonies of 200 nests detect falcons 40 seconds earlier than colonies of 10 nests, yet chicks in 200-nest colonies carry five times as many blood-feeding swallow bugs unless nests are fumigated. Which evidence-based claim best explains this pattern?",
      choices: [
        "Large colonies speed predator detection, while heavy parasite loads impose a crowding cost limiting colony size",
        "Blood-feeding swallow bugs deter falcons from large colonies by giving mud nests a harsh odor predators avoid",
        "Solitary cliff swallows always fledge more chicks than colonial swallows because parasites outweigh every predation risk",
      ],
      correct: 0,
      rubric: {
        what: "Evaluate empirical evidence showing how group behavior affects individual and species survival and reproductive odds, including trade-offs",
        notYet: "Claims group living is universally helpful or universally harmful without citing survival, foraging, or crowding evidence from the dataset.",
        partly: "Explains a clear survival benefit of group behavior, needing one cue to weigh density-dependent costs such as competition or parasites.",
        yes: "Uses quantitative field evidence to weigh both cooperative survival/reproduction benefits and crowding trade-offs across group sizes.",
      },
    },
  },

  "ngss.hs-ls3-1": {
    materials: "three-generation family pedigree charts, chromosome ideogram cards, and gene-structure diagram",
    stimulus:
      "Human Pedigree & Chromosomal Locus Comparison Case File\nFamily Alpha (Trait A — Marfan-like connective-tissue sign): Affected father and unaffected mother have 2 affected daughters and 1 affected son; affected members appear in every generation with roughly equal male and female incidence.\nFamily Beta (Trait B — Red-Green Photopigment Deficiency): Unaffected carrier mother and unaffected father have 2 affected sons, 1 unaffected son, and 2 unaffected daughters; an affected grandfather passed the allele to his unaffected daughter, who passed it to her sons.\nFamily Gamma (Trait C — Chloride-Channel Deficiency): Two unaffected parents have 1 affected daughter and 2 unaffected sons.\nMolecular Reference: Each chromosome holds thousands of genes; coding exons specify amino-acid sequences while non-coding regulatory promoters and enhancers control when and how much protein a cell builds.",
    teach:
      "Understanding how traits move through families requires asking targeted questions that connect visible pedigree patterns to chromosomal inheritance and DNA structure. A pedigree showing an affected child born to two unaffected parents (Family Gamma) immediately raises the question of whether both parents carry a hidden recessive allele on an autosome, whereas a trait skipping from an affected grandfather through an unaffected daughter to grandsons (Family Beta) points toward an X-linked locus because fathers pass their single X chromosome only to daughters. Even after locating a gene on a chromosome, geneticists ask whether the trait stems from a change inside a protein-coding exon or inside a non-coding regulatory sequence that alters how much functional protein is transcribed. Good scientific questions narrow down which chromosomal and molecular mechanisms can explain a family pattern.",
    guided: {
      prompt:
        "Review Family Beta in the Case File. Which clarifying question best tests whether Trait B is coded on the X chromosome rather than an autosome?",
      choices: [
        "Do affected mothers and unaffected fathers raise larger overall families than relatives without the trait?",
        "Does an affected father ever pass Trait B to a son, or exclusively to his daughters?",
        "Were all affected sons in Family Beta born during the same calendar quarter and local climate zone?",
      ],
      correct: 1,
      hint: "Think about which sex chromosome a biological father contributes to his sons versus his daughters.",
    },
    practice: {
      prompt:
        "In Family Gamma, two unaffected parents have an affected daughter. Which question best clarifies why this observation rules out X-linked recessive inheritance and points to an autosomal recessive gene?",
      choices: [
        "Why did the unaffected father transmit two identical Y chromosomes to his daughter during meiotic gamete formation?",
        "Can chromosomal DNA inside mature human red blood cells replicate without any maternal autosomes present?",
        "How could a daughter show an X-linked recessive trait when her unaffected father passed her a functional X allele?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pedigree or molecular clue to the chromosomal or DNA-level question it prompts a geneticist to investigate.",
      pairs: [
        ["Unaffected parents have an affected daughter", "Could both parents be heterozygous carriers of an autosomal recessive allele?"],
        ["Affected father passes trait to every daughter, zero sons", "Is the dominant trait encoded at a locus on the X chromosome?"],
        ["Coding exon sequence matches wild type, yet protein level is 10%", "Does a change in a non-coding promoter or enhancer alter transcription?"],
        ["Two distinct traits almost always travel together in one family", "Are both genes positioned close together on the same chromosome?"],
      ],
    },
    check: {
      prompt:
        "Sequencing a family with hereditary lactose persistence reveals zero mutations inside the protein-coding exons of the LCT lactase gene itself, yet adults continue transcribing abundant lactase enzyme. Which DNA-level question best addresses this puzzling finding?",
      choices: [
        "Did a base change in a nearby non-coding enhancer keep LCT transcription active past infancy?",
        "Does the family chemically store excess dietary lactose sugars directly inside nuclear chromosome telomeres?",
        "Were the protein-coding exons of the LCT locus temporarily converted into lipid droplets during adult digestion?",
      ],
      correct: 0,
    },
    reteach:
      "When you look at a family pedigree, treat it like a chromosomal detective board. First ask which chromosome carries the gene: if males and females are affected equally and two unaffected parents have an affected daughter, test an autosomal recessive model; if fathers never pass the trait to sons, test an X-linked model. Next ask what part of the DNA sequence changed: traits do not come only from altered protein-coding exons—changes in non-coding regulatory regions can dial gene expression up or down without changing the protein's amino-acid code at all.",
    transfer: {
      setting: "clinical genetic counseling intake",
      prompt:
        "A patient with early-onset familial high cholesterol notes that her mother, maternal uncle, and maternal grandmother all have the condition, while her father and brother do not. Which clarifying question best guides genetic testing for her family?",
      choices: [
        "Did every affected relative attend the same neighborhood school and share childhood dietary habits?",
        "Do affected relatives share a dominant autosomal variant (like LDLR) with 50% transmission per child?",
        "Why do affected maternal uncles routinely transmit mitochondrial genomes directly to their biological nieces?",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two families share the same inherited blood-clotting disorder. Family 1 carries a nonsense change inside exon 4 of the clotting-factor gene; Family 2 has an intact coding region yet produces almost no clotting-factor mRNA. Which pair of clarifying questions best connects both cases to DNA structure and gene function?",
      choices: [
        "Which ABO blood type does each affected person carry, and how many daily hours of physical rest do relatives log?",
        "Did the clotting gene transfer onto a bacterial plasmid in Family 2, and does Family 1 lack functional centromeres?",
        "How does Family 1's exon variant truncate the protein, and which non-coding regulatory change cuts mRNA in Family 2?",
      ],
      correct: 2,
      rubric: {
        what: "Pose scientific questions linking pedigree inheritance patterns to chromosomes, coding exons, and non-coding regulatory DNA",
        notYet: "Asks non-genetic lifestyle questions or treats all DNA regions as identical without linking family transmission patterns to chromosome segregation.",
        partly: "Poses a testable question connecting a pedigree pattern to autosomal or X-linked inheritance, needing one cue to include DNA coding versus regulatory roles.",
        yes: "Formulates precise, testable questions that link pedigree ratios and sex-specific transmission directly to chromosomal loci and coding or regulatory DNA mechanisms.",
      },
    },
  },

  "ngss.hs-ls3-2": {
    materials: "meiosis homologous-chromosome pop-beads, DNA replication proofreading strip, and germline-vs-somatic cards",
    stimulus:
      "Heritable Genetic Variation Mechanisms & Sequencing Dataset\nOrganism Model A — Drosophila melanogaster (2n = 8 chromosomes, n = 4 pairs): Independent assortment alone generates 2^4 = 16 chromosome combinations per gamete; homologous crossing-over during Prophase I creates novel recombinant allele pairings on the same chromosome.\nOrganism Model B — Human Germ-Line Gametes (2n = 46, n = 23 pairs): Independent assortment yields 2^23 = 8,388,608 distinct chromosome combinations per gamete even before crossing-over and random fertilization.\nReplication Proofreading Rate: DNA polymerase makes ~1 error per 10^5 bases initially; exonuclease proofreading and mismatch repair reduce final permanent errors to ~1 substitution per 10^9 base pairs per cell division.\nUV Mutagen Trial (Barley Plants): UV-exposed leaf epidermal cells developed thymine-dimer mutations in chlorophyll genes (0% inherited by seeds); UV-exposed pollen-mother germ cells developed a viable point mutation transmitted to 24% of next-generation seedlings.",
    teach:
      "Heritable genetic variation—the raw material that differs from parent to offspring—arises through three primary biological mechanisms: new allele combinations formed during meiosis, viable DNA replication errors, and mutations triggered by environmental mutagens. During meiosis, crossing-over swaps DNA segments between homologous chromosomes and independent assortment shuffles maternal and paternal chromosomes into millions of distinct gametes (2^23 = 8,388,608 in humans before crossing-over). New alleles themselves originate when DNA replication leaves an uncorrected base error or when radiation or chemical mutagens alter nucleotides. Crucially, as the barley UV trial demonstrates, a mutation is heritable across generations only if it occurs in germ-line cells that produce gametes—somatic mutations in leaf or skin cells cannot enter pollen, eggs, or sperm.",
    guided: {
      prompt:
        "Examine the UV Mutagen Trial in the dataset. Why was the UV-induced mutation passed to 24% of next-generation barley seedlings in one group but 0% in the leaf-exposed group?",
      choices: [
        "Only germ-line mutations enter pollen or ovules as heritable traits; somatic leaf mutations stay in one plant",
        "Leaf epidermal cells lack chromosomal nuclear DNA, preventing ultraviolet photons from forming thymine dimers in green tissues",
        "Developing barley seeds automatically erase all parental point mutations unless ultraviolet rays strike directly after germination",
      ],
      correct: 0,
      hint: "Compare which cell type received the UV mutation in the two barley groups (leaf epidermal cells vs pollen-mother germ cells).",
    },
    practice: {
      prompt:
        "In Drosophila melanogaster (n = 4 chromosome pairs), how can two siblings from the exact same parents still show far more than 16 x 16 = 256 genetic combinations?",
      choices: [
        "DNA polymerase deletes half of every maternal chromosome during fertilization to assemble random shortened strands",
        "Somatic mitosis in adult body cells rewrites the alleles already sealed inside parental gametes prior to mating",
        "Prophase I crossing-over swaps homologous segments, creating recombinant chromosomes beyond independent assortment",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each cellular event to the specific type of genetic variation (or non-heritable change) it produces.",
      pairs: [
        ["Prophase I chiasmata swap segments between homologous chromatids", "Recombinant chromosomes uniting alleles previously on separate homologs"],
        ["Metaphase I random alignment of 23 chromosome pairs", "Up to 8,388,608 maternal-paternal chromosome combinations per gamete"],
        ["Uncorrected base substitution during spermatogonial S-phase", "Heritable de novo point mutation passed to offspring"],
        ["UV-induced thymine dimer in an adult human skin cell", "Somatic mutation that affects local tissue but is not inherited by children"],
      ],
    },
    check: {
      prompt:
        "A student argues that meiosis creates brand-new gene alleles from scratch every generation. Which evidence-based correction is most accurate?",
      choices: [
        "Meiosis systematically erases prior DNA mutations so every gamete carries identical unaltered ancestral sequences",
        "Meiosis reshuffles existing alleles; brand-new alleles originate from replication errors or mutagen-caused mutations",
        "Brand-new alleles arise solely when an organism acquires a learned habit and encodes it back into gamete chromosomes",
      ],
      correct: 1,
    },
    reteach:
      "Think of a genome like a deck of cards. Meiosis is an extraordinary shuffler—crossing-over even cuts and tapes card halves together, and independent assortment deals 2^n distinct hands—so every egg or sperm carries a fresh combination of existing alleles. To print a brand-new card that never existed before, you need a viable mutation from a rare DNA replication error or an environmental mutagen such as UV light or chemical agents. And remember the heredity rule: only changes carried in gametes (germ-line cells) get dealt to the next generation.",
    transfer: {
      setting: "agricultural plant-breeding lab",
      prompt:
        "A wheat breeder wants to explain why self-pollinated seeds from a single heterozygous hybrid display wide variation in rust resistance and stalk height, even when grown in a shielded greenhouse free of mutagens. Which claim is best supported by evidence?",
      choices: [
        "Meiotic crossing-over and independent assortment recombine existing heterozygous alleles into varied offspring",
        "Greenhouse glass converts ordinary visible sunlight into ionizing X-rays that rewrite nucleotide sequences across every seed",
        "Growing wheat seedlings absorb dissolved soil minerals that directly substitute nucleotide bases inside developing embryos",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Whole-genome sequencing of a healthy newborn and both parents detects 62 single-nucleotide variants present in the child's blood and cheek cells that appear in neither parent's blood cells. Neither parent had radiation exposure. What is the strongest evidence-based explanation for these 62 variants?",
      choices: [
        "They represent non-heritable somatic mutations acquired in both parents' epidermal cells after the newborn was delivered",
        "They resulted strictly from independent assortment exchanging whole intact chromosomes without altering any nucleotide base",
        "They are viable spontaneous replication errors that escaped proofreading in parental germ-line cells before fertilization",
      ],
      correct: 2,
      rubric: {
        what: "Argue from evidence how meiosis, viable DNA replication errors, and environmental mutagens generate heritable variation",
        notYet: "Attributes all offspring differences to somatic changes or confuses meiotic allele reshuffling with de novo sequence mutation.",
        partly: "Identifies meiosis or mutation as a variation source, needing one cue to distinguish germline heritability from somatic mutations or reshuffling from new alleles.",
        yes: "Constructs an evidence-based argument distinguishing meiotic recombination, spontaneous germline replication errors, and environmental mutagens.",
      },
    },
  },

  "ngss.hs-ls3-3": {
    materials: "Punnett and Hardy-Weinberg probability worksheet, wildflower census table, and scientific calculator",
    stimulus:
      "Trait Expression Probability & Population Census Dataset\nCross 1 — Snapdragon Flower Color (Incomplete Dominance, C^R C^W x C^R C^W, N = 400 offspring):\nPredicted 1:2:1 counts: 100 Red (C^R C^R) | 200 Pink (C^R C^W) | 100 White (C^W C^W)\nObserved counts: 94 Red | 208 Pink | 98 White\nCross 2 — Corn Kernel Color & Texture Testcross (AaBb x aabb, N = 400 offspring):\nPredicted under independent assortment (1:1:1:1): 100 AB | 100 Ab | 100 aB | 100 ab\nObserved counts: 162 AB | 38 Ab | 41 aB | 159 ab (Recombinant fraction = 79 / 400 = 19.75%)\nWildflower Meadow Census (Single Locus, Complete Dominance, N = 500 plants in equilibrium):\nObserved phenotypes: 455 Purple (AA or Aa) | 45 White (aa -> q^2 = 45/500 = 0.09)",
    teach:
      "Statistics and probability let biologists test whether real population counts match a specific inheritance model or reveal an extra biological force at work. In Cross 1, crossing two pink snapdragons predicts a 1:2:1 ratio (100 red, 200 pink, 100 white out of 400); observing 94, 208, and 98 is a minor sampling fluctuation fully consistent with Mendelian incomplete dominance. By contrast, Cross 2 deviates sharply from the independent-assortment prediction of 100 per class—parental types (162 AB and 159 ab) heavily outnumber recombinants (38 Ab and 41 aB), giving strong statistical evidence that the A and B loci are physically linked on the same chromosome (~19.75% recombination). At the population scale, Hardy-Weinberg probability turns phenotype counts into hidden genotype estimates: if 45 of 500 wildflowers are white (q^2 = 0.09), then q = 0.30, p = 0.70, and roughly 2pq = 42% (210 plants) are heterozygous purple carriers.",
    guided: {
      prompt:
        "Using the Wildflower Meadow Census (N = 500 plants, 45 white aa plants so q^2 = 0.09), how many plants in this equilibrium population are predicted to be heterozygous carriers (Aa)?",
      choices: [
        "90 plants, because heterozygotes always double the observed count of homozygous recessive individuals",
        "210 plants, because q = 0.30 and p = 0.70 give 2pq = 0.42 across 500 plants",
        "245 plants, because p^2 = 0.49 gives the exact fraction carrying one dominant and one recessive allele",
      ],
      correct: 1,
      hint: "Take the square root of q^2 = 0.09 to find q, find p = 1 - q, then compute 2pq x 500.",
    },
    practice: {
      prompt:
        "Compare the observed counts in Cross 2 (162 AB, 38 Ab, 41 aB, 159 ab) against the 1:1:1:1 model prediction. Which inference is statistically warranted?",
      choices: [
        "Loci A and B are likely linked on one chromosome because parental types far outnumber recombinants",
        "Independent assortment holds cleanly because combining 162 + 159 closely matches the combined total of 38 + 41",
        "Nearly all 400 offspring must be homozygous recessive because recombinant Ab and aB appeared fewer than 50 times each",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each population trait distribution pattern to the genetic model that best accounts for it.",
      pairs: [
        ["94 red : 208 pink : 98 white in 400 snapdragons", "Single-locus incomplete dominance with normal sampling variation"],
        ["162 AB : 38 Ab : 41 aB : 159 ab in a testcross", "Linked genes on the same chromosome with ~20% crossing-over"],
        ["Continuous bell-shaped curve of wheat grain mass", "Polygenic inheritance combined with environmental soil variation"],
        ["q^2 = 0.09 -> 245 AA, 210 Aa, 45 aa predicted", "Hardy-Weinberg equilibrium genotype probabilities"],
      ],
    },
    check: {
      prompt:
        "Why did Cross 1 yield 94 red, 208 pink, and 98 white snapdragons instead of an exact 100 : 200 : 100 split?",
      choices: [
        "Incomplete dominance breaks down mathematically whenever total greenhouse sample size exceeds 100 flowering plants",
        "Six red snapdragons switched their flower alleles to pink mid-bloom after absorbing slightly extra rainwater",
        "Random fertilization acts like coin flips, so finite samples vary slightly around expected ratios",
      ],
      correct: 2,
    },
    reteach:
      "Probability models tell you what to expect on average, not an exact rigid count on every single draw. Small deviations like 94 versus 100 in Cross 1 are ordinary chance noise, whereas massive lopsided deviations like 162 versus 38 in Cross 2 flag a broken assumption—here, linked genes instead of independent assortment. For a population census like the 500 wildflowers, start from the only phenotype whose genotype you know for certain (recessive aa = q^2 = 45/500 = 0.09), extract q = 0.30 and p = 0.70, and then multiply 2pq = 0.42 by 500 to uncover the 210 hidden Aa carriers.",
    transfer: {
      setting: "conservation genetics screening",
      prompt:
        "In an isolated herd of 1,000 island elk in genetic equilibrium, 16 calves display a recessive white-coat trait (ww, so q^2 = 16/1,000 = 0.016, q ≈ 0.126, p ≈ 0.874). Roughly what percentage of the elk herd carries the recessive allele while showing a normal brown coat?",
      choices: [
        "About 22% (2pq ≈ 0.220), far exceeding the 1.6% visibly showing white coats",
        "Exactly 1.6% of the herd, because recessive coat alleles reside exclusively inside visibly white calves",
        "About 76% (p^2 ≈ 0.764), because every brown-coated adult elk carries at least one recessive white allele",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A class measures the stem height of 600 heirloom tomato plants grown in a uniform greenhouse and plots a smooth single-peak bell curve ranging continuously from 92 cm to 168 cm with no discrete 'tall' versus 'dwarf' gap. Which model best explains this statistical distribution?",
      choices: [
        "A single Mendelian gene with strict complete dominance routinely produces a continuous bell curve without discrete groups",
        "Multiple additive genes (polygenic inheritance) plus micro-environmental differences produce a continuous curve",
        "Only chromosomal nondisjunction during seed development can produce intermediate tomato stems between 110 and 150 cm",
      ],
      correct: 1,
      rubric: {
        what: "Apply probability and statistical distributions (Mendelian ratios, linkage, Hardy-Weinberg, polygenic curves) to evaluate population trait data",
        notYet: "Treats small sampling noise as model disproof or confuses recessive phenotype counts with carrier frequencies.",
        partly: "Computes expected Mendelian or Hardy-Weinberg ratios accurately, needing one cue to interpret linkage deviations or continuous polygenic variation.",
        yes: "Uses probability calculations and statistical comparisons to evaluate Mendelian, linked, Hardy-Weinberg, and polygenic trait distributions accurately.",
      },
    },
  },

  "ngss.hs-ls4-1": {
    materials: "cytochrome-c amino-acid difference table, tetrapod forelimb anatomy overlays, and cetacean fossil timeline",
    stimulus:
      "Multi-Line Empirical Evidence Matrix for Cetacean (Whale) Common Ancestry\n1. Molecular Sequences (Beta-Globin & Cytochrome-c Amino Acid Differences vs Blue Whale):\n   Hippopotamus: 4 differences | Domestic Cow: 9 differences | Horse: 18 differences | Red Kangaroo: 34 differences | Bullfrog: 67 differences\n2. Comparative Anatomy: Whale flipper, bat wing, human arm, and horse foreleg share the same pentadactyl bone layout (humerus -> radius/ulna -> carpals -> phalanges); modern baleen whales retain tiny internal pelvic/femur vestigial bones unconnected to the spine.\n3. Developmental Embryology: Early whale embryos develop hind-limb buds (later reabsorbed) and pharyngeal arches shared across vertebrate embryos.\n4. Stratigraphic Fossil Sequence: Pakicetus (50 Ma, terrestrial hoofed predator with whale-like inner ear involucrum) -> Ambulocetus (48 Ma, amphibious paddler) -> Rodhocetus (46 Ma, reduced hindlimbs, salt-water adaptations) -> Dorudon (38 Ma, fully aquatic, tiny hindlimbs).",
    teach:
      "Common ancestry is among the best-supported conclusions in science because completely independent lines of empirical evidence—molecular genetics, comparative anatomy, embryology, and stratigraphic fossils—converge on the same evolutionary tree. Comparing beta-globin and cytochrome-c sequences places hippopotamuses (4 amino acid differences) and cows (9 differences) far closer to whales than horses (18) or kangaroos (34), matching anatomical and fossil evidence that whales evolved from terrestrial even-toed ungulates. Meanwhile, homologous forelimb bones (humerus, radius, ulna, carpals, phalanges) reveal inherited structural blueprints modified for swimming, flying, or grasping, while transitional fossils from 50-million-year-old Pakicetus through 38-million-year-old Dorudon document step-by-step anatomical shifts confirmed by embryonic hind-limb buds and vestigial pelvic bones.",
    guided: {
      prompt:
        "Examine the Molecular Sequences in the Evidence Matrix. Which organism shares the most recent common ancestor with the blue whale, and how does the fossil record corroborate that conclusion?",
      choices: [
        "The bullfrog (67 differences), because aquatic amphibians and whales share streamlined tails suited for swimming",
        "The red kangaroo (34 differences), because higher substitution counts reflect faster divergence from shared marine ancestors",
        "The hippopotamus (4 differences), corroborated by early fossil whales sharing hoofed-mammal ear and ankle anatomy",
      ],
      correct: 2,
      hint: "Fewer molecular sequence differences generally indicate a more recent shared ancestor; match that to the fossil sequence.",
    },
    practice: {
      prompt:
        "Why do biologists classify a whale flipper and a bat wing as homologous structures, whereas a bat wing and a dragonfly wing are classified as analogous structures?",
      choices: [
        "Whale flippers and bat wings execute identical aerodynamic lift motions, whereas dragonflies glide strictly passively",
        "Whale flippers and bat wings inherit the same pentadactyl bone layout, whereas insect wings evolved independently from chitin",
        "Dragonflies and baleen whales share identical cytochrome-c amino acids that nocturnal bats lost during powered flight",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each empirical observation from the Cetacean Evidence Matrix to the specific branch of evolutionary evidence it represents.",
      pairs: [
        ["Blue whale differs from hippo at 4 amino-acid sites vs kangaroo at 34", "Molecular sequence homology"],
        ["Adult baleen whales retain small floating pelvic and femur remnants", "Vestigial comparative anatomy"],
        ["Early whale embryos form transient hind-limb buds before reabsorbing them", "Comparative developmental embryology"],
        ["50 Ma Pakicetus to 38 Ma Dorudon show progressive nostril shift and limb reduction", "Transitional stratigraphic fossil record"],
      ],
    },
    check: {
      prompt:
        "What makes the convergence of molecular phylogenies, embryology, homologous anatomy, and dated fossil sequences scientifically compelling as evidence for common ancestry?",
      choices: [
        "Four completely independent lines of measurement converge on the exact same nested branching tree",
        "Researchers routinely recalibrate amino-acid substitution tables to equal the rock ages measured in marine strata",
        "Only stratigraphic fossils supply testable quantitative measurements while DNA sequences serve strictly as visual illustrations",
      ],
      correct: 0,
    },
    reteach:
      "Think of establishing common ancestry like verifying an historical event with four independent archives—DNA letters, skeleton blueprints, embryonic development, and rock-dated fossils. If whales had evolved separately from land mammals, their DNA would not cluster right next to hippos, their flippers would not contain five-finger bone plans, their embryos would not start growing hind-limb buds, and 50-to-38-million-year-old rock strata would not preserve amphibious intermediates like Ambulocetus. When four unrelated lines of measurement tell one consistent branching story, confidence in common ancestry becomes extraordinarily strong.",
    transfer: {
      setting: "phylogenetic museum exhibit review",
      prompt:
        "A museum curator pairs a dolphin fin with a shark fin to claim dolphins are more closely related to sharks than to deer. Which multi-line scientific critique best refutes that claim?",
      choices: [
        "Sharks and dolphins hunt at separate ocean depths, preventing their dorsal fins from sharing any hydrodynamic curve",
        "Sharks lack mineralized fossil teeth in coastal strata, making evolutionary comparisons with terrestrial deer impossible",
        "Dolphins share mammalian finger bones, nursing biology, and close DNA with deer; shark-like fins are convergent",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two newly discovered island bird species have identical beak curves suited for nectar feeding, yet nuclear DNA sequencing places Species X closer to a seed-cracking finch (6 substitutions) than to Species Y (41 substitutions), and embryological skull-ossification maps confirm Species X matches the seed-cracking finch. How should biologists present this finding?",
      choices: [
        "Discard the nuclear DNA and embryological maps because matching adult nectar beaks prove immediate shared ancestry",
        "Converging DNA and embryology link Species X to the finch, showing the matching nectar beaks are convergent",
        "Average 6 and 41 substitutions to conclude that all three bird species diverged simultaneously on the island",
      ],
      correct: 1,
      rubric: {
        what: "Synthesize independent molecular, anatomical, embryological, and fossil lines of empirical evidence supporting common ancestry",
        notYet: "Groups organisms solely by superficial outward resemblance without using molecular, developmental, or skeletal homology evidence.",
        partly: "Uses one line of evidence such as DNA differences accurately, needing one cue to integrate independent anatomical, embryological, or fossil convergence.",
        yes: "Clearly integrates multiple independent empirical lines of evidence and distinguishes shared ancestry (homology) from convergent function (analogy).",
      },
    },
  },

  "ngss.hs-ls4-2": {
    materials: "rock pocket mouse basalt-vs-granite survival table, MC1R allele cards, and four-driver flowchart",
    stimulus:
      "Sonoran Desert Rock Pocket Mouse (Chaetodipus intermedius) Natural Selection Field Study\nReproductive Potential: Females produce 12–18 offspring/year across multiple litters, exceeding local desert seed and burrow carrying capacity.\nHeritable Variation: Spontaneous point mutations in the MC1R coat-pigment gene produce dark melanic fur (dominant M) versus ancestral sandy-tan fur (recessive m); mutations occur randomly regardless of soil color.\nPredation & Habitat Survival Data (Marked-Recapture Over 1 Season):\nLight Granite Sand Habitat -> Sandy-tan survival: 76% | Melanic dark survival: 21%\nDark Basalt Lava Flow Habitat -> Sandy-tan survival: 24% | Melanic dark survival: 78%\nPopulation Composition on 1,000-Year-Old Dark Lava Flow: 95% melanic dark, 5% sandy-tan.",
    teach:
      "Evolution by natural selection emerges necessarily whenever four measurable conditions hold in a population: (1) potential for a population to grow faster than resources allow, (2) heritable genetic variation arising from mutation and sexual reproduction, (3) competition for limited resources and survival threats, and (4) unequal survival and reproduction favoring individuals whose traits perform better in that environment. On dark Sonoran lava flows, rock pocket mice produce far more pups than scarce desert seeds and burrows can support while owls hunt visually from above. Random mutations in the MC1R gene create heritable dark fur independent of substrate color; because dark mice survive at 78% compared with 24% for sandy-tan mice on black basalt, dark carriers leave disproportionately more offspring until 95% of the lava-flow population is melanic.",
    guided: {
      prompt:
        "According to the Rock Pocket Mouse Field Study, how did the dark melanic MC1R allele first appear in the lava-flow population?",
      choices: [
        "A random heritable MC1R mutation arose independent of rock color, then spread via owl-predation survival on basalt",
        "Sandy-tan mice actively modified their own MC1R DNA sequence after detecting that dark lava made them visible to owls",
        "Fine black volcanic basalt dust stained adult sandy-tan fur and passed that darkened coat directly to newborn pups",
      ],
      correct: 0,
      hint: "Check the Heritable Variation line in the dataset: do mutations happen because an organism needs them, or randomly before selection acts?",
    },
    practice: {
      prompt:
        "Suppose a cloned laboratory population of mice had zero genetic variation at any coat-color gene (100% genetically identical sandy-tan) and was released onto dark basalt lava. Which of the four drivers of natural selection would be missing, and what would follow?",
      choices: [
        "Population growth potential would be absent, causing owls to abandon nocturnal hunting across the basalt flow",
        "Heritable variation would be missing, so selection could not shift coat color without new mutation or immigration",
        "Resource competition would disappear completely, allowing every sandy-tan clone to turn dark during its first winter molt",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observation from the Sonoran desert study to the corresponding driver of evolution by natural selection.",
      pairs: [
        ["Each female mouse bears 12–18 offspring per year", "Potential for population number to increase rapidly"],
        ["MC1R gene variants produce heritable tan or melanic coats", "Heritable genetic variation within the population"],
        ["Desert burrows, seeds, and predator-free foraging patches are scarce", "Competition for limited survival resources"],
        ["Melanic mice survive at 78% vs 24% for tan mice on black basalt", "Unequal survival and reproduction favoring advantageous traits"],
      ],
    },
    check: {
      prompt:
        "On light granite sand adjacent to the lava flow, why does the melanic dark allele remain rare (~2%) despite the exact same MC1R mutation mechanism operating?",
      choices: [
        "Spontaneous MC1R point mutations are chemically prevented whenever desert mice burrow into pale granite gravel",
        "Visual predators such as owls never patrol open granite sand habitats, eliminating selective pressure there",
        "Dark mice survive at only 21% vs 76% for tan mice on light sand, so selection removes dark alleles",
      ],
      correct: 2,
    },
    reteach:
      "Remember the four-step engine of natural selection: Overproduction + Heritable Variation + Competition/Selection Pressure = Differential Reproductive Success. Notice the exact boundary between chance and non-random selection: mutation is random with respect to need, whereas survival on black rock versus tan sand is non-random. Individual mice never transform their own genes to match the ground; instead, existing heritable variants leave unequal numbers of offspring, shifting the population's genetic makeup across generations.",
    transfer: {
      setting: "clinical antibiotic stewardship",
      prompt:
        "A hospital patient stops an antibiotic course early after bacterial counts drop. Within weeks, drug-resistant bacteria dominate the recurrent infection. Which explanation accurately invokes the four drivers of natural selection?",
      choices: [
        "Susceptible bacteria sensed the incoming antibiotic dose and deliberately edited their chromosomes to build efflux pumps",
        "Pre-existing rare resistant mutants survived antibiotic pressure, outcompeted killed cells, and multiplied rapidly",
        "The interrupted antibiotic dose exerted zero selective pressure because pathogenic bacteria multiply slowly inside tissue",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In an alpine meadow, white clover plants carry heritable alleles that either produce bitter cyanide defense or lack it. Grazing slugs eat 72% of non-cyanide seedlings but only 15% of cyanide seedlings, while freezing winters kill more cyanide plants when tissue ruptures. Which complete explanation accounts for why warm, slug-rich low elevations become predominantly cyanide-producing?",
      choices: [
        "Abundant clover seeds carry heritable cyanide variation; under slug grazing and competition, defended plants leave more seeds",
        "Warm low-elevation clover plants detect grazing slug saliva and synthesize brand-new cyanide genes during spring leaf growth",
        "Mild lowland climates remove all genetic variation among clover seedlings so every plant shares identical grazing survival",
      ],
      correct: 0,
      rubric: {
        what: "Construct an evidence-based explanation linking all four drivers of natural selection (growth potential, heritable variation, competition, differential survival/reproduction)",
        notYet: "Describes evolution as individual organisms intentionally changing traits to meet environmental needs or omits heritable variation.",
        partly: "Connects differential survival to environmental pressure, needing one cue to integrate all four drivers including overproduction and random heritable variation.",
        yes: "Accurately synthesizes population growth potential, random heritable variation, limited-resource competition, and differential reproductive success using evidence.",
      },
    },
  },

  "ngss.hs-ls4-3": {
    materials: "five-generation herbicide-tolerance dataset, relative-frequency chart, and graphing calculator",
    stimulus:
      "Palmer Amaranth Herbicide-Tolerance Generational Frequency Study (N = 1,000 seedlings sampled/generation)\nTreated Field (Annual Glyphosate Application):\nG0: 40 Tolerant (4.0%) | 960 Susceptible (96.0%)\nG1: 110 Tolerant (11.0%) | 890 Susceptible (89.0%)\nG2: 270 Tolerant (27.0%) | 730 Susceptible (73.0%)\nG3: 540 Tolerant (54.0%) | 460 Susceptible (46.0%)\nG4: 790 Tolerant (79.0%) | 210 Susceptible (21.0%)\nUntreated Control Plot (Same Seed Source, Zero Herbicide):\nG0: 4.0% Tolerant | G1: 4.2% | G2: 3.8% | G3: 4.1% | G4: 3.9% Tolerant\nMeasured Mean Reproductive Output in Treated Field: Tolerant plants = 120 viable seeds/plant | Susceptible survivors = 18 viable seeds/plant (6.67x reproductive ratio).",
    teach:
      "Statistics and probability make natural selection quantitatively visible by tracking how the proportion of individuals carrying an advantageous heritable trait shifts across generations. In the Palmer amaranth field dataset, herbicide-tolerant weeds begin as a tiny 4.0% minority (40 of 1,000 seedlings) in both plots. Because tolerant plants produce 120 surviving seeds versus only 18 for susceptible survivors in the sprayed field—a 6.67-to-1 reproductive advantage—their population share climbs steeply from 4.0% to 11.0%, 27.0%, 54.0%, and 79.0% by Generation 4. Comparing this rapid rise against the untreated control plot (steady near 3.8%–4.2%) provides rigorous quantitative evidence that differential reproduction under herbicide pressure, rather than random drift alone, drove the trait frequency shift.",
    guided: {
      prompt:
        "Inspect the Palmer Amaranth dataset. Between Generation 0 and Generation 4 in the treated field, how did the proportion of tolerant seedlings change, and what reproductive statistic explains that trend?",
      choices: [
        "It declined steadily from 96.0% to 21.0% because susceptible survivors produced 6.67 times more viable seeds",
        "It fluctuated randomly between 3.8% and 4.2% because seed viability stayed identical across both weed phenotypes",
        "It climbed from 4.0% to 79.0% because tolerant plants averaged 120 viable seeds vs 18 for susceptible survivors",
      ],
      correct: 2,
      hint: "Compare G0 (4.0%) to G4 (79.0%) in the treated field and look at the mean viable seed counts at the bottom of the table.",
    },
    practice: {
      prompt:
        "Why was the untreated control plot (remaining between 3.8% and 4.2% tolerant from G0 to G4) essential to the researchers' statistical argument?",
      choices: [
        "It showed the tolerant allele holds no reproductive edge without herbicide, staying flat near baseline",
        "It proved that glyphosate-tolerance mutations cannot be inherited through pollen or seed DNA in unsprayed soil",
        "It demonstrated that untreated Palmer amaranth plants produce zero viable seeds from Generation 0 to Generation 4",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each quantitative trend in a multi-generation population dataset to the evolutionary conclusion it supports.",
      pairs: [
        ["Tolerant share jumps 4.0% -> 11.0% -> 27.0% -> 54.0% -> 79.0%", "Strong directional selection favoring the heritable trait"],
        ["Control plot hovers at 4.0%, 4.2%, 3.8%, 4.1%, 3.9%", "Absence of directional selection with minor sampling variation"],
        ["Tolerant seeds/plant = 120 vs susceptible = 18 (ratio 6.67x)", "High relative reproductive fitness driving faster frequency gain"],
        ["Trait share jumps from 54% to 79% (+25 percentage points in 1 gen)", "Steepest percentage gain occurs near intermediate allele frequencies"],
      ],
    },
    check: {
      prompt:
        "Between which consecutive generations in the treated field did the herbicide-tolerant share show the largest single-generation jump in percentage points, and what does the S-shaped curve imply?",
      choices: [
        "Between G0 and G1 (+7 points), because directional selection halts completely once a trait passes 50% share",
        "Between G2 and G3 (+27 points), since frequency shifts accelerate steepest near 50% before tapering near 100%",
        "Between G3 and G4 (+79 points), because every susceptible seedling vanished completely at Generation 3",
      ],
      correct: 1,
    },
    reteach:
      "Tracking evolution statistically is like watching compound interest in a gene pool. At Generation 0, tolerant plants are only 4% of the field, so even multiplying their share nearly threefold reaches just 11% in G1. Once tolerant plants pass a quarter of the population (27% in G2), their 6.67-fold seed advantage pushes them past half the field in G3 (54%) and nearly four-fifths in G4 (79%). Always compare a treated population against an untreated control so you can separate true selective advantage from random chance.",
    transfer: {
      setting: "fishery size-selection modeling",
      prompt:
        "Over 6 generations of commercial trawling that harvests large fish while small early-maturing fish escape through nets, early-maturing alleles rise from 15% to 68% of a cod stock, while a nearby no-take marine reserve holds steady at 14%–16%. What quantitative prediction holds if net-size regulations are not changed?",
      choices: [
        "Early-maturing alleles will keep climbing in the fished zone as small escapees sire a larger share each cohort",
        "The fished zone will spontaneously rebound back to 15% in Generation 7 because cod naturally favor larger bodies",
        "The no-take marine reserve will also climb to 68% because adjacent ocean stocks maintain identical allele frequencies",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a greenhouse study of 500 aphids exposed to parasitic wasps, brown-morph aphids survive at 80% and average 30 offspring each, whereas green-morph aphids survive at 40% and average 30 offspring each. Starting from 250 brown and 250 green aphids (50% each), what expected percentage of the next generation will be brown?",
      choices: [
        "50.0%, because both color morphs average an identical 30 offspring per surviving adult female",
        "80.0%, because an adult color morph's survival rate directly sets its next-generation population percentage",
        "66.7%, because 200 brown survivors yield 6,000 offspring vs 100 green yielding 3,000 (6,000 / 9,000)",
      ],
      correct: 2,
      rubric: {
        what: "Use proportional math and generational statistics to demonstrate how advantageous heritable traits increase in population frequency",
        notYet: "Confuses single-individual survival rate with next-generation frequency or ignores control-group comparisons.",
        partly: "Identifies directional increase in trait frequency from generational counts, needing one cue to compute expected next-generation proportions from survival and fecundity.",
        yes: "Accurately computes relative survival/reproduction ratios and explains generational frequency shifts with statistical rigor.",
      },
    },
  },

  "ngss.hs-ls4-4": {
    materials: "Galapagos ground-finch beak-depth histograms, 1976–1984 rainfall and seed-hardness logs",
    stimulus:
      "Daphne Major Medium Ground Finch (Geospiza fortis) Long-Term Adaptation Record\n1976 Pre-Drought (N = 751 birds): Mean beak depth = 9.42 mm | Rainfall = 130 mm | Small soft seeds = 65% of available seed biomass\n1977 Severe Drought (N = 90 survivors, 88% mortality): Rainfall = 24 mm | Small soft seeds exhausted; large hard Tribulus caltrop seeds dominate | Survivors' mean beak depth = 10.10 mm\n1978 Offspring Cohort (hatched from 1977 survivors): Mean beak depth = 9.95 mm (measured narrow-sense heritability h^2 = 0.74)\n1983–1984 El Nino Heavy Rains: Rainfall = 1,359 mm | Small soft vines rebound to 82% of seed biomass | Smaller-beaked birds handle small seeds more efficiently -> population mean beak depth shifts downward toward 9.55 mm.",
    teach:
      "An adaptation is a heritable trait that improves survival and reproduction within a specific ecological environment—meaning what counts as 'adaptive' shifts whenever the environment changes. On Daphne Major, the 1977 drought stripped away small soft seeds and left tough Tribulus fruits that only deeper-beaked medium ground finches could crack; as a result, surviving parents averaged 10.10 mm beaks and passed those genes to a 1978 offspring cohort averaging 9.95 mm. Crucially, no individual bird stretched its own beak during the drought—adaptation occurred strictly as a shift in population average across generations. When heavy 1983–1984 El Nino rains flooded the island with tiny soft seeds again, smaller beaks gained the handling advantage and selection shifted average beak depth back downward to 9.55 mm.",
    guided: {
      prompt:
        "According to the Daphne Major record, why was the 1978 offspring cohort's mean beak depth (9.95 mm) much larger than the 1976 pre-drought mean (9.42 mm)?",
      choices: [
        "Adult finches thickened their own beak keratin by cracking hard seeds and passed those calluses to chicks",
        "Deeper-beaked birds survived the 1977 drought at higher rates and passed heritable alleles (h^2 = 0.74) to chicks",
        "Heavy 1977 volcanic drought dust systematically inflated caliper readings measured on newly hatched 1978 chicks",
      ],
      correct: 1,
      hint: "Look at the 1977 survivors' mean beak depth (10.10 mm) and the heritability value (h^2 = 0.74) reported for 1978 offspring.",
    },
    practice: {
      prompt:
        "What major evolutionary lesson is demonstrated by comparing the 1977 drought shift (9.42 -> 9.95 mm) with the 1983–1984 El Nino shift back toward 9.55 mm?",
      choices: [
        "Natural selection always pushes vertebrate feeding structures larger over long intervals regardless of seed ecology",
        "Finch beak depth is strictly non-heritable and fluctuates directly with seasonal rainfall and atmospheric humidity",
        "Adaptation is context-dependent; reversing seed availability reversed the direction of natural selection",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each year's ecological measurement on Daphne Major to its evolutionary role in producing adaptation.",
      pairs: [
        ["1977 rainfall plunges to 24 mm; only tough Tribulus seeds remain", "Abiotic shift creating strong selective pressure on seed-cracking force"],
        ["Survivors average 10.10 mm beaks vs 9.42 mm before the drought", "Differential survival favoring individuals in the upper beak-depth tail"],
        ["1978 chicks average 9.95 mm with heritability h^2 = 0.74", "Population-level evolutionary response across one generation"],
        ["1983–1984 El Nino restores 82% small soft seeds", "Environmental reversal favoring narrower beaks for efficient small-seed handling"],
      ],
    },
    check: {
      prompt:
        "Why did the 1978 offspring mean beak depth (9.95 mm) settle slightly below the 1977 surviving-parent mean (10.10 mm) rather than matching 10.10 mm exactly?",
      choices: [
        "Heritability is 0.74 rather than 1.00, so part of parental beak depth reflected non-heritable nutrition",
        "More than half of the 90 drought survivors lost reproductive fertility after eating spiny Tribulus fruits",
        "Natural selection is genetically capped at shifting any polygenic bird trait by at most 0.20 mm per decade",
      ],
      correct: 0,
    },
    reteach:
      "Always test an adaptation claim against two checkpoints: (1) Is it happening to a population across generations rather than an individual morphing on demand? (2) Does it tie the trait to a specific environmental factor? In 1977, hard seeds made deep beaks an advantage; in 1983, abundant tiny seeds made narrower beaks an advantage. No single beak depth is 'universally best'—fitness is always a match between heritable traits and current ecological demands.",
    transfer: {
      setting: "urban-heat evolutionary ecology",
      prompt:
        "Puerto Rican crested anole lizards living in paved city parks have evolved significantly longer limbs and larger sticky toe pads over 40 generations than forest relatives of the same species. Smooth painted walls and glass surfaces punish slipping, whereas rough mossy tree bark favors shorter clinging limbs. Which explanation best accounts for this urban adaptation?",
      choices: [
        "Urban anoles stretch their toe scales daily against concrete walls until offspring hatch with wider adhesive pads",
        "Paved city parks eliminate every bird and snake predator, allowing every random lizard mutation to spread equally",
        "Heritable wider toe pads and longer limbs improved grip and survival on smooth walls, raising those alleles over generations",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student writes: 'During the 1977 drought, Galapagos finches adapted by growing deeper beaks so they wouldn't starve.' Which revision corrects the misconception while staying grounded in the Daphne Major evidence?",
      choices: [
        "During the 1977 drought, narrow-beaked finches migrated to wetter outer islands until soft seeds rebounded in 1983",
        "Finches already carrying heritably deeper beaks survived better on hard seeds, shifting the 1978 cohort mean to 9.95 mm",
        "During the 1977 drought, dry desert winds raised eggshell calcium levels so every 1978 chick hatched at 10.10 mm",
      ],
      correct: 1,
      rubric: {
        what: "Construct evidence-based explanations of how natural selection produces environment-specific adaptation across generations",
        notYet: "Describes adaptation as individual organisms intentionally modifying their bodies or treats an advantageous trait as universally superior in every environment.",
        partly: "Connects a habitat shift to survival of a favored trait, needing one cue to emphasize population-level generational change or context-dependent reversal.",
        yes: "Accurately explains population-level generational adaptation from heritable variation and shows how shifting environmental conditions alter which traits are adaptive.",
      },
    },
  },

  "ngss.hs-ls4-5": {
    materials: "3-million-year biogeography fossil/genetic dossier, Isthmus of Panama barrier map, and alpine stream thermal log",
    stimulus:
      "Three-Lineage Response Archive Under Major Environmental Change\nLineage 1 — Coastal Threespine Stickleback (Post-Glacial Warming, 12,000 yr ago): Retreating ice sheets opened hundreds of nutrient-rich freshwater lakes; marine colonizers multiplied from ~5,000 founders to >400,000 fish across new basins within centuries.\nLineage 2 — Snapping Shrimp Genus Alpheus (Isthmus of Panama Land-Bridge Closure, ~3.0 Ma): Rising volcanic land physically divided ancestral ocean populations into Pacific and Caribbean basins; today, sister pairs across the isthmus show 6.5% mitochondrial DNA divergence and aggressive snapping rather than mating when placed together in lab aquaria.\nLineage 3 — Glacier-Meltwater Stonefly Lednia tumana (Alpine Warming, 1960–2025): Upper thermal tolerance = 10.0 °C; loss of 82% of regional glacier mass raised summer headwater streams from 6.8 °C to 14.5 °C; no higher-elevation water exists -> monitored basin counts fell from 4,200 larvae to 0.",
    teach:
      "Large-scale environmental change reshapes biodiversity along three distinct evolutionary trajectories: population expansion, speciation, or extinction. When retreating glaciers created new predator-poor lakes, adaptable threespine sticklebacks expanded explosively into the open niches. When tectonic uplift closed the Isthmus of Panama 3 million years ago, geographic isolation halted gene flow between Pacific and Caribbean snapping shrimp; separate mutations and local selection accumulated until sister populations could no longer interbreed—forming distinct new species (allopatric speciation). Conversely, when environmental change outpaces both migration options and genetic adaptation—as with cold-adapted stoneflies trapped at mountaintops whose meltwater warms past their 10.0 °C physiological ceiling—a lineage declines to extinction.",
    guided: {
      prompt:
        "Examine Lineage 2 (Alpheus snapping shrimp) in the archive. What two pieces of evidence show that the Isthmus of Panama closure resulted in speciation rather than simple population growth?",
      choices: [
        "Pacific and Caribbean pairs show 6.5% DNA divergence and no longer interbreed when reunited in lab aquaria",
        "Both coastal snapping-shrimp populations expanded beyond 400,000 adults after glacial ice melted 12,000 years ago",
        "Snapping shrimp on both sides of Panama share identical mitochondrial DNA and interbreed freely in laboratory tanks",
      ],
      correct: 0,
      hint: "Look for evidence of genetic divergence plus reproductive isolation in the Lineage 2 entry.",
    },
    practice: {
      prompt:
        "Why did the alpine stonefly Lednia tumana undergo local extinction while threespine sticklebacks experienced rapid population expansion during climate warming?",
      choices: [
        "Alpine stoneflies carried double the diploid chromosome count of sticklebacks, blocking meiotic recombination in warm streams",
        "Threespine sticklebacks inhabit sub-glacial ice caverns that remained consistently below 6.8 °C throughout the past century",
        "Warming opened new lakes for flexible sticklebacks, whereas stoneflies hit their 10.0 °C limit with no cooler habitat left",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-time-scale biological record to the evolutionary outcome of environmental change it documents.",
      pairs: [
        ["Founders colonize newly thawed lakes and grow from 5,000 to >400,000", "Population expansion into newly opened ecological niches"],
        ["Land-bridge split produces 6.5% DNA divergence and behavioral reproductive isolation", "Allopatric speciation via geographic barrier and divergence"],
        ["Headwaters warm from 6.8 °C to 14.5 °C past 10.0 °C limit; count hits 0", "Extinction when environmental change exceeds tolerance and dispersal"],
        ["Species shifts range 300 km northward tracking cool ocean currents", "Persistence through geographic range shift without speciation"],
      ],
    },
    check: {
      prompt:
        "Why does the rate of environmental change heavily influence whether a threatened lineage adapts versus goes extinct?",
      choices: [
        "Gradual environmental shifts supply extra mutations that physically prevent geographic barriers from dividing habitats",
        "Adaptation takes multiple generations; if conditions cross lethal ceilings too abruptly, numbers collapse before adaptive alleles spread",
        "Abrupt environmental upheaval reliably speeds speciation by doubling nuclear chromosome sets inside surviving adults",
      ],
      correct: 1,
    },
    reteach:
      "Every environmental upheaval sorts lineages into three pathways depending on ecological flexibility, dispersal barriers, and rate of change. Opportunistic species entering newly opened resources expand rapidly; populations severed by a lasting barrier like a land bridge or canyon drift and adapt separately until reproductive isolation completes speciation; narrow specialists trapped with nowhere to move when conditions pass their physiological limits vanish into extinction. Reading records over time means distinguishing growth, lineage splitting, and complete loss.",
    transfer: {
      setting: "paleobiology reef-extinction analysis",
      prompt:
        "Fossil cores across a 2-million-year sea-level drop show: (a) generalist mudflat clams tripled in abundance across wide new shelves; (b) reef-dwelling snails split into two disconnected lagoons evolved distinct shell morphologies and non-overlapping fossil lineages; (c) narrow-band coral species disappeared entirely from all higher strata. Which interpretation accurately evaluates all three records?",
      choices: [
        "All three marine groups went extinct simultaneously because sea-level drops never open usable coastal shelves",
        "Generalist mudflat clams underwent rapid speciation while narrow-band corals expanded across dry coastal basins",
        "One sea-level drop drove expansion in generalist clams, speciation in isolated snails, and extinction in narrow-niche corals",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two populations of a desert pupfish became isolated in separate desert springs 15,000 years ago when ancient Lake Bonneville dried. Spring North stays at 22 °C while Spring South heated to 34 °C via geothermal vents. Genetic assays show distinct heat-shock alleles and non-viable hybrid embryos when crossed, while a third dried spring contains only fossil pupfish bones. What does this evidence collectively demonstrate?",
      choices: [
        "Regional drying produced both speciation (reproductive isolation between North and South) and local extinction (the dried spring)",
        "Regional drying halted evolutionary divergence permanently because Lake Bonneville vanished prior to any heat-shock mutations",
        "Non-viable hybrid embryos demonstrate that North and South desert pupfish still form one freely interbreeding species",
      ],
      correct: 0,
      rubric: {
        what: "Evaluate temporal and biogeographical evidence distinguishing population expansion, speciation, and extinction driven by environmental change",
        notYet: "Assumes environmental change produces only extinction or confuses physical separation alone with completed speciation without reproductive isolation evidence.",
        partly: "Distinguishes extinction from population increase accurately, needing one cue to specify how geographic isolation plus reproductive isolation drives speciation.",
        yes: "Weighs fossil, ecological, and genetic evidence to accurately distinguish expansion, speciation, and extinction responses across lineages.",
      },
    },
  },

  "ngss.hs-ls4-6": {
    materials: "stochastic metapopulation simulation dashboard, 100-run extinction table, and heterozygosity graphs",
    stimulus:
      "Coastal Dune Blue Butterfly Metapopulation Simulation (50-Year Horizon, 100 Monte Carlo Runs/Scenario)\nModel Parameters: 3 fragmented coastal dune patches (A = 4 ha, B = 2 ha, C = 2 ha); hostplant lupine declines under 8%/yr invasive beachgrass spread; annual storm mortality stochastically removes 15%–45% of larvae.\nBaseline (isolated patches, no grass removal): 50-yr Extinction Risk = 64% | Mean Genetic Heterozygosity Retained = 0.41 | Mean Year-50 Population = 180\nScenario 1 (One-time captive release of 40 butterflies in Year 1; no habitat work): Extinction Risk = 55% | Heterozygosity = 0.44 | Year-50 Population = 210\nScenario 2 (Two 150 m native-lupine dispersal corridors + annual grass removal capping spread at <=2%): Extinction Risk = 8% | Heterozygosity = 0.83 | Year-50 Population = 1,140\nScenario 3 (Expand Patch A by 50% only; Patches B & C remain isolated, grass unchecked): Extinction Risk = 31% | Heterozygosity = 0.56 | Year-50 Population = 620",
    teach:
      "Conservation biologists use computational simulations to test how habitat rules change extinction risk and genetic diversity over decades before committing limited public funds. In the Coastal Dune Blue Butterfly model, running 100 stochastic trials per strategy reveals why short-term fixes fall short: a one-time release of 40 captive butterflies (Scenario 1) barely lowers 50-year extinction risk (64% to 55%) because invasive grass still erodes hostplants and patches stay isolated. By contrast, linking the three patches with native-lupine corridors while controlling invasive grass (Scenario 2) restores gene flow—doubling retained genetic heterozygosity from 0.41 to 0.83—and lets surviving patches recolonize storm-hit dunes, slashing extinction risk from 64% to 8%.",
    guided: {
      prompt:
        "Inspect the 50-Year Metapopulation Simulation table. Why did Scenario 2 retain far higher genetic heterozygosity (0.83) than Scenario 3 (0.56) even though Scenario 3 expanded Patch A by 50%?",
      choices: [
        "Scenario 2 removed all stochastic coastal storm mortality from the simulation weather module",
        "Corridors restored gene flow across all three patches while grass control protected hostplants",
        "Expanding Patch A by 50% prevented adult butterflies from laying viable eggs on native coastal lupines",
      ],
      correct: 1,
      hint: "Compare what connects the three subpopulations in Scenario 2 versus Scenario 3 and how isolation affects genetic drift.",
    },
    practice: {
      prompt:
        "Why did running 100 stochastic Monte Carlo replicates per scenario give conservation planners more reliable evidence than running a single deterministic simulation?",
      choices: [
        "Storm mortality varies randomly (15%–45%), so 100 runs quantify true extinction risk over one lucky draw",
        "A single deterministic model run always reports 0% extinction risk regardless of invasive beachgrass expansion",
        "Executing 100 computer replicates increases the actual density of native lupine seedlings growing across the dunes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each simulation rule modification to the primary demographic or genetic variable it changes in the butterfly model.",
      pairs: [
        ["Add two 150 m native-lupine corridors linking Patches A, B, and C", "Increases inter-patch gene flow and post-storm recolonization"],
        ["Cap annual invasive beachgrass spread from 8% down to <=2%", "Prevents long-term collapse of hostplant carrying capacity"],
        ["One-time captive release of 40 adults in Year 1 only", "Produces brief headcount bump without fixing habitat loss or isolation"],
        ["Add stochastic 15%–45% storm mortality parameter", "Captures real-world environmental randomness in extinction probability"],
      ],
    },
    check: {
      prompt:
        "Suppose a county budget allows building the two corridors in Scenario 2 OR funding annual grass removal, but not both simultaneously in Year 1. How should the modeler adjust the simulation to inform the county's decision?",
      choices: [
        "Keep Scenario 2 unchanged and assume adopting either individual half still delivers an 8% extinction probability",
        "Run separate 'Corridors Only' and 'Grass Removal Only' trials over 100 replicates to isolate each rule's impact",
        "Trim the model horizon from 50 years down to 2 years so neither conservation option shows detectable decline",
      ],
      correct: 1,
    },
    reteach:
      "A conservation simulation is a virtual laboratory for testing 'what-if' management rules across decades. Every strong model separates temporary symptoms (low headcount in Year 1) from root mechanisms (shrinking hostplant area and broken dispersal links causing inbreeding). Changing one rule at a time across many stochastic runs reveals which policy genuinely drives down extinction risk and preserves genetic diversity—and shows where to refine the model when budgets or climate variables shift.",
    transfer: {
      setting: "bighorn sheep corridor planning",
      prompt:
        "Wildlife managers simulate desert bighorn sheep across four mountain ranges separated by fenced interstate highways. Baseline 100-year runs show 48% extinction risk and steep inbreeding when pneumonia outbreaks hit isolated herds. Adding highway overpasses drops simulated extinction risk to 9% and keeps heterozygosity above 0.78—unless domestic sheep graze within 5 km (transmitting lethal pathogens), which spikes extinction risk back to 61%. What revised model rule should managers test next?",
      choices: [
        "Pair highway overpasses with a >10 km domestic-grazing buffer to preserve gene flow and block spillover",
        "Remove the wildlife overpasses and double domestic sheep grazing nearby to build natural herd resistance",
        "Delete the pneumonia outbreak parameter from the simulation code so the model yields a 0% extinction rate",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After reviewing the Coastal Dune Butterfly outputs, a stakeholder notes that the simulation omitted projected sea-level rise that could flood 40% of low-lying Patch C by Year 35. What is the best scientific revision to the simulation and conservation plan?",
      choices: [
        "Omit sea-level rise from the model because 1980 historical tide gauges showed stable shoreline water levels",
        "Add progressive Patch C loss to the model and test a corridor-linked inland upland restoration patch",
        "Revert from Scenario 2 back to Scenario 1 because releasing 40 adults in Year 1 prevents dune flooding",
      ],
      correct: 1,
      rubric: {
        what: "Build, evaluate, and refine computational simulations testing conservation strategies to mitigate biodiversity loss",
        notYet: "Accepts single-run outputs uncritically or selects short-term fixes that leave underlying habitat fragmentation and genetic erosion unresolved.",
        partly: "Identifies the highest-performing scenario from simulation metrics, needing one cue to isolate single variables or update model assumptions for new threats.",
        yes: "Evaluates stochastic simulation metrics (extinction risk, heterozygosity, population size) and refines model parameters and management rules to test emerging constraints.",
      },
    },
  },

  // =========================================================================
  // CHEMISTRY — STRUCTURE, BONDING, ENERGETICS, KINETICS, EQUILIBRIUM,
  // STOICHIOMETRY & NUCLEAR PROCESSES (8 skills)
  // =========================================================================

  "ngss.hs-ps1-1": {
    materials: "periodic table with electron-shell diagrams, ionization-energy graph, and atomic-radius trend cards",
    stimulus:
      "Periodic Table Valence-Electron & Relative Property Reference Matrix\nPeriod 3 (3 occupied principal energy levels, left to right):\nNa (Z=11, 1 val e-): radius = 186 pm | IE1 = 496 kJ/mol | EN = 0.93 | metallic, loses 1 e- readily\nMg (Z=12, 2 val e-): radius = 160 pm | IE1 = 738 kJ/mol | EN = 1.31 | metallic, forms Mg2+\nSi (Z=14, 4 val e-): radius = 118 pm | IE1 = 786 kJ/mol | EN = 1.90 | metalloid semiconductor\nS  (Z=16, 6 val e-): radius = 105 pm | IE1 = 1000 kJ/mol | EN = 2.58 | nonmetal, gains/shares 2 e-\nCl (Z=17, 7 val e-): radius = 99 pm  | IE1 = 1251 kJ/mol | EN = 3.16 | reactive halogen, gains 1 e-\nAr (Z=18, 8 val e-): IE1 = 1521 kJ/mol | full outer octet, chemically unreactive noble gas\nGroup 1 Alkali Metals (descending): Li (152 pm, IE1 520) -> Na (186 pm, IE1 496) -> K (227 pm, IE1 419) -> Rb (248 pm, IE1 403 kJ/mol)\nGroup 17 Halogens (descending): F (EN 3.98, 7 val e-) -> Cl (EN 3.16) -> Br (EN 2.96) -> I (EN 2.66)",
    teach:
      "The periodic table works as a predictive model because an element's physical and chemical behavior stems from how strongly its nucleus attracts electrons in the outermost energy level. Moving left to right across Period 3 from sodium (Z = 11) to chlorine (Z = 17), electrons enter the exact same third shell while additional protons raise effective nuclear charge—pulling the electron cloud inward from 186 pm to 99 pm and boosting first ionization energy from 496 to 1,251 kJ/mol. Moving down Group 1 from lithium to rubidium adds whole new principal energy levels and inner shielding electrons, pushing the lone valence electron farther from the nucleus (152 pm to 248 pm) so it is lost even more easily (IE1 falls from 520 to 403 kJ/mol). Elements in the same column share identical valence counts, giving them closely matched bonding and reactivity patterns.",
    guided: {
      prompt:
        "Inspect the Period 3 row in the Periodic Property Matrix. Why does chlorine (Z = 17) have a much smaller atomic radius (99 pm) and much higher first ionization energy (1,251 kJ/mol) than sodium (Z = 11, 186 pm, 496 kJ/mol)?",
      choices: [
        "Chlorine occupies fewer electron shells than sodium because Period 3 nonmetals drop inner energy levels",
        "Sodium holds extra nuclear neutrons that push its lone outer electron outward through magnetic repulsion",
        "Chlorine adds six protons in the same third shell, raising effective nuclear charge and tightening the cloud",
      ],
      correct: 2,
      hint: "Compare the number of occupied shells and nuclear proton counts for Na (Z = 11) and Cl (Z = 17) across Period 3.",
    },
    practice: {
      prompt:
        "Using the Group 1 alkali-metal trend in the dataset, how should cesium (Cs, Period 6, directly below Rb) compare with potassium (K, Period 4) in atomic radius and vigorousness of reaction with water?",
      choices: [
        "Smaller radius than potassium and milder water reactivity because higher molar mass slows electron loss",
        "Larger radius (>248 pm) and lower IE1 (<403 kJ/mol), losing its outer electron even more readily in water",
        "Full outer shell of eight valence electrons like argon, remaining completely unreactive in room-temperature water",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each periodic-table movement or position to the atomic-structure factor driving its relative property trend.",
      pairs: [
        ["Left to right across Period 3 (Na -> Cl)", "Rising nuclear charge in the same shell shrinks radius and raises IE1"],
        ["Top to bottom down Group 1 (Li -> Rb)", "Additional electron shells expand radius and lower ionization energy"],
        ["Group 18 noble gases (He, Ne, Ar)", "Filled valence shell yields very high IE1 and minimal chemical reactivity"],
        ["Top to bottom down Group 17 (F -> I)", "Greater atomic radius weakens nuclear pull on shared bonding electrons (lower EN)"],
      ],
    },
    check: {
      prompt:
        "Phosphorus (Z = 15) sits directly between silicon (Z = 14, radius 118 pm, EN 1.90) and sulfur (Z = 16, radius 105 pm, EN 2.58) in Period 3. Which predicted property profile best fits phosphorus?",
      choices: [
        "5 valence electrons, radius near 110 pm, EN near 2.19, sharing 3 electrons in covalent bonds",
        "1 valence electron, radius near 210 pm, EN near 0.85, behaving as a soft reactive alkali metal",
        "8 valence electrons, radius near 60 pm, completely unable to form covalent bonds with hydrogen or oxygen",
      ],
      correct: 0,
    },
    reteach:
      "Every periodic trend comes down to two competing electrostatic questions: how many protons pull from the center, and how many electron shells separate the valence electrons from that nucleus? Going across a row keeps the shell count fixed while adding protons, so atoms get tighter, harder to ionize, and greedier for electrons. Going down a column adds extra shells and shielding layers, so atoms grow larger and hold their outer electrons more loosely—making metals at the bottom-left easiest to oxidize and nonmetals at the top-right strongest at pulling electrons.",
    transfer: {
      setting: "semiconductor doping material selection",
      prompt:
        "Microchip engineers dope pure silicon wafers (Group 14, 4 valence electrons) with trace atoms that contribute one extra conduction electron per substituted crystal site (n-type doping). Using periodic valence patterns, which element should they select?",
      choices: [
        "Boron (Group 13, 3 valence electrons), because having one fewer outer electron supplies an extra free electron",
        "Phosphorus or arsenic (Group 15, 5 valence electrons), since four bond in the lattice and one conducts",
        "Neon (Group 18, 8 valence electrons), because a filled outer octet donates four mobile electrons at room temperature",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare selenium (Se, Group 16, Period 4) and bromine (Br, Group 17, Period 4) using the periodic model. Which prediction accurately pairs their valence configurations with relative atomic radius and electronegativity?",
      choices: [
        "Selenium carries 7 valence electrons, giving it a smaller atomic radius and higher electronegativity than bromine",
        "Selenium and bromine share identical atomic radii and electronegativities because both occupy Period 4 shells",
        "Bromine (7 valence electrons) has a smaller radius and higher EN than selenium (6) from stronger nuclear charge",
      ],
      correct: 2,
      rubric: {
        what: "Use the periodic table and outermost electron patterns to predict relative atomic radii, ionization energies, electronegativities, and reactivity",
        notYet: "Predicts element properties strictly by atomic mass or ignores valence-shell structure and effective nuclear charge across periods and groups.",
        partly: "States a periodic trend direction accurately, needing one cue to justify it via shell count, shielding, or effective nuclear charge.",
        yes: "Accurately predicts relative element properties and bonding tendencies by linking valence electron configurations, shell distance, and nuclear charge.",
      },
    },
  },

  "ngss.hs-ps1-2": {
    materials: "valence-electron dot cards, ionic-charge balance tiles, and halogen displacement lab table",
    stimulus:
      "Outer-Electron State & Simple Reaction Outcome Lab Log\nReaction 1 (Synthesis): Magnesium ribbon (Group 2, [Ne]3s^2) burned in chlorine gas (Cl2, Group 17, [Ne]3s^2 3p^5) -> white crystalline solid MgCl2 (Mg^2+ and two Cl^- ions; ratio 1:2).\nReaction 2 (Synthesis): Potassium metal (Group 1, 1 val e-) heated with oxygen gas (O2, Group 16, 6 val e-) -> K2O (two K^+ ions balancing one O^2- oxide ion).\nReaction 3 (Synthesis): Aluminum powder (Group 13, 3 val e-) oxidized by O2 -> Al2O3 (two Al^3+ ions [+6] balancing three O^2- ions [-6]).\nReaction 4 (Halogen Single Replacement in Aqueous Solution):\n  Cl2(aq) + 2 NaBr(aq) -> 2 NaCl(aq) + Br2(aq)  [Orange bromine appears; reaction proceeds]\n  I2(aq) + 2 NaCl(aq) -> No visible change     [No reaction; Cl^- retains its electron]",
    teach:
      "Simple chemical reactions end in predictable products because atoms rearrange their outermost valence electrons to achieve lower-energy, stable noble-gas-like electron configurations while keeping overall charge balanced. Magnesium (Group 2) has two valence electrons to transfer, whereas each chlorine atom (Group 17) needs only one electron to complete its octet—so the ionic lattice must combine one Mg^2+ cation with two Cl^- anions to yield MgCl2, never MgCl. Periodic electronegativity trends also dictate single-replacement outcomes: in Reaction 4, chlorine sits above bromine in Group 17 and pulls electrons more strongly (EN 3.16 vs 2.96), so Cl2 readily oxidizes Br^- into Br2, whereas larger, less electronegative I2 (EN 2.66) cannot strip electrons away from Cl^-.",
    guided: {
      prompt:
        "According to Reaction 1 in the Lab Log, why does reacting magnesium with chlorine gas form MgCl2 rather than MgCl?",
      choices: [
        "Each Mg atom loses 2 valence electrons (Mg^2+), needing two Cl atoms (Cl^-) to balance charge",
        "Gaseous chlorine occurs naturally as triatomic Cl3 molecules that split unevenly on heated magnesium ribbon",
        "Magnesium accepts 2 electrons from chlorine to form Mg^2-, forcing two neutral chlorine atoms to stay paired",
      ],
      correct: 0,
      hint: "Check the valence electron counts of Group 2 Mg and Group 17 Cl and balance total positive and negative ionic charges.",
    },
    practice: {
      prompt:
        "A student predicts that burning calcium metal (Group 2) in nitrogen gas (N2, Group 15, 5 valence electrons) produces CaN. Using outermost electron states, how should that formula be refined?",
      choices: [
        "Refine it to CaN2, because each nitrogen atom donates 1 valence electron while calcium accepts 2 electrons",
        "Refine it to Ca3N2, because three Ca^2+ (+6) balance two N^3- (-6) ions to complete every outer shell",
        "Keep CaN unchanged, because ionic metal-nonmetal solids always combine in an exact 1:1 subscript ratio",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of reactants to the expected product formula or outcome predicted from valence electron states and periodic trends.",
      pairs: [
        ["Aluminum (Group 13, Al^3+) + Oxygen (Group 16, O^2-)", "Al2O3 (two +3 ions balance three -2 ions)"],
        ["Potassium (Group 1, K^+) + Sulfur (Group 16, S^2-)", "K2S (two +1 ions balance one -2 ion)"],
        ["Carbon (4 val e-) + four Fluorine atoms (7 val e- each)", "CF4 (four shared covalent electron pairs completing every octet)"],
        ["Bromine water Br2(aq) + aqueous sodium iodide 2 NaI(aq)", "2 NaBr(aq) + I2(aq) (more electronegative Br displaces I^-)"],
      ],
    },
    check: {
      prompt:
        "Inspect Reaction 4 in the Lab Log. Why did Cl2(aq) displace Br^- from NaBr(aq), whereas I2(aq) showed zero reaction with NaCl(aq)?",
      choices: [
        "Smaller, more electronegative Cl pulls outer electrons more strongly than Br or I, winning the anion state",
        "Dissolved sodium cations bond selectively with bromide ions in water and reject chloride ions at 25 °C",
        "Neutral iodine atoms carry 8 valence electrons in their outer shell and cannot accept electrons in solution",
      ],
      correct: 0,
    },
    reteach:
      "Predicting a simple reaction outcome is a two-step electron audit. Step 1: check each reactant's periodic group to see whether it sheds outer electrons (metals on the left) or gains/shares them to finish an octet (nonmetals on the right). Step 2: match total electrons lost to total electrons gained—just as two Al^3+ (+6) pair with three O^2- (-6) to make Al2O3—and for displacement reactions, let the more reactive element (higher electronegativity among halogens; lower ionization energy among alkali metals) win the stable ion state.",
    transfer: {
      setting: "industrial battery electrolyte synthesis",
      prompt:
        "Battery chemists react lithium metal (Group 1, 1 valence electron) with sulfur (Group 16, 6 valence electrons) inside a prototype lithium-sulfur cathode. Based on outer electron states, what ionic product forms upon complete discharge?",
      choices: [
        "LiS2, because each lithium atom accepts two outer electrons from neutral sulfur rings during discharge",
        "LiS, because lithium loses one electron while sulfur needs just one electron to complete its outer shell",
        "Li2S, because sulfur gains 2 electrons to form S^2-, balanced by two Li^+ cations",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two strips of metal are tested in salt solutions: magnesium ribbon (Group 2, lower ionization energy than zinc) dissolves in aqueous zinc sulfate (ZnSO4) to plate out solid zinc, while a copper wire placed in aqueous magnesium sulfate (MgSO4) remains untouched. Which explanation uses valence electron states and periodic trends to account for both outcomes?",
      choices: [
        "Copper atoms hold valence electrons more loosely than magnesium atoms, keeping metallic copper untouched in water",
        "Mg loses its two outer electrons more easily than Zn or Cu, reducing Zn^2+ while Cu cannot reduce Mg^2+",
        "Aqueous sulfate ions oxidize solid magnesium ribbon only when dissolved zinc cations are absent from the flask",
      ],
      correct: 1,
      rubric: {
        what: "Explain and refine simple chemical reaction outcomes using outermost electron configurations, charge balance, and periodic reactivity trends",
        notYet: "Writes arbitrary 1:1 formulas or guesses displacement directions without referencing valence electron counts, ionic charge balance, or electronegativity/ionization trends.",
        partly: "Determines correct ionic charges for one reactant pair, needing one cue to balance electron transfers or justify halogen/metal displacement via periodic trends.",
        yes: "Consistently predicts and refines chemical formulas and displacement outcomes by applying valence electron states, octet stability, and periodic reactivity trends.",
      },
    },
  },

  "ngss.hs-ps1-3": {
    materials: "four-substance physical property lab sheet, boiling/surface-tension table, and electrostatic particle cards",
    stimulus:
      "Bulk-Scale Physical Property Investigation of Four Laboratory Substances\nSubstance W — Sodium Chloride (NaCl, 58.4 g/mol): Melting point = 801 °C | Boiling point = 1,413 °C | Solid conductivity = None | Molten/Aqueous conductivity = High | Brittle cubic crystal\nSubstance X — Water (H2O, 18.0 g/mol): Melting point = 0 °C | Boiling point = 100 °C | Surface tension (20 °C) = 72.8 mN/m | Vapor pressure (25 °C) = 3.2 kPa | Poor electrical conductor\nSubstance Y — Ethanol (CH3CH2OH, 46.1 g/mol): Boiling point = 78.4 °C | Surface tension = 22.1 mN/m | Vapor pressure (25 °C) = 7.9 kPa | One -OH group + nonpolar ethyl tail\nSubstance Z — Pentane (C5H12, 72.2 g/mol): Boiling point = 36.1 °C | Surface tension = 15.8 mN/m | Vapor pressure (25 °C) = 68.0 kPa | Symmetric nonpolar hydrocarbon\nReference Comparison: Hydrogen sulfide (H2S, 34.1 g/mol, weak dipole-dipole) boils at -60 °C despite nearly double water's molar mass.",
    teach:
      "Bulk-scale properties you can measure on a lab bench—boiling point, surface tension, vapor pressure, melting point, and electrical conductivity—serve as direct clues to the strength of electrostatic forces acting between invisible particles. Substance W (NaCl) melts only at 801 °C because breaking its 3D ionic crystal requires overcoming strong Coulomb attractions between full Na^+ and Cl^- charges, and it conducts only when melted or dissolved because ions must move freely. Among molecular liquids, Substance X (water, 18.0 g/mol) boils 64 °C higher than Substance Z (pentane, 72.2 g/mol) and shows more than four times pentane's surface tension (72.8 vs 15.8 mN/m) because polar O–H bonds create an extensive 3D network of hydrogen bonds, whereas nonpolar pentane relies solely on weak temporary London dispersion forces.",
    guided: {
      prompt:
        "Inspect Substances X (water, 18.0 g/mol) and Z (pentane, 72.2 g/mol) in the Investigation Table. Why does water have a vastly higher boiling point (100 °C vs 36.1 °C) and lower vapor pressure (3.2 vs 68.0 kPa) despite having only one-fourth of pentane's molar mass?",
      choices: [
        "Pentane snaps its internal covalent carbon-carbon bonds during gentle evaporation at 36.1 °C",
        "Liquid water forms a rigid ionic salt lattice whose oxygen ions carry full -2 charges at 25 °C",
        "Water forms strong intermolecular hydrogen bonds, far exceeding pentane's weak London dispersion forces",
      ],
      correct: 2,
      hint: "Compare the intermolecular electrical attractions of polar O–H molecules (H2O) versus nonpolar hydrocarbon molecules (C5H12).",
    },
    practice: {
      prompt:
        "A lab team tests an unknown white crystalline solid: it melts at 770 °C, shatters cleanly along flat planes when struck, fails to conduct electricity as a dry crystal, yet lights a bright conductivity bulb when dissolved in distilled water. Which particle-level model best fits these observations?",
      choices: [
        "An ionic lattice of strongly attracted ions locked fixed in the solid but free to migrate when dissolved",
        "A nonpolar covalent molecular solid held solely by weak temporary London dispersion forces between neutral molecules",
        "A metallic crystal with delocalized electrons that can conduct current only after water dissolves the neutral metal",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observed bulk property contrast to the particle-level electrical force that explains it.",
      pairs: [
        ["NaCl melts at 801 °C while pentane melts at -130 °C", "Full-charge ionic lattice bonds far exceed weak dispersion forces"],
        ["Water (18 g/mol) boils at 100 °C while H2S (34 g/mol) boils at -60 °C", "Extensive O–H hydrogen bonding outweighs weaker dipole interactions"],
        ["Pentane evaporates rapidly (68 kPa vapor pressure) with flat droplets", "Weak temporary induced dipoles allow molecules to escape easily"],
        ["Dry NaCl blocks current while molten NaCl conducts strongly", "Charge transport requires mobile ions released when the lattice breaks"],
      ],
    },
    check: {
      prompt:
        "Look at Ethanol (Substance Y, BP 78.4 °C, surface tension 22.1 mN/m) sitting midway between Water (100 °C, 72.8 mN/m) and Pentane (36.1 °C, 15.8 mN/m). Which structural explanation best accounts for ethanol's intermediate bulk behavior?",
      choices: [
        "Ethanol mixes ionic sodium bridges uniformly alongside nonpolar gaseous hydrocarbon chains at 25 °C",
        "Ethanol carries twice as many polar O–H bonding sites per molecule as water, weakening surface cohesion",
        "Ethanol pairs one H-bonding -OH group with a nonpolar ethyl tail, yielding a smaller H-bond network than water",
      ],
      correct: 2,
    },
    reteach:
      "When you compare bulk lab measurements, treat boiling point and surface tension as direct meters of particle stickiness—and vapor pressure as the exact opposite (easy escape = weak stickiness). Strong ionic lattices take hundreds of degrees to melt; extensive hydrogen-bonding liquids like water bead up tightly and resist boiling even at low molar mass; nonpolar molecules like pentane rely only on momentary electron-cloud shifts (London dispersion), so they evaporate readily at room temperature. Notice that boiling a molecular liquid overcomes intermolecular attractions between molecules without snapping internal covalent bonds.",
    transfer: {
      setting: "pharmaceutical solvent selection",
      prompt:
        "A lab technician compares two nonpolar alkanes of identical formula shape: liquid hexane (C6H14, 86 g/mol, BP 69 °C) and waxy solid octadecane (C18H38, 254 g/mol, MP 28 °C, BP 317 °C). Neither forms hydrogen bonds. Why does octadecane stay solid at room temperature while hexane evaporates quickly?",
      choices: [
        "Octadecane contains buried ionic cross-bridges along its 18-carbon skeleton that liquid hexane lacks",
        "Octadecane's much larger, more polarizable electron cloud creates far stronger cumulative dispersion forces",
        "Hexane's covalent C–H bonds spontaneously break at 25 °C whereas octadecane's covalent C–H bonds hold firm",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Students design a fair lab investigation to rank intermolecular attractions across water, rubbing alcohol (isopropanol), and acetone by counting how many drops fit onto identical cleaned coins and measuring evaporation cooling over 2 minutes. Which experimental control and expected ranking reflect sound particle-force reasoning?",
      choices: [
        "Match pipette drop size and starting temperature; water holds the most drops via strong H-bonding",
        "Warm acetone to 50 °C while chilling water to 5 °C; acetone holds more drops because volatile liquids stick tightly",
        "Use differently sized coins for each test liquid; all three match drop counts since covalent molecules never attract",
      ],
      correct: 0,
      rubric: {
        what: "Plan and interpret bulk-scale investigations comparing substance properties to infer relative strength of interparticle electrical forces",
        notYet: "Attributes boiling-point or surface-tension differences to breaking internal covalent bonds or ignores polarity and ionic versus intermolecular force types.",
        partly: "Ranks bulk stickiness accurately from boiling point or vapor pressure, needing one cue to connect polarity, hydrogen bonding, or ion mobility to the data.",
        yes: "Designs controlled bulk tests and accurately infers relative ionic, hydrogen-bonding, dipole, and dispersion forces from macroscopic measurements.",
      },
    },
  },

  "ngss.hs-ps1-4": {
    materials: "average bond-enthalpy reference chart, energy-profile diagram board, and molecular model kit",
    stimulus:
      "Chemical Reaction Bond-Energy Accounting Ledger (Average Bond Enthalpies, kJ/mol)\nC–H: 413 | O=O: 498 | C=O (in CO2): 799 | O–H: 463 | H–H: 436 | Cl–Cl: 243 | H–Cl: 431 | N≡N: 945 | N–H: 391\nReaction 1 — Methane Combustion: CH4 + 2 O2 -> CO2 + 2 H2O\n  Bonds Broken (Energy Absorbed IN): 4(C–H) + 2(O=O) = 4(413) + 2(498) = 1,652 + 996 = +2,648 kJ/mol\n  Bonds Formed (Energy Released OUT): 2(C=O) + 4(O–H) = 2(799) + 4(463) = 1,598 + 1,852 = -3,450 kJ/mol\n  Net Reaction Energy Change: ΔH = 2,648 - 3,450 = -802 kJ/mol (Exothermic)\nReaction 2 — Water Electrolysis: 2 H2O -> 2 H2 + O2\n  Bonds Broken (IN): 4(O–H) = 4(463) = +1,852 kJ/mol\n  Bonds Formed (OUT): 2(H–H) + 1(O=O) = 2(436) + 498 = -1,370 kJ/mol\n  Net Reaction Energy Change: ΔH = 1,852 - 1,370 = +482 kJ/mol (Endothermic)",
    teach:
      "Every chemical reaction works like a two-column energy ledger: breaking existing reactant bonds ALWAYS absorbs energy from the system, and forming new product bonds ALWAYS releases energy back out. Whether an overall reaction feels exothermic (warming its surroundings) or endothermic (cooling its surroundings) depends strictly on the difference between total bond-breaking input and total bond-forming output. In methane combustion, taking apart CH4 and 2 O2 costs +2,648 kJ/mol, while snapping together the very strong C=O and O–H bonds in CO2 and 2 H2O pays back 3,450 kJ/mol—yielding a net release of 802 kJ/mol (ΔH = -802 kJ/mol). Reversing water into hydrogen and oxygen fuel costs +1,852 kJ/mol to break four O–H bonds while returning only 1,370 kJ/mol in new H–H and O=O bonds, so an external electrical power source must supply the net +482 kJ/mol deficit.",
    guided: {
      prompt:
        "Using the Bond-Energy Ledger, calculate the net energy change ΔH for hydrogen-chloride synthesis: H2 + Cl2 -> 2 HCl (break one H–H = 436 and one Cl–Cl = 243; form two H–Cl = 431 each).",
      choices: [
        "ΔH = +183 kJ/mol (endothermic), because forming two H–Cl bonds absorbs 862 kJ/mol from the reaction vessel",
        "ΔH = -183 kJ/mol (exothermic), because breaking costs 679 kJ/mol while forming two H–Cl releases 862 kJ/mol",
        "ΔH = -1,541 kJ/mol (exothermic), because both bond breaking and bond forming release thermal energy together",
      ],
      correct: 1,
      hint: "Sum the bonds broken (436 + 243 = 679 kJ/mol), sum the bonds formed (2 x 431 = 862 kJ/mol), and subtract Formed from Broken.",
    },
    practice: {
      prompt:
        "A common chemistry misconception says 'energy is stored inside fuel bonds and pops out when those bonds are broken.' How does the Methane Combustion Ledger (Reaction 1) refute that claim?",
      choices: [
        "Methane combustion proceeds cleanly without breaking any reactant C–H bonds before CO2 and H2O form",
        "Breaking reactant C–H and O=O bonds releases +2,648 kJ/mol while assembling CO2 absorbs 3,450 kJ/mol",
        "Breaking C–H and O=O absorbs +2,648 kJ/mol; net -802 kJ/mol releases only as stronger product bonds return 3,450 kJ/mol",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each reaction-energy quantity or diagram feature to its accurate thermodynamic meaning.",
      pairs: [
        ["Energy required to break reactant bonds", "Always an endothermic input (positive energy cost)"],
        ["Energy released when product bonds form", "Always an exothermic output as atoms settle into lower potential energy"],
        ["Products sit lower on potential-energy diagram than reactants (ΔH < 0)", "Net exothermic reaction releasing thermal energy to surroundings"],
        ["Products sit higher on potential-energy diagram than reactants (ΔH > 0)", "Net endothermic reaction absorbing energy from surroundings or power source"],
      ],
    },
    check: {
      prompt:
        "Using the Ledger values (N≡N = 945, H–H = 436, N–H = 391 kJ/mol), evaluate ammonia synthesis: N2 + 3 H2 -> 2 NH3 (which contains 6 total N–H bonds). What is the net bond-energy balance?",
      choices: [
        "Breaking costs 1,381 kJ/mol and forming releases 391 kJ/mol, making synthesis endothermic at ΔH = +990 kJ/mol",
        "Breaking costs 2,346 kJ/mol and forming releases 2,253 kJ/mol, making synthesis endothermic at ΔH = +93 kJ/mol",
        "Breaking costs 2,253 kJ/mol and forming releases 2,346 kJ/mol, giving exothermic ΔH = -93 kJ/mol",
      ],
      correct: 2,
    },
    reteach:
      "Picture pulling two strong magnets apart versus letting two even stronger magnets snap together. Pulling bonded atoms apart ALWAYS takes effort (energy IN); letting atoms snap into new bonds ALWAYS gives energy back (energy OUT). So never say 'breaking a bond releases energy.' Instead keep a two-line ledger: Total Broken minus Total Formed. If the new product bonds are stronger overall (more energy released out than put in), the reaction is exothermic and heats the beaker; if the old reactant bonds were stronger overall, the reaction is endothermic and draws energy from the surroundings or a battery.",
    transfer: {
      setting: "instant medical cold-pack design",
      prompt:
        "When an athlete squeezes an instant cold pack, ammonium nitrate dissolves in water and the pack temperature drops by 18 °C. In terms of particle-interaction energy accounting, why did the pack absorb thermal energy from the athlete's skin?",
      choices: [
        "Separating the ionic crystal and water H-bonds absorbs more energy than hydrating the ions releases",
        "Forming new ion-water attractions absorbed skin heat while breaking the solid crystal released cold particles",
        "Total closed-system energy decreased during dissolution because ammonium nitrate erases water kinetic energy",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Hydrogen fuel-cell engineers use Reaction 2 (2 H2O -> 2 H2 + O2, ΔH = +482 kJ/mol) at a solar farm and later run the reverse reaction (2 H2 + O2 -> 2 H2O) inside a bus fuel cell. Which energy-model statement accurately links both halves of this system?",
      choices: [
        "Solar electrolysis releases 482 kJ/mol onto the grid, and the bus fuel cell absorbs another 482 kJ/mol from air",
        "Breaking H–H and O=O bonds inside the bus fuel cell releases 1,370 kJ/mol directly without forming water bonds",
        "Electrolysis stores +482 kJ/mol in weaker H2/O2 bonds, and reforming stronger O–H bonds releases that 482 kJ/mol",
      ],
      correct: 2,
      rubric: {
        what: "Model chemical reaction energy changes using bond-breaking inputs, bond-forming outputs, and potential-energy diagrams",
        notYet: "Claims breaking chemical bonds releases energy or ignores the comparison between reactant and product bond strengths.",
        partly: "Identifies exothermic versus endothermic signs accurately, needing one cue to compute net ΔH = (bonds broken) - (bonds formed) cleanly.",
        yes: "Accurately calculates bond-energy ledgers and models how net energy absorption or release follows from total bond-strength differences.",
      },
    },
  },

  "ngss.hs-ps1-5": {
    materials: "gas-syringe kinetics data sheet, Maxwell-Boltzmann energy distribution cards, and marble-chip lab log",
    stimulus:
      "Calcium Carbonate + Hydrochloric Acid Reaction-Rate Kinetics Dataset\nReaction: CaCO3(s) + 2 HCl(aq) -> CaCl2(aq) + H2O(l) + CO2(g)  [2.0 g CaCO3 is limiting in all 4 trials; excess HCl]\nTrial 1 (Baseline): 1.0 M HCl | 20 °C | 2.0 g marble chips -> Initial CO2 rate = 12 mL/min | Total CO2 collected = 480 mL\nTrial 2 (Higher Concentration): 2.0 M HCl | 20 °C | 2.0 g marble chips -> Initial CO2 rate = 24 mL/min | Total CO2 collected = 480 mL\nTrial 3 (Higher Temperature): 1.0 M HCl | 40 °C | 2.0 g marble chips -> Initial CO2 rate = 46 mL/min | Total CO2 collected = 480 mL\nTrial 4 (Fine Powder): 1.0 M HCl | 20 °C | 2.0 g powdered CaCO3 -> Initial CO2 rate = 38 mL/min | Total CO2 collected = 480 mL",
    teach:
      "Collision theory explains reaction rates from two particle-level requirements: reactant particles must collide with proper orientation AND with kinetic energy at least equal to the activation energy (Ea). Doubling HCl concentration from 1.0 M to 2.0 M in Trial 2 packs twice as many H^+ ions into the same volume, doubling collision frequency against the marble chips and lifting the initial CO2 rate from 12 to 24 mL/min. Raising temperature by 20 °C in Trial 3 nearly quadruples the rate from 12 to 46 mL/min because warmer molecules not only collide slightly more often, they shift the Maxwell-Boltzmann energy curve so a dramatically larger fraction of collisions exceed Ea. Notice also that all four trials finish at exactly 480 mL of CO2 because changing rate conditions alters the pace of collisions without adding more limiting CaCO3 mass.",
    guided: {
      prompt:
        "Compare Trial 1 (20 °C, 12 mL/min) and Trial 3 (40 °C, 46 mL/min) in the Kinetics Dataset. Why did a modest 20 °C temperature increase nearly quadruple the reaction rate?",
      choices: [
        "Higher temperature boosts collision frequency and sharply lifts the share of collisions clearing Ea",
        "Warming the reaction flask from 20 °C to 40 °C cut the stoichiometric CaCO3 mass required to evolve 480 mL",
        "Hot water molecules dissociate 1.0 M hydrochloric acid into four times as many H^+ ions per liter as Trial 1",
      ],
      correct: 0,
      hint: "Think about the two collision-theory effects of temperature: frequency of encounters and the fraction of particles clearing the activation-energy barrier Ea.",
    },
    practice: {
      prompt:
        "Why did Trials 1, 2, 3, and 4 all plateau at the exact same final total volume of 480 mL CO2 even though their initial rates spanned 12 to 46 mL/min?",
      choices: [
        "The lab gas syringe physically maxed out at 480 mL, forcing all remaining CO2 to stay dissolved in acid",
        "Raising acid molarity or temperature lowers stoichiometric yield proportionally so total gas volume stays flat",
        "All four trials used the same 2.0 g limiting CaCO3, altering collision pace without changing final yield",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each experimental modification in the CaCO3 + HCl lab to the primary collision-theory mechanism by which it changes reaction rate.",
      pairs: [
        ["Increase HCl from 1.0 M to 2.0 M at 20 °C", "More acid ions per unit volume double collision frequency"],
        ["Heat solution from 20 °C to 40 °C at 1.0 M", "Greater fraction of particles clear Ea plus higher collision frequency"],
        ["Crush 2.0 g marble chips into fine powder", "Expanded solid surface area exposes more CaCO3 particles to H^+ hits"],
        ["Add a solid catalyst in an alternative pathway", "Lowers activation energy Ea without being consumed in the reaction"],
      ],
    },
    check: {
      prompt:
        "If a student runs Trial 5 using 2.0 M HCl at 40 °C with 2.0 g of powdered CaCO3, what qualitative prediction follows from collision theory and the dataset?",
      choices: [
        "Initial CO2 rate will greatly exceed 46 mL/min as all three kinetic factors combine, while total CO2 stays 480 mL",
        "Initial CO2 rate will settle at 24 mL/min because raised temperature and powdered surface area offset each other",
        "Initial CO2 rate will top 46 mL/min and total CO2 will triple to 1,440 mL since 2.0 g powder holds extra moles",
      ],
      correct: 0,
    },
    reteach:
      "Separate two distinct ideas that students often blur: rate (mL/min—the slope of the graph) versus total yield (480 mL—the final ceiling). Higher concentration and finer powder raise the slope simply by crowding more exposed reactant particles together so collisions happen more often. Higher temperature raises the slope even more dramatically because it pushes many more molecules over the activation-energy hurdle Ea. Yet none of those kinetic changes can manufacture extra carbon atoms—so with the same 2.0 g of limiting CaCO3, every trial levels off at 480 mL.",
    transfer: {
      setting: "food-science refrigeration & grain-silo safety",
      prompt:
        "Why can dry wheat flour suspended as a fine dust cloud inside a grain elevator ignite explosively from a tiny spark, whereas a compact brick of dough at the same temperature barely chars?",
      choices: [
        "Milling wheat into fine airborne dust raises its activation energy Ea far above the melting point of steel",
        "Airborne flour dust exposes vast surface area to oxygen, multiplying simultaneous effective O2 collisions",
        "Fine suspended flour particles generate additional oxygen gas inside each starch granule via nuclear fission",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a glow-stick kinetics lab, one activated stick is placed in an ice bath (4 °C) and an identical stick is placed in warm water (45 °C). The warm stick glows noticeably brighter immediately yet dims completely earlier than the chilled stick. Which collision-theory explanation best accounts for both observations?",
      choices: [
        "Chilled water synthesizes extra chemiluminescent dye inside the sealed tube while warm water degrades dye early",
        "The two sticks release unequal total chemical energy because bath temperature changes fixed reactant molar mass",
        "At 45 °C, far more collisions clear Ea, raising rate and brightness while using up fixed reactants sooner",
      ],
      correct: 2,
      rubric: {
        what: "Apply collision theory (frequency, orientation, activation energy Ea) and empirical kinetics data to explain concentration, surface-area, and temperature effects on reaction rate",
        notYet: "Confuses reaction rate with total final product amount or explains temperature effects without referencing particle kinetic energy and activation energy.",
        partly: "Links concentration or temperature to more frequent collisions, needing one cue to include the fraction of collisions clearing Ea or the limiting-reactant ceiling.",
        yes: "Uses empirical rate data and collision theory (collision frequency and Ea threshold) to explain rate shifts accurately while distinguishing rate from final yield.",
      },
    },
  },

  "ngss.hs-ps1-6": {
    materials: "Haber-Bosch reactor yield matrix, Le Chatelier shift cards, and reversible-reaction equilibrium graph",
    stimulus:
      "Haber-Bosch Ammonia Equilibrium Reactor Engineering Dataset\nReversible Reaction: N2(g) + 3 H2(g) <=> 2 NH3(g) + 92 kJ   [ΔH = -92 kJ/mol (Exothermic) | 4 mol gas <-> 2 mol gas]\nEquilibrium Ammonia Yield (% NH3 in exit mixture) Under Varying Conditions:\n  400 °C, 100 atm: 25% NH3  |  400 °C, 300 atm: 47% NH3\n  500 °C, 100 atm: 11% NH3  |  500 °C, 300 atm: 26% NH3\n  Iron-Oxide Catalyst Added (400 °C, 300 atm): Equilibrium yield = 47% NH3 (unchanged), but equilibrium is achieved in a fraction of the reactor residence time.\n  Continuous Condenser Modification: Cooling the exit stream liquefies NH3(l) for removal while recycling unreacted N2 and H2 back into the vessel, lifting net overall conversion above 95%.",
    teach:
      "In a closed reversible chemical system, equilibrium does not mean the reaction has stopped—it means the forward and reverse reaction rates are equal so reactant and product concentrations stay constant. According to Le Chatelier's principle, imposing a stress on an equilibrium shifts the system in the direction that partially counteracts that stress. In the Haber-Bosch reactor (4 moles of gas converting exothermically to 2 moles of NH3 gas plus 92 kJ), raising pressure from 100 atm to 300 atm drives the mixture toward fewer gas moles—lifting NH3 yield from 25% to 47% at 400 °C—while raising temperature from 400 °C to 500 °C adds heat to an exothermic process and shifts equilibrium backward (yield drops from 47% to 26%). Real chemical engineers also continuously condense out liquid NH3 to pull equilibrium forward while using an iron catalyst to speed attainment of equilibrium at moderate temperature.",
    guided: {
      prompt:
        "Examine the Haber-Bosch Equilibrium Dataset. Why does increasing reactor pressure from 100 atm to 300 atm at 400 °C increase the equilibrium ammonia yield from 25% to 47%?",
      choices: [
        "Higher pressure fuses extra nitrogen protons directly into hydrogen nuclei to build ammonia molecules",
        "Higher pressure shifts equilibrium toward fewer gas moles (4 mol N2 + H2 -> 2 mol NH3)",
        "Higher pressure permanently blocks the reverse decomposition step so NH3 can never break down again",
      ],
      correct: 1,
      hint: "Count the total gas moles on the reactant side (1 N2 + 3 H2 = 4) versus the product side (2 NH3).",
    },
    practice: {
      prompt:
        "Why did adding an iron-oxide catalyst at 400 °C and 300 atm leave the equilibrium yield fixed at 47% NH3 instead of raising it to 75%?",
      choices: [
        "A catalyst lowers Ea equally in both directions, reaching equilibrium sooner without shifting its position",
        "The solid iron-oxide catalyst reacted permanently with incoming nitrogen gas before ammonia formed",
        "Heterogeneous metal catalysts alter rates solely in endothermic reactors and never affect exothermic mixtures",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each imposed change on the Haber-Bosch equilibrium (N2 + 3 H2 <=> 2 NH3 + 92 kJ) to its resulting equilibrium response.",
      pairs: [
        ["Raise pressure from 100 atm to 300 atm", "Shifts forward toward 2 gas moles, raising NH3 yield"],
        ["Raise temperature from 400 °C to 500 °C", "Shifts reverse to absorb added heat, lowering NH3 yield"],
        ["Liquefy and remove NH3 product continuously", "Shifts forward to replenish removed product"],
        ["Introduce iron-oxide catalyst surface", "Accelerates both directions equally; equilibrium % stays unchanged"],
      ],
    },
    check: {
      prompt:
        "Even though lowering temperature from 400 °C down to 100 °C would push the theoretical equilibrium yield of NH3 above 80%, industrial plants run near 400–450 °C with a catalyst. What engineering trade-off explains this design refinement?",
      choices: [
        "Gaseous ammonia freezes into solid nitrogen crystals inside steel reactor pipes below 350 °C",
        "At 100 °C kinetics are far too sluggish, so 400–450 °C plus catalyst and condensation balances rate and yield",
        "Heating above 400 °C is required solely to flip an exothermic synthesis into an endothermic equilibrium",
      ],
      correct: 1,
    },
    reteach:
      "Treat a reversible system at equilibrium like a balanced seesaw trying to push back against any disturbance. Add heat to an exothermic reaction (where heat sits on the product side) and it shifts backward to soak up that heat; squeeze gas into tighter pressure and it shifts toward whichever side holds fewer gas moles; siphon product off continuously and it runs forward to refill the deficit. And never confuse a catalyst with a Le Chatelier shift—a catalyst greases the hinges of both directions equally so you reach the same equilibrium balance sooner.",
    transfer: {
      setting: "reversible smog-gas lab tube",
      prompt:
        "A sealed glass ampoule holds the endothermic equilibrium N2O4(g, colorless) + 58 kJ <=> 2 NO2(g, dark brown). When a student places the ampoule in a 70 °C hot-water bath, the gas turns visibly darker brown. Which condition change would shift the ampoule back toward pale colorless N2O4?",
      choices: [
        "Heating the ampoule further to 95 °C while expanding the sealed glass container volume",
        "Inserting a solid platinum catalyst wire inside the hot glass ampoule held at 70 °C",
        "Cooling the ampoule in ice water or compressing volume to favor 1 mol colorless N2O4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Chemical engineers synthesize methanol via CO(g) + 2 H2(g) <=> CH3OH(g) + 91 kJ (3 mol gas -> 1 mol gas, exothermic). Current plant operation at 300 °C and 50 atm achieves only 18% conversion per pass. Which combination of changes is grounded in equilibrium principles to increase methanol production?",
      choices: [
        "Raise pressure (favoring 1 mol product), condense out liquid CH3OH continuously, and recycle unreacted feed",
        "Raise reactor temperature to 700 °C and cut vessel pressure to 5 atm so methanol forms more completely",
        "Cut H2 inlet feed in half while injecting extra vaporized CH3OH back into the high-pressure reactor inlet",
      ],
      correct: 0,
      rubric: {
        what: "Refine chemical-system designs by predicting equilibrium shifts from changes in temperature, pressure, concentration, and catalyst use",
        notYet: "Predicts a catalyst shifts equilibrium yield or reverses pressure/temperature directions for exothermic versus endothermic reactions.",
        partly: "Predicts one Le Chatelier shift accurately, needing one cue to balance yield versus kinetics or apply gas-mole and enthalpy counts simultaneously.",
        yes: "Accurately specifies temperature, pressure, and product-removal refinements using Le Chatelier's principle while properly distinguishing kinetic catalyst roles.",
      },
    },
  },

  "ngss.hs-ps1-7": {
    materials: "molar-mass stoichiometry ledger, balanced-equation atom-count grid, and sealed-flask balance log",
    stimulus:
      "Stoichiometric Atom & Mass Conservation Verification Ledger\nMolar Masses: Fe = 55.85 | O = 16.00 | C = 12.01 | Al = 27.00 | Na = 22.99 | H = 1.01 g/mol\nReaction A — Blast-Furnace Iron Reduction: Fe2O3(s) + 3 CO(g) -> 2 Fe(l) + 3 CO2(g)\n  Reactant Mass: 1 mol Fe2O3 (159.70 g) + 3 mol CO (3 x 28.01 = 84.03 g) = 243.73 g\n  Product Mass:  2 mol Fe (111.70 g) + 3 mol CO2 (3 x 44.01 = 132.03 g) = 243.73 g\n  Atom Ledger:   Reactants = 2 Fe, 6 O, 3 C  |  Products = 2 Fe, 6 O, 3 C\nReaction B — Baking Soda & Vinegar Mass Trial (0.100 mol NaHCO3 = 8.40 g + 60.00 g vinegar = 68.40 g initial):\n  Sealed Flask Final Mass = 68.40 g  |  Open Beaker Final Mass = 64.00 g  |  Difference = 4.40 g = 0.100 mol CO2(g) escaped.",
    teach:
      "In every chemical reaction, atoms are neither created nor destroyed—they are merely rearranged into new molecules, so total mass stays mathematically identical before and after reaction. Balanced chemical equations express this conservation directly through stoichiometric coefficients: in blast-furnace smelting (Fe2O3 + 3 CO -> 2 Fe + 3 CO2), both sides hold exactly 2 iron atoms, 6 oxygen atoms, and 3 carbon atoms, and converting moles via molar masses confirms that 159.70 g + 84.03 g = 243.73 g of reactants yields 111.70 g + 132.03 g = 243.73 g of products. Whenever an open-beaker balance reading appears to drop—as when 68.40 g of baking soda and vinegar falls to 64.00 g—stoichiometry accounts for the exact 4.40 g (0.100 mol) of invisible CO2 gas that drifted out into room air.",
    guided: {
      prompt:
        "Inspect Reaction B in the Conservation Ledger. Why did the open beaker lose 4.40 g while the sealed flask remained at 68.40 g, and what proves mass was still conserved?",
      choices: [
        "Vinegar converts solid sodium atoms into massless infrared heat whenever room air touches the open surface",
        "The sealed flask sucked in 4.40 g of room air through its glass walls to replace destroyed baking soda",
        "Reacting 0.100 mol NaHCO3 evolved 0.100 mol (4.40 g) of CO2 gas, which vented only from the open beaker",
      ],
      correct: 2,
      hint: "Compare the molar mass of CO2 (44.01 g/mol) multiplied by 0.100 mol against the 68.40 g - 64.00 g mass difference.",
    },
    practice: {
      prompt:
        "Aluminum oxidizes according to 4 Al + 3 O2 -> 2 Al2O3 (molar masses: Al = 27.0 g/mol, O2 = 32.0 g/mol, Al2O3 = 102.0 g/mol). If 2.0 mol of Al (54.0 g) reacts completely with 1.5 mol of O2 (48.0 g), what mass and mole amount of Al2O3 must form?",
      choices: [
        "2.0 mol Al2O3 totaling 204.0 g, because equation coefficients double product mass relative to solid aluminum",
        "1.0 mol Al2O3 totaling 102.0 g, matching 54.0 g + 48.0 g and conserving 2 mol Al and 3 mol O",
        "1.5 mol Al2O3 totaling 153.0 g, because the oxygen mole input directly sets the oxide product mole count",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mathematical stoichiometry representation to the conservation property it verifies.",
      pairs: [
        ["Fe2O3 + 3 CO -> 2 Fe + 3 CO2 (2 Fe, 6 O, 3 C each side)", "Element-by-element atom conservation in balanced equation"],
        ["159.70 g + 84.03 g = 111.70 g + 132.03 g = 243.73 g", "Total macroscopic mass conservation via molar masses"],
        ["68.40 g sealed vs 64.00 g open (+4.40 g CO2 escaped)", "Closed-system accounting for gaseous product mass"],
        ["1 mol Fe2O3 : 2 mol Fe mole ratio", "Proportional scaling between reactant input and expected metal yield"],
      ],
    },
    check: {
      prompt:
        "A student balances methane combustion as CH4 + O2 -> CO2 + H2O and claims mass is conserved because 1 carbon atom appears on each side. What mathematical error breaks conservation in that unbalanced equation?",
      choices: [
        "Carbon atoms carry double the atomic mass of oxygen atoms, making 1 carbon equivalent to 2 oxygen atoms",
        "Water molecules produced in high-temperature combustion always bind three hydrogen atoms per oxygen atom",
        "Reactants have 4 H, 2 O (48.0 g/mol) vs products 2 H, 3 O (62.0 g/mol); balancing requires 2 O2 and 2 H2O",
      ],
      correct: 2,
    },
    reteach:
      "Think of a balanced chemical equation as an exact molecular recipe audited by weight. First verify the atom inventory column by column (coefficients multiply every atom inside a formula; never alter chemical subscripts just to make numbers match). Second convert moles to grams using periodic-table molar masses: the total grams entering must equal the total grams exiting to the decimal place. If a real lab balance shows a mass gain (like rusting iron pulling O2 from air) or a mass loss (like fizzing vinegar venting CO2), track the unseen gas crossing the open-system boundary.",
    transfer: {
      setting: "steel-mill ore-yield accounting",
      prompt:
        "Using Reaction A (Fe2O3 + 3 CO -> 2 Fe + 3 CO2), a foundry feeds 10.0 mol of Fe2O3 (1,597.0 g) with excess CO gas (30.0 mol = 840.3 g) into a furnace. Assuming complete reaction, what exact masses of molten iron and CO2 gas exit the furnace?",
      choices: [
        "1,117.0 g Fe (20.0 mol) and 1,320.3 g CO2 (30.0 mol), summing exactly to the 2,437.3 g input",
        "558.5 g Fe (10.0 mol) and 440.1 g CO2 (10.0 mol), because half of the ore mass converts into furnace heat",
        "1,597.0 g Fe and 840.3 g CO2, because each entering reactant transforms directly into one equal-mass output",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student heats 12.00 g of bright steel wool (Fe) in an open crucible until it turns into dark iron oxide (Fe2O3) weighing 17.16 g and concludes 'heating created 5.16 g of new matter.' Which mathematical argument refutes that claim and verifies conservation of mass?",
      choices: [
        "The porcelain crucible absorbed 5.16 g of flame heat weight from the Bunsen burner, raising the scale reading",
        "Airborne O2 reacted via 4 Fe + 3 O2 -> 2 Fe2O3: 12.00 g Fe (0.215 mol) bonded 5.16 g O2 (0.161 mol) = 17.16 g",
        "Heating in open air doubles iron's atomic number, making every iron atom 43% heavier without adding oxygen",
      ],
      correct: 1,
      rubric: {
        what: "Use balanced chemical equations, mole ratios, and molar-mass calculations to demonstrate conservation of atoms and mass",
        notYet: "Alters formula subscripts to balance equations or attributes open-system mass changes to matter creation or destruction.",
        partly: "Balances atom counts accurately, needing one cue to convert moles to grams or account for gas entering or leaving an open vessel.",
        yes: "Uses balanced equations, mole ratios, and molar-mass sums mathematically to prove atom and mass conservation in both closed and open systems.",
      },
    },
  },

  "ngss.hs-ps1-8": {
    materials: "isotope notation cards (A/Z), fission-fusion-decay diagram board, and nuclear vs chemical energy scale",
    stimulus:
      "Nuclear Composition Transformation & Energy Release Reference Model\nConservation Law in Nuclear Processes: Total Mass Number (A = protons + neutrons) and Total Charge (Z = atomic number) are conserved across every reaction, though element identities change.\n1. Alpha Decay:   238_92 U  ->  234_90 Th  +  4_2 He (alpha particle)   [A: 238 = 234 + 4 | Z: 92 = 90 + 2]\n2. Beta-Minus Decay: 14_6 C  ->  14_7 N  +  0_-1 e  +  antineutrino    [Neutron -> proton + electron; A: 14 = 14 + 0 | Z: 6 = 7 + (-1)]\n3. Induced Fission: 235_92 U + 1_0 n -> 141_56 Ba + 92_36 Kr + 3 (1_0 n)  [A: 236 = 141 + 92 + 3 | Z: 92 = 56 + 36 + 0 | ~200 MeV/event]\n4. Tokamak D-T Fusion: 2_1 H + 3_1 H -> 4_2 He + 1_0 n  [A: 5 = 4 + 1 | Z: 2 = 2 + 0 | ~17.6 MeV/event ≈ 1.7 x 10^9 kJ/mol]\nEnergy Scale Contrast: Combustion of 1 mol CH4 releases ~802 kJ (rearranging valence electrons), whereas D-T fusion of 1 mol releases ~1.7 x 10^9 kJ (~2 million times greater via nuclear binding-energy mass conversion E = mc^2).",
    teach:
      "Unlike chemical reactions—which rearrange outer valence electrons while leaving every atomic nucleus untouched—nuclear processes alter the protons and neutrons inside the nucleus itself, transmuting one element into another and releasing millions of times more energy per mole. Yet strict conservation rules still govern every nuclear model: the sum of mass numbers (total nucleons, A) and the sum of nuclear charges (Z) stay identical before and after the change. In alpha decay, heavy uranium-238 sheds a 4_2 He nucleus to become thorium-234; in beta-minus decay, a neutron inside carbon-14 converts into a proton plus an emitted electron (0_-1 e), raising Z from 6 to 7 (nitrogen-14) while keeping A = 14; in fission, a heavy U-235 nucleus splits into lighter daughters plus 3 neutrons; and in tokamak fusion, deuterium and tritium fuse into helium-4 plus a neutron.",
    guided: {
      prompt:
        "Inspect the Induced Fission equation in the Reference Model (235_92 U + 1_0 n -> 141_56 Ba + 92_36 Kr + ? neutrons). How do nucleon and charge conservation confirm that exactly 3 free neutrons are emitted?",
      choices: [
        "Inputs total A = 236, Z = 92; Ba (141, 56) + Kr (92, 36) total A = 233, Z = 92, leaving 3 neutrons (1_0 n)",
        "Uranium-235 splits into three equal barium fragments that each emit one positively charged proton during recoil",
        "Induced fission converts 3 nuclear protons directly into 3 outer valence electrons to conserve orbital shells",
      ],
      correct: 0,
      hint: "Add the top mass numbers (235 + 1 vs 141 + 92) and bottom atomic numbers (92 + 0 vs 56 + 36) to find what remains.",
    },
    practice: {
      prompt:
        "Radium-226 (226_88 Ra) undergoes alpha decay, emitting a 4_2 He nucleus. Using nucleon and charge conservation, what daughter isotope forms?",
      choices: [
        "Actinium-226 (226_89 Ac), because alpha emission converts one internal neutron into an extra nuclear proton",
        "Radon-222 (222_86 Rn), because emitting 4_2 He drops mass number by 4 (222) and atomic number by 2 (86)",
        "Radium-224 (224_88 Ra), because alpha decay removes only two neutral neutrons without changing element identity",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each nuclear process to the change in nuclear composition that defines it.",
      pairs: [
        ["Alpha decay (e.g., 238_92 U -> 234_90 Th + 4_2 He)", "Nucleus ejects 2 protons and 2 neutrons (A drops by 4, Z drops by 2)"],
        ["Beta-minus decay (e.g., 14_6 C -> 14_7 N + 0_-1 e)", "Neutron transforms into proton + emitted electron (A constant, Z rises by 1)"],
        ["Nuclear fission (e.g., U-235 + neutron -> Ba + Kr + 3 n)", "Heavy nucleus splits into two mid-mass nuclei plus extra neutrons"],
        ["Nuclear fusion (e.g., 2_1 H + 3_1 H -> 4_2 He + n)", "Two light nuclei combine into a heavier, more tightly bound nucleus"],
      ],
    },
    check: {
      prompt:
        "Why does fusing 1 mole of deuterium and tritium release ~1.7 x 10^9 kJ whereas burning 1 mole of methane releases only ~802 kJ?",
      choices: [
        "Tokamak fusion manufactures millions of brand-new protons and neutrons from empty vacuum inside the vessel",
        "Methane combustion leaves nuclear mass completely unconserved while fusion adds three extra electron shells",
        "Nuclear binding-energy mass conversion (E = mc^2) releases millions of times more energy than valence bonds",
      ],
      correct: 2,
    },
    reteach:
      "Always check nuclear equations with two simple arithmetic sums: top numbers (A, total protons + neutrons) must balance left and right, and bottom numbers (Z, total electrical charge) must balance left and right. Remember how beta-minus decay works without losing a nucleon: one neutral neutron turns into one positive proton plus one negative electron (0 = +1 + -1), so total A stays flat while Z steps up by 1 into the next element on the periodic table. Meanwhile, fission splits heavy unstable nuclei (like U-235) and fusion merges light nuclei (like H-2 and H-3), both moving toward tighter nuclear binding energy and releasing immense energy per mole.",
    transfer: {
      setting: "nuclear-medicine isotope decay",
      prompt:
        "Medical clinics use iodine-131 (131_53 I), which undergoes beta-minus decay (emitting 0_-1 e) to treat overactive thyroid tissue. What stable daughter nucleus is produced after beta-minus emission?",
      choices: [
        "Xenon-131 (131_54 Xe), because mass number stays 131 while charge balances 53 = 54 + (-1)",
        "Tellurium-131 (131_52 Te), because ejecting a negative beta electron drops nuclear proton count from 53 to 52",
        "Antimony-127 (127_51 Sb), because beta-minus decay always removes two protons and two neutrons together",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a controlled nuclear power plant, uranium-235 fission releases 3 fast neutrons per event, yet plant engineers insert boron control rods that absorb excess neutrons so that on average exactly 1 neutron triggers another fission. Which model statement explains both nuclear conservation and energy-scale control here?",
      choices: [
        "Boron rods halt nucleon conservation so U-235 releases energy cleanly without leaving Ba or Kr daughter isotopes",
        "Boron rods shift uranium fission into ordinary chemical combustion releasing only 802 kJ per mole of fuel",
        "Fission conserves A = 236 and Z = 92 (~200 MeV/event); absorbing 2 of 3 neutrons holds a steady 1-to-1 chain",
      ],
      correct: 2,
      rubric: {
        what: "Model changes in nuclear composition (A and Z conservation) and energy-scale release across fission, fusion, and radioactive decay",
        notYet: "Treats nuclear reactions as chemical electron-sharing changes or leaves total nucleon count (A) and charge (Z) unbalanced.",
        partly: "Balances one decay or fission equation accurately, needing one cue to contrast fission/fusion/beta decay or nuclear versus chemical energy scales.",
        yes: "Accurately models nucleon and charge conservation across alpha, beta, fission, and fusion processes and explains why nuclear energy releases dwarf chemical reactions.",
      },
    },
  },

  // =========================================================================
  // PHYSICS — MOMENTUM, FORCES, FIELDS, ENERGY, WAVES & RADIATION (13 skills)
  // =========================================================================

  "ngss.hs-ps2-2": {
    materials: "low-friction air-track photogate dataset, signed velocity vector arrows, and momentum ledger sheet",
    stimulus:
      "Low-Friction Horizontal Air-Track Collision Dataset (Positive = Right +, Negative = Left -)\nMomentum Formula: p = m * v (kg*m/s) | Closed-System Conservation: p_total,initial = p_total,final (when net external force = 0)\nTrial 1 (Completely Inelastic Coupling): Cart A (1.5 kg, +4.0 m/s) collides and locks onto stationary Cart B (2.5 kg, 0.0 m/s).\n  p_initial = (1.5)(+4.0) + (2.5)(0) = +6.0 kg*m/s | Combined mass = 4.0 kg -> v_final = +6.0 / 4.0 = +1.5 m/s.\nTrial 2 (Head-On Rebound): Cart C (2.0 kg, +3.0 m/s) collides with Cart D (1.0 kg, -3.0 m/s).\n  p_initial = (2.0)(+3.0) + (1.0)(-3.0) = +6.0 - 3.0 = +3.0 kg*m/s | Measured after impact: Cart C moves at +0.5 m/s.\nTrial 3 (Spring Recoil From Rest): Cart E (0.8 kg) and Cart F (1.6 kg) start locked at rest (p_total = 0.0 kg*m/s). Internal spring fires Cart E at -3.0 m/s.",
    teach:
      "Whenever a system of interacting objects experiences zero net external force—such as gliders on a level, low-friction air track—the vector sum of their momenta (p = m * v) stays strictly identical before and after any collision or internal push. Because momentum is a signed vector, direction matters: in Trial 2, Cart C carries +6.0 kg*m/s rightward while Cart D carries -3.0 kg*m/s leftward, giving a combined system momentum of +3.0 kg*m/s rather than 9.0 kg*m/s. Even when two carts stick together and lose mechanical kinetic energy as sound and heat (Trial 1), total momentum stays conserved at +6.0 kg*m/s, allowing you to solve immediately for the coupled speed (+1.5 m/s). Internal forces obey Newton's Third Law—equal and opposite impulses between the two carts always cancel inside the system total.",
    guided: {
      prompt:
        "Use Trial 2 in the Air-Track Dataset (p_total = +3.0 kg*m/s; Cart C of mass 2.0 kg moves at +0.5 m/s after collision). What must be the post-collision velocity of Cart D (mass 1.0 kg)?",
      choices: [
        "+3.0 m/s, because Cart D absorbs all incoming rightward momentum carried by Cart C before impact",
        "+2.0 m/s, because Cart C keeps +1.0 kg*m/s, leaving +2.0 kg*m/s for the 1.0 kg Cart D",
        "-2.0 m/s, because lighter gliders must always rebound leftward after colliding with heavier gliders",
      ],
      correct: 1,
      hint: "Compute Cart C's final momentum (2.0 kg x +0.5 m/s = +1.0 kg*m/s), subtract from total +3.0 kg*m/s, and divide by Cart D's 1.0 kg mass.",
    },
    practice: {
      prompt:
        "In Trial 3 (Spring Recoil From Rest), Cart E (0.8 kg) launches leftward at -3.0 m/s when the internal latch releases. What velocity must Cart F (1.6 kg) acquire to conserve total system momentum?",
      choices: [
        "+1.5 m/s rightward, because Cart F must carry +2.4 kg*m/s across 1.6 kg to cancel -2.4 kg*m/s",
        "+3.0 m/s rightward, because a released spring launches both carts at identical speeds regardless of mass",
        "-1.5 m/s leftward, because both carts must glide in the same negative direction after the latch opens",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each air-track collision scenario to the total signed momentum of the two-cart system.",
      pairs: [
        ["1.5 kg at +4.0 m/s and 2.5 kg at 0.0 m/s", "+6.0 kg*m/s"],
        ["2.0 kg at +3.0 m/s and 1.0 kg at -3.0 m/s", "+3.0 kg*m/s"],
        ["0.8 kg at -3.0 m/s and 1.6 kg at +1.5 m/s", "0.0 kg*m/s"],
        ["2.0 kg at -4.0 m/s and 1.0 kg at +2.0 m/s", "-6.0 kg*m/s"],
      ],
    },
    check: {
      prompt:
        "Suppose students run Trial 1 with the air blower turned OFF so heavy sliding friction acts from the track on both carts during the crash. Why does the two-cart system's measured final momentum fall below +6.0 kg*m/s?",
      choices: [
        "Conservation of momentum stops holding in mechanics whenever two carts lock together inelastically",
        "Cart B loses inertial mass during the crash whenever it scrapes against a dry aluminum rail",
        "Track friction acts as an external force, transferring momentum from the carts into the table and Earth",
      ],
      correct: 2,
    },
    reteach:
      "Momentum conservation is a directional bank account: pick one axis as positive (right = +) and the opposite as negative (left = -), multiply each object's mass by its signed velocity, and add them up. Before impact, add every object; after impact, the total must hit that exact same signed number as long as no outside force like friction or a hand pushes the system. Notice that a heavier cart moving at half the speed carries the exact same magnitude of momentum as a half-mass cart moving at full speed—just like 1.6 kg at +1.5 m/s exactly cancels 0.8 kg at -3.0 m/s.",
    transfer: {
      setting: "orbital spacecraft docking maneuver",
      prompt:
        "In deep space far from external drag, a 1,200 kg cargo capsule drifting at +0.60 m/s docks and latches onto a stationary 2,400 kg space-station module (0.0 m/s). What is the shared drift velocity of the joined 3,600 kg pair immediately after docking?",
      choices: [
        "+0.30 m/s, because latching two orbital spacecraft together always divides initial velocity in half",
        "+0.20 m/s, because conserved +720 kg*m/s divides across the combined 3,600 kg mass",
        "0.0 m/s, because docking onto a heavier stationary space station instantly zeroes all orbital momentum",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a frictionless ice rink, a 60 kg skater holding a 4.0 kg medicine ball stands at rest and pushes the ball horizontally forward at +6.0 m/s. Which mathematical solution correctly tracks total momentum and predicts the skater's recoil?",
      choices: [
        "Total p stays 0 kg*m/s; the ball gains +24 kg*m/s, so the 60 kg skater recoils at -0.40 m/s",
        "Total p rises to +24 kg*m/s; because the skater is heavier, the skater glides forward at +0.40 m/s",
        "Total p stays 0 kg*m/s; the skater recoils backward at -6.0 m/s to match the ball's exact speed",
      ],
      correct: 0,
      rubric: {
        what: "Use signed vector momentum calculations (p = mv) to demonstrate total momentum conservation in isolated 1D systems",
        notYet: "Adds scalar speeds without direction signs or equates object velocities rather than total m*v products after impact.",
        partly: "Computes individual m*v products accurately, needing one cue to keep velocity signs consistent or solve for unknown final velocity.",
        yes: "Accurately applies signed 1D momentum conservation across coupling, rebound, and recoil systems and identifies external-force conditions.",
      },
    },
  },

  "ngss.hs-ps2-3": {
    materials: "sled-crash force-time sensor graphs, honeycomb crush-zone prototypes, and impulse worksheet",
    stimulus:
      "Crash-Barrier Force-Minimization Engineering Trials (Standard Payload: m = 2.0 kg | Impact Speed = 6.0 m/s -> Full Stop 0.0 m/s)\nImpulse-Momentum Relation: F_avg * Δt = Δp = m * (v_f - v_i)  |  Required Magnitude of Impulse to Stop: |Δp| = (2.0 kg)(6.0 m/s) = 12.0 N*s\nPrototype 1 (Rigid Aluminum Bumper): Stopping duration Δt = 0.010 s | Average Force F_avg = 12.0 / 0.010 = 1,200 N | Payload Egg = Shattered\nPrototype 2 (Single-Layer Dense Foam): Stopping duration Δt = 0.040 s | Average Force F_avg = 12.0 / 0.040 = 300 N | Payload Egg = Cracked\nPrototype 3 (Paper Honeycomb Crush Tube + Staged Cushion): Stopping duration Δt = 0.120 s | Average Force F_avg = 12.0 / 0.120 = 100 N | Payload Egg = Intact\nPrototype 4 (Bouncy Elastic Rubber Bumper): Payload rebounds backward at -4.0 m/s over Δt = 0.025 s | |Δp| = 2.0*(6.0 - (-4.0)) = 20.0 N*s | F_avg = 800 N | Payload Egg = Shattered",
    teach:
      "Minimizing crash force on a fragile payload or human passenger does NOT change the momentum drop required to come to a stop—instead, protective engineering controls the impulse-momentum equation F_avg * Δt = Δp by stretching out the stopping time Δt and preventing rebound. In our sled trials, every stopping prototype must remove the exact same 12.0 N*s of momentum from the 2.0 kg payload arriving at 6.0 m/s. Extending stopping duration twelve-fold—from 0.010 s on rigid aluminum to 0.120 s using a collapsible honeycomb crush tube—cuts average impact force twelve-fold, from a destructive 1,200 N down to a survivable 100 N. Crucially, Prototype 4 reveals why springy elastic bumpers backfire: bouncing the sled backward at -4.0 m/s inflates total momentum change from 12.0 to 20.0 N*s, driving force up to 800 N.",
    guided: {
      prompt:
        "Inspect Prototypes 1, 2, and 3 in the Crash-Barrier Engineering Trials. Why did Prototype 3 lower average impact force to 100 N even though all three prototypes stopped the exact same 2.0 kg payload from 6.0 m/s?",
      choices: [
        "Prototype 3 cut the sled's incoming momentum from 12.0 N*s down to 1.0 N*s right before contact",
        "Prototype 3 removed gravitational mass from the egg payload throughout the 0.120 s stopping phase",
        "With Δp fixed at 12.0 N*s, stretching Δt twelve-fold (0.010 -> 0.120 s) cut F_avg to one-twelfth",
      ],
      correct: 2,
      hint: "Compare |Δp| (12.0 N*s) and stopping time Δt across Prototypes 1, 2, and 3 using F_avg = Δp / Δt.",
    },
    practice: {
      prompt:
        "A student suggests lining the barrier with thick bouncy rubber (Prototype 4) thinking 'soft rubber always protects better.' Using the dataset, why did Prototype 4 deliver 800 N—more than double Prototype 2's 300 N?",
      choices: [
        "Elastic rubber cancels sled velocity to zero instantly without absorbing any mechanical kinetic energy",
        "Rebounding at -4.0 m/s boosted |Δp| to 20.0 N*s over just 0.025 s, driving average force higher",
        "Thick bouncy rubber bumpers always double the inertial mass of any colliding sled during impact",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world impact-safety feature to the physical mechanism it uses in the impulse-momentum model (F * Δt = Δp).",
      pairs: [
        ["Automotive front crumple zone", "Deforms plastically to lengthen Δt and dissipate kinetic energy without rebound"],
        ["Inflating steering-wheel airbag", "Increases deceleration distance and Δt while spreading force across a wider chest area"],
        ["Crushable EPS foam bicycle helmet liner", "Crushes irreversibly to extend head stopping interval instead of bouncing elastically"],
        ["Bending knees while landing from a jump", "Lengthens center-of-mass stopping time Δt to reduce peak joint force"],
      ],
    },
    check: {
      prompt:
        "An engineering team revises Prototype 2 (foam, Δt = 0.040 s, F_avg = 300 N) under a strict maximum-force constraint of <= 150 N for the same 12.0 N*s crash. What minimum stopping duration Δt must their revised crumple structure achieve?",
      choices: [
        "At least 0.080 s, because 12.0 N*s / 150 N = 0.080 s cuts average force in half",
        "At most 0.020 s, because halving stopping duration lowers the peak sensor force by exactly half",
        "Exactly 0.040 s, because switching foam density cuts average force without changing stopping duration",
      ],
      correct: 0,
    },
    reteach:
      "Think of impulse (F * Δt) as a fixed area under a Force-versus-Time curve equal to the required momentum change Δp. You can deliver 12.0 N*s as a tall, skinny, lethal spike (1,200 N for 0.010 s) OR as a low, wide, gentle hill (100 N for 0.120 s). That is why good crash engineers design structures that crush progressively and stay crushed—stretching Δt as long as size limits allow while avoiding elastic bounce that makes |Δp| even bigger.",
    transfer: {
      setting: "fragile drone parcel drop-box",
      prompt:
        "Engineers design a drop-delivery crate for a 1.5 kg medical vial hitting pavement at 8.0 m/s (|Δp| = 12.0 N*s). Prototype X uses stiff cardboard (Δt = 0.015 s, F_avg = 800 N, vial shatters at >250 N). Which revision best satisfies both the <=250 N safety cap and a 12 cm box-thickness constraint?",
      choices: [
        "Replace cardboard walls with rigid hardened steel plates so the crate never dents upon hitting pavement",
        "Mount a stiff coiled steel spring beneath the vial so it bounces upward at 7.0 m/s upon landing",
        "Pack the 12 cm base with crushable corrugated cells yielding over >=0.060 s (F_avg <= 200 N, no bounce)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a force-sensor oscilloscope, Barrier Alpha shows a narrow peak of 960 N lasting 0.015 s while Barrier Beta shows a broad plateau of 180 N lasting 0.080 s during identical sled impacts. Which quantitative evaluation compares their impulse and safety performance accurately?",
      choices: [
        "Barrier Alpha exerted far more total impulse than Barrier Beta because a 960 N peak exceeds 180 N",
        "Both delivered the exact same 14.4 N*s impulse, while Beta cut force over five-fold via 0.080 s Δt",
        "Barrier Beta absorbed only one-fifth of sled momentum, leaving four-fifths conserved as forward velocity",
      ],
      correct: 1,
      rubric: {
        what: "Design, evaluate, and refine collision-protection devices using impulse-momentum mathematics (F*Δt = Δp) and force-time sensor evidence",
        notYet: "Assumes protective padding reduces total momentum change or chooses rigid/rebounding materials that shorten Δt or enlarge |Δp|.",
        partly: "Identifies longer stopping time as helpful, needing one cue to compute F_avg = Δp/Δt or explain why elastic rebound increases impulse.",
        yes: "Uses F*Δt = Δp calculations and force-time data to refine crushable non-rebounding designs that meet quantitative peak-force constraints.",
      },
    },
  },

  "ngss.hs-ps2-4": {
    materials: "Newton gravitation and Coulomb law formula cards, inverse-square scaling grid, and scientific calculator",
    stimulus:
      "Inverse-Square Field Force Comparison Matrix\nNewton's Law of Universal Gravitation: F_g = G * (m1 * m2) / r^2   [G = 6.67 x 10^-11 N*m^2/kg^2 | Always Attractive]\nCoulomb's Electrostatic Law:           F_e = k * |q1 * q2| / r^2   [k = 8.99 x 10^9 N*m^2/C^2  | Opposite Attract, Like Repel]\nMeasured Lab System 1 (Charged Spheres): q1 = +4.0 uC (+4.0 x 10^-6 C), q2 = -6.0 uC (-6.0 x 10^-6 C), separation r = 0.30 m.\n  F_e = (8.99 x 10^9)(4.0 x 10^-6)(6.0 x 10^-6) / (0.30)^2 = 0.21576 / 0.09 = 2.40 N (Attractive).\nMeasured Orbital System 2 (Weather Satellite): 500 kg satellite at orbital radius r = 1 R experiences F_g = 3,600 N toward planet center.\nAtomic-Scale Ratio (Hydrogen Proton & Electron): F_e / F_g ≈ 2.3 x 10^39 (electrostatic force overwhelmingly dominates atoms, whereas gravity dominates electrically neutral planets and stars).",
    teach:
      "Newton's law of universal gravitation and Coulomb's law share the exact same mathematical architecture: force magnitude grows directly with the product of the two interacting properties (masses m1*m2 or charges |q1*q2|) and falls off with the square of center-to-center distance (1 / r^2). Because of that inverse-square denominator, doubling the distance between our +4.0 uC and -6.0 uC spheres from 0.30 m to 0.60 m cuts the 2.40 N electrostatic force to one-quarter (0.60 N), and tripling a satellite's orbital radius from R to 3R drops its 3,600 N gravitational pull to one-ninth (400 N). Despite sharing this geometry, two physical contrasts separate them: mass is always positive so gravity only attracts, whereas electric charge comes in positive and negative signs enabling both attraction and repulsion—and Coulomb's constant makes electric forces roughly 10^39 times stronger than gravity at atomic scales.",
    guided: {
      prompt:
        "In Measured Lab System 1, the two spheres (+4.0 uC and -6.0 uC) exert 2.40 N of attractive force at r = 0.30 m. What force magnitude and direction act if their separation doubles to r = 0.60 m while charges stay unchanged?",
      choices: [
        "0.60 N attractive, because doubling r multiplies r^2 by 4 (2.40 / 4 = 0.60 N) with opposite signs",
        "1.20 N attractive, because doubling center-to-center distance cuts an inverse-square force in half",
        "0.60 N repulsive, because widening separation between opposite charges flips Coulomb attraction outward",
      ],
      correct: 0,
      hint: "Substitute 2r into the denominator (2r)^2 = 4r^2 and check whether the signs (+4.0 uC and -6.0 uC) changed.",
    },
    practice: {
      prompt:
        "In Measured Orbital System 2, the 500 kg satellite feels F_g = 3,600 N at orbital radius r = R. If thrusters move it to a higher orbit at r = 3R, what gravitational force pulls on the satellite?",
      choices: [
        "1,200 N, because dividing 3,600 N by 3 scales gravitational attraction linearly with orbital radius",
        "10,800 N, because raising orbital altitude triples the planet's gravitational pull on the satellite",
        "400 N, because tripling radius multiplies r^2 by 9, cutting force to 3,600 / 9 = 400 N",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each physical modification on a two-object pair to the resulting multiplier on the force between them.",
      pairs: [
        ["Double charge q1 while keeping q2 and r constant", "Force becomes 2x original magnitude"],
        ["Double both mass m1 and mass m2 at fixed r", "Force becomes 4x original magnitude"],
        ["Cut separation distance r in half (r -> r/2)", "Force becomes 4x original magnitude"],
        ["Flip q2 from -6.0 uC to +6.0 uC at fixed r", "Magnitude stays identical, direction flips from attractive to repulsive"],
      ],
    },
    check: {
      prompt:
        "If Coulomb's electrostatic force between a proton and electron is ~2.3 x 10^39 times stronger than gravity, why does gravity rather than electricity govern the orbits of planets around the Sun?",
      choices: [
        "Electrostatic forces vanish completely beyond Earth's upper atmosphere at altitudes exceeding 100 km",
        "Balanced + and - charges cancel in large neutral bodies, whereas positive masses only add attractively",
        "Universal gravitation follows a 1/r scaling law in space while Coulomb's law weakens as 1/r^4",
      ],
      correct: 1,
    },
    reteach:
      "Both inverse-square laws follow one crisp proportionality rule: F ∝ (property 1 x property 2) / r^2. Whenever a problem changes a numerator variable (mass or charge), multiply the force by that same factor; whenever a problem changes distance r, square the factor and invert it (2x farther = 1/4 force; 3x farther = 1/9 force; half as far = 4x force). Then check direction separately: gravity is strictly inward attraction, while Coulomb's law attracts unlike signs (+ / -) and repels like signs (+ / + or - / -).",
    transfer: {
      setting: "electrostatic precipitator smokestack filter",
      prompt:
        "In a coal-plant electrostatic filter, a fly-ash speck with charge q1 is attracted toward a collector plate charge q2 with force F. Engineers double the ionizer voltage so the speck picks up 2q1 AND halve the plate spacing from d to d/2. By what combined factor does the electrostatic capture force multiply?",
      choices: [
        "8x original force, since doubling q1 gives 2x while halving spacing gives 4x (2 x 4 = 8)",
        "4x original force, since doubling particle charge and halving plate distance each contribute 2x (2 x 2)",
        "1x original force, since doubling the charge numerator cancels halving the distance denominator exactly",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two identical small metal spheres carry charges +4.0 uC and +6.0 uC at r = 0.30 m (repulsive force = 2.40 N). Suppose the +4.0 uC sphere is replaced by a +8.0 uC sphere AND separation is doubled to 0.60 m. What new electrostatic force acts between them?",
      choices: [
        "4.80 N repulsive, because doubling one sphere's charge overrides doubling their center-to-center distance",
        "1.20 N repulsive, because doubling q1 (x2) and doubling r (/4) yield 2.40 x 2/4 with like signs",
        "1.20 N attractive, because separating two positively charged spheres farther apart flips repulsion to attraction",
      ],
      correct: 1,
      rubric: {
        what: "Use mathematical scaling of Newton's law of gravitation and Coulomb's law to predict magnitudes and directions of forces",
        notYet: "Scales force linearly with 1/r instead of 1/r^2 or confuses attractive versus repulsive directions for gravitational and electrostatic pairs.",
        partly: "Applies inverse-square scaling or charge/mass scaling individually, needing one cue to combine simultaneous variable changes or compare planetary vs atomic dominance.",
        yes: "Accurately computes combined mass/charge and inverse-square distance scaling and clearly contrasts gravitational attraction with signed electrostatic forces.",
      },
    },
  },

  "ngss.hs-ps2-5": {
    materials: "Oersted wire-compass bench, 400/800-turn solenoid coils, neodymium bar magnet, and center-zero galvanometer",
    stimulus:
      "Controlled Two-Station Electromagnetism Investigation Log\nStation A — Electric Current Creating a Magnetic Field (50-Turn Copper Coil 2 cm Above Magnetic Compass, DC Power Supply):\n  Trial A1 (0.0 A, circuit open): Compass needle deflection = 0° (points Geographic North)\n  Trial A2 (+1.0 A clockwise): Compass deflects 18° East\n  Trial A3 (+2.0 A clockwise): Compass deflects 34° East\n  Trial A4 (-2.0 A reversed battery leads): Compass deflects 34° West\nStation B — Changing Magnetic Field Creating Electric Current (Solenoid Connected ONLY to Center-Zero Galvanometer — Zero Battery):\n  Trial B1 (Bar magnet held stationary inside 400-turn coil): Induced current = 0.0 mA\n  Trial B2 (Magnet N-pole pushed inward into 400-turn coil): Peak current = +14 mA\n  Trial B3 (Magnet N-pole pulled outward from 400-turn coil): Peak current = -14 mA\n  Trial B4 (Magnet N-pole pushed inward into 800-turn coil at identical motion): Peak current = +28 mA",
    teach:
      "Electricity and magnetism are linked aspects of a single electromagnetic interaction, demonstrated cleanly through two controlled lab stations. At Station A, steady DC electric current flowing through copper wire produces a magnetic field whose strength grows with current (18° deflection at 1.0 A; 34° at 2.0 A) and whose direction reverses when current polarity reverses (34° East vs 34° West). At Station B—with NO battery anywhere in the loop—holding a strong neodymium magnet motionless inside the coil produces exactly 0.0 mA; electric current appears ONLY while the magnetic field threading the coil is actively changing (inward push = +14 mA, outward pull = -14 mA), and doubling coil loops from 400 to 800 doubles induced current to +28 mA (Faraday's law of induction).",
    guided: {
      prompt:
        "Inspect Station B in the Investigation Log. Why did Trial B1 register 0.0 mA even though a powerful neodymium magnet sat right inside the 400-turn copper coil?",
      choices: [
        "Insulated copper loops physically block magnetic field lines whenever no battery sits in series",
        "A center-zero galvanometer deflects solely when bar-magnet North poles face geographic South",
        "A static magnetic field induces zero current; Faraday induction requires changing magnetic flux",
      ],
      correct: 2,
      hint: "Compare the magnet's motion in Trial B1 (held stationary) with Trials B2 and B3 (pushed inward and pulled outward).",
    },
    practice: {
      prompt:
        "In Station A, why did researchers keep coil turn count (50 turns) and coil-to-compass distance (2 cm) fixed across Trials A1 through A4 while varying only current magnitude and polarity?",
      choices: [
        "Holding turns and spacing constant isolates electric current as the sole driver of compass deflection",
        "Shifting compass distance automatically raises or lowers the battery's internal chemical voltage",
        "Fifty copper loops represent the upper limit that can carry 2.0 A without blocking magnetic fields",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each controlled lab observation to the electromagnetic principle it demonstrates.",
      pairs: [
        ["Reversing DC leads flips compass deflection from 34° East to 34° West", "Magnetic field orientation depends directly on current direction"],
        ["Stationary magnet inside 400-turn coil reads 0.0 mA", "Constant magnetic flux induces zero electromotive force"],
        ["Pulling magnet out yields -14 mA vs pushing in yields +14 mA", "Direction of induced current opposes the direction of magnetic flux change"],
        ["Doubling turns from 400 to 800 raises induced peak from +14 to +28 mA", "Induced current scales proportionally with number of conducting loops"],
      ],
    },
    check: {
      prompt:
        "A lab group wants to prove that a changing magnetic field—NOT physical friction between the magnet and plastic tube—produced the +14 mA reading in Trial B2. Which control trial best rules out mechanical friction?",
      choices: [
        "Swap out the sensitive galvanometer for an uncalibrated lamp requiring 500 mA before lighting up",
        "Push a matching unmagnetized steel rod through the 400-turn coil and confirm the meter stays 0.0 mA",
        "Wire a 9 V battery across the galvanometer terminals while waving the magnet across the lab room",
      ],
      correct: 1,
    },
    reteach:
      "Keep the two halves of electromagnetism crystal clear by checking the word 'changing.' Going from electricity to magnetism (Station A, an electromagnet): even a steady, constant electric current creates a steady magnetic field around the wire. Going the reverse way from magnetism to electricity (Station B, a generator): a steady magnet sitting still does NOTHING—you must change the magnetic field through the coil by moving the magnet, spinning the coil, or switching an adjacent electromagnet on and off.",
    transfer: {
      setting: "hydroelectric power-plant generator design",
      prompt:
        "Inside a hydroelectric dam, falling river water spins a rotor lined with powerful magnets past stationary copper stator coils. If river flow temporarily pauses and the rotor locks motionless beside the coils, what electrical output leaves the generator?",
      choices: [
        "Full rated alternating current continues steadily because the rotor magnets remain strongly magnetized",
        "Half of normal output continues as smooth direct current until turbine river flow resumes again",
        "Zero electrical output is induced because locked magnets create no changing magnetic flux in coils",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An engineer places Coil 1 (wired to a battery and an on/off switch) right beside Coil 2 (wired solely to a sensitive ammeter) with an iron core bridging both coils. When the switch closes, the ammeter on Coil 2 briefly spikes to +20 mA, drops to 0 mA while the switch stays closed, and spikes to -20 mA when the switch opens. What complete explanation links BOTH halves of electromagnetism here?",
      choices: [
        "Rising and falling current in Coil 1 creates changing magnetic flux inducing ±20 mA; steady current gives 0 mA",
        "Electrons physically jump across the plastic insulation from Coil 1 into Coil 2 whenever switch contacts spark",
        "The iron bridge generates steady 20 mA alternating current only after the battery circuit opens permanently",
      ],
      correct: 0,
      rubric: {
        what: "Design and interpret controlled investigations demonstrating that current generates a magnetic field and a changing magnetic field induces current",
        notYet: "Claims a stationary magnet inside a coil generates continuous current or blurs cause and effect between controlled current and induction trials.",
        partly: "Identifies one electromagnetic direction accurately, needing one cue to specify controlled variables or explain why flux must change to induce current.",
        yes: "Designs valid controlled trials and accurately explains both current-generated magnetic fields and Faraday induction from changing magnetic flux.",
      },
    },
  },

  "ngss.hs-ps2-6": {
    materials: "engineered-materials molecular structure cards, tensile-strength/conductivity table, and polymer-chain models",
    stimulus:
      "Molecular Structure-to-Function Engineered Materials Dossier\n1. Vulcanized Natural Rubber (Tires & Vibration Mounts): Long coiled polyisoprene polymer chains bridged by sparse covalent sulfur cross-links -> stretches reversibly up to 500% and snaps back without chains sliding permanently past one another.\n2. Kevlar Aramid Fiber (Ballistic Armor & Aerospace Cables): Rigid, rod-like aromatic polymer chains aligned parallel and locked side-to-side by dense intermolecular hydrogen-bond networks -> tensile strength ~3,600 MPa (5x steel per unit mass).\n3. Copper Wire Core vs Polypropylene Jacket (Power Cables): Copper atoms share a delocalized sea of mobile valence electrons across a metallic lattice (high electrical conductivity 5.96 x 10^7 S/m, ductile bending); polypropylene holds all valence electrons tightly localized in nonpolar C–C and C–H covalent bonds (electrical insulator ~10^-14 S/m).\n4. PTFE / Teflon Coating vs Cellulose Sponge: Symmetrical nonpolar C–F bonds resist dipole and hydrogen-bond adhesion with water (hydrophobic non-stick barrier); abundant polar -OH groups along cellulose chains hydrogen-bond readily with water (hydrophilic absorbent).",
    teach:
      "Engineers select or invent specialized materials by matching molecular-level bonding and chain architecture directly to a device's macroscopic job. Vulcanized rubber absorbs road shock and rebounds smoothly because sparse sulfur cross-links act like flexible tethers keeping coiled polymer strands from slipping permanently apart, whereas Kevlar achieves five times steel's strength-to-weight ratio by aligning rigid aromatic chains tightly stitched together with thousands of intermolecular hydrogen bonds. In every household power cord, two opposite electronic architectures work side by side: copper's delocalized metallic electron sea conducts current effortlessly while bending without cracking, whereas polypropylene's tightly localized covalent electrons block current from escaping. Even surface chemistry—water beading off nonpolar PTFE versus soaking into polar -OH-rich cellulose—traces directly back to molecular charge distribution.",
    guided: {
      prompt:
        "Inspect Entry 1 in the Materials Dossier. Why does adding sparse sulfur cross-links (vulcanization) turn sticky, permanently stretchable raw rubber sap into resilient tire rubber?",
      choices: [
        "Sulfur atoms turn rubber into a metallic conductor whose free valence electrons absorb highway impacts",
        "Sparse sulfur cross-links tether coiled chains so they uncoil and rebound without sliding apart",
        "Sulfur dissolves carbon-carbon chains in polyisoprene so tires stay semifluid at highway temperatures",
      ],
      correct: 1,
      hint: "Look at how sulfur cross-links affect whether adjacent polymer chains can slide permanently past one another when stretched.",
    },
    practice: {
      prompt:
        "Why does an electrical power cable pair a copper interior core with a polypropylene outer jacket rather than using polypropylene for the core or copper for the outer sheath?",
      choices: [
        "Polypropylene conducts alternating current freely while copper blocks valence-electron drift cleanly",
        "Copper has much lower molar mass than carbon, preventing overhead lines from sagging between poles",
        "Copper's delocalized electrons conduct flexibly, while polypropylene's locked covalent electrons insulate safely",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each molecular-scale structural feature to the macroscopic device function it enables.",
      pairs: [
        ["Delocalized metallic valence electron sea", "High electrical conductivity and ductile wire drawing"],
        ["Aligned rigid polymer chains with dense H-bond cross-sheets", "Extreme tensile strength-to-weight ratio in Kevlar tethers"],
        ["Coiled polymer chains with sparse elastic cross-links", "Reversible high-strain stretching and rebound in vibration mounts"],
        ["Nonpolar fluorinated C–F outer molecular surface", "Hydrophobic low-friction non-stick coating"],
      ],
    },
    check: {
      prompt:
        "What happens to a polymer's mechanical behavior if chemical engineers increase cross-link density dramatically—from sparse sulfur bridges (soft elastomer) to dense 3D covalent cross-linking everywhere (thermoset epoxy resin)?",
      choices: [
        "Chains lose freedom to uncoil or slip, creating a rigid thermoset solid that fractures rather than stretches",
        "Dense 3D cross-linking softens the polymer into a stretchy fluid capable of 5,000% elastic elongation",
        "Dense cross-linking frees localized covalent electrons into a metallic electron sea matching copper wire",
      ],
      correct: 0,
    },
    reteach:
      "Every time you explain why a material performs a specific technical job, build a three-step chain: (1) Bonding / molecular structure -> (2) How particles or chains respond to force, electricity, or water -> (3) Macroscopic device performance. Free metallic electrons mean conductivity and ductility; locked covalent electrons mean insulation; coiled lightly tethered chains mean stretchy bounce; aligned H-bonded rigid rods mean ultra-high tensile strength; polar -OH surfaces grab water while symmetrical nonpolar surfaces repel it.",
    transfer: {
      setting: "biomedical surgical-implant engineering",
      prompt:
        "Biomedical engineers coat an implanted titanium heart stent with an ultra-thin polymer whose surface exposes densely packed hydrophilic polar groups that bind a lubricating water shield, preventing blood platelets from sticking. How does this molecular structure solve the clinical problem?",
      choices: [
        "Nonpolar fluorinated C–F bonds on the coating ionize red blood cells so clotting platelets dissolve quickly",
        "Polar surface groups H-bond a hydrated water layer that blocks direct protein and platelet adhesion",
        "Delocalized metallic electrons in the thin polymer coating generate current that gently warms blood plasma",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A technical brochure claims that pure aluminum and high-density polyethylene (HDPE) work identically as cookware handles because both are lightweight solids. Which scientifically accurate technical critique refutes that claim using particle-level structure?",
      choices: [
        "HDPE conducts heat too rapidly for safe grips because heated C–H covalent bonds release mobile electrons",
        "Pure aluminum melts at 80 °C on a stove while HDPE stays rigid past 1,200 °C via metallic cross-links",
        "Aluminum's mobile metallic electrons conduct scalding heat, while HDPE's localized covalent chains insulate hands",
      ],
      correct: 2,
      rubric: {
        what: "Communicate scientific and technical explanations linking molecular/atomic structure to macroscopic material function in engineered devices",
        notYet: "Describes macroscopic uses of materials without explaining the underlying electron, bond, polarity, or polymer-chain architecture.",
        partly: "Connects one structural property (like free electrons or cross-links) to function, needing one cue to contrast contrasting materials or apply the model to a new device.",
        yes: "Clearly explains how atomic bonding, electron localization, polarity, and polymer cross-linking determine mechanical, electrical, thermal, and surface performance.",
      },
    },
  },

  "ngss.hs-ps3-2": {
    materials: "multi-scale energy bar-chart boards, spring/reservoir calculation sheet, and heating-curve phase diagram",
    stimulus:
      "Macroscopic-to-Microscopic Energy Accounting Reference Systems\nCore Principle: Macroscopic energy = Sum of Kinetic Energy (motion of objects or random/coherent particle motion) + Potential Energy (relative positions of objects or particles interacting via fields).\nSystem 1 — Heating & Melting Aluminum Block (m = 100 g):\n  20 °C -> 660 °C (solid warming): Added energy raises average vibrational kinetic energy of Al atoms (macroscopic temperature rises).\n  660 °C plateau (solid -> liquid melting): Added latent heat increases interatomic electrostatic potential energy as rigid lattice bonds loosen; temperature and average atomic kinetic energy stay constant.\nSystem 2 — Stretched Steel Coil Spring (k = 200 N/m, stretched x = 0.20 m): PE_elastic = 1/2 * k * x^2 = 1/2 (200)(0.04) = 4.0 J stored in displaced electrostatic positions of iron/carbon atoms.\nSystem 3 — Hydroelectric Reservoir (m = 1,000 kg water at height h = 25 m, g = 9.8 m/s^2): PE_grav = mgh = 245,000 J (245 kJ) due to water-Earth gravitational position -> converts into bulk kinetic energy KE = 1/2 m v^2 (ideal exit speed v = 22.1 m/s).",
    teach:
      "Every macroscopic form of energy we name in everyday life—thermal, elastic, gravitational, chemical, or acoustic—breaks down cleanly into just two underlying physical quantities at the object or particle scale: kinetic energy of motion and potential energy of relative position in force fields. When a solid aluminum block warms from 20 °C to 660 °C, thermometer readings track rising average random kinetic energy of vibrating aluminum atoms; once it hits its 660 °C melting plateau, incoming heat stops raising atomic kinetic energy and instead raises interatomic potential energy as atoms shift into looser liquid positions. Likewise, the 4.0 J stored in our stretched steel spring sits in microscopically shifted interatomic electrostatic spacing, while the 245 kJ stored in an elevated reservoir sits in the macroscopic relative position of water and Earth.",
    guided: {
      prompt:
        "Inspect System 1 (Heating & Melting Aluminum) in the Reference Systems. Why does the thermometer remain flat at 660 °C during melting even though the heater continues supplying thermal energy?",
      choices: [
        "Added heat raises interatomic potential energy as crystal bonds loosen rather than raising atomic KE",
        "Solid aluminum stops absorbing thermal energy at 660 °C and reflects all incoming heat back into the room",
        "Phase melting destroys vibrational atomic kinetic energy at the exact rate the heater supplies new energy",
      ],
      correct: 0,
      hint: "Remember what temperature measures (average particle kinetic energy) versus what changes when a rigid solid lattice loosens into a liquid.",
    },
    practice: {
      prompt:
        "Using System 2 (spring constant k = 200 N/m), how much elastic potential energy is stored if a student stretches the spring twice as far to x = 0.40 m, and where does that energy physically reside at the particle scale?",
      choices: [
        "8.0 J, stored entirely as accelerated random thermal vibrations of steel atoms inside the coils",
        "16.0 J (1/2 * 200 * 0.40^2), stored as electrostatic potential energy in displaced metallic lattice bonds",
        "4.0 J, because elastic energy depends solely on spring stiffness k rather than stretch distance x",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each macroscopic energy manifestation to its particle-scale or object-scale kinetic and potential composition.",
      pairs: [
        ["Temperature rise of liquid water from 20 °C to 80 °C", "Increase in average random translational/vibrational particle kinetic energy"],
        ["Melting ice at a steady 0 °C plateau", "Increase in intermolecular potential energy as hydrogen-bond crystal unlocks"],
        ["Compressed rubber bumper or stretched steel spring", "Stored electrostatic potential energy from displaced interatomic spacings"],
        ["Traveling sound wave through classroom air", "Coherent rhythmic kinetic oscillation plus compression-rarefaction potential energy"],
      ],
    },
    check: {
      prompt:
        "Look at System 3 (1,000 kg of reservoir water at h = 25 m holding 245 kJ of gravitational potential energy). If friction in the intake pipe warms the pipe walls by 45 kJ as the water drops, how much bulk kinetic energy reaches the bottom turbine, and what happened to the 45 kJ?",
      choices: [
        "245 kJ still reaches the turbine because intake friction slows water without transforming mechanical energy",
        "200 kJ reaches the turbine while the remaining 45 kJ vanishes permanently from the Earth-water system",
        "200 kJ reaches the turbine as bulk KE, while 45 kJ became disordered microscopic thermal KE in pipe/water",
      ],
      correct: 2,
    },
    reteach:
      "Whenever energy seems to 'change type' or 'disappear,' zoom in to the particle level and ask only two questions: Did something speed up (kinetic energy—bulk object OR microscopic jiggling)? Or did interacting parts shift their relative spacing in a gravitational, electric, or magnetic field (potential energy)? Friction does not erase energy; it converts organized bulk motion of one big object into disorganized microscopic jiggling of trillions of surface atoms. Melting does not waste heat; it lifts atoms into higher-potential-energy liquid arrangements.",
    transfer: {
      setting: "regenerative electric-train braking",
      prompt:
        "When an electric commuter train brakes smoothly on a flat track, friction brake pads glow hot on older trains while regenerative brakes spin a generator to charge lithium-ion battery packs on newer trains. How do both braking systems account for the train's lost bulk kinetic energy at the microscopic scale?",
      choices: [
        "Both braking designs erase macroscopic kinetic energy so zero microscopic kinetic or potential shifts occur",
        "Friction converts KE into random atomic thermal KE; regenerative braking stores it as battery chemical PE",
        "Regenerative braking converts forward train kinetic energy into gravitational PE along flat level rails",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A bowling ball sits at rest on a high shelf (PE_g = 90 J), rolls off, and embeds itself into a block of soft clay on the floor, coming to a complete stop while warming the clay slightly. Which multi-scale energy model accounts for the entire sequence without losing a single joule?",
      choices: [
        "90 J gravitational PE -> 90 J bulk KE -> 90 J split into clay-bond deformation PE plus thermal/sound KE",
        "90 J gravitational PE -> 90 J bulk falling KE -> 0 J remaining once the ball halts inside the soft clay",
        "90 J microscopic atomic KE on the shelf -> 90 J stored electric-field potential energy inside the clay",
      ],
      correct: 0,
      rubric: {
        what: "Model macroscopic energy forms as combinations of object/particle motion (kinetic) and relative-position field interactions (potential)",
        notYet: "Treats thermal energy, friction losses, or phase-change plateaus as destroyed energy or separate from particle motion and relative position.",
        partly: "Connects macroscopic motion or temperature to kinetic energy, needing one cue to model latent heat, elastic distortion, or friction via microscopic potential/kinetic terms.",
        yes: "Consistently models macroscopic energy transformations as conserved sums of macroscopic and microscopic kinetic and field-potential energies.",
      },
    },
  },

  "ngss.hs-ps3-3": {
    materials: "benchtop wind-turbine wattmeter log, airfoil pitch protractor, and energy-loss Sankey worksheet",
    stimulus:
      "Benchtop Wind-Turbine Generator Iterative Engineering Trials\nDesign Constraints: Max rotor diameter = 30 cm | Max rotor mass = 250 g | Steady Wind-Tunnel Input Power Across Swept Disk = 18.0 W (at 5.0 m/s airspeed)\nElectrical Power Output Formula: P_elec = V * I  |  Conversion Efficiency: η = (P_elec / P_wind) * 100%\nPrototype A (3 flat cardboard blades, 45° pitch, dry steel axle, 100-turn stator): V = 1.8 V, I = 0.50 A -> P_elec = 0.90 W | η = 5.0% | Mass = 180 g\nPrototype B (3 cambered balsa airfoil blades, 15° pitch, dry steel axle, 100-turn stator): V = 3.6 V, I = 0.75 A -> P_elec = 2.70 W | η = 15.0% | Mass = 165 g\nPrototype C (3 cambered balsa airfoils, 15° pitch, lubricated ball bearings, 200-turn thicker copper coil): V = 4.5 V, I = 1.00 A -> P_elec = 4.50 W | η = 25.0% | Mass = 235 g\nMeasured Loss Accounting in Prototype C (18.0 W input): 4.50 W useful electricity | 11.7 W remaining air-wake kinetic energy | 1.1 W bearing friction heat | 0.7 W stator wire I^2R Joule heat.",
    teach:
      "Engineering a device that converts one form of energy into another means systematically identifying where input energy leaks into unwanted forms, revising ONE subsystem at a time inside real-world size and mass constraints, and checking measured output power. In our 18.0 W wind tunnel, switching from stalled flat cardboard blades at 45° (Prototype A, 0.90 W, 5.0% efficiency) to low-drag cambered airfoils pitched at 15° (Prototype B) tripled electrical output to 2.70 W (15.0%). Adding low-friction ball bearings and lower-resistance, 200-turn copper windings in Prototype C lifted output to 4.50 W (25.0% efficiency) while staying under the 250 g mass ceiling at 235 g. Notice the conservation ledger: 4.50 + 11.7 + 1.1 + 0.7 = 18.0 W—no energy vanished; the remaining 13.5 W simply stayed in moving exit air or warmed the bearings and copper coils.",
    guided: {
      prompt:
        "Examine Prototypes A, B, and C in the Wind-Turbine Trials. Which targeted design change caused efficiency to jump from 5.0% to 15.0% between Prototype A and Prototype B, and how did Prototype C push efficiency to 25.0%?",
      choices: [
        "Prototype B exceeded the 30 cm diameter cap to capture 54 W, while Prototype C stripped wire down to 10 g",
        "Both upgrades were tested in a faster 15.0 m/s wind tunnel rather than improving blade or axle physics",
        "15° cambered airfoils tripled capture (0.90 -> 2.70 W); bearings and 200-turn coils lifted output to 4.50 W",
      ],
      correct: 2,
      hint: "Compare the exact component differences listed for Prototypes A -> B -> C alongside their measured power outputs.",
    },
    practice: {
      prompt:
        "A teammate proposes adding heavy cast-iron flywheels (+140 g) to Prototype C (currently 235 g) to smooth rotor rotation. Evaluating against the stated design constraints, why must this modification be rejected or redesigned?",
      choices: [
        "Adding 140 g raises rotor mass to 375 g, violating the strict 250 g maximum mass constraint",
        "Cast iron permanently halts electromagnetic induction inside any nearby wound copper stator coil",
        "Adding extra rotor mass inevitably pushes wind-tunnel output above 100% conversion efficiency",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each energy-loss pathway in Prototype C to the engineering design adjustment that directly minimizes it.",
      pairs: [
        ["1.1 W lost as bearing friction heat on dry steel shaft", "Install lubricated low-friction ball bearings"],
        ["0.7 W lost as I^2R Joule warming inside thin stator wire", "Wind coil with thicker lower-resistance copper gauge"],
        ["Aerodynamic stall and drag on flat 45° paddles", "Shape blades as smooth cambered airfoils at optimal 15° angle"],
        ["Unconverted air passing around undersized blades", "Extend blade length right up to the 30 cm diameter constraint"],
      ],
    },
    check: {
      prompt:
        "A student asks why even an idealized turbine can never hit 100% conversion of 18.0 W wind power into 18.0 W electricity. Which physical explanation aligns with Prototype C's loss ledger (11.7 W exit-air wake)?",
      choices: [
        "Copper stator coils inevitably destroy more than half of all generated energy before it reaches the meter",
        "Stopping wind completely (0 W wake) would block airflow, so moving exit air retains KE alongside minor heat",
        "Energy conservation governs thermal solar heaters only and caps wind generators at 1.0 A maximum output",
      ],
      correct: 1,
    },
    reteach:
      "Successful energy-device iteration follows a disciplined loop: measure useful output (P = V * I), divide by input power for efficiency, map every wasted watt (friction heat, electrical resistance heat, aerodynamic drag), and refine the biggest fixable bottleneck without breaking size, cost, or mass limits. Changing one feature per trial lets you prove mathematically which upgrade delivered the gain instead of guessing.",
    transfer: {
      setting: "passive solar-thermal water heater",
      prompt:
        "Students build a portable solar water heater (max footprint 0.25 m^2, receiving 200 W of sunlight) to convert radiant energy into thermal energy in 1.0 kg of water. Prototype 1 (bare shiny aluminum coil in open air) transfers 44 W to water (22% efficiency). Which constraint-respecting revision most directly increases useful thermal transfer?",
      choices: [
        "Paint tubes matte black inside an insulated glass-topped box while staying within the 0.25 m^2 cap",
        "Polish the aluminum coils to a bright mirror finish while blowing cold fan air across the exposed tubes",
        "Enlarge the solar collector box to 2.0 m^2 despite the strict 0.25 m^2 competition footprint limit",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A second student team tests Prototype D of the wind turbine (mass 245 g, diameter 30 cm) in the same 18.0 W wind tunnel and records V = 5.4 V and I = 1.00 A. How does Prototype D perform against Prototype C (4.50 W, 25.0%, 235 g) and all design constraints?",
      choices: [
        "Prototype D breaks the 250 g mass cap and drops electrical conversion efficiency down to 18.0%",
        "Prototype D ties Prototype C at 25.0% efficiency because output current remained unchanged at 1.00 A",
        "Prototype D meets both constraints (<=30 cm, <=250 g) and lifts power to 5.40 W (30.0% efficiency)",
      ],
      correct: 2,
      rubric: {
        what: "Engineer, evaluate, and iteratively improve an energy-conversion device using measured efficiency, loss accounting, and explicit constraints",
        notYet: "Proposes changes that exceed explicit constraints or omits links between measured power/efficiency outputs and specific energy-loss pathways.",
        partly: "Computes power output or efficiency accurately, needing one cue to tie revisions to specific thermal/mechanical losses or verify all design constraints.",
        yes: "Accurately calculates output power and efficiency, accounts for conserved energy losses, and iterates systematically within engineering constraints.",
      },
    },
  },

  "ngss.hs-ps3-4": {
    materials: "insulated foam-cup calorimeter log, digital thermometer probes, and specific-heat calorimetry sheet",
    stimulus:
      "Closed-System Thermal Equilibrium & Calorimetry Investigation Log\nThermal Energy Transfer: q = m * c * ΔT  |  Closed System Conservation: q_hot + q_cold = 0 (Energy lost by warmer part = Energy gained by cooler part)\nSpecific Heat Capacities: Water c = 4.18 J/(g*°C) | Aluminum c = 0.900 J/(g*°C) | Copper c = 0.385 J/(g*°C)\nTrial 1 (Equal Water Masses): 100 g water at 80.0 °C + 100 g water at 20.0 °C -> Final equilibrium T_f = 50.0 °C\nTrial 2 (Unequal Water Masses): 200 g water at 70.0 °C + 100 g water at 10.0 °C -> Final equilibrium T_f = 50.0 °C\nTrial 3 (Hot Metal in Cool Water): 200 g copper block at 100.0 °C submerged in 100 g water at 20.0 °C inside lidded foam cup -> Measured T_f = 32.4 °C.\n  Verification: q_Cu = (200)(0.385)(32.4 - 100.0) = -5,205 J | q_water = (100)(4.18)(32.4 - 20.0) = +5,183 J (within 0.4% cup heat loss).",
    teach:
      "When two components at different temperatures are combined inside an insulated closed system, collisions between faster warm particles and slower cool particles transfer thermal energy strictly from the warmer component to the cooler one until both settle at one uniform equilibrium temperature (Second Law of Thermodynamics). Crucially, that equilibrium temperature is rarely the simple halfway average of the starting temperatures unless both components share identical mass AND identical specific heat capacity. In Trial 2, having twice as much hot water (200 g at 70.0 °C vs 100 g at 10.0 °C) pulls the final temperature up to 50.0 °C rather than the 40.0 °C midpoint. In Trial 3, even though the 200 g copper block has DOUBLE the mass of the 100 g water, water's specific heat (4.18 J/g*°C) is nearly eleven times copper's (0.385 J/g*°C), so the equilibrium temperature lands at 32.4 °C—much closer to water's initial 20.0 °C than to copper's 100.0 °C.",
    guided: {
      prompt:
        "Inspect Trial 3 in the Calorimetry Log (200 g copper at 100.0 °C mixed with 100 g water at 20.0 °C -> T_f = 32.4 °C). Why did the final temperature settle so close to 20.0 °C even though the copper block was twice as massive as the water?",
      choices: [
        "Copper stopped transferring thermal energy once its outer surface cooled down to 60.0 °C in the cup",
        "Water's huge specific heat (4.18 vs 0.385) limits its rise to 12.4 °C while copper cools 67.6 °C",
        "Thermal energy moved spontaneously from cool water into hot copper until water nearly froze at 20 °C",
      ],
      correct: 1,
      hint: "Compare copper's specific heat capacity (0.385 J/g*°C) with water's (4.18 J/g*°C) in q = m * c * ΔT.",
    },
    practice: {
      prompt:
        "In Trial 2, 200 g of 70.0 °C water mixes with 100 g of 10.0 °C water inside a sealed calorimeter. How does q_lost + q_gained = 0 confirm the measured equilibrium temperature of 50.0 °C?",
      choices: [
        "Both water samples changed temperature by an equal 30.0 °C to meet directly halfway at 40.0 °C",
        "The 200 g hot water absorbed +16,720 J while the 100 g cold water released -16,720 J to hit 50.0 °C",
        "Cooling 200 g by 20 °C releases 16,720 J, matching the 16,720 J warming 100 g by 40 °C",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each closed-system thermal mixing observation to the thermodynamic principle it illustrates.",
      pairs: [
        ["Hot copper cools while cold water warms until both read 32.4 °C", "Spontaneous energy spread toward uniform thermal equilibrium (Second Law)"],
        ["-5,205 J lost by copper balances +5,183 J gained by water", "First-Law energy conservation in an insulated system"],
        ["200 g hot water + 100 g cold water settles at 50.0 °C, not 40.0 °C", "Mass-weighted heat capacity determines final equilibrium temperature"],
        ["Copper (0.385 J/g*°C) drops 67.6 °C while water (4.18) rises 12.4 °C", "Specific heat capacity sets temperature change per joule transferred"],
      ],
    },
    check: {
      prompt:
        "Suppose a student places a 50 °C metal bolt into 50 °C water inside an insulated cup and predicts that random molecular collisions will spontaneously make the bolt warm up to 80 °C while the water cools to 20 °C. Why does that NEVER occur even though it would conserve total joules?",
      choices: [
        "The Second Law drives spontaneous net heat flow only toward uniform equilibrium, never away from it",
        "Solid steel atoms stop colliding with liquid water molecules altogether once both parts reach 50 °C",
        "Liquid water's specific heat capacity drops to 0.00 J/(g*°C) whenever both parts start at equal temperature",
      ],
      correct: 0,
    },
    reteach:
      "Calorimetry blends two core laws of thermodynamics into one clean equation: First Law says every joule leaving the hotter object enters the cooler object (m_1 c_1 ΔT_1 + m_2 c_2 ΔT_2 = 0), and Second Law says the flow always narrows the temperature gap until both parts match. Think of each object's thermal inertia as (m * c). The component with the bigger (m * c)—almost always water—acts like a heavy anchor that barely budges its temperature while pulling the lighter-(m * c) metal all the way down to meet it.",
    transfer: {
      setting: "metallurgy quenching-tank calculation",
      prompt:
        "A machinist quenches a 150 g aluminum part (c = 0.900 J/g*°C) at 90.0 °C inside an insulated bath holding 150 g of water (c = 4.18 J/g*°C) at 20.0 °C. Solving m_Al c_Al (90 - T_f) = m_w c_w (T_f - 20), what equilibrium temperature T_f does the closed system reach?",
      choices: [
        "55.0 °C, because equal 150 g component masses always equilibrate at their exact arithmetic midpoint",
        "77.6 °C, because aluminum conducts heat rapidly and pulls water temperature close to its 90.0 °C start",
        "32.4 °C, because water's 627 J/°C capacity outweighs aluminum's 135 J/°C ((135*90 + 627*20)/762)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In Trial 3, calculated copper energy loss was -5,205 J while measured water energy gain was +5,183 J (a 22 J gap). If a student repeats Trial 3 in an unlidded glass beaker instead of a lidded double foam cup, how will the measured T_f and energy-accounting gap change?",
      choices: [
        "Measured T_f will climb above 40 °C because room air transfers extra heat into the 100 °C copper block",
        "Measured T_f will fall below 32.4 °C and the gap will widen as heat escapes to the beaker and air",
        "Measured T_f will remain fixed at 32.4 °C because thermal energy cannot escape liquid water into room air",
      ],
      correct: 1,
      rubric: {
        what: "Plan and analyze closed-system thermal mixing investigations using q = mcΔT, energy conservation, and Second-Law equilibrium directionality",
        notYet: "Predicts equilibrium temperature as a simple midpoint regardless of mass or specific heat, or describes cold flowing as a separate substance.",
        partly: "Applies q = mcΔT to compute thermal transfer for one component, needing one cue to solve for T_f across unlike materials or evaluate calorimeter heat-leakage errors.",
        yes: "Accurately predicts and verifies closed-system equilibrium temperatures using heat-capacity weighting and explains Second-Law thermal-energy spreading.",
      },
    },
  },

  "ngss.hs-ps3-5": {
    materials: "low-friction magnetic glider track, electric-field vector cards, and field-energy bar-chart mat",
    stimulus:
      "Electric & Magnetic Field Interaction Force-and-Energy Model Log\nCore Rule: When two objects move freely in the direction the field pushes or pulls them, Potential Energy stored in the field DECREASES while Kinetic Energy INCREASES by the exact same magnitude (ΔU_field + ΔKE = 0 in isolated pair).\nCase 1 — Repelling Neodymium Gliders (North pole facing North pole on frictionless track):\n  Action A (External push): A hand pushes the two North poles from 12 cm separation inward to 4 cm, performing +0.60 J of work against magnetic repulsion -> Stored magnetic field potential energy increases by +0.60 J.\n  Action B (Release from rest at 4 cm): Repulsive magnetic forces push both gliders apart back to 12 cm -> ΔU_mag = -0.60 J while combined glider ΔKE = +0.60 J.\nCase 2 — Attracting Charged Spheres (+q and -q released from rest at d = 12 cm in vacuum):\n  Attractive electric forces accelerate spheres toward each other to d = 4 cm -> Measured ΔU_elec = -0.35 J | Combined sphere ΔKE = +0.35 J.\nCase 3 — Separating Attracting Magnets (North pole facing South pole): External agent pulls magnets apart from 4 cm to 12 cm, doing +0.80 J of work -> ΔU_mag = +0.80 J.",
    teach:
      "Objects interacting across empty space via electric or magnetic fields exchange energy with the field itself rather than touching directly. Tracking how field potential energy changes follows one unbreakable compass rule: moving objects AGAINST the field's force stores MORE potential energy in the field, whereas letting objects move WITH the field's force converts stored field potential energy directly into kinetic energy. Notice how that single rule flips the distance effect for repulsion versus attraction: pushing two repelling North poles closer together (Case 1A) stores +0.60 J in the magnetic field, whereas pulling two attracting North-South poles farther apart (Case 3) stores +0.80 J in the field. Whenever the pair is released freely, the field accelerates them along the force arrows—lowering U_field and raising KE joule for joule.",
    guided: {
      prompt:
        "Compare Case 1A (pushing repelling N–N magnets closer) and Case 3 (pulling attracting N–S magnets farther apart) in the Model Log. Why does stored magnetic field potential energy INCREASE in both actions even though distance decreases in Case 1A and increases in Case 3?",
      choices: [
        "Both actions push against the magnetic force—fighting repulsion inward or attraction outward—storing work in the field",
        "Magnetic field potential energy always climbs whenever two bar magnets shift spacing, regardless of pole alignment",
        "Magnetic fields store energy only during inward compression, so pulling Case 3 apart actually loses -0.80 J",
      ],
      correct: 0,
      hint: "Check the direction of the external motion relative to the magnetic force arrows (repulsive vs attractive) in Case 1A and Case 3.",
    },
    practice: {
      prompt:
        "In Case 2, oppositely charged spheres (+q and -q) are released from rest at d = 12 cm and accelerate inward to d = 4 cm, where their combined kinetic energy reaches +0.35 J. How did the force arrows and stored electric-field energy behave during that inward motion?",
      choices: [
        "Force arrows pointed outward apart while stored electric-field energy increased by +0.35 J alongside KE",
        "Force arrows stayed constant at every separation while electric-field potential energy remained fixed at 0 J",
        "Attractive inward force arrows strengthened as 1/r^2 while ΔU_elec fell -0.35 J to supply +0.35 J KE",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each two-object field motion to the exact sign of field potential energy change (ΔU_field) and force type.",
      pairs: [
        ["Two positive charges (+q, +q) released and flying apart", "Repulsive electric force; ΔU_field decreases as KE increases"],
        ["Two positive charges (+q, +q) forced closer together by hand", "Repulsive electric force; ΔU_field increases from external work"],
        ["Opposite charges (+q, -q) pulled farther apart by hand", "Attractive electric force; ΔU_field increases from external work"],
        ["Attracting N–S magnets released and snapping together", "Attractive magnetic force; ΔU_field decreases as KE increases"],
      ],
    },
    check: {
      prompt:
        "Suppose two identical proton beams (both positively charged, +e and +e) approach each other head-on in a vacuum particle accelerator and slow down to a momentary stop at closest approach before reversing. Which energy bar-chart transition accurately models their approach to closest distance?",
      choices: [
        "Electric-field potential energy transforms into proton kinetic energy, accelerating both beams faster together",
        "Kinetic energy converts into stored repelling electric-field PE at closest approach, then reverses on rebound",
        "Both kinetic energy and stored electric-field potential energy drop to zero together at closest approach",
      ],
      correct: 1,
    },
    reteach:
      "Never memorize 'closer means less potential energy'—that shortcut breaks the moment like charges or like magnetic poles repel! Instead ask one foolproof question: 'If I let go right now, which way does the field shove them?' Going the natural way the field wants to move them ALWAYS drains field potential energy and speeds them up (KE up, U_field down). Forcing them the OPPOSITE way—squeezing repelling poles closer OR prying attracting poles apart—ALWAYS loads energy into the field like cocking a spring (U_field up).",
    transfer: {
      setting: "maglev electromagnetic rail launcher",
      prompt:
        "A demonstration magnetic launcher holds a 0.25 kg cart with its North magnet compressed 3 cm from a fixed North track magnet, storing 1.80 J of magnetic field potential energy relative to the far end of the track. When the latch opens on a nearly frictionless rail, what happens to the 1.80 J as the cart accelerates away?",
      choices: [
        "The repulsive magnetic field converts nearly all 1.80 J of field PE into cart KE (v ≈ 3.8 m/s)",
        "The cart gains +1.80 J of kinetic energy while the magnetic field also gains +1.80 J of potential energy",
        "The cart stays motionless unless a physical push rod touches it, since fields transfer no KE across air",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An electron (-e) starts near a fixed negatively charged metal plate (Position A) and accelerates away across vacuum toward a positively charged plate (Position B), gaining 5.0 x 10^-16 J of kinetic energy. Which field-and-energy diagram statement describes the interaction completely?",
      choices: [
        "The electric force points from B back toward A while stored electric-field PE rises by +5.0 x 10^-16 J",
        "Empty space transmits zero electric force onto the electron, raising kinetic energy without changing U_elec",
        "Net electric force points A -> B, dropping field PE by -5.0 x 10^-16 J while adding +5.0 x 10^-16 J KE",
      ],
      correct: 2,
      rubric: {
        what: "Develop and apply models of two objects interacting through electric or magnetic fields to show force directions and conserved field-potential/kinetic energy transfers",
        notYet: "Assumes closer separation always decreases potential energy regardless of attraction versus repulsion, or omits the field as an energy-storage medium.",
        partly: "Identifies attractive or repulsive force arrows accurately, needing one cue to pair motion direction with the sign of ΔU_field and ΔKE.",
        yes: "Accurately models force directions and conserved exchanges between electric/magnetic field potential energy and kinetic energy for both attracting and repelling pairs.",
      },
    },
  },

  "ngss.hs-ps4-2": {
    materials: "analog-vs-digital multi-hop voltage waveform trace, Nyquist sampling chart, and binary packet cards",
    stimulus:
      "Multi-Hop Relay Signal-Transmission & Noise-Immunity Lab Log\nChannel Noise Per Repeater Hop: Random ±0.40 V electromagnetic interference added along every 5 km cable segment.\nAnalog Voltage Signal (Continuous 0.0–5.0 V scale encoding 2.60 V temperature reading):\n  Source = 2.60 V -> After Hop 1 = 2.95 V -> After Hop 2 = 2.68 V -> After Hop 3 = 3.31 V -> After Hop 4 = 3.72 V (irreversible 43% error; repeater amplifies noise alongside signal).\nDigital Binary Signal (Discrete symbols: 0 = 0.0 V, 1 = 5.0 V | Receiver Thresholds: <=1.5 V decoded as '0', >=3.5 V decoded as '1'):\n  Source bit '1' (5.00 V) + ±0.40 V noise arrives in [4.60, 5.40 V] -> Clearly >=3.5 V -> Repeater regenerates a clean 5.00 V '1' pulse!\n  Source bit '0' (0.00 V) + ±0.40 V noise arrives in [-0.40, +0.40 V] -> Clearly <=1.5 V -> Repeater regenerates a clean 0.00 V '0' pulse!\n  Measured Bit Errors After 4 Hops (10,000 bits sent): 0 errors (100.0% fidelity).\nSampling & Storage Reference: Audio digitized at 44.1 kHz satisfies Nyquist criterion (>=2x 20 kHz human hearing limit); digital files support error-detection parity checks and exact lossless copying, but require compatible decoding formats and fail abruptly if noise exceeds the 1.5–3.5 V margin.",
    teach:
      "Modern telecommunications and archives rely overwhelmingly on digital transmission and storage because representing information as discrete numerical states (such as 0.0 V = 0 and 5.0 V = 1) lets receivers strip away channel noise at every repeater hop. When an analog voltage carrying 2.60 V picks up ±0.40 V of interference along each cable segment, no receiver can tell which millivolts belong to the original sensor and which belong to noise—so error accumulates irreversibly to 3.72 V after four hops. By contrast, a ±0.40 V disturbance on a 5.00 V digital pulse still lands safely inside [4.60, 5.40 V]—far above the 3.5 V threshold—allowing every repeater to reconstruct a spotless 5.00 V pulse with zero cumulative drift across thousands of kilometers. Critical engineering evaluation also weighs digital trade-offs: continuous signals must be sampled rapidly enough (Nyquist >= 2x highest frequency), storage depends on readable file formats and hardware, and noise exceeding the threshold margin causes abrupt 'cliff' failure.",
    guided: {
      prompt:
        "Inspect the Multi-Hop Relay Lab Log. Why did the digital signal finish 4 noisy cable hops with 0 errors across 10,000 bits while the analog reading drifted from 2.60 V to 3.72 V?",
      choices: [
        "Digital copper wiring physically blocks all ±0.40 V electromagnetic interference from entering the line",
        "Discrete 0 V / 5 V thresholds let each repeater regenerate clean pulses, stripping out hop noise",
        "Continuous analog waves travel only half as far as digital pulses before wire electrons stall out",
      ],
      correct: 1,
      hint: "Compare how repeaters process a continuous 2.60 V analog voltage versus a thresholded 0.0 V / 5.0 V binary pulse with ±0.40 V noise.",
    },
    practice: {
      prompt:
        "Which critical question best evaluates a real limitation or trade-off of digital archiving compared with printed paper or analog vinyl records?",
      choices: [
        "Will future libraries still maintain compatible drives and open codecs to decode stored bitstreams decades later?",
        "Does copying a digital document ten times gradually blur every letter just as ten photocopies blur paper ink?",
        "Can a digital sensor archive ever represent continuous temperatures exceeding 5.0 V over fiber-optic lines?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each signal-processing feature or failure mode to either digital or analog representation.",
      pairs: [
        ["Repeater snaps 4.65 V back to clean 5.00 V removing hop noise", "Digital signal regeneration"],
        ["Noise blends indistinguishably into continuous waveform amplitude", "Analog cumulative degradation"],
        ["Adding checksum/parity bits detects flipped bits and requests resend", "Digital error-control coding"],
        ["Continuous voltage mirrors sound pressure without quantization steps", "Analog continuous representation"],
      ],
    },
    check: {
      prompt:
        "In the Lab Log's digital system (0 = 0.0 V, 1 = 5.0 V; threshold window 1.5–3.5 V), suppose a lightning surge injects ±2.20 V of noise onto a single hop. What happens to digital signal integrity, and what question does this raise for system designers?",
      choices: [
        "The digital signal softens gently like light AM radio static while preserving 99% of every number cleanly",
        "A ±2.20 V surge produces zero bit errors because digital binary packets resist interference of any size",
        "±2.20 V crosses the 1.5–3.5 V thresholds, causing abrupt bit flips unless error-correction or shielding is added",
      ],
      correct: 2,
    },
    reteach:
      "Compare handing a message down a line of 20 people by mimicking someone's exact musical pitch (analog) versus reading aloud a sequence of 'ZERO' or 'ONE' words (digital). Tiny voice wobble adds up on pitch until person #20 sings the wrong note entirely—whereas even with background chatter, every person easily tells 'ZERO' from 'ONE' and repeats it crystal clear. That noise-resetting regeneration, plus easy encryption, compression, and error-checking checksums, explains digital's massive edge—while remembering to check sampling rate, threshold cliffs, and long-term format readability.",
    transfer: {
      setting: "deep-space Mars rover telemetry",
      prompt:
        "NASA's Mars rovers transmit high-resolution geology photos across 225 million kilometers of noisy space using faint digital radio packets with error-correcting codes rather than continuous analog TV broadcasts. Which advantage is most critical at that distance?",
      choices: [
        "Digital radio waves travel faster than the speed of light while analog radio waves travel much slower",
        "Discrete digital symbols plus error-correcting codes let Earth rebuild exact pixels despite weak noisy links",
        "Continuous analog radio waves cannot propagate through the vacuum between Mars and Earth's atmosphere",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A biomedical engineer records human heartbeat ECG signals containing medically important frequencies up to 150 Hz. Option 1 records on continuous analog thermal paper (cannot run automated arrhythmia algorithms and degrades when faxed). Option 2 samples digitally at 100 Hz (below the 300 Hz Nyquist threshold). Option 3 samples digitally at 500 Hz with 12-bit resolution and checksum verification. Which technical evaluation is strongest?",
      choices: [
        "Option 3 exceeds Nyquist (500 > 300 Hz) with lossless error-checked storage, whereas Option 2 aliases the ECG",
        "Option 2 outperforms Option 3 because any digital sampling rate automatically captures 100% of every analog curve",
        "Option 1 outperforms Option 3 because digital 12-bit medical files lose precision whenever copied between servers",
      ],
      correct: 0,
      rubric: {
        what: "Evaluate technical advantages and trade-offs of digital versus analog transmission and storage (noise regeneration, error detection, sampling, format longevity)",
        notYet: "Claims digital signals are completely immune to all noise or assumes analog copies preserve identical fidelity across noisy hops.",
        partly: "Explains noise-immune regeneration or exact copying accurately, needing one cue to evaluate trade-offs like Nyquist sampling, threshold cliffs, or hardware obsolescence.",
        yes: "Weighs both quantitative digital advantages (threshold regeneration, error-checking, lossless copying) and engineering trade-offs (sampling limits, format dependence, noise cliffs).",
      },
    },
  },

  "ngss.hs-ps4-3": {
    materials: "double-slit interference fringe photo, photoelectric threshold data table, and wave-photon comparison cards",
    stimulus:
      "Dual Optical Bench Evidence Log: Wave Model vs Photon (Particle) Model\nExperiment 1 — Young's Double-Slit Laser Interference (λ = 532 nm green laser, slit separation d = 0.20 mm, screen distance L = 2.0 m):\n  Observed Pattern: Series of alternating bright constructive and dark destructive fringes spaced Δy = λL / d = 5.32 mm apart; blocking one slit erases all dark interference bands.\nExperiment 2 — Photoelectric Electron Emission From Clean Sodium Metal (Work Function φ = 2.28 eV | Threshold Frequency f_0 = 5.51 x 10^14 Hz, λ_0 ≈ 544 nm):\n  Trial A — Intense Red Beam (λ = 650 nm, E_photon = 1.91 eV, 10x brightness): 0 electrons ejected (current = 0.0 mA)\n  Trial B — Dim Blue Beam (λ = 450 nm, E_photon = 2.76 eV, 1x brightness): Immediate electron ejection | KE_max = 2.76 - 2.28 = 0.48 eV | Current = 0.4 mA\n  Trial C — Bright Blue Beam (λ = 450 nm, E_photon = 2.76 eV, 5x brightness): Immediate electron ejection | KE_max = 0.48 eV (unchanged!) | Current = 2.0 mA (5x higher!)",
    teach:
      "Electromagnetic radiation exhibits wave-particle duality, meaning physicists choose either the wave model or the photon (quantum particle) model depending on which experimental interaction they need to predict. In Experiment 1, laser light passing through two narrow slits interferes constructively and destructively to paint alternating bright and dark bands spaced 5.32 mm apart—a superposition behavior predicted cleanly by the wave model (Δy = λL / d) that classical bullet-like particles could never produce. Yet in Experiment 2, classical wave theory breaks down completely: cranking red 650 nm light to 10x brightness ejects ZERO electrons from sodium, while dim 450 nm blue light ejects electrons immediately at KE_max = 0.48 eV. Only Einstein's photon model (E = hf = hc/λ) explains why each single 1.91 eV red photon falls short of sodium's 2.28 eV binding threshold whereas each 2.76 eV blue photon knocks an electron free in a one-to-one energy transfer.",
    guided: {
      prompt:
        "Inspect Experiment 2 (Trials A, B, and C) in the Optical Bench Log. Why did increasing blue-light intensity five-fold (Trial B -> Trial C) multiply photoelectric current five-fold (0.4 -> 2.0 mA) WITHOUT raising electrons' maximum kinetic energy above 0.48 eV?",
      choices: [
        "Five-fold brighter blue light makes each single photon carry 5x energy while sodium absorbs the excess heat",
        "Raising beam brightness compresses blue wavelength from 450 nm down to 90 nm inside the vacuum phototube",
        "5x intensity sends 5x as many 2.76 eV photons/sec (5x current), while per-photon KE_max stays 0.48 eV",
      ],
      correct: 2,
      hint: "In the photon model, intensity controls the NUMBER of photons arriving per second, whereas frequency/wavelength controls the ENERGY of each individual photon.",
    },
    practice: {
      prompt:
        "Why did classical continuous-wave theory fail to predict Trial A (intense 650 nm red light ejecting 0 electrons from sodium)?",
      choices: [
        "Classical wave optics assumed visible 650 nm red light delivers zero electromagnetic energy to any metal",
        "Wave theory predicted bright light of any frequency would free electrons, missing the 2.28 eV photon threshold",
        "Classical wave optics predicted 650 nm red rays would bend past sodium plates without contacting valence electrons",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observed optical or electromagnetic phenomenon to the model (Wave or Photon) that most usefully predicts and explains it.",
      pairs: [
        ["Alternating bright and dark fringes 5.32 mm apart behind two slits", "Wave model (superposition and path-length interference)"],
        ["Zero electron ejection by bright 650 nm red light on sodium", "Photon model (single-quantum threshold E = hf < φ)"],
        ["Bending and spreading of radio waves around a hill ridge", "Wave model (diffraction around obstacles comparable to wavelength)"],
        ["Discrete atomic emission lines from excited hydrogen gas", "Photon model (quantized energy packets emitted between electron levels)"],
      ],
    },
    check: {
      prompt:
        "In Experiment 1, if a student switches from the 532 nm green laser to a 450 nm blue laser with the same slits (d = 0.20 mm) and screen distance (L = 2.0 m), how does the wave model predict the double-slit fringe spacing Δy = λL / d will change?",
      choices: [
        "Fringes move closer (5.32 mm -> 4.50 mm) because Δy scales directly with shorter wavelength λ",
        "All alternating dark fringes vanish because 450 nm blue radiation behaves solely as bullets, never waves",
        "Fringes spread wider to 6.50 mm because higher-energy blue photons repel one another across the screen",
      ],
      correct: 0,
    },
    reteach:
      "Do not ask 'Is light secretly ONLY a wave or ONLY a particle?'—ask 'Which model makes the accurate quantitative prediction for THIS interaction?' When light propagates through space, bends around edges, or crosses another beam (interference, diffraction, polarization), use the wave model with wavelength λ. When light exchanges energy with individual atoms or electrons (photoelectric threshold, solar cells, camera pixels, atomic line spectra), use the photon model with discrete energy packets E = hf = hc/λ.",
    transfer: {
      setting: "digital camera CMOS sensor design",
      prompt:
        "Astronomers test a silicon CCD image sensor (requiring >= 1.1 eV per photon to kick an electron into the conduction band) behind a circular telescope aperture. Engineers must calculate both the faint airy-ring diffraction blur of stars AND why 2,000 nm mid-infrared light (E = 0.62 eV) fails to register any signal no matter how long the shutter stays open. Which model pairing solves both engineering problems?",
      choices: [
        "The photon model calculates telescope aperture diffraction rings while the wave model explains the 1.1 eV cutoff",
        "The continuous wave model alone predicts both the 1.1 eV cutoff and circular diffraction without quantized photons",
        "The wave model predicts aperture diffraction (λ/D), while the photon model explains the 0.62 < 1.1 eV cutoff",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "When 300 nm ultraviolet light (E_photon = 4.13 eV) strikes our sodium plate (φ = 2.28 eV), electrons fly off immediately with KE_max = 1.85 eV; yet passing that exact same 300 nm UV beam through a fine diffraction grating splits it into sharp interference maxima. Which evaluation of claims, evidence, and reasoning is most scientifically accurate?",
      choices: [
        "The 300 nm UV beam physically switches from quantum particles into waves only after clearing the grating",
        "Both models complement each other: photons predict 1.85 eV emission (4.13 - 2.28), while waves predict grating maxima",
        "One lab trial must contain detector error because a single 300 nm beam cannot show both threshold ejection and interference",
      ],
      correct: 1,
      rubric: {
        what: "Assess claims, evidence, and reasoning showing when wave versus photon models of electromagnetic radiation are most useful",
        notYet: "Claims light is exclusively a classical wave or exclusively a bullet particle, or confuses light intensity with individual photon energy.",
        partly: "Assigns interference to waves or photoelectric cutoff to photons accurately, needing one cue to connect E = hf vs brightness or integrate both models on one beam.",
        yes: "Rigorously evaluates experimental evidence (double-slit spacing, photoelectric threshold, intensity scaling) to justify using wave and photon models in their respective domains.",
      },
    },
  },

  "ngss.hs-ps4-4": {
    materials: "EM spectrum photon-energy table, two sample published articles, and scientific reliability rubric",
    stimulus:
      "Electromagnetic Absorption Physics & Published-Claim Reliability Audit\nCovalent Molecular Bond / DNA Ionization Threshold: Typically ~3.5–14 eV per photon (direct electron stripping >= ~10–13.6 eV).\nMeasured Single-Photon Energy Across EM Bands:\n  2.4 GHz Wi-Fi / Microwave (λ = 12.5 cm): E = 1.0 x 10^-5 eV -> Non-ionizing; rotates polar water molecules (mild bulk warming only at high power density).\n  Far-Infrared (λ = 10 um): E = 0.12 eV -> Non-ionizing; excites molecular bond vibrations (thermal warming).\n  Visible Green (λ = 550 nm): E = 2.25 eV -> Non-ionizing; drives harmless electronic transitions in retinal & chlorophyll pigments.\n  Ultraviolet UV-B (λ = 300 nm): E = 4.13 eV -> Photochemically active; forms covalent thymine dimers in skin-cell DNA.\n  Medical X-Ray (λ = 0.1 nm): E = 12,400 eV -> Strongly ionizing; ejects core/valence electrons directly, snapping DNA strands.\nTwo Published Claims Under Review:\n  Source A (Commercial Blog selling $189 'Router EMF Shield Cages'; author uncredentialed; zero peer review; cites n = 12 self-reported headache testimonials with no control group): 'Wi-Fi microwaves shatter cellular DNA just like hospital X-rays.'\n  Source B (Peer-Reviewed Radiation Biophysics Review, n = 4,800 blinded dosimetry assays across 14 independent universities; funding disclosed, no product conflict): '2.4 GHz radio waves lack the photon energy (10^-5 eV vs ~10 eV) to ionize DNA; exposure standards instead cap thermal tissue heating.'",
    teach:
      "Judging published claims about electromagnetic radiation requires checking BOTH physical validity (does the claim match how photon frequency interacts with matter?) and source reliability (evidence quality, sample design, peer review, and conflicts of interest). Because photon energy scales directly with frequency (E = hf), electromagnetic waves do NOT all affect tissue the same way: a single medical X-ray photon (12,400 eV) carries more than a BILLION times the energy of a 2.4 GHz Wi-Fi photon (1.0 x 10^-5 eV) and easily ionizes atoms and breaks DNA, whereas non-ionizing microwaves can warm tissue thermally at high power but cannot strip electrons from covalent bonds. Pairing that physics benchmark with source evaluation immediately exposes why Source A (unreviewed commercial sales blog, n = 12 uncontrolled testimonials) is unreliable compared with Source B (peer-reviewed, blinded, replicated biophysics dosimetry).",
    guided: {
      prompt:
        "Using the Photon Energy table and Reliability Audit, why does Source A's claim that '2.4 GHz Wi-Fi microwaves shatter DNA just like hospital X-rays' break down on BOTH physical validity and source reliability?",
      choices: [
        "2.4 GHz photons carry 10^-5 eV (far below ionization), and Source A lacks peer review while selling $189 cages",
        "2.4 GHz photons carry 12,400 eV just like X-rays, yet Source A used an unmanageably large sample of 4,800 lab assays",
        "Neither ionizing X-rays nor 300 nm UV-B radiation can alter DNA bonds, making both Source A and Source B unreliable",
      ],
      correct: 0,
      hint: "Compare the single-photon energy of 2.4 GHz Wi-Fi (1.0 x 10^-5 eV) against X-rays (12,400 eV) and check Source A's conflict of interest and methodology.",
    },
    practice: {
      prompt:
        "Why can sunburn-causing UV-B sunlight (300 nm, E = 4.13 eV) induce skin-cancer-linked thymine dimers in DNA even though much brighter red heat-lamp infrared light (10 um, E = 0.12 eV) warms skin without forming thymine dimers?",
      choices: [
        "Far-infrared waves bounce completely off human skin epidermis without transferring any thermal energy inside cells",
        "4.13 eV UV-B photons carry enough single-quantum energy to cross-link DNA, whereas 0.12 eV IR only warms bonds",
        "Ultraviolet UV-B photons travel slower through air than infrared waves, giving them longer contact with skin nuclei",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each electromagnetic band to its physically verified primary effect when absorbed by biological matter.",
      pairs: [
        ["2.4 GHz microwave / radio (1.0 x 10^-5 eV)", "Non-ionizing molecular rotation and thermal warming only at high power"],
        ["Infrared radiation (0.12 eV)", "Non-ionizing molecular bond vibration sensed as warmth"],
        ["Ultraviolet UV-B (4.13 eV)", "Photochemical reactions capable of forming DNA thymine dimers"],
        ["Medical X-rays (12,400 eV)", "Ionizing electron ejection capable of direct DNA strand breakage"],
      ],
    },
    check: {
      prompt:
        "A student reads an online post arguing 'Microwave ovens cook steak using 2.45 GHz radiation, so standing near a 0.1 W Wi-Fi router cooks human cells identically.' What crucial physical distinction does that post ignore?",
      choices: [
        "Kitchen microwave ovens generate ionizing gamma rays while home routers transmit mechanical acoustic waves",
        "Animal steak proteins absorb 2.45 GHz microwaves exclusively when chilled below 0 °C inside steel cavities",
        "Heating depends on power density: ovens focus ~1,000 W inside a box, while routers spread ~0.1 W across a room",
      ],
      correct: 2,
    },
    reteach:
      "Always run a two-part filter on any health or tech claim about radiation. Filter 1 (Physics): Check the frequency/photon energy—is it ionizing (X-rays, gamma, high UV) or non-ionizing (radio, Wi-Fi, IR, visible)? Non-ionizing waves cannot break DNA bonds like X-rays, though intense non-ionizing beams (like a 1,000 W oven or industrial laser) can still cause thermal burns. Filter 2 (Reliability): Who funded the piece, are they selling a cure/shield, was it peer-reviewed with blinded controls, and do independent labs replicate it?",
    transfer: {
      setting: "public-health sunscreen & tanning evaluation",
      prompt:
        "An indoor tanning-salon flyer claims 'Our UV-A/UV-B tanning beds contain zero X-rays, so they pose zero risk of cellular DNA damage; 95% of 20 surveyed customers felt healthier.' How should a health-literate consumer judge this claim?",
      choices: [
        "Reject it: 3.1–4.1 eV UV still mutates skin DNA, and an unblinded 20-customer sales survey is biased",
        "Accept it because only ionizing medical X-rays carrying over 10,000 eV can trigger mutations in skin cells",
        "Accept it because a 95% satisfaction rate across 20 salon patrons satisfies blinded clinical trial standards",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two articles about 5G cellular towers (operating at 3.5–28 GHz, photon energy 1.4 x 10^-5 to 1.2 x 10^-4 eV). Article X (authored by a university medical-physics consortium, published in a peer-reviewed journal, citing dosimetry measurements against thermal heating caps and noting photon energy is >30,000x below UV-B) concludes 5G is non-ionizing and safe within thermal exposure limits. Article Y (viral video with no citations, linking to an affiliate '5G Detox Pendant') claims 28 GHz ionizes blood iron. Which judgment is best supported?",
      choices: [
        "Both sources deserve equal scientific weight because neither evaluates visible 550 nm green light absorption",
        "Article X fits E = hf physics and peer-reviewed dosimetry; Article Y confuses microwaves with ionization and sells pendants",
        "Article Y is more reliable because 28 GHz exceeds 2.4 GHz, pushing 5G photons above the X-ray ionization threshold",
      ],
      correct: 1,
      rubric: {
        what: "Evaluate the physical validity and methodological reliability of published claims about how different EM frequencies interact with matter",
        notYet: "Treats all electromagnetic radiation as equally harmful or harmless without checking photon-energy thresholds or source conflicts of interest.",
        partly: "Identifies ionizing versus non-ionizing bands or spots source bias individually, needing one cue to integrate quantitative photon energy with peer-review/control criteria.",
        yes: "Evaluates claims rigorously on both physical mechanisms (photon energy, ionization vs thermal intensity) and evidentiary reliability (controls, peer review, bias).",
      },
    },
  },

  "ngss.hs-ps4-5": {
    materials: "four-device wave-engineering schematic cards (solar cell, optical fiber, ultrasound, FM radio) and depth-calc sheet",
    stimulus:
      "Wave-Technology Device Blueprint & Wave-Matter Interaction Matrix\n1. Silicon Photovoltaic (Solar) Cell: Incident sunlight photons with E >= 1.1 eV (band gap) are absorbed by silicon valence electrons, liberating mobile electron-hole pairs swept across an internal p-n junction electric field to drive DC electrical current.\n2. Telecommunications Optical Fiber: Modulated near-infrared laser pulses (λ = 1,550 nm) travel inside a high-index glass core (n_core = 1.48) clad by lower-index glass (n_clad = 1.46); rays striking the boundary past critical angle θ_c = arcsin(1.46/1.48) = 80.6° undergo Total Internal Reflection for tens of kilometers with minimal loss.\n3. Medical Diagnostic Ultrasound: Piezoelectric crystal emits 5.0 MHz mechanical longitudinal sound pulses (non-ionizing); partial echoes reflect at acoustic-impedance tissue boundaries. Soft-tissue speed v = 1,540 m/s -> Round-trip echo time Δt = 100 us (1.0 x 10^-4 s) maps organ depth d = (v * Δt) / 2 = (1,540)(1.0 x 10^-4) / 2 = 0.077 m = 7.7 cm.\n4. Cellular / FM Radio Transceiver: Oscillating AC current in a transmitting antenna radiates modulated electromagnetic waves across free space; a tuned receiving antenna absorbs the EM wave, driving a tiny matching AC signal decoded into voice or data bits.",
    teach:
      "Everyday technologies—from rooftop solar panels and transoceanic internet cables to hospital ultrasound scanners and smartphones—work by coupling specific wave behaviors (reflection, refraction, modulation) with targeted wave-matter interactions (absorption, piezoelectricity, electromagnetic induction). A silicon photovoltaic cell captures radiant energy by absorbing individual photons at or above silicon's 1.1 eV band gap to liberate electric charge carriers; an optical fiber traps data-carrying laser pulses through total internal reflection wherever core refractive index exceeds cladding index (1.48 > 1.46); and a medical ultrasound transducer translates electrical pulses into 5 MHz mechanical sound waves whose round-trip echo timing (d = v * Δt / 2) images internal organs safely without ionizing X-rays. Explaining any wave device clearly means tracing the exact input signal, the wave-matter physics inside, and the output energy or information.",
    guided: {
      prompt:
        "Inspect Device 3 (Medical Diagnostic Ultrasound) in the Blueprint Matrix. If a transducer emits a 5.0 MHz pulse into soft tissue (v = 1,540 m/s) and detects a kidney-wall echo after a round-trip delay Δt = 100 us (1.0 x 10^-4 s), why must the scanner divide (v * Δt) by 2 to compute the 7.7 cm organ depth?",
      choices: [
        "High-frequency 5.0 MHz ultrasound pulses lose exactly half their wave speed upon entering soft tissue",
        "Piezoelectric transducer crystals detect only every second acoustic wave crest returning from the kidney",
        "100 us is the full round-trip time (out and back), so one-way depth is half of 15.4 cm (7.7 cm)",
      ],
      correct: 2,
      hint: "Trace the physical path the sound pulse travels between emission at t = 0 and echo return at t = 100 us.",
    },
    practice: {
      prompt:
        "Why does an optical fiber (Device 2) require its central glass core to have a HIGHER refractive index (n = 1.48) than its surrounding cladding (n = 1.46)?",
      choices: [
        "Total internal reflection traps light past 80.6° only when traveling from higher-index core toward lower-index cladding",
        "Higher-index silica core glass converts 1,550 nm laser pulses into sound waves that cannot escape plastic jackets",
        "Lower-index glass cladding pulls near-infrared photons outward so signals broadcast evenly through buried soil",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each engineered wave-based device to the primary wave behavior and wave-matter interaction that powers it.",
      pairs: [
        ["Silicon photovoltaic solar panel", "Photon absorption across 1.1 eV band gap generating DC current"],
        ["Undersea fiber-optic internet cable", "Total internal reflection guiding modulated IR light pulses"],
        ["Prenatal medical ultrasound scanner", "Piezoelectric emission and tissue-boundary reflection of MHz sound waves"],
        ["Smartphone 4G/5G radio antenna", "Accelerated charges radiating and receiving modulated EM waves"],
      ],
    },
    check: {
      prompt:
        "Look at Device 1 (Silicon Solar Cell, band gap = 1.1 eV). Why do standard silicon rooftop panels convert only about 20%–24% of total incoming sunlight power into electricity rather than 100%?",
      choices: [
        "Silicon absorbs 100% of solar wavelengths equally, yet copper roof wiring erases 76% as stray magnetic fields",
        "Photons <1.1 eV pass unabsorbed, while photons >1.1 eV shed excess energy above the band gap as heat",
        "Silicon photovoltaic cells consume external grid AC electricity to create solar photons before generating current",
      ],
      correct: 1,
    },
    reteach:
      "When explaining any wave device in technical terms, map a clean 3-stage pipeline: (1) Emitter / Source (what creates the wave—sunlight photons, laser diode, piezoelectric crystal, or AC antenna), (2) Wave-Matter Interaction (how matter guides, reflects, or absorbs it—total internal reflection at n_core > n_clad, acoustic impedance reflection, p-n band-gap absorption, or antenna resonance), and (3) Useful Output (DC electric current, decoded digital bits, or echo-timed depth map). Keeping mechanical sound waves distinct from electromagnetic waves prevents classic mix-ups like thinking ultrasound uses radiation or radio needs air.",
    transfer: {
      setting: "autonomous-vehicle LiDAR rangefinder",
      prompt:
        "An autonomous car's LiDAR roof unit fires short 905 nm near-infrared laser pulses (traveling at c = 3.00 x 10^8 m/s in air) and detects a reflection off a stopped bicycle after a round-trip delay of Δt = 2.00 x 10^-7 s (200 nanoseconds). Applying the exact same echo-ranging physics as ultrasound, how far ahead is the bicycle?",
      choices: [
        "60.0 m ahead, because total round-trip optical path c * Δt directly gives the one-way distance to the bicycle",
        "30.0 m ahead, because one-way range d = (c * Δt)/2 = (3.00 x 10^8)(2.00 x 10^-7)/2 = 30.0 m",
        "15.0 m ahead, because 905 nm laser pulses lose half their speed in air upon bouncing off metal bicycle rims",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Doctors choose 5 MHz ultrasound rather than medical X-rays to monitor fetal development, yet choose X-rays rather than ultrasound to inspect a hairline fracture inside a thick adult skull bone. Which technical wave-matter explanation justifies BOTH choices?",
      choices: [
        "Ultrasound uses ionizing EM waves that penetrate dense skull bone while medical X-rays reflect completely off soft skin",
        "Both diagnostic ultrasound and hospital X-rays are mechanical sound waves differing solely in transducer speaker volume",
        "Non-ionizing ultrasound images soft fetal tissue safely but reflects off bone, whereas ionizing X-rays penetrate skull bone",
      ],
      correct: 2,
      rubric: {
        what: "Communicate technical explanations of how engineered devices apply wave behaviors and wave-matter interactions to transmit and capture energy and information",
        notYet: "Confuses mechanical sound waves with electromagnetic waves or names devices without tracing how wave-matter interactions generate the output.",
        partly: "Traces the input and output of one wave device accurately, needing one cue to compute round-trip ranging or specify the internal wave-matter mechanism (band gap, TIR, impedance).",
        yes: "Clearly explains how wave behaviors (reflection, TIR, modulation) and wave-matter interactions (photoelectric band gaps, piezoelectricity, tissue absorption) enable device performance.",
      },
    },
  },
};
