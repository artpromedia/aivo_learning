/**
 * K12-9 Wave 4 authored skill-lesson source: High School Science Grade 9 (Part A)
 * (`science-g9a`, 33 NGSS HS skills compiled with `science-g9b` into
 * `science-g9-lessons-fall-2026`).
 *
 * High-school NGSS inquiry lessons for Spark covering Earth and Space Sciences
 * (solar nuclear fusion and life span, Big Bang spectroscopy/CMB/primordial
 * abundances, stellar nucleosynthesis, Keplerian orbital mechanics, crustal
 * age patterns and plate tectonics, radiometric timelines of early Earth,
 * dual-scale landform evolution, Earth-system feedbacks, mantle convection
 * and seismic structure, radiative climate energy budgets, water properties
 * and rock weathering, quantitative global carbon ledgers, and biosphere-
 * geosphere coevolution), Environmental Science (environmental drivers of
 * human settlement, full-cost resource comparisons, fishery harvest
 * simulations, mitigation technology evaluation, and regional climate
 * projection impacts), Engineering in Science (societal design criteria/
 * constraints and coupled system simulations), and Biology (DNA-to-protein
 * coding, hierarchical organ-system organization, homeostasis feedback
 * investigations, mitosis and cellular differentiation, photosynthesis
 * energy capture, biomolecule biosynthesis from sugar and mineral atoms,
 * cellular respiration bond-energy accounting, multi-scale carrying capacity,
 * landscape-scale biodiversity analysis, aerobic vs anaerobic decomposition,
 * trophic energy/matter mathematics, biotic carbon cycling, and ecosystem
 * resilience versus regime shifts).
 */

export const lessons = {
  // =========================================================================
  // EARTH & SPACE SCIENCES — SPACE SYSTEMS & HISTORY OF EARTH (6 skills)
  // =========================================================================

  "ngss.hs-ess1-1": {
    materials: "solar interior cutaway diagram, proton-proton fusion mass table, and electromagnetic spectrum cards",
    stimulus:
      "Solar Core Fusion & Energy Transport Dataset\nCore Temperature: 1.5 x 10^7 K | Total Main-Sequence Lifespan: ~10.0 billion years (Current Age: 4.6 billion years)\nProton-Proton Chain Mass Accounting: 4 protons (1H) = 4.0291 u -> 1 helium-4 nucleus (4He) = 4.0015 u | Mass Deficit Converted to Energy = 0.0276 u (~0.68% of input mass) via E = mc^2\nSolar Mass Converted to Radiation: 4.3 x 10^9 kg/s | Luminosity: 3.83 x 10^26 W | Mean Irradiance at Earth (1.0 AU): 1,361 W/m^2\nTransport Zones: Core (nuclear fusion) -> Radiative Zone (photon absorption/re-emission) -> Convective Zone (buoyant plasma) -> Photosphere (electromagnetic radiation into vacuum)",
    teach:
      "The Sun shines for billions of years because extreme temperature and gravitational pressure in its core fuse hydrogen nuclei into helium nuclei through the proton-proton chain. In every completed fusion cycle, four protons totaling 4.0291 atomic mass units become one helium-4 nucleus of 4.0015 atomic mass units, converting the missing 0.0276 u of mass into gamma-ray photon energy according to E = mc^2. That energy migrates outward through the radiative zone and convective zone before leaving the photosphere as electromagnetic radiation that crosses empty space to warm Earth. Because the Sun's core contains a finite reservoir of hydrogen, its stable main-sequence life span lasts roughly 10 billion years—leaving about 5.4 billion years from its current 4.6-billion-year age.",
    guided: {
      prompt:
        "According to the Solar Core Fusion & Energy Transport Dataset, why does fusing four hydrogen protons into one helium-4 nucleus release a huge burst of energy?",
      choices: [
        "The resulting helium-4 nucleus has 0.0276 u less mass than the four protons, and that mass deficit converts to energy via E = mc^2",
        "The four protons burn chemically with oxygen gas inside the Sun's core to form glowing plasma flames",
        "Friction between rising plasma plumes in the outer photosphere adds 0.0276 u of new nuclear mass to each helium atom",
      ],
      correct: 0,
      hint: "Compare the input mass of 4 protons (4.0291 u) to the output mass of 1 helium-4 nucleus (4.0015 u) in the dataset.",
    },
    practice: {
      prompt:
        "Using the Sun's total main-sequence lifespan and current age in the dataset, how much longer will steady core hydrogen fusion sustain the Sun's main-sequence phase, and what eventually ends it?",
      choices: [
        "Roughly 14.6 billion years, ending only when the Sun loses all gravitational attraction for its outer plasma layers",
        "Roughly 5.4 billion years, ending when core hydrogen fuel is depleted and helium ash dominates the center",
        "Roughly 11 years, ending at the conclusion of each magnetic sunspot cycle across the solar photosphere",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each region of the solar energy model to the primary physical process that moves or generates energy there.",
      pairs: [
        ["Solar core at 1.5 x 10^7 K", "Nuclear fusion converts hydrogen mass into gamma photons"],
        ["Radiative interior shell", "Photons undergo repeated absorption and re-emission outward"],
        ["Outer convective envelope", "Hot buoyant plasma rises while cooler plasma sinks"],
        ["Interplanetary vacuum to Earth", "Electromagnetic waves travel without needing a material medium"],
      ],
    },
    check: {
      prompt:
        "Space between the Sun's photosphere and Earth's upper atmosphere is nearly a total vacuum. Which heat-transfer mechanism delivers the 1,361 W/m^2 of solar power recorded at Earth's orbit?",
      choices: [
        "Thermal conduction passing kinetic collisions from atom to atom along a continuous gas bridge",
        "Buoyant plasma convection cells extending continuously from the solar chromosphere to Earth's stratosphere",
        "Electromagnetic radiation spanning ultraviolet, visible, and infrared wavelengths traveling across empty space",
      ],
      correct: 2,
    },
    reteach:
      "Think of the Sun as a balanced gravitational furnace with a measured fuel tank. Gravity crushes the core hot enough for protons to overcome electrical repulsion and fuse into helium, turning a tiny fraction (0.68%) of mass directly into energy via E = mc^2. Unlike chemical fires, fusion needs no oxygen and operates for 10 billion years; unlike conduction or convection, electromagnetic radiation carries that energy across 150 million kilometers of space to Earth. Short-term magnetic events like 11-year sunspot cycles modulate solar output by only about 0.1%, whereas core hydrogen supply sets the Sun's multi-billion-year lifespan.",
    transfer: {
      setting: "deep-space solar probe engineering",
      prompt:
        "A spacecraft moves from Earth's orbit at 1.0 AU (irradiance 1,361 W/m^2) outward to 2.0 AU in the asteroid belt. Because radiated solar energy spreads across a sphere whose area grows with distance squared, what solar irradiance reaches the spacecraft's panels at 2.0 AU?",
      choices: [
        "About 340 W/m^2, because doubling distance reduces irradiance to one-quarter of its 1.0 AU intensity",
        "About 680 W/m^2, because doubling distance reduces radiated solar flux by exactly one-half",
        "About 1,361 W/m^2, because electromagnetic waves never lose intensity per square meter in a vacuum",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which model accurately describes what happens to the Sun once core hydrogen fusion stops roughly 5.4 billion years from now?",
      choices: [
        "The Sun instantly cools into a dark rocky planet because nuclear mass can no longer produce gravity",
        "The helium-rich core contracts and heats up, igniting shell hydrogen fusion that expands the outer layers into a red giant",
        "Sunspots merge across the entire photosphere and reverse nuclear fusion by splitting helium back into hydrogen",
      ],
      correct: 1,
      rubric: {
        what: "Model solar core fusion, mass-energy conversion, radiation transport, and finite main-sequence lifespan",
        notYet: "Confuses solar fusion with chemical burning or treats solar energy output as permanent without linking to core hydrogen supply.",
        partly: "Identifies hydrogen-to-helium fusion and radiation transport, needing one cue to connect mass deficit or core fuel depletion to lifespan.",
        yes: "Accurately models core mass-energy conversion, electromagnetic radiation to Earth, and finite main-sequence evolution from hydrogen depletion.",
      },
    },
  },

  "ngss.hs-ess1-2": {
    materials: "galaxy absorption-spectrum strips, Hubble velocity-distance graph, and CMB sky-map cards",
    stimulus:
      "Extragalactic Spectroscopy & Cosmological Evidence Log\nLaboratory Hydrogen-Alpha Rest Wavelength: 656.3 nm | Hubble Expansion Slope Used: H0 = 70 km/s/Mpc\nGalaxy NGC-1357: Distance = 30 Mpc | Observed H-alpha = 660.9 nm | Recession Velocity = 2,100 km/s\nGalaxy M-99 Cluster: Distance = 80 Mpc | Observed H-alpha = 668.6 nm | Recession Velocity = 5,600 km/s\nGalaxy Abell-21: Distance = 160 Mpc | Observed H-alpha = 680.8 nm | Recession Velocity = 11,200 km/s\nCosmic Microwave Background (CMB): Nearly isotropic blackbody spectrum at 2.725 K from all sky directions\nPrimordial Gas Cloud Composition (oldest low-metal clouds): ~75% Hydrogen-1, ~25% Helium-4, trace Deuterium and Lithium-7 by mass",
    teach:
      "Cosmologists support the Big Bang model by linking three independent astronomical measurements that each point back to a hot, dense, expanding early universe. First, hydrogen absorption lines in distant galaxies shift toward longer, redder wavelengths in direct proportion to distance—showing that space itself is stretching and carrying galaxies apart. Second, radio telescopes detect the Cosmic Microwave Background, a uniform 2.725 K glow of stretched thermal photons released when the early opaque plasma first cooled enough to form neutral atoms. Third, pristine intergalactic gas clouds contain roughly 75% hydrogen and 25% helium by mass, matching the exact nuclear fusion ratios predicted for the first few minutes after expansion began.",
    guided: {
      prompt:
        "Examine the Extragalactic Spectroscopy & Cosmological Evidence Log. Why does Galaxy Abell-21 (160 Mpc) display an H-alpha line at 680.8 nm while NGC-1357 (30 Mpc) displays the same line at 660.9 nm?",
      choices: [
        "Abell-21 contains heavier hydrogen isotopes that emit lower-energy photons inside its spiral arms",
        "Light from the more distant galaxy traveled longer through expanding space, stretching its wavelength farther toward the red",
        "Interstellar dust clouds between Earth and Abell-21 absorbed blue photons and physically slowed light speed below 300,000 km/s",
      ],
      correct: 1,
      hint: "Compare each galaxy's distance with how far its observed H-alpha wavelength shifted past the 656.3 nm lab rest value.",
    },
    practice: {
      prompt:
        "An observatory measures a newly surveyed galaxy cluster at a distance of 120 Mpc. Using the linear Hubble relation shown in the Evidence Log (70 km/s per Mpc), what recession velocity does the expansion model predict?",
      choices: [
        "4,200 km/s, calculated by doubling the velocity of NGC-1357",
        "16,800 km/s, calculated by adding the velocities of M-99 Cluster and Abell-21",
        "8,400 km/s, calculated by multiplying 120 Mpc by 70 km/s/Mpc",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each astronomical observation to the specific feature of the early universe it provides evidence for.",
      pairs: [
        ["Distant galaxies show larger redshifts at greater distances", "Space has been expanding continuously over cosmic time"],
        ["Uniform 2.725 K microwave glow arrives from every direction in the sky", "Early universe was an intensely hot, dense, thermal plasma that cooled"],
        ["Oldest pristine gas clouds measure ~75% hydrogen and ~25% helium", "Brief primordial fusion occurred during the first minutes after the Big Bang"],
        ["Tiny 0.0001 K temperature ripples mapped across the CMB sky", "Early density variations seeded later galaxy clusters via gravity"],
      ],
    },
    check: {
      prompt:
        "Why could stellar fusion inside ordinary galaxies NOT by itself explain why the oldest pristine intergalactic gas clouds already contain ~25% helium by mass?",
      choices: [
        "Stars produce far too little helium across cosmic time to reach 25% in unenriched gas without also dispersing heavy metals",
        "Ordinary main-sequence stars split helium atoms back into pure hydrogen inside their convective envelopes before blowing gas outward",
        "Helium nuclei remain permanently locked inside stellar cores and cannot escape during red-giant winds or supernova blasts",
      ],
      correct: 0,
    },
    reteach:
      "No single measurement proves the Big Bang alone; its strength comes from three separate clues locking together. Think of running an expanding movie backward: if galaxies at 30, 80, and 160 Mpc are moving apart proportionally to distance (Hubble's law), rewinding puts all matter into a dense, ultra-hot state. A hot early universe must leave behind cooled blackbody afterglow radiation (the 2.725 K CMB) and a brief window of primordial fusion that locks in roughly three-quarters hydrogen and one-quarter helium before density drops too low for heavier elements to fuse.",
    transfer: {
      setting: "radio-astronomy observatory analysis",
      prompt:
        "A student inspects a spectrometer reading from a nearby Andromeda star showing a slight blueshift (655.6 nm instead of 656.3 nm) and wonders if it disproves cosmic expansion. Which explanation resolves this observation?",
      choices: [
        "Cosmic expansion reversed direction across the entire universe once galaxies finished forming stars",
        "At short local distances, mutual gravitational pull between Milky Way and Andromeda overcomes the tiny local Hubble expansion",
        "Blueshifts occur whenever a telescope observes hydrogen through Earth's lower atmosphere during winter months",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which synthesis best connects all three lines of evidence in the Cosmological Evidence Log into a unified argument for the Big Bang theory?",
      choices: [
        "Redshifted spectra show Earth sits at the fixed center of an explosion that pushed helium outward and left microwave static behind",
        "Uniform 2.725 K microwaves warm distant galaxies until their hydrogen atoms glow redder and split into 75% protons and 25% helium",
        "Distance-proportional redshifts show expanding space, the 2.725 K CMB preserves cooled relic heat, and 75% H / 25% He ratios confirm brief early fusion",
      ],
      correct: 2,
      rubric: {
        what: "Integrate galactic redshift, CMB radiation, and primordial element abundances to support the Big Bang model",
        notYet: "Cites only one observation or misinterprets redshift as galaxies flying away from Earth as a unique center.",
        partly: "Connects two cosmological clues accurately, needing one cue to integrate primordial H/He composition or CMB origin.",
        yes: "Synthesizes distance-proportional redshift, uniform 2.725 K CMB thermal relic, and 75%/25% H/He primordial abundance coherently.",
      },
    },
  },

  "ngss.hs-ess1-3": {
    materials: "periodic table of cosmic origins, stellar-mass onion-shell diagrams, and nuclear binding-energy graph",
    stimulus:
      "Stellar Nucleosynthesis Mass-Threshold Reference\nLow-to-Intermediate Mass Star (0.8–8 solar masses, e.g., Sun): Main sequence fuses H -> He; Red giant fuses He -> C and O; Core never exceeds ~10^8 K -> ends as carbon-oxygen white dwarf + planetary nebula.\nHigh-Mass Star (>8 solar masses, e.g., 15 solar masses): Gravitational pressure drives concentric shell fusion up to ~3 x 10^9 K: H -> He -> C -> Ne -> O -> Si -> Iron-56 (Fe, Z = 26) core.\nNuclear Energy Limit: Iron-56 has the peak binding energy per nucleon (~8.8 MeV); fusing iron absorbs energy rather than releasing it, removing outward thermal pressure.\nExplosive & Merger Synthesis: Core-collapse supernovae and neutron-star mergers drive rapid neutron capture (r-process), synthesizing elements heavier than iron (e.g., silver Z = 47, gold Z = 79, uranium Z = 92) and dispersing them into gas clouds.",
    teach:
      "Every chemical element heavier than lithium in Earth's crust and your own body was forged inside stars or violent stellar endings. A star's initial mass controls how tightly gravity crushes its core, which sets the maximum core temperature and therefore the heaviest atomic nuclei it can fuse. Sun-like stars reach temperatures high enough to fuse hydrogen into helium and helium into carbon and oxygen before shedding their outer envelopes as planetary nebulae. Only massive stars above eight solar masses ignite successive fusion shells all the way to iron-56, where fusion turns endothermic and triggers a core-collapse supernova—while rapid neutron capture in supernovae and neutron-star mergers builds elements beyond iron such as gold and uranium.",
    guided: {
      prompt:
        "According to the Stellar Nucleosynthesis Mass-Threshold Reference, why does a 1-solar-mass star stop core fusion after building carbon and oxygen instead of forming an iron core?",
      choices: [
        "Low-mass stars lose their inward gravitational pull completely once helium nuclei start combining into carbon",
        "Carbon and oxygen atoms cannot undergo nuclear reactions inside a stellar core unless iron catalysts are present",
        "Its lower mass cannot generate the gravitational compression and core temperature needed for carbon fusion",
      ],
      correct: 2,
      hint: "Look at the core temperature limit for a 0.8–8 solar-mass star compared with the 3 x 10^9 K reached inside a 15-solar-mass star.",
    },
    practice: {
      prompt:
        "Once a 15-solar-mass supergiant accumulates an iron-56 core, why does core collapse begin almost instantaneously rather than continuing calmly into heavier fusion shells?",
      choices: [
        "Fusing iron-56 absorbs thermal energy rather than releasing it, removing outward pressure against gravity",
        "Iron-56 nuclei are lighter than helium, allowing the dense outer hydrogen envelope to drift into space",
        "Iron-56 nuclei spontaneously decay into pure hydrogen gas within seconds, cooling the supergiant core",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each chemical element found on Earth to the primary cosmic stage or event that synthesized its atomic nuclei.",
      pairs: [
        ["Hydrogen-1 (Z = 1) in ocean water", "Big Bang primordial formation"],
        ["Carbon-12 (Z = 6) in DNA molecules", "Helium fusion in red giant cores"],
        ["Silicon-28 (Z = 14) in quartz sand", "Advanced shell fusion in massive stars (>8 solar masses)"],
        ["Gold-197 (Z = 79) in crustal ore veins", "Rapid neutron capture in neutron-star mergers and supernovae"],
      ],
    },
    check: {
      prompt:
        "Astronomers compare spectra of two star clusters: ancient globular cluster M92 contains stars with very low iron and oxygen levels, while the young Orion Nebula stars are rich in carbon, oxygen, silicon, and iron. What accounts for this composition difference?",
      choices: [
        "Young Orion stars are hotter, so their surfaces chemically convert pure hydrogen into iron via surface lightning",
        "Young Orion stars formed from interstellar gas clouds previously enriched by earlier generations of supernovae and red-giant winds",
        "Ancient M92 stars lost their iron and oxygen atoms when passing planets stripped away their outer atmospheres",
      ],
      correct: 1,
    },
    reteach:
      "Fuse heavier nuclei, pay a higher electrical toll: protons repel one another more strongly as atomic number increases, so fusing carbon or oxygen takes far higher core temperature and pressure than fusing hydrogen. Only high-mass stars pack enough gravity to climb the fusion ladder up to iron-56. At iron-56, the energy payoff stops—fusing iron drains energy rather than supplying it—so gravity wins, the core implodes, and shockwaves plus neutron-rich mergers forge elements heavier than iron and seed future solar systems.",
    transfer: {
      setting: "planetary geology museum exhibit",
      prompt:
        "A museum placard notes that Earth's core holds vast amounts of iron while Earth's crust contains radioactive uranium-238 (Z = 92) that helps heat the mantle today. What does the presence of uranium-238 on Earth reveal about the cloud that formed our solar system?",
      choices: [
        "Our young Sun forged uranium-238 inside its core during its first million years and blew it onto rocky planets",
        "Earth's own inner-core pressure fused molten iron atoms directly into uranium-238 shortly after planetary cooling",
        "Earlier supernovae or neutron-star mergers seeded the pre-solar nebula with r-process heavy nuclei before our Sun formed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classmate argues that our Sun will eventually explode as a core-collapse supernova and scatter newly forged gold across our galaxy. Which evidence-based critique evaluates this claim accurately?",
      choices: [
        "At 1 solar mass, the Sun stops at carbon-oxygen fusion and ends as a white dwarf, forging neither iron nor gold",
        "The Sun will explode as a core-collapse supernova, yet its shockwave will fuse only hydrogen and helium rather than gold",
        "The Sun will skip carbon and silicon fusion entirely and synthesize uranium once its outer convective zone expands",
      ],
      correct: 0,
      rubric: {
        what: "Link stellar mass and evolutionary stage to the exact range of atomic nuclei forged and dispersed",
        notYet: "Attributes all heavy elements equally to every star regardless of mass or misses why iron stops exothermic fusion.",
        partly: "Distinguishes Sun-like stars from massive stars, needing one cue to explain endothermic iron fusion or r-process origins beyond iron.",
        yes: "Clearly explains how stellar mass limits fusion ceilings, why iron triggers collapse, and how explosive/merger events forge elements beyond iron.",
      },
    },
  },

  "ngss.hs-ess1-4": {
    materials: "Kepler's Third Law calculator card, elliptical orbit string-and-pin board, and planetary parameter table",
    stimulus:
      "Solar System Orbital Parameters Table (Kepler's Third Law: T^2 = a^3, with period T in Earth years and semi-major axis a in AU; perihelion r_p = a(1 - e), aphelion r_a = a(1 + e))\nVenus: a = 0.72 AU | Eccentricity e = 0.007 | Orbital Period T = 0.61 yr\nEarth: a = 1.00 AU | Eccentricity e = 0.017 | Orbital Period T = 1.00 yr\nCeres (dwarf planet): a = 2.77 AU | Eccentricity e = 0.076 | Orbital Period T = 4.61 yr\nComet Halley: a = 17.8 AU | Eccentricity e = 0.967 | Orbital Period T = 75.1 yr | r_p = 0.59 AU | r_a = 35.0 AU",
    teach:
      "Kepler's laws turn gravity into a quantitative forecast for where any orbiting body will travel and when it will arrive. Every planet, asteroid, or comet traces an ellipse with the Sun at one focus, described by its semi-major axis a and eccentricity e, which directly set closest approach r_p = a(1 - e) and farthest distance r_a = a(1 + e). Because an orbiting body sweeps equal areas in equal time intervals (Kepler's second law), it accelerates as it approaches perihelion and slows down near aphelion. Finally, Kepler's third law (T^2 = a^3 in Earth years and astronomical units) links orbital size straight to orbital period: knowing either distance or period lets you calculate the other cleanly.",
    guided: {
      prompt:
        "Astronomers catalog an outer-belt asteroid orbiting the Sun with a semi-major axis of a = 4.00 AU. Applying Kepler's third law (T^2 = a^3) from the Orbital Parameters Table, what is the asteroid's orbital period T?",
      choices: [
        "8.0 Earth years, because a^3 = 4^3 = 64 and the square root of 64 is 8.0",
        "16.0 Earth years, because a^2 = 16 gives the orbital period directly in years",
        "64.0 Earth years, because cubing the semi-major axis directly equals the orbital period",
      ],
      correct: 0,
      hint: "Compute a^3 = 4.00 x 4.00 x 4.00 = 64 first, then take the square root to find T.",
    },
    practice: {
      prompt:
        "A newly tracked periodic comet orbits the Sun with semi-major axis a = 5.0 AU and eccentricity e = 0.60. What are the comet's perihelion (r_p) and aphelion (r_a) distances from the Sun?",
      choices: [
        "r_p = 4.4 AU and r_a = 5.6 AU, found by subtracting and adding 0.60 directly to 5.0 AU",
        "r_p = 2.0 AU and r_a = 8.0 AU, found from 5.0(1 - 0.60) and 5.0(1 + 0.60)",
        "r_p = 3.0 AU and r_a = 10.0 AU, found by multiplying 5.0 by 0.60 and doubling 5.0",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each orbital prediction task to the mathematical relation or Keplerian principle that solves it.",
      pairs: [
        ["Calculating an asteroid's year length from its 4.0 AU semi-major axis", "Kepler's Third Law (T^2 = a^3)"],
        ["Comparing a comet's orbital velocity near the Sun versus past Neptune", "Kepler's Second Law (equal areas in equal time)"],
        ["Finding closest and farthest solar distances from a and e", "Ellipse focus geometry: r_p = a(1 - e) and r_a = a(1 + e)"],
        ["Explaining why a circular orbit has nearly constant orbital speed", "Near-zero eccentricity keeps solar distance and gravity steady"],
      ],
    },
    check: {
      prompt:
        "Comet Halley has an eccentricity of 0.967, sweeping from 0.59 AU at perihelion out to 35.0 AU at aphelion over its 75.1-year orbit. Where along its orbit does Halley travel with its greatest orbital velocity, and why?",
      choices: [
        "At aphelion (35.0 AU), because the comet must cross a much longer curved orbital arc in the outer solar system",
        "Midway between perihelion and aphelion, because solar gravitational pull acts at right angles to motion there",
        "At perihelion (0.59 AU), because solar gravity peaks there and equal-area sweeps require higher orbital speed",
      ],
      correct: 2,
    },
    reteach:
      "Two common calculation snags trip students up on orbits: forgetting to take the square root in T^2 = a^3, and adding or subtracting e directly instead of multiplying by a. Always write the full formula: for period, cube a first, then take the square root (or square T first, then take the cube root to find a). For closest and farthest points, multiply a by (1 - e) and (1 + e). And remember Kepler's second law visually: a short, fat wedge near the Sun has the same area as a long, skinny wedge far from the Sun, so the body moves much more rapidly along the short-radius arc near perihelion.",
    transfer: {
      setting: "exoplanet transit observatory",
      prompt:
        "An astronomer studying a distant star with the same mass as our Sun observes a giant planet completing one full orbit every T = 27.0 Earth years. Using T^2 = a^3, what is the planet's semi-major axis?",
      choices: [
        "9.0 AU, because 27^2 = 729 and the cube root of 729 is 9.0",
        "3.0 AU, because the cube root of 27 is 3.0 without squaring the period",
        "13.5 AU, because dividing the orbital period in half yields the semi-major axis",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mission planners place an Earth-observing weather satellite in a highly elliptical Molniya orbit (perigee 600 km, apogee 39,700 km) so it lingers high over northern latitudes. Which orbital principle explains why the satellite spends over 8 hours of its 12-hour period near apogee?",
      choices: [
        "Upper-atmosphere aerodynamic drag brakes the satellite strongly at 39,700 km altitude while fading near 600 km",
        "Orbital speed drops sharply at apogee to sweep equal area per hour, keeping the satellite far longer on the distant arc",
        "Earth's gravitational pull reverses direction above 20,000 km altitude and holds the satellite nearly motionless",
      ],
      correct: 1,
      rubric: {
        what: "Use Kepler's laws and elliptical orbital parameters to compute periods, distances, and velocity variations",
        notYet: "Applies linear arithmetic instead of T^2 = a^3 or predicts constant speed throughout an eccentric ellipse.",
        partly: "Sets up Kepler's laws correctly for either period or velocity variation, needing one cue to complete roots or perihelion/aphelion factors.",
        yes: "Accurately computes orbital period/semi-major axis via T^2 = a^3, calculates r_p and r_a, and explains unequal dwell times via equal-area sweeps.",
      },
    },
  },

  "ngss.hs-ess1-5": {
    materials: "South Atlantic seafloor magnetic-stripe chart, ocean drilling core ages, and plate boundary cross-section",
    stimulus:
      "South Atlantic Seafloor & Continental Margin Drilling Survey\nMid-Atlantic Ridge Axis (0 km): Basalt Age = 0.4 Ma | Magnetic Polarity = Normal | Sediment Thickness = 2 m\nEast Flank Site E1 (400 km east): Basalt Age = 20 Ma | Magnetic Polarity = Reversed | Sediment Thickness = 115 m\nWest Flank Site W1 (400 km west): Basalt Age = 20 Ma | Magnetic Polarity = Reversed | Sediment Thickness = 118 m\nEast Margin Site E2 (1,600 km east): Basalt Age = 80 Ma | Magnetic Polarity = Normal | Sediment Thickness = 460 m\nAdjacent West African Craton (continental granite): Radiometric Zircon Age = 2,850 Ma (2.85 Ga)",
    teach:
      "Earth's crustal ages follow a stark geographic contrast that plate tectonics explains cleanly: ocean-floor basalt is nowhere older than about 200 million years, whereas continental cratons preserve rocks nearly 4 billion years old. At divergent mid-ocean ridges, rising magma cools into new oceanic crust that locks in Earth's magnetic polarity and steadily migrates outward in matching mirror-image stripes on both flanks. As oceanic lithosphere travels away from the ridge, it cools, thickens, accumulates deeper marine sediment, and becomes denser than the underlying asthenosphere until it subducts back into the mantle at deep-ocean trenches. Buoyant, silica-rich continental crust is too low in density to subduct, so continents stay afloat at the surface across billions of years of tectonic recycling.",
    guided: {
      prompt:
        "Using the South Atlantic Drilling Survey data for the Ridge Axis (0 km) and Site E1 (400 km east, age 20 Ma), what is the half-spreading rate of the East Flank in centimeters per year?",
      choices: [
        "0.5 cm/yr, calculated by dividing the 20 Ma rock age by the 400 km ridge distance",
        "2.0 cm/yr, calculated from 400 km / 20 Ma = 20 km/Ma, which equals 2.0 cm/yr",
        "20.0 cm/yr, calculated by treating 1 km per million years as equal to 1.0 cm/yr",
      ],
      correct: 1,
      hint: "Divide 400 km by 20 Ma to get 20 km/Ma, then convert using 1 km = 100,000 cm and 1 Ma = 1,000,000 yr (so 10 km/Ma = 1 cm/yr).",
    },
    practice: {
      prompt:
        "Assuming the South Atlantic seafloor spread at a steady half-rate of 20 km/Ma, what basalt age would ocean drillers expect at a site 1,000 km west of the Mid-Atlantic Ridge axis?",
      choices: [
        "20 Ma, because the west flank stays fixed in age once magnetic polarity reverses",
        "200 Ma, found by multiplying 1,000 km by the 0.2 Ma ridge-axis calibration factor",
        "50 Ma, found by dividing the 1,000 km distance by the 20 km/Ma half-spreading rate",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each geological observation from ocean basins and continents to the plate-tectonic process that produces it.",
      pairs: [
        ["Matching reversed magnetic stripes 400 km east and west of a ridge", "Symmetric seafloor spreading recording geomagnetic reversals"],
        ["Oceanic sediment thickening from 2 m at the ridge to 460 m at 1,600 km", "Older crust spends more millions of years accumulating marine fallout"],
        ["Zero intact oceanic basalt older than ~200 Ma anywhere on Earth", "Dense, cooled oceanic plates subduct back into the mantle at trenches"],
        ["Granitic continental shields preserving 2.85–4.0 Ga minerals", "Low-density continental crust resists subduction and remains buoyant"],
      ],
    },
    check: {
      prompt:
        "Why is the adjacent West African Craton (2,850 Ma) more than thirty-five times older than the South Atlantic basalt at Site E2 (80 Ma) just offshore?",
      choices: [
        "Buoyant continental granite resists subduction, whereas dense ocean basalt continuously forms at ridges and recycles at trenches",
        "Deep seawater chemically dissolves radioactive isotopes in submerged ocean basalt and resets its radiometric clock every 100 Ma",
        "Early meteorite bombardments completely remelted Earth's ocean basins 180 Ma ago while sparing thick granitic continental shields",
      ],
      correct: 0,
    },
    reteach:
      "Think of oceanic crust as a conveyor belt and continental crust as a cork floating on top of the water. New oceanic basalt wells up at mid-ocean ridges (age ~0 Ma), moves outward symmetrically on both sides (creating matching ages and magnetic stripes), gathers deeper sediment with distance, and finally dives back into the mantle at subduction trenches once it becomes cold and dense. Because continental granite is much less dense than the mantle, it never sinks down the conveyor belt—so continents accumulate rocks billions of years old while ocean floors renew completely every ~200 million years.",
    transfer: {
      setting: "Pacific Ocean drilling expedition",
      prompt:
        "In the East Pacific, seafloor spreads at a faster half-rate of 5.0 cm/yr (50 km/Ma). Compared with the South Atlantic (20 km/Ma), what age of basalt do researchers recover 1,500 km west of the East Pacific Rise?",
      choices: [
        "75 Ma, because ocean crust age depends strictly on ridge distance at the Atlantic rate",
        "30 Ma, because dividing 1,500 km by 50 km/Ma yields younger crust at that distance",
        "300 Ma, because rapid ridge magma output builds thicker, older basalts across the basin",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A geologist finds symmetric magnetic reversals, progressively older basalt, and thickening deep-sea mud on both sides of a submerged mountain chain, while an ocean trench borders the basin's far edge. Which complete explanation accounts for all four observations?",
      choices: [
        "Submarine rivers eroded the ridge symmetrically on both flanks and swept ancient continental boulders down into the deep border trench",
        "Thermal contraction of Earth's cooling crust wrinkled the seafloor upward at the ridge and dropped sediment evenly across the whole basin",
        "Divergent spreading builds symmetric crust at the ridge, sediments thicken outward with age, and old dense crust subducts at the trench",
      ],
      correct: 2,
      rubric: {
        what: "Evaluate seafloor ages, magnetic symmetry, sediment thickness, and continental craton ages using plate tectonics",
        notYet: "Treats oceanic and continental crust as the same age or cannot connect ridge distance to spreading rate.",
        partly: "Identifies seafloor spreading from age symmetry, needing one cue to compute spreading rates or explain continental buoyancy versus subduction.",
        yes: "Accurately calculates spreading rates and synthesizes ridge creation, magnetic symmetry, sediment accumulation, and subduction recycling to explain crustal age patterns.",
      },
    },
  },

  "ngss.hs-ess1-6": {
    materials: "radiometric decay curve sheet, meteorite/lunar/zircon timeline cards, and half-life calculator",
    stimulus:
      "Early Solar System Radiometric & Cratering Evidence Archive\nAllende Chondrite Meteorite (calcium-aluminum inclusions): U-Pb radiometric age = 4.567 Ga\nLunar Highland Anorthosite (Apollo 16 breccia): Radiometric age = 4.46 Ga; heavily saturated with overlapping impact craters from early bombardment (~4.1–3.9 Ga)\nJack Hills Detrital Zircons (Western Australia): U-Pb age = 4.40 Ga; elevated oxygen-18 ratios indicating parent magma interacted with cool liquid surface water\nAcasta Gneiss (Northwest Territories, Canada): Oldest known intact continental rock = 4.03 Ga\nEarth's Oldest Extant Oceanic Crust (Western Pacific): ~0.18 Ga (180 Ma)\nReference Half-Lives: Uranium-235 -> Lead-207 (t_1/2 = 0.704 Ga) | Potassium-40 -> Argon-40 (t_1/2 = 1.25 Ga)",
    teach:
      "No intact rock from Earth's very first 500 million years survives on our planet's surface because active plate tectonics, volcanism, weathering, and erosion continuously melt and reshape Earth's crust. To reconstruct Earth's 4.56-billion-year origin and violent early history, geoscientists combine radiometric dating of our planet's oldest surviving mineral grains—such as 4.40 Ga Jack Hills zircons—with unaltered chondrite meteorites (4.567 Ga) that accreted from the same protoplanetary disk. Heavily cratered surfaces on the Moon and Mercury supply the missing physical record of intense early asteroid bombardment that Earth's active surface erased long ago. Because radioactive parent isotopes decay to stable daughter isotopes at fixed half-lives, measuring parent-to-daughter ratios anchors every event onto an absolute numerical timeline.",
    guided: {
      prompt:
        "According to the Early Solar System Evidence Archive, why do geoscientists rely on Allende chondrite meteorites (4.567 Ga) rather than Earth's oceanic crust (0.18 Ga) or Acasta Gneiss (4.03 Ga) to determine when Earth and the solar system first accreted?",
      choices: [
        "Chondrite meteorites contain far higher concentrations of oxygen fossils than terrestrial basalts, making radiometric ratios easier to read",
        "Earth's rocky crust did not start condensing from solar-nebula gas until 500 million years after all asteroid meteorites had cooled",
        "Chondrite meteorites remained unaltered since accretion, whereas tectonics, melting, and erosion recycled Earth's original crust",
      ],
      correct: 2,
      hint: "Compare what happened to rocks on geologically active Earth versus small, cold asteroids from the same early solar nebula.",
    },
    practice: {
      prompt:
        "A mineral crystal dated with Uranium-235 (half-life = 0.704 Ga) contains 12.5% remaining parent U-235 and 87.5% radiogenic daughter Pb-207. How many half-lives have elapsed, and what is the crystal's age?",
      choices: [
        "3 half-lives, giving a crystallization age of 2.112 Ga (3 x 0.704 Ga)",
        "2 half-lives, giving a crystallization age of 1.408 Ga (2 x 0.704 Ga)",
        "7 half-lives, giving a crystallization age of 4.928 Ga (7 x 0.704 Ga)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each ancient material or planetary surface feature to the specific chapter of early Earth history it reconstructs.",
      pairs: [
        ["Allende chondrite inclusions dated to 4.567 Ga", "Exact age of solar-system disk condensation and planetary accretion"],
        ["Dense overlapping craters across 4.46 Ga lunar highlands", "Intense early asteroid bombardment that also struck young Earth"],
        ["4.40 Ga Jack Hills zircon oxygen-18 isotope signatures", "Presence of liquid surface water and early crust within 160 Ma of accretion"],
        ["4.03 Ga Acasta Gneiss metamorphic terrane", "Oldest preserved intact continental bedrock surviving crustal recycling"],
      ],
    },
    check: {
      prompt:
        "Why does the Moon preserve thousands of massive 4-billion-year-old impact basins while Earth—orbiting right beside the Moon—shows fewer than 200 confirmed impact craters today?",
      choices: [
        "Earth's stronger gravity deflected almost every early rocky asteroid away from our crust and steered impactors directly onto the Moon",
        "Plate subduction, volcanism, water erosion, and wind steadily erased Earth's old craters, while the airless, inactive Moon preserved them",
        "Earth's dense early nitrogen atmosphere vaporized every kilometer-scale asteroid completely before any impactor reached the solid surface",
      ],
      correct: 1,
    },
    reteach:
      "Reconstructing Earth's earliest chapter is like assembling a historical archive where local pages were burned: you check untouched copies kept in nearby vaults. Chondrite meteorites preserve the exact 4.567 Ga starting clock of the solar nebula; lunar highlands preserve the crater scars of early bombardment; tiny durable zircon crystals survive even when their parent rocks weather away, locking in U-Pb clocks and oxygen-isotope clues to liquid water at 4.40 Ga. When calculating half-lives, halve the parent fraction step by step: 100% -> 50% (1) -> 25% (2) -> 12.5% (3), then multiply the step count by the isotope's half-life.",
    transfer: {
      setting: "planetary sample-return laboratory",
      prompt:
        "Lab technicians analyze a lunar volcanic basalt using Potassium-40 (half-life = 1.25 Ga) and measure 25% remaining parent K-40 alongside 75% daughter Ar-40. When did this lunar lava flow solidify?",
      choices: [
        "1.25 Ga ago, because 25% remaining parent corresponds to one elapsed half-life",
        "3.75 Ga ago, because 75% daughter equals three quarters multiplied by 5.0 Ga",
        "2.50 Ga ago, because 25% remaining parent equals two elapsed half-lives (2 x 1.25 Ga)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student claims Earth must have been completely molten and dry until 3.8 Ga because no intact surface rock older than 4.03 Ga exists in large outcrops. Which evidence from the Archive best revises that claim?",
      choices: [
        "4.40 Ga Jack Hills zircons carry oxygen-18 ratios formed with liquid water and solid crust long before 4.03 Ga",
        "Pacific oceanic crust dated to 0.18 Ga demonstrates that liquid oceans did not condense until the Mesozoic era",
        "Allende meteorites dated to 4.567 Ga demonstrate that liquid water could not condense inside the inner solar system",
      ],
      correct: 0,
      rubric: {
        what: "Reconstruct early Earth's timeline using radiometric decay, meteorites, lunar craters, and ancient zircons",
        notYet: "Uses Earth's youngest crustal rocks to estimate planetary age or computes parent-daughter decay linearly rather than exponentially.",
        partly: "Applies radiometric half-lives or compares Earth and lunar cratering, needing one cue to link all three evidence archives into a coherent timeline.",
        yes: "Accurately calculates radiometric ages and integrates meteorites, lunar cratering, and ancient zircons to account for early Earth history despite crustal recycling.",
      },
    },
  },

  // =========================================================================
  // EARTH'S SYSTEMS — LANDFORMS, FEEDBACKS, INTERIOR, CLIMATE, WATER, CARBON (7 skills)
  // =========================================================================

  "ngss.hs-ess2-1": {
    materials: "topographic relief profile, tectonic uplift vs erosion rate table, and spatial-temporal scale matrix",
    stimulus:
      "Cascadia Margin Dual-Scale Landform Rate Table\nInternal Constructive (Steady Tectonic Uplift above Subduction Zone): Spatial Scale = ~1,000 km mountain range | Rate = +1.8 mm/yr over 10^6–10^7 years\nInternal Episodic Event (Megathrust Subduction Earthquake): Spatial Scale = ~300 km coastline | Coastal Elevation Drop = -1.2 m in minutes (recurrence ~400 yr)\nSurface Destructive (Glacial & Fluvial Valley Incision): Spatial Scale = 10–100 km watershed | Erosion Rate = -1.1 mm/yr over 10^4–10^6 years\nSurface Episodic Event (Rain-Triggered Debris Flow): Spatial Scale = 0.5 km hillslope | Local Slope Lowering = -4.0 m in a single day",
    teach:
      "Every continent, mountain belt, canyon, and ocean trench is the net product of internal constructive processes pushing rock upward and surface destructive processes wearing it down across vastly different scales of space and time. Deep tectonic forces—subduction uplift, volcanism, and seafloor spreading—build huge structural features slowly across hundreds of kilometers over millions of years, punctuated by abrupt seconds-long earthquakes or volcanic eruptions. Simultaneously, gravity, rivers, glaciers, wind, and coastal waves weather and erode rock downward, sometimes removing millimeters per year across a basin and sometimes stripping meters off a hillside in a single afternoon storm. Modeling net elevation change means comparing constructive and destructive rates across matching spatial and temporal windows.",
    guided: {
      prompt:
        "Using the Cascadia Margin Dual-Scale Landform Rate Table, if steady tectonic uplift (+1.8 mm/yr) and glacial/fluvial erosion (-1.1 mm/yr) both act simultaneously over 1.0 million years, what net elevation change occurs?",
      choices: [
        "+700 m net uplift, because the +0.7 mm/yr net rate multiplied by 1,000,000 years equals 700,000 mm (700 m)",
        "+2,900 m net uplift, because both uplift and erosion magnitudes add together to raise peaks",
        "-700 m net lowering, because surface water always removes rock more rapidly than subduction uplifts it",
      ],
      correct: 0,
      hint: "Find the net annual rate (+1.8 - 1.1 = +0.7 mm/yr), multiply by 1,000,000 years, and convert millimeters to meters (divide by 1,000).",
    },
    practice: {
      prompt:
        "During an ice age, heavy alpine glaciation accelerates Cascadia valley erosion from -1.1 mm/yr to -2.2 mm/yr while tectonic uplift remains +1.8 mm/yr. What net mean elevation change occurs over 500,000 years?",
      choices: [
        "+200 m net gain, because tectonic uplift remains positive during glaciation",
        "-200 m net lowering, because the -0.4 mm/yr net rate over 500,000 years removes 200,000 mm (200 m)",
        "-2,000 m net lowering, because 0.4 mm/yr multiplied by 500,000 years equals 2,000 m",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each Earth-shaping process by whether it acts mainly as an internal constructive driver or a surface destructive driver and by its typical scale.",
      pairs: [
        ["Continental collision uplifting the Himalayas (+5 mm/yr over 40 Ma)", "Internal constructive · continental & multi-million-year scale"],
        ["Mid-ocean ridge volcanism creating 60,000 km of basaltic seafloor", "Internal constructive · global ocean-basin scale"],
        ["Colorado River incising Grand Canyon strata over ~5–6 Ma", "Surface destructive · regional watershed & million-year scale"],
        ["Single storm landslide stripping 4 m of hillside soil in hours", "Surface destructive · local hillslope & rapid episodic scale"],
      ],
    },
    check: {
      prompt:
        "Why can a 0.5 km rain-triggered debris flow drop a local slope by 4.0 meters in one day without eliminating the overall upward growth of the 1,000 km Cascadia mountain belt?",
      choices: [
        "Debris-flow sediments rapidly recrystallize back into solid granite bedrock along the slope during the next winter",
        "Subduction uplift automatically suspends fluvial and hillslope erosion across the continent whenever heavy rainstorms arrive",
        "The landslide is local (0.5 km) and brief (one day), whereas steady uplift elevates the 1,000 km belt over millions of years",
      ],
      correct: 2,
    },
    reteach:
      "When modeling landforms at two scales, always check BOTH direction (constructive building vs destructive wearing) AND scale (how big and how long). A dramatic single-day landslide lowers one slope by 4 meters right away, yet it touches only half a kilometer once in decades. Meanwhile, a seemingly tiny +0.7 mm/yr net tectonic gain—less than the thickness of a credit card each year—stacks up to 700 meters of mountain elevation across a million years over an entire 1,000 km margin.",
    transfer: {
      setting: "oceanographic seafloor mapping",
      prompt:
        "Sonar surveys of a passive continental margin reveal a steep 40 km submarine canyon carved deep into continental-slope sediments that accumulated over 60 million years. Which paired model explains both features?",
      choices: [
        "Multi-million-year sediment buildup formed the broad slope, while episodic underwater turbidity currents carved the narrower canyon",
        "Subduction trenches melted the passive margin from below while shallow coral reefs built the canyon walls upward in one week",
        "Deep ocean tides dissolved solid granite bedrock into a 40 km canyon in ten years without depositing broad sediment layers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "The Appalachian Mountains once rivaled the modern Himalayas (~450 Ma) but today stand around 1,500–2,000 m with rounded ridges. Which dual-scale model best accounts for their present landform?",
      choices: [
        "Surface weathering and stream erosion never operated in eastern North America until continental ice sheets arrived 20,000 years ago",
        "Once ancient collision uplift ended, hundreds of millions of years of steady weathering and river erosion wore down the peaks",
        "Repeated Atlantic coastal earthquakes dropped the entire Appalachian range downward by 6,000 m in a single catastrophic century",
      ],
      correct: 1,
      rubric: {
        what: "Model how internal constructive and surface destructive processes interact across spatial and temporal scales",
        notYet: "Attributes landforms solely to one process or confuses short local events with long regional net rates.",
        partly: "Identifies internal and surface processes separately, needing one cue to compute net rates or reconcile contrasting scales.",
        yes: "Accurately calculates net elevation balance and models how slow regional tectonics and rapid local surface events jointly shape landforms.",
      },
    },
  },

  "ngss.hs-ess2-2": {
    materials: "Arctic sea-ice albedo dataset, Earth-sphere feedback loop arrows, and permafrost depth chart",
    stimulus:
      "Arctic Sea-Ice Albedo & Permafrost Monitoring Dataset (1985–2025)\n1985: Sept Sea-Ice Area = 6.9 million km^2 | Regional Albedo = 0.52 | Absorbed Solar Flux = 148 W/m^2 | Mean Permafrost Active-Layer Depth = 0.45 m\n2005: Sept Sea-Ice Area = 5.3 million km^2 | Regional Albedo = 0.41 | Absorbed Solar Flux = 182 W/m^2 | Mean Permafrost Active-Layer Depth = 0.62 m\n2025: Sept Sea-Ice Area = 4.1 million km^2 | Regional Albedo = 0.31 | Absorbed Solar Flux = 213 W/m^2 | Mean Permafrost Active-Layer Depth = 0.84 m\nSurface Reflectivity Reference: Bright Sea Ice Albedo = 0.60–0.80 | Dark Open Ocean Water Albedo = 0.06–0.10",
    teach:
      "Earth's cryosphere, hydrosphere, atmosphere, geosphere, and biosphere are tightly coupled, so altering one surface property can trigger cascading feedback loops across multiple systems. In the Arctic dataset, losing 2.8 million km^2 of bright sea ice between 1985 and 2025 exposed dark ocean water, dropping regional albedo from 0.52 to 0.31 and raising absorbed solar radiation by 65 W/m^2. That extra ocean warmth melts even more ice and thaws coastal permafrost—an amplifying (positive) feedback loop where the initial warming intensifies itself. By contrast, a stabilizing (negative) feedback—such as warmer, wetter climates accelerating chemical weathering of silicate rocks that draws down atmospheric CO2 over geological time—pushes a system back toward balance.",
    guided: {
      prompt:
        "According to the Arctic Sea-Ice Albedo & Permafrost Monitoring Dataset, how did the 1985-to-2025 ice decline alter absorbed solar energy, and why does this interaction qualify as a positive (amplifying) feedback?",
      choices: [
        "Absorbed solar flux fell by 65 W/m^2 because open water reflects more sunlight than snow-covered sea ice, stabilizing regional temperatures",
        "Absorbed solar flux rose by 65 W/m^2 as dark ocean water replaced reflective ice, adding extra warmth that accelerates further ice melt",
        "Absorbed solar flux stayed constant while albedo dropped because sunlight intensity at the Arctic Circle cannot vary with surface cover",
      ],
      correct: 1,
      hint: "Subtract 148 W/m^2 (1985) from 213 W/m^2 (2025) and compare the reflectivity of sea ice (0.60–0.80) with dark open water (0.06–0.10).",
    },
    practice: {
      prompt:
        "The dataset shows mean Arctic permafrost active-layer depth deepening by 0.39 m between 1985 and 2025. Which cross-system chain describes the amplifying feedback linking this cryosphere change to the biosphere and atmosphere?",
      choices: [
        "Thawing permafrost chills coastal ocean currents -> shuts down summer evaporation -> expands bright regional snow cover",
        "Deepening thawed soil seals atmospheric oxygen underground -> halts plant respiration -> cools the Arctic lower atmosphere",
        "Thawing permafrost lets microbes decay ancient carbon -> vents CH4 and CO2 to air -> adds warming and deepens further thaw",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each Earth-system feedback chain as either an amplifying (positive) feedback or a stabilizing (negative) feedback.",
      pairs: [
        ["Warming melts bright snow -> lower albedo -> more solar energy absorbed -> further warming", "Amplifying (positive) feedback"],
        ["Higher temperatures boost evaporation -> more water vapor traps infrared heat -> further warming", "Amplifying (positive) feedback"],
        ["Warming speeds rain-driven silicate rock weathering -> draws down atmospheric CO2 -> slows warming", "Stabilizing (negative) feedback"],
        ["Surface warms -> emits more outgoing infrared radiation (Planck response) -> resists runaway heating", "Stabilizing (negative) feedback"],
      ],
    },
    check: {
      prompt:
        "A student reads that the ice-albedo loop is a 'positive feedback' and concludes it must therefore be beneficial for Arctic wildlife. Which clarification corrects this vocabulary misconception?",
      choices: [
        "In systems science, 'positive' means an output amplifies the initial change, not that the outcome is desirable",
        "In systems science, 'positive' means only that mean surface temperatures stay above 0 degrees Celsius year-round",
        "In systems science, 'positive' means two interacting Earth systems cancel out each other's temperature shifts",
      ],
      correct: 0,
    },
    reteach:
      "Never confuse the everyday meaning of 'positive' (good) with the systems-science meaning of 'positive feedback' (self-reinforcing). To classify any Earth-system loop, trace one full circle: start with the initial nudge (for example, +1°C warming), follow how Sphere A changes Sphere B (ice melts -> darker ocean absorbs +65 W/m^2 more solar energy), and check whether the return arrow pushes in the SAME direction as the nudge (amplifying/positive) or the OPPOSITE direction to brake the nudge (stabilizing/negative).",
    transfer: {
      setting: "tropical watershed deforestation study",
      prompt:
        "Satellite telemetry over a large tropical rainforest shows that clearing 30% of forest canopy lowers plant transpiration, reducing regional rainfall and increasing dry-season wildfires that kill adjacent intact forest. What kind of Earth-system feedback does this data record?",
      choices: [
        "A stabilizing negative feedback, because losing canopy cools soil temperatures enough to regrow forest automatically",
        "An amplifying positive feedback, because canopy loss cuts rainfall and fuels fires that drive further forest loss",
        "An isolated biosphere shift with no measurable causal connection to atmospheric humidity or regional precipitation",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Between 1985 and 2025, Arctic sea-ice loss lowered albedo from 0.52 to 0.31 while deepening permafrost thaw from 0.45 m to 0.84 m. Which evidence-based claim best explains why Arctic warming is proceeding roughly three to four times faster than the global average?",
      choices: [
        "The Sun passes directly overhead at the North Pole in summer, doubling top-of-atmosphere solar input over the Arctic",
        "Deep ocean currents channel radioactive geothermal heat solely into polar shallow seas while skipping equatorial basins",
        "Coupled sea-ice albedo loss and permafrost carbon release multiply initial warming far more strongly at high latitudes",
      ],
      correct: 2,
      rubric: {
        what: "Analyze geoscience data to trace cross-system cascades and distinguish amplifying from stabilizing feedbacks",
        notYet: "Treats surface changes as isolated within one sphere or misinterprets 'positive feedback' as beneficial.",
        partly: "Traces one cross-system link accurately from the dataset, needing one cue to close the feedback loop or distinguish amplifying vs stabilizing behavior.",
        yes: "Uses quantitative geoscience data to trace multi-sphere cascades and accurately differentiate amplifying (positive) from stabilizing (negative) feedbacks.",
      },
    },
  },

  "ngss.hs-ess2-3": {
    materials: "Earth interior seismic wave-speed profile, P/S-wave shadow-zone diagram, and convection tank model",
    stimulus:
      "Earth Interior Seismic & Thermal Profile\nLithosphere (0–100 km): Rigid solid silicate crust + uppermost mantle | Density = 2.8–3.3 g/cm^3 | P-waves & S-waves transmit rapidly\nAsthenosphere & Mantle (100–2,900 km): Ductile solid peridotite rock | Temp = 1,300–3,700°C | P-waves & S-waves both transmit (slower in warm low-velocity zone)\nOuter Core (2,900–5,150 km): Liquid iron-nickel alloy | Density = 9.9–12.2 g/cm^3 | P-waves refract sharply; S-waves completely blocked (shadow zone >104°)\nInner Core (5,150–6,371 km): Solid iron-nickel | Temp ~5,400°C | Density = 12.8–13.1 g/cm^3 (intense pressure prevents melting)\nInternal Thermal Energy Budget: ~50% ongoing radioactive decay (U-238, Th-232, K-40) + ~50% primordial planetary accretion & core-crystallization heat",
    teach:
      "Geophysicists cannot drill 2,900 kilometers to Earth's core, yet earthquake seismic waves act like a planetary CT scan revealing both the state of matter and thermal circulation deep inside Earth. Transverse shear waves (S-waves) travel only through solids, so the fact that S-waves pass through the entire mantle and then vanish beyond 104 degrees proves the mantle is solid rock while the outer core is liquid iron-nickel alloy. Even though the mantle is solid, extreme temperatures heated by radioactive decay and primordial interior heat allow deep peridotite rock to creep plastically over millions of years. Hotter lower-mantle rock expands slightly, lowers its density, and rises buoyantly, while cooled oceanic lithosphere grows denser and sinks at subduction zones—driving thermal convection that powers plate tectonics.",
    guided: {
      prompt:
        "According to the Earth Interior Seismic & Thermal Profile, what seismic observation proves that Earth's mantle (100–2,900 km) is solid rather than a molten magma ocean while the outer core (2,900–5,150 km) is liquid?",
      choices: [
        "P-waves travel exclusively through liquid magma, so recording them inside the outer core proves the mantle is molten",
        "Earthquake waves stop completely at 100 km depth, preventing seismic stations from measuring rock phases below plates",
        "S-waves cross the entire mantle to 2,900 km and vanish at the liquid outer core, forming a shadow zone beyond 104°",
      ],
      correct: 2,
      hint: "Check which wave type (P-wave or S-wave) cannot propagate through a liquid and note the exact depth where it disappears.",
    },
    practice: {
      prompt:
        "Why does solid mantle rock rise near hot deep plumes and sink at cold oceanic subduction zones even though both regions share nearly identical silicate mineral composition?",
      choices: [
        "Heating expands deep rock so lower density lifts it, while cooling thickens oceanic plates so higher density sinks them",
        "Radioactive uranium atoms push hot mantle rock upward magnetically while iron pulls cold ocean plates toward the poles",
        "Surface ocean tides exert enough downward water weight at deep trenches to press solid plates into the inner core",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each layer or heat mechanism of Earth's interior to its evidence-backed physical property or role in matter cycling.",
      pairs: [
        ["Ductile solid asthenosphere (100–660 km)", "Transmits S-waves slowly while deforming by solid-state creep"],
        ["Liquid iron-nickel outer core (2,900–5,150 km)", "Blocks seismic S-waves and convects to generate Earth's magnetic field"],
        ["Solid iron-nickel inner core (5,150–6,371 km)", "Remains solid at ~5,400°C because extreme overlying pressure raises melting point"],
        ["Decay of U-238, Th-232, and K-40 plus primordial heat", "Supplies thermal energy sustaining mantle convection for billions of years"],
      ],
    },
    check: {
      prompt:
        "Seismic tomography images reveal ribbons of faster-than-average seismic wave speeds descending from the Peru-Chile and Mariana trenches deep into the lower mantle. What do those fast seismic anomalies represent in a thermal convection model?",
      choices: [
        "Narrow plumes of superheated liquid lava shooting upward from the outer core toward ocean trenches",
        "Cool, dense slabs of subducted oceanic lithosphere sinking downward as the return limb of convection",
        "Hollow underground caverns filled with trapped seawater pulled deep into the lower mantle by quakes",
      ],
      correct: 1,
    },
    reteach:
      "A common trap is picturing tectonic plates floating on a glowing liquid ocean of magma. Seismic S-waves disprove that immediately: S-waves travel through the entire 2,800 km mantle, meaning the mantle is overwhelmingly solid rock! Like glacier ice or warm modeling wax, solid mantle rock flows very slowly—centimeters per year—under huge pressure and high heat. Heat from radioactive decay and the hot core lowers deep rock density so it creeps upward, while chilled seafloor rock becomes dense and sinks at trenches, closing a slow solid-state convection loop.",
    transfer: {
      setting: "planetary comparative geophysics",
      prompt:
        "Mars has roughly half Earth's diameter and lost a much larger fraction of its internal heat early in solar system history, forming a thick, immobile rigid lithosphere. How would Mars's seismic and tectonic activity compare with Earth's?",
      choices: [
        "Mars would exhibit faster seafloor spreading than Earth because cold rock deforms more readily than hot ductile rock",
        "Mars would sustain identical active plate subduction because solar insolation drives mantle convection on both worlds",
        "Lower internal heat flow yields weak mantle convection and a stagnant single-plate lid rather than active recycling",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which model accurately links Earth's internal heat sources, seismic state of matter, and surface plate movement into one coherent physical mechanism?",
      choices: [
        "Radioactive decay and primordial heat drive density-based solid-state mantle convection and slab sinking that move rigid plates",
        "Solar radiation penetrates deep ocean water to boil a completely liquid mantle whose bubbling waves push rigid continents laterally",
        "Earth's solid inner core melts the rigid lithosphere directly at 50 km depth, letting continents slide downhill toward the equator",
      ],
      correct: 0,
      rubric: {
        what: "Model mantle thermal convection and matter cycling from seismic wave and internal-heat evidence",
        notYet: "Describes the mantle as a liquid magma ocean or attributes plate motion to external surface forces like wind or sunlight.",
        partly: "Identifies convection driven by density differences, needing one cue to cite seismic S-wave proof of a solid mantle or radioactive heat sources.",
        yes: "Uses seismic wave evidence to establish Earth's layered physical states and models density-driven solid-state mantle convection fueled by internal heat.",
      },
    },
  },

  "ngss.hs-ess2-4": {
    materials: "Earth top-of-atmosphere radiative budget diagram, forcing timescale table, and energy balance calculator",
    stimulus:
      "Earth Global Mean Energy Budget & Radiative Forcing Model (Top of Atmosphere)\nIncoming Solar Radiation (global 24-hr mean): 340.0 W/m^2\nReflected Solar Radiation (clouds, aerosols, ice, land; planetary albedo = 0.294): 100.0 W/m^2\nNet Absorbed Solar Radiation: 240.0 W/m^2\nOutgoing Longwave Infrared Radiation (current perturbed state): 238.9 W/m^2\nNet Earth Energy Imbalance (EEI): +1.1 W/m^2 (over 90% accumulating as ocean heat content)\nClimate Forcing Timescales: Milankovitch orbital variations (10,000–100,000 yr) | Explosive volcanic stratospheric sulfate aerosols (1–3 yr, ~-2.5 W/m^2 peak) | Greenhouse-gas accumulation (decades to centuries, +3.3 W/m^2)",
    teach:
      "Earth's global average temperature stays steady only when incoming absorbed solar energy exactly balances outgoing longwave infrared radiation leaving the top of the atmosphere. In our current energy budget, Earth absorbs 240.0 W/m^2 of solar shortwave energy (340.0 incoming minus 100.0 reflected) but radiates only 238.9 W/m^2 back to space as infrared heat, creating a net positive Earth Energy Imbalance of +1.1 W/m^2 that steadily warms the oceans, land, and air. Any factor that shifts either side of this ledger—changing planetary reflectivity (volcanic aerosols, ice cover), altering solar input geometry (Milankovitch orbital cycles), or absorbing more outgoing infrared radiation (greenhouse gases like CO2 and CH4)—drives climate change over that driver's characteristic timescale.",
    guided: {
      prompt:
        "Examine the Earth Global Mean Energy Budget Model. Why does the +1.1 W/m^2 Earth Energy Imbalance cause global temperature to keep rising even though incoming sunlight (340.0 W/m^2) has remained virtually unchanged?",
      choices: [
        "Added greenhouse gases trap outgoing infrared heat, trimming loss to 238.9 W/m^2 while 240.0 W/m^2 enters",
        "Planetary albedo fell close to zero over recent decades, letting all 340.0 W/m^2 of solar flux reach the ocean",
        "Incoming solar radiation actually doubled inside the stratosphere before reaching top-of-atmosphere sensors",
      ],
      correct: 0,
      hint: "Compare Net Absorbed Solar Radiation (240.0 W/m^2) against Outgoing Longwave Infrared Radiation (238.9 W/m^2).",
    },
    practice: {
      prompt:
        "Suppose a massive tropical volcanic eruption injects reflective sulfate aerosols into the stratosphere, raising reflected solar radiation from 100.0 W/m^2 to 103.0 W/m^2 while outgoing longwave stays at 238.9 W/m^2. What temporary net Earth Energy Imbalance results?",
      choices: [
        "+4.1 W/m^2, adding 3.0 W/m^2 directly onto the +1.1 W/m^2 imbalance to drive rapid global warming",
        "-1.9 W/m^2, because absorbed solar drops to 237.0 W/m^2, leaving a deficit below 238.9 W/m^2 outgoing",
        "-3.0 W/m^2, because every extra watt reflected subtracts directly from zero without the +1.1 W/m^2 base",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each climate forcing mechanism to the energy-budget pathway and timescale on which it alters Earth's climate.",
      pairs: [
        ["Milankovitch eccentricity and axial-tilt cycles", "Redistributes seasonal high-latitude sunlight over 10,000–100,000 years"],
        ["Stratospheric volcanic sulfate aerosol veil", "Increases reflected solar albedo, causing cooling for 1–3 years"],
        ["Fossil-fuel CO2 and CH4 accumulation", "Reduces outgoing longwave infrared escape over decades to centuries"],
        ["Continental ice-sheet growth during glacial periods", "Raises surface albedo, reinforcing cooling across thousands of years"],
      ],
    },
    check: {
      prompt:
        "Ice-core records show that over the past 800,000 years, Earth alternated between ice ages and warm interglacials roughly every 100,000 years. Why can Milankovitch orbital shifts trigger ice ages even though they barely change Earth's total annual sunlight?",
      choices: [
        "Orbital shifts pause Earth's axial rotation for several thousand years, freezing the unlit hemisphere solid",
        "Orbital shifts stop greenhouse gases from absorbing longwave infrared photons inside the upper troposphere",
        "Lower northern summer sunlight lets snow persist year-round, triggering amplifying ice-albedo and CO2 feedbacks",
      ],
      correct: 2,
    },
    reteach:
      "Treat Earth's climate like a bank account for energy measured in watts per square meter (W/m^2). Deposits equal Absorbed Solar (Incoming minus Reflected). Withdrawals equal Outgoing Longwave Infrared. Whenever Deposits > Withdrawals (like 240.0 vs 238.9 = +1.1 W/m^2), the energy balance rises—mostly warming the oceans—until Earth becomes warm enough to radiate 240.0 W/m^2 again. Whenever Withdrawals > Deposits (such as after a major reflective volcanic eruption), Earth loses net heat and cools until balance returns.",
    transfer: {
      setting: "planetary energy-balance modeling",
      prompt:
        "Climate modelers simulate doubling atmospheric CO2, which initially trims outgoing longwave radiation by 3.7 W/m^2 (from 240.0 down to 236.3 W/m^2). How does Earth eventually reach a new, warmer equilibrium temperature?",
      choices: [
        "A warmer surface and troposphere radiate more infrared outward until outgoing flux matches absorbed solar again",
        "Incoming solar luminosity automatically decreases by 3.7 W/m^2 to offset Earth's higher atmospheric CO2 levels",
        "Earth warms endlessly without equilibrium because longwave infrared emission cannot rise once CO2 doubles",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A policy briefing claims that because volcanic eruptions cool Earth for two years, volcanic aerosols will permanently cancel ongoing greenhouse-gas warming. Using the Energy Budget Model, why is this claim scientifically flawed?",
      choices: [
        "Explosive eruptions inject only water droplets into the lower troposphere that never reflect incoming sunlight",
        "Volcanic aerosols settle out in 1–3 years (brief cooling), while added CO2 persists for centuries (sustained warming)",
        "Greenhouse gases reflect incoming solar shortwave light just like sulfate aerosols, making both effects identical",
      ],
      correct: 1,
      rubric: {
        what: "Analyze radiative inflows, outflows, forcing timescales, and energy imbalance in Earth's climate model",
        notYet: "Conflates weather timescales with forcing timescales or miscalculates net energy imbalance from incoming, reflected, and outgoing fluxes.",
        partly: "Computes net energy imbalance accurately, needing one cue to link specific forcing mechanisms (aerosols, orbital cycles, greenhouse gases) to their timescales.",
        yes: "Accurately calculates radiative balance shifts and explains how inflows, outflows, and forcing timescales govern climate change.",
      },
    },
  },

  "ngss.hs-ess2-5": {
    materials: "porous sandstone and limestone samples, pH 5.6 carbonic-acid solution, calorimeter cup, and digital mass balance",
    stimulus:
      "High-School Geoscience Lab: Water Properties & Rock Alteration Trials\nTrial 1 — Freeze-Thaw Mechanical Weathering: Saturated porous sandstone block (120.0 g dry) cycled 25 times between +15°C and -10°C (water expands ~9% upon freezing) -> Shed fragments = 8.4 g (7.0% mass loss) | Dry sandstone control cycled identically -> Shed fragments = 0.2 g (0.17%)\nTrial 2 — Chemical Dissolution: Crushed limestone (CaCO3, 50.0 g) immersed 14 days in CO2-equilibrated rainwater (carbonic acid, pH 5.6) -> Lost 3.6 g (7.2%) | Identical 50.0 g limestone in neutral distilled water (pH 7.0) -> Lost 0.4 g (0.8%)\nTrial 3 — Specific Heat Capacity: 10,450 J thermal energy supplied equally to 500 g liquid water (c = 4.18 J/g·°C) and 500 g dry quartz sand (c = 0.84 J/g·°C) -> Water temperature rose +5.0°C; Sand temperature rose +24.9°C",
    teach:
      "Water's bent polar molecule and hydrogen-bonding network give it unusual physical and chemical properties that reshape Earth's crust and moderate its surface environment. Because liquid water expands by about 9% when hydrogen bonds lock into an open hexagonal ice crystal, water freezing inside rock pores exerts immense outward pressure that splits cliffs through frost wedging. As a polar solvent absorbing atmospheric CO2 to form weak carbonic acid (pH 5.6), rainwater dissolves carbonate minerals like limestone into karst caves and sinkholes. Meanwhile, water's unusually high specific heat capacity (4.18 J/g·°C—nearly five times that of quartz sand) allows oceans and lakes to absorb vast heat with minimal temperature swings, buffering coastal climates and driving thermal sea breezes.",
    guided: {
      prompt:
        "In Trial 1 of the Geoscience Lab, both the saturated sandstone block and the dry control block underwent the exact same 25 temperature cycles (+15°C to -10°C), yet the wet block lost 8.4 g while the dry block lost only 0.2 g. What experimental conclusion does this controlled comparison support?",
      choices: [
        "Thermal contraction of dry quartz grains alone caused 98% of the sandstone fracturing across cycles",
        "The ~9% volume expansion of freezing pore water—not temperature swings alone—fractured the rock",
        "Liquid water chemically dissolved 8.4 g of quartz sand grains during the brief intervals above 0°C",
      ],
      correct: 1,
      hint: "Compare the mass shed by the dry block experiencing the same temperature swings (0.2 g) with the saturated block containing pore water (8.4 g).",
    },
    practice: {
      prompt:
        "Using Trial 3's specific heat equation (Q = m·c·ΔT, with c = 4.18 J/g·°C for liquid water), how much does a 250 g sample of water warm when it absorbs 4,180 J of thermal energy?",
      choices: [
        "+1.0°C, calculated by dividing 4,180 J by 4,180 without accounting for mass",
        "+16.7°C, calculated by dividing 4,180 J by 250 g and skipping specific heat",
        "+4.0°C, calculated from 4,180 J / (250 g x 4.18 J/g·°C) = 4,180 / 1,045",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each hydrogen-bonded property of water to the Earth surface process or landform it directly drives.",
      pairs: [
        ["~9% volume expansion when liquid water freezes into ice", "Frost wedging and alpine talus slopes along mountain ridges"],
        ["Polar solvent forming weak carbonic acid with dissolved CO2", "Chemical dissolution of limestone bedrock into caverns and sinkholes"],
        ["High specific heat capacity (4.18 J/g·°C)", "Moderated coastal temperatures and daytime land-sea thermal contrast"],
        ["Liquid density and viscosity carrying suspended grains", "Fluvial sediment transport, valley incision, and river delta sorting"],
      ],
    },
    check: {
      prompt:
        "A student plans a follow-up investigation to test how particle surface area affects chemical weathering of limestone in pH 5.6 carbonic acid. Which experimental design validly isolates surface area as the independent variable?",
      choices: [
        "Put 50.0 g of intact limestone cube and 50.0 g of crushed limestone in equal pH 5.6 acid at one temperature for 14 days, then compare mass lost",
        "Put 50.0 g of crushed limestone in warm pH 4.0 acid and 25.0 g of intact granite in cold pH 7.0 water for 7 days, then compare final clarity",
        "Freeze one wet limestone block for 14 days while soaking one dry limestone cube in warm oil for 14 days, then measure final block volumes",
      ],
      correct: 0,
    },
    reteach:
      "Every surface-shaping superpower of water traces back to polar molecules linked by hydrogen bonds. Hydrogen bonds make water expand when freezing (mechanical ice wedging), pull apart ions and dissolve CO2 into carbonic acid (chemical weathering), and soak up huge amounts of heat per degree rise (high specific heat, Q = m·c·ΔT). Whenever you plan an investigation testing one of these properties, vary ONLY one factor (like moisture presence, pH, or rock surface area) while holding rock type, starting mass, volume, temperature, and time strictly identical across control and experimental trials.",
    transfer: {
      setting: "coastal civil engineering & road design",
      prompt:
        "Highway engineers pave roads in a high-elevation mountain pass that crosses 0°C more than 90 nights each winter. Using the lab results from Trial 1, why do engineers seal microscopic asphalt cracks every autumn before winter precipitation arrives?",
      choices: [
        "Sealing cracks stops dark asphalt from absorbing winter moonlight and melting below 0°C on clear nights",
        "Blocking pore water stops repeated ~9% freeze-thaw expansion from wedging hairline cracks into potholes",
        "Sealing cracks prevents dry cold mountain air from chemically dissolving quartz gravel inside the road",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two cities sit at the exact same latitude (37°N): San Francisco on the Pacific coast averages 11°C in January and 18°C in July, while Wichita inland averages 0°C in January and 27°C in July. Which evidence from the Geoscience Lab best accounts for San Francisco's narrow 7°C seasonal swing?",
      choices: [
        "Coastal seawater dissolves shoreline granite during winter storms, releasing chemical energy that keeps ocean beaches warm",
        "Repeated frost wedging along Pacific sea cliffs generates enough mechanical friction heat to moderate coastal air temperatures",
        "Water's high specific heat (4.18 vs 0.84 J/g·°C for sand) absorbs summer heat and releases winter heat gradually along coasts",
      ],
      correct: 2,
      rubric: {
        what: "Plan controlled tests of water's properties and link experimental data to rock weathering and surface processes",
        notYet: "Changes multiple variables simultaneously in an investigation plan or mismatches water properties to surface outcomes.",
        partly: "Links one water property to a surface change accurately, needing one cue to design a clean control or compute Q = m·c·ΔT.",
        yes: "Designs controlled experiments isolating a water property and quantitatively connects freeze-thaw expansion, chemical dissolution, and specific heat to Earth processes.",
      },
    },
  },

  "ngss.hs-ess2-6": {
    materials: "global carbon-flux ledger board, reservoir mass tokens, and conservation-balance worksheet",
    stimulus:
      "Annual Global Carbon Flux Ledger (Gigatons of Carbon per year, GtC/yr)\nReservoir Stocks: Atmosphere = 880 GtC | Surface Ocean = 900 GtC | Terrestrial Biosphere & Soils = 2,300 GtC | Fossil & Sedimentary Geosphere > 60,000,000 GtC\nAnnual Fluxes INTO Atmosphere: Terrestrial plant & soil respiration = +119.0 GtC/yr | Ocean outgassing = +88.0 GtC/yr | Fossil fuel combustion & cement = +9.5 GtC/yr | Deforestation & land-use change = +1.1 GtC/yr\nAnnual Fluxes OUT OF Atmosphere: Terrestrial photosynthesis = -122.0 GtC/yr | Ocean surface dissolution = -90.6 GtC/yr",
    teach:
      "Earth is essentially a closed system for matter, so carbon atoms are never created or destroyed—they only move among the atmosphere, hydrosphere, biosphere, and geosphere at measurable rates. Keeping a quantitative carbon ledger means checking that every gigaton entering one reservoir leaves another reservoir cleanly. In the Annual Global Carbon Flux Ledger, natural biological and oceanic exchanges are enormous (+119.0 and +88.0 GtC/yr entering versus -122.0 and -90.6 GtC/yr leaving), yet they nearly offset each other; adding +9.5 GtC/yr from ancient geosphere fossil fuels plus +1.1 GtC/yr from deforestation tips the atmosphere into a +5.0 GtC/yr net accumulation. Tracking inflows minus outflows across every reservoir reveals both where excess carbon accumulates and why cutting geosphere extraction alters atmospheric growth directly.",
    guided: {
      prompt:
        "Sum all fluxes entering the atmosphere and subtract all fluxes leaving the atmosphere in the Annual Global Carbon Flux Ledger. What is the net annual change in atmospheric carbon stock?",
      choices: [
        "+10.6 GtC/yr, because terrestrial ecosystems and oceans absorb zero anthropogenic carbon",
        "-5.0 GtC/yr, because photosynthesis and ocean uptake together exceed all atmospheric inflows",
        "+5.0 GtC/yr, because total inflows (217.6 GtC/yr) exceed total outflows (212.6 GtC/yr) by 5.0 GtC/yr",
      ],
      correct: 2,
      hint: "Add all four positive fluxes (+119.0 + 88.0 + 9.5 + 1.1 = 217.6) and subtract the two negative fluxes (122.0 + 90.6 = 212.6).",
    },
    practice: {
      prompt:
        "Check conservation of mass across all four Earth reservoirs in the Ledger: the geosphere loses 9.5 GtC/yr from fossil extraction, the atmosphere gains +5.0 GtC/yr, and the surface ocean gains a net +2.6 GtC/yr (90.6 in minus 88.0 out). What is the net annual change in the terrestrial biosphere and soils?",
      choices: [
        "+1.9 GtC/yr (122.0 uptake - 119.0 respiration - 1.1 deforestation), balancing the 9.5 GtC/yr fossil input",
        "+3.0 GtC/yr net biosphere gain (122.0 uptake - 119.0 respiration), leaving 1.1 GtC/yr deforestation uncounted",
        "-4.1 GtC/yr net biosphere loss, subtracting 122.0 GtC/yr uptake from respiration plus fossil fuel emissions",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each carbon-transfer process to the exact directional exchange between two Earth reservoirs.",
      pairs: [
        ["Burning coal and natural gas in power plants", "Geosphere -> Atmosphere"],
        ["Forest trees fixing CO2 into cellulose and wood", "Atmosphere -> Biosphere"],
        ["Dissolution of atmospheric CO2 forming carbonic acid in seawater", "Atmosphere -> Hydrosphere"],
        ["Marine shells and dead plankton compacting into limestone", "Hydrosphere/Biosphere -> Geosphere"],
      ],
    },
    check: {
      prompt:
        "Suppose global fossil fuel combustion drops by 50% (from +9.5 to +4.75 GtC/yr) while every other inflow and outflow in the Ledger remains unchanged. How would the atmosphere's net annual carbon balance change?",
      choices: [
        "Atmospheric carbon would drop by -4.75 GtC/yr immediately because total fossil emissions fell in half",
        "Atmospheric carbon would still edge up at +0.25 GtC/yr (212.85 in minus 212.60 out), nearly halting growth",
        "Atmospheric carbon would keep climbing at +5.0 GtC/yr because natural soil respiration sets the net balance",
      ],
      correct: 1,
    },
    reteach:
      "A carbon ledger works exactly like double-entry accounting: carbon cannot appear out of thin air. Every positive entry in one sphere must have an equal negative entry in another sphere. Even though natural photosynthesis (-122 GtC/yr) and respiration (+119 GtC/yr) look huge compared to fossil fuels (+9.5 GtC/yr), those natural loops nearly cancel out—so the one-way transfer of 9.5 GtC/yr from deep geosphere rock into the fast surface cycle is what forces the atmosphere (+5.0), oceans (+2.6), and land biosphere (+1.9) to absorb the surplus (5.0 + 2.6 + 1.9 = 9.5).",
    transfer: {
      setting: "regional forest-carbon inventory audit",
      prompt:
        "A regional watershed forest initially holds 420 million tons of carbon (MtC). A severe wildfire oxidizes 18 MtC from wood into atmospheric CO2, and during the following two years young saplings pull 3 MtC back from air into living tissue. Which ledger entry respects mass conservation?",
      choices: [
        "Biosphere drops to 402 MtC while atmospheric carbon stays flat because intense wildfire destroys carbon atoms",
        "Biosphere climbs to 423 MtC from sapling regrowth while atmospheric carbon rises simultaneously by +18 MtC",
        "Biosphere changes by -15 MtC (405 MtC left) while the atmosphere logs an equal, opposite net gain of +15 MtC",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A commenter notes that natural terrestrial respiration (+119 GtC/yr) is more than twelve times larger than fossil fuel emissions (+9.5 GtC/yr) and argues fossil fuels therefore cannot explain rising atmospheric CO2. Which quantitative rebuttal from the Ledger directly refutes that claim?",
      choices: [
        "Natural respiration (+119) and outgassing (+88) are exceeded by natural uptake (-212.6), leaving fossil/land inputs behind the +5.0 GtC/yr rise",
        "Natural plant and soil respiration emits carbon monoxide rather than CO2, so living ecosystems never add carbon to the atmospheric reservoir",
        "Photosynthesis operates solely inside surface oceans while terrestrial trees route all fixed carbon directly into deep sedimentary rock layers",
      ],
      correct: 0,
      rubric: {
        what: "Build and audit quantitative carbon-flux ledgers conserving mass across Earth's four reservoirs",
        notYet: "Compares gross single-direction fluxes without subtracting return outflows or loses carbon atoms across reservoirs.",
        partly: "Computes net atmospheric accumulation accurately, needing one cue to balance all four reservoirs simultaneously.",
        yes: "Accurately calculates net fluxes, verifies cross-reservoir mass conservation, and distinguishes large balanced natural cycles from net anthropogenic imbalance.",
      },
    },
  },

  "ngss.hs-ess2-7": {
    materials: "geologic timeline cards, Banded Iron Formation rock photo, and stromatolite-to-forest coevolution chart",
    stimulus:
      "Coevolution of Biosphere and Geosphere Geologic Record\n3.5 Ga: Fossil stromatolite reefs (oxygenic photosynthetic cyanobacteria) form in shallow seas; atmospheric O2 < 0.001%.\n2.4–2.0 Ga (Great Oxidation Event): Thick Banded Iron Formations (BIFs) precipitate globally as biologically produced O2 oxidizes dissolved oceanic Fe^2+ into insoluble iron oxides; red-bed iron-oxide sandstones appear on land; obligate anaerobic microbes retreat to anoxic muds.\n0.60–0.54 Ga: Atmospheric O2 rises above ~10%, forming a UV-blocking stratospheric ozone (O3) shield and supporting high-energy aerobic respiration in large multicellular animals.\n0.42–0.36 Ga: Deep-rooted vascular plants colonize continents, accelerating bedrock chemical weathering into deep soils, stabilizing riverbanks, and drawing down atmospheric CO2.",
    teach:
      "Earth's nonliving systems and living organisms did not evolve on separate tracks—they continuously reshaped each other in a two-way coevolutionary dance spanning over 3.5 billion years. Early photosynthetic cyanobacteria transformed an anoxic planet by releasing oxygen that rusted dissolved oceanic iron into Banded Iron Formations and eventually oxygenated the sky. That biologically manufactured oxygen then altered Earth's atmosphere by generating a stratospheric ozone screen against damaging ultraviolet radiation and supplying the high-yield electron acceptor needed for aerobic multicellular animals to evolve. Hundreds of millions of years later, rooted land plants fractured bare rock into fertile soil, changed braided streams into stabilized meandering rivers, and lowered global CO2 levels.",
    guided: {
      prompt:
        "According to the Coevolution Geologic Record, how do Banded Iron Formations (2.4–2.0 Ga) provide physical rock evidence that living organisms altered Earth's hydrosphere and geosphere?",
      choices: [
        "Cyanobacterial O2 oxidized dissolved marine Fe^2+ into insoluble iron oxides that precipitated as banded rock strata",
        "Early multicellular marine animals actively mined iron ore from coastal cliffs and sorted it into striped sea beds",
        "Iron-rich oxidized meteorites bombarded Earth's shallow oceans continuously across the entire 2.4–2.0 Ga interval",
      ],
      correct: 0,
      hint: "Trace what happened to dissolved iron ions in seawater once cyanobacteria began pumping free O2 into marine waters.",
    },
    practice: {
      prompt:
        "After biologically produced oxygen accumulated above ~10% in the atmosphere around 0.60–0.54 Ga, how did that altered abiotic atmosphere in turn change the course of biological evolution?",
      choices: [
        "Elevated atmospheric oxygen shut down marine photosynthesis globally, returning ocean life to single-celled anaerobes",
        "Atmospheric O2 built a UV-blocking ozone shield and powered aerobic respiration, enabling large multicellular animals",
        "Dissolved atmospheric oxygen corroded continental granite shields into mud, removing shallow coastal marine habitats",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each documented event from Earth's history according to whether life primarily changed an abiotic Earth system or an altered Earth system primarily reshaped life.",
      pairs: [
        ["Cyanobacteria releasing O2 that rusted marine iron into BIF strata", "Biosphere reshaping hydrosphere and geosphere"],
        ["Deep-rooted Devonian forests breaking bedrock into thick soils and stabilizing riverbanks", "Biosphere reshaping geosphere and hydrosphere"],
        ["Stratospheric ozone shield blocking lethal UV so organisms could survive on sunlit land", "Abiotic atmosphere enabling new biosphere evolution"],
        ["Oxygen toxicity forcing obligate anaerobic microbes into deep anoxic sediments", "Abiotic chemistry redirecting biosphere habitats"],
      ],
    },
    check: {
      prompt:
        "Geologists observe a sharp shift in 400-million-year-old river sediments from wide, shallow, constantly shifting braided channels to narrow, deep, meandering river channels lined with mudstone banks. Which biological innovation accounts for this geomorphic change?",
      choices: [
        "Armored marine trilobites migrated upstream and carved narrow channels through loose coastal gravel bars",
        "Sudden continental volcanism cemented broad braided floodplains into steep, immobile basaltic river gorges",
        "Deep-rooted vascular land plants stabilized riverbank soils against erosion and built cohesive clay floodplains",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating coevolution claims, always look for a TWO-WAY arrow: Life -> Earth AND Earth -> Life. One direction shows organisms changing rocks, water, or air (cyanobacteria creating oxygen and Banded Iron Formations; plants weathering rock into soil and pulling down CO2; marine plankton building vast chalk and limestone cliffs). The return arrow shows those newly altered physical conditions filtering which organisms survive and flourish next (ozone protecting land pioneers; aerobic respiration powering complex animals; cooler climates favoring new plant groups).",
    transfer: {
      setting: "astrobiology exoplanet biosphere search",
      prompt:
        "Astronomers planning next-generation space telescopes search rocky exoplanet atmospheres for abundant free oxygen (O2) alongside trace methane (CH4). Drawing on Earth's coevolutionary record, why would detecting sustained high O2 serve as a strong biosignature?",
      choices: [
        "Free O2 reacts quickly with surface iron and rock, so sustained high levels suggest ongoing biological photosynthesis",
        "Molecular oxygen can accumulate in an atmosphere only on rocky worlds whose crusts lack iron or silicate minerals",
        "Liquid ocean water spontaneously splits into abundant stable oxygen gas whenever a planet orbits a warm sun-like star",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A textbook draft states: 'Earth's geology and atmosphere evolved purely through physical cooling and tectonics, while living things passively adapted to whatever environment existed.' Which evidence-based critique best revises this statement?",
      choices: [
        "The draft is supported because microscopic microbes and shallow roots are far too small to shift planetary rock chemistry or air composition",
        "Rock and fossil records show two-way coevolution: microbes oxygenated air and formed BIFs, while rooted plants built soils and reshaped rivers",
        "Living organisms directly initiated plate tectonics and solid-core crystallization, showing abiotic geology played no independent role on Earth",
      ],
      correct: 1,
      rubric: {
        what: "Construct two-way evidence-based arguments showing coevolution between Earth's abiotic systems and life",
        notYet: "Describes only one-way adaptation of organisms to Earth or omits physical rock/fossil evidence supporting reciprocal change.",
        partly: "Cites one direction of biosphere-geosphere interaction with evidence, needing one cue to establish the reciprocal return impact.",
        yes: "Integrates geologic and fossil evidence (stromatolites, BIFs, ozone/aerobic life, vascular-plant soils) to defend two-way coevolution.",
      },
    },
  },

  // =========================================================================
  // ENVIRONMENTAL SCIENCE — HUMAN-EARTH INTERACTIONS & CLIMATE IMPACTS (5 skills)
  // =========================================================================

  "ngss.hs-ess3-1": {
    materials: "watershed aquifer decline graph, floodplain hydrograph archive, and municipal land-use map",
    stimulus:
      "Lower River Basin Settlement & Infrastructure Record (1920–2024)\nRegional Aquifer Saturated Thickness: 1950 = 62 m | 1985 = 41 m | 2020 = 24 m (irrigation extraction = 3.2x natural recharge; wells go dry below 10 m saturated thickness)\n100-Year Floodplain Peak River Discharge: 1920–1970 mean = 1,850 m^3/s | 1995–2024 mean = 2,640 m^3/s (four levees overtopped between 2008 and 2023)\nDocumented Community Shifts: 1960s—expanded canal-fed alfalfa acreage; 2014—retired 35% of high-water acreage and subsidized precision drip irrigation; 2019—relocated wastewater treatment plant 2.4 km upslope and converted old floodplain tract into setback retention marsh",
    teach:
      "Human settlement locations, farming choices, migration trends, and civil infrastructure evolve directly in response to measurable shifts in natural resources, natural hazards, and regional climate. In the Lower River Basin Record, abundant groundwater (62 m thick in 1950) originally encouraged water-intensive alfalfa expansion, yet decades of pumping at 3.2 times natural recharge cut aquifer thickness by 38 meters (61.3%), compelling growers in 2014 to switch crops and install drip irrigation. At the same time, heavier regional precipitation events pushed peak flood discharges up by 790 m^3/s (+42.7%), overtopping historic levees four times and prompting engineers to move critical wastewater infrastructure upslope onto higher ground. Connecting dated environmental records with policy and building changes explains why communities adapt their plans.",
    guided: {
      prompt:
        "According to the Lower River Basin Settlement & Infrastructure Record, what quantitative shift in regional groundwater explains the community's 2014 decision to retire 35% of alfalfa acreage and subsidize drip irrigation?",
      choices: [
        "Aquifer thickness swelled from 24 m to 62 m, waterlogging farm fields from below and requiring surface drains",
        "Pumping at 3.2x recharge cut aquifer thickness 38 m (62 m to 24 m), nearing the 10 m dry-well threshold",
        "Peak flood discharge fell by 790 m^3/s after 1995, leaving irrigation canals completely empty every spring",
      ],
      correct: 1,
      hint: "Compare the 1950 and 2020 aquifer saturated thickness readings alongside the 10 m dry-well limit.",
    },
    practice: {
      prompt:
        "Between 1920–1970 and 1995–2024, mean 100-year peak river discharge rose from 1,850 m^3/s to 2,640 m^3/s (+42.7%) and overtopped levees four times. Why did the city relocate its wastewater plant 2.4 km upslope and restore a setback marsh in 2019 instead of simply patching the old riverbank wall?",
      choices: [
        "Wastewater treatment microbes only break down organic sludge at elevations more than two kilometers above rivers",
        "Paving setback wetlands with concrete aprons removes storm surges rapidly through rapid chemical absorption",
        "Higher peak flows expanded the floodplain hazard, so upslope relocation and marsh storage cut failure risk",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each environmental driver recorded in human history to the documented community or infrastructure adaptation it triggered.",
      pairs: [
        ["Depleting groundwater aquifer approaching dry-well floor", "Retiring water-intensive crops and adopting precision drip irrigation"],
        ["Intensifying 100-year flood discharges overtopping historic levees", "Relocating critical utilities upslope and creating setback marshes"],
        ["Active fault mapping revealing liquefiable bay-fill soils", "Enforcing seismic building retrofits and zoning limits near fault lines"],
        ["Multi-decade drought shrinking glacial meltwater reservoirs", "Building inter-basin storage, water reuse plants, and xeriscaping rules"],
      ],
    },
    check: {
      prompt:
        "Between 1985 and 2020 (35 years), the basin's aquifer dropped 17 m (about 0.49 m/yr). If that unmitigated decline rate had continued past 2020 without the 2014 conservation reforms, roughly how soon would the 24 m remaining thickness hit the 10 m dry-well floor?",
      choices: [
        "In roughly 28–29 years (14 m usable thickness remaining divided by ~0.49 m/yr)",
        "In roughly 120 years (62 m original thickness divided by ~0.5 m/yr decline rate)",
        "In roughly 5 years (10 m dry-well limit divided by ~2.0 m/yr pumping estimate)",
      ],
      correct: 0,
    },
    reteach:
      "When reading an environmental history case study, pair each human decision with its matching physical record: (1) Resource availability (water, fertile soil, minerals, arable land) drives where economies grow or shrink; (2) Natural hazards (floods, earthquakes, wildfires, storm surges) drive where buildings are reinforced or relocated; (3) Climate shifts alter both resource supply and hazard frequency over decades. Always cite the exact trend numbers from the dataset to connect cause and community response.",
    transfer: {
      setting: "coastal port infrastructure planning",
      prompt:
        "Tide-gauge records at a coastal port show nuisance high-tide flooding jumped from 3 days/year in 1980 to 26 days/year in 2024 as local sea level rose 18 cm. Which planning adjustment directly reflects this environmental record?",
      choices: [
        "Lowering storm-drain outfalls below mean low tide so coastal gravity routes seawater backward into harbor streets",
        "Elevating new piers, adding tidal backflow valves, and updating coastal zoning maps for higher water levels",
        "Rebuilding ground-level electrical substations from 1970 elevation blueprints because ocean tide heights vary randomly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A regional history report mentions that a 19th-century mining town grew rapidly near a rich silver vein, survived an 1890 flood by moving houses uphill, and shrank by 80% after the ore ran out and a 1930s drought dried local springs. Which integrated explanation accounts for the town's entire trajectory?",
      choices: [
        "Human settlement trajectories depend exclusively on rail freight tariffs and remain unaffected by physical geology or climate",
        "Periodic natural hazards alone determine town size while mineral deposits and water supply play no role in population stability",
        "Rich silver drew settlers, flood hazards shifted housing uphill, and ore depletion plus drought drove later out-migration",
      ],
      correct: 2,
      rubric: {
        what: "Use empirical resource, hazard, and climate records to explain shifts in human settlement and infrastructure",
        notYet: "Describes community actions without citing underlying resource, hazard, or climate data trends.",
        partly: "Connects one environmental factor (such as drought or flooding) to a planning decision, needing one cue to quantify trends or integrate multiple drivers.",
        yes: "Quantitatively links resource depletion, changing hazard intensity, and climate records directly to land-use, agricultural, and infrastructure decisions.",
      },
    },
  },

  "ngss.hs-ess3-2": {
    materials: "standardized lifecycle cost-benefit matrix, externality accounting sheet, and water-use comparison chart",
    stimulus:
      "Regional 20-Year Electricity Resource Matrix (Standardized per 1,000 MWh Delivered)\nProposal A (Coal Plant Upgrade): Direct build/fuel cost = $68,000 | Externalized health & carbon cost = $54,000 | Total Full Cost = $122,000 | Grid Reliability Benefit = $145,000 | Water Consumed = 2,200 m^3\nProposal B (Utility Solar + Battery Storage): Direct build/storage cost = $82,000 | Externalized manufacturing & recycling cost = $10,000 | Total Full Cost = $92,000 | Grid Reliability Benefit = $145,000 | Water Consumed = 95 m^3\nProposal C (Combined-Cycle Natural Gas): Direct build/fuel cost = $64,000 | Externalized methane & carbon cost = $36,000 | Total Full Cost = $100,000 | Grid Reliability Benefit = $145,000 | Water Consumed = 810 m^3",
    teach:
      "Comparing competing energy or mineral extraction proposals requires placing every option on identical units and counting FULL costs rather than upfront sticker price alone. In the Regional 20-Year Electricity Resource Matrix, all three designs are normalized per 1,000 MWh delivered so benefits ($145,000 in grid reliability value) can be compared fairly. Looking narrowly at direct utility bills makes Proposal C ($64,000) appear cheapest and Proposal B ($82,000) most expensive, yet once externalized air-pollution healthcare costs, greenhouse-gas damages, end-of-life battery recycling, and cooling-water demand are included under consistent assumptions, Proposal B delivers the highest benefit-to-full-cost ratio (1.58) with 95% less water consumption than coal. Evaluating design trade-offs rigorously exposes hidden externalities and regional resource constraints.",
    guided: {
      prompt:
        "Using the standardized Total Full Cost and Grid Reliability Benefit ($145,000) in the Resource Matrix, which proposal achieves the highest benefit-to-full-cost ratio?",
      choices: [
        "Proposal A (Coal Upgrade), with a benefit-to-full-cost ratio of 1.19 ($145,000 / $122,000)",
        "Proposal C (Natural Gas), with a benefit-to-full-cost ratio of 1.45 ($145,000 / $100,000)",
        "Proposal B (Solar + Battery Storage), with a benefit-to-full-cost ratio of 1.58 ($145,000 / $92,000)",
      ],
      correct: 2,
      hint: "Divide $145,000 by each proposal's Total Full Cost ($122,000, $92,000, and $100,000) and find the largest quotient.",
    },
    practice: {
      prompt:
        "Why does normalizing every proposal to the same functional unit (per 1,000 MWh delivered over 20 years) matter before calculating cost-benefit ratios?",
      choices: [
        "Shared units let lifespan, fuel throughput, and storage be compared fairly instead of skewing by project size",
        "Shared units ensure that every competing electricity design receives an identical environmental externality score",
        "Shared units remove the need to count battery recycling or particulate healthcare costs inside full project budgets",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Categorize each item in a mineral or energy lifecycle assessment as a Direct Financial Cost, an Environmental/Social Externality, or a Resource-Efficiency Benefit.",
      pairs: [
        ["Purchase price of solar panels, inverters, and turbine hardware", "Direct financial cost"],
        ["Asthma hospitalizations and crop losses linked to particulate emissions", "Environmental and social externality"],
        ["Acid mine drainage remediation after open-pit ore extraction closes", "Environmental and social externality"],
        ["2,105 m^3 of municipal river water conserved per 1,000 MWh generated", "Resource-efficiency benefit"],
      ],
    },
    check: {
      prompt:
        "A utility planner argues for Proposal C solely because its direct cost ($64,000) is $18,000 lower than Proposal B's direct cost ($82,000). Which evidence from the Matrix exposes what that narrow comparison omits?",
      choices: [
        "Proposal C delivers zero grid reliability benefit over 20 years compared to Proposal B's $145,000 reliability value",
        "Proposal C adds $26,000 more in externalities and uses 8.5x more water (810 vs 95 m^3), pushing full cost above B",
        "Proposal B carries zero lifecycle or recycling expenses, whereas Proposal C turbines require full replacement yearly",
      ],
      correct: 1,
    },
    reteach:
      "A sound resource cost-benefit comparison follows three rules: (1) Lock everyone to common units (like per 1,000 MWh or per metric ton of purified metal); (2) Count both direct build/operating dollars AND externalized lifecycle costs (pollution health impacts, carbon damages, land reclamation, recycling); (3) Check non-monetary local bottlenecks—such as arid-region water scarcity—where saving 2,105 m^3 of water per 1,000 MWh can outweigh small upfront price gaps.",
    transfer: {
      setting: "critical-mineral battery supply chain",
      prompt:
        "An electronics consortium compares two ways to obtain 1 metric ton of refined lithium-cobalt cathode material worth $24,000: urban battery recycling costs $14,000 direct + $2,000 environmental ($16,000 full cost), while new open-pit mining costs $11,000 direct + $9,000 tailings/water cleanup ($20,000 full cost). Which sourcing plan delivers the superior benefit-to-full-cost ratio?",
      choices: [
        "Open-pit mining (ratio 2.18), because environmental cleanup expenses are excluded from mineral ratios",
        "Both plans tie at 1.20 because both pathways produce identical $24,000 refined battery cathode material",
        "Urban recycling (ratio 1.50 = $24,000 / $16,000), beating open-pit mining (1.20 = $24,000 / $20,000)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A drought-prone desert county must select one proposal from the Electricity Resource Matrix. Which recommendation best integrates full cost-benefit ratios with regional environmental constraints?",
      choices: [
        "Choose Proposal B (Solar + Battery): it yields the highest full-cost ratio (1.58) and uses just 95 m^3 of water",
        "Choose Proposal A (Coal Upgrade): consuming 2,200 m^3 of cooling water per 1,000 MWh raises local desert humidity",
        "Reject all three regional energy proposals because none achieves a full-cost benefit ratio exceeding 1.00",
      ],
      correct: 0,
      rubric: {
        what: "Compare competing energy and mineral resource designs using standardized full-cost-benefit ratios and externalities",
        notYet: "Ranks proposals purely on upfront direct price while omitting externalized environmental, health, or recycling costs.",
        partly: "Computes benefit-to-cost ratios correctly, needing one cue to incorporate non-monetary constraints like water demand or recycling externalities.",
        yes: "Normalizes competing options accurately, computes full-cost ratios including externalities, and synthesizes economic and environmental trade-offs.",
      },
    },
  },

  "ngss.hs-ess3-3": {
    materials: "fishery harvest-simulation table, logistic yield curve, and trophic biodiversity readout",
    stimulus:
      "Coastal Kelp-Forest & Groundfish Fishery Simulation (Carrying Capacity K = 10,000 tons; maximum annual biological regeneration = 1,250 tons/yr at stock = 5,000 tons)\nRule 1 (Open Harvest, 3,000 t/yr quota): Yr 0 = 8,000 t -> Yr 5 = 3,100 t -> Yr 10 = 420 t | Biodiversity Index = 0.34 (predator loss triggers sea-urchin overgrazing of kelp)\nRule 2 (Adaptive Quota, 1,200 t/yr + 20% No-Take Reserve): Yr 0 = 8,000 t -> Yr 5 = 6,400 t -> Yr 10 = 6,350 t | Biodiversity Index = 0.84 (stable food supply & fishing livelihoods)\nRule 3 (Complete Closure, 0 t/yr): Yr 0 = 8,000 t -> Yr 5 = 9,400 t -> Yr 10 = 9,850 t | Biodiversity Index = 0.90 (local fishing revenue = $0; community forced to import protein)",
    teach:
      "Computational simulations let resource managers test harvest rules over decades before risking real-world ecosystem collapse. In any renewable fishery, forest, or aquifer, sustainability hinges on comparing human extraction rate against the ecosystem's biological regeneration rate, which peaks near half of carrying capacity (1,250 tons/yr in this kelp-forest model). Pulling 3,000 tons/yr under Rule 1 drains stock faster than fish reproduce, collapsing both the human fishery and kelp biodiversity when urchin predators vanish. Conversely, Rule 3 maximizes biodiversity at 0.90 but wipes out local fishing livelihoods, whereas Rule 2 pairs a quota below peak regeneration (1,200 t/yr) with a 20% no-take reserve—sustaining both human communities and a 0.84 biodiversity index over time.",
    guided: {
      prompt:
        "According to the Coastal Kelp-Forest Simulation, why does Rule 1 (3,000 t/yr quota) cause the biodiversity index to plummet from 0.86 to 0.34 by Year 10 even though fishers target only groundfish?",
      choices: [
        "Overharvesting collapses urchin predators, letting purple sea urchins overgraze kelp habitat for dozens of species",
        "Commercial groundfish trawlers physically uproot every giant kelp holdfast along the coastline during Year 1",
        "Purple sea urchins biologically convert into juvenile groundfish once stock falls below 1,000 tons, shrinking richness",
      ],
      correct: 0,
      hint: "Compare the 3,000 t/yr harvest against the 1,250 t/yr maximum regeneration and trace the trophic link from groundfish to sea urchins and kelp.",
    },
    practice: {
      prompt:
        "Modelers add a prolonged marine heatwave that cuts peak annual groundfish regeneration by 30% (from 1,250 t/yr down to 875 t/yr). If managers keep Rule 2's old 1,200 t/yr quota unchanged during the heatwave, what does the simulation predict?",
      choices: [
        "Groundfish stock will climb smoothly toward 10,000 tons because warmer water raises kelp-forest biomass",
        "Harvest (1,200 t/yr) exceeds reduced regeneration (875 t/yr) by 325 t/yr, depleting stock until quotas drop",
        "Fishery stock will stay fixed at 6,350 tons because the 20% marine reserve blocks all ocean heatwave effects",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each simulated management parameter adjustment to its predicted multi-year effect on human sustainability and ecosystem biodiversity.",
      pairs: [
        ["Setting harvest quota above peak regeneration rate", "Stock crashes and triggers secondary trophic habitat loss"],
        ["Pairing moderate quota below regeneration with a 20% no-take reserve", "Sustains long-term harvest income while maintaining high biodiversity"],
        ["Enforcing a permanent zero-harvest closure", "Maximizes stock near carrying capacity while eliminating local harvest revenue"],
        ["Indexing annual quotas dynamically to current stock surveys", "Buffers fishery against droughts, heatwaves, or disease shocks"],
      ],
    },
    check: {
      prompt:
        "Why does setting up a 20% no-take marine reserve alongside the 1,200 t/yr quota under Rule 2 strengthen long-term fishery stability compared to managing an open-access zone alone?",
      choices: [
        "No-take reserve walls block coastal ocean currents from carrying nutrients or larvae outside reserve lines",
        "No-take reserves lower the kelp forest's carrying capacity so fewer juvenile fish compete for urchin prey",
        "Older breeding fish protected inside the reserve produce larvae and spillover adults that restock fished waters",
      ],
      correct: 2,
    },
    reteach:
      "Think of a renewable resource simulation like living off the interest of a savings account rather than spending the principal. Peak regeneration (1,250 t/yr) is the maximum annual interest. Rule 1 spends 3,000 t/yr—emptying the account in ten years and crashing the dependent kelp-forest community. Rule 3 spends nothing—maximizing the bank balance but starving the household budget. Adaptive management (Rule 2) withdraws slightly less than the annual interest and automatically dials withdrawals down whenever an external climate shock shrinks regeneration.",
    transfer: {
      setting: "sustainable timber watershed modeling",
      prompt:
        "A forestry simulation models a 50,000-hectare timber watershed growing 4.0% new wood volume per year while providing shaded cold-water streams for native trout. Which timber-harvest rule mirrors Rule 2's sustainability principles?",
      choices: [
        "Harvesting 3.2% of timber annually via selective thinning while preserving shaded riparian buffers along trout streams",
        "Clear-cutting 12% of the watershed annually without stream buffers to maximize near-term regional sawmill revenue",
        "Banning all local forestry permanently while importing uncertified lumber from clear-cut timber basins elsewhere",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After viewing all three simulation trajectories, a coastal town council must defend a management plan balancing human livelihoods, food supply, and marine biodiversity. Which evidence-based recommendation uses the simulation most effectively?",
      choices: [
        "Adopt Rule 1 for five years because stock remains at 3,100 tons at Year 5, then expect full natural recovery in Year 6",
        "Adopt Rule 2 with heatwave quota triggers, sustaining 6,350 t stock, local fishing jobs, and a 0.84 biodiversity index",
        "Adopt Rule 3 permanently because simulations prove any commercial fishing inevitably collapses coastal kelp biodiversity",
      ],
      correct: 1,
      rubric: {
        what: "Use computational simulations to analyze trade-offs among resource harvest rules, human sustainability, and biodiversity",
        notYet: "Evaluates only immediate harvest yield or biodiversity in isolation without linking extraction to regeneration rates.",
        partly: "Identifies sustainable vs unsustainable quotas from simulation output, needing one cue to adjust rules under external environmental shocks.",
        yes: "Quantitatively compares harvest rates against regeneration, traces cascading biodiversity effects, and recommends adaptive management balancing human and ecological needs.",
      },
    },
  },

  "ngss.hs-ess3-4": {
    materials: "stormwater prototype performance log, pollutant-removal calculator, and engineering trade-off sheet",
    stimulus:
      "Industrial Stormwater Biochar-Filter Prototype Performance Log (4 Storm Events; 100,000 L runoff per storm)\nUnfiltered Control Drain: Mean Nitrate = 18.0 mg/L | Mean Dissolved Zinc = 2.40 mg/L | Mean Peak Flow = 120 L/min\nPrototype v1 (Wood-Chip Biochar, 15 cm bed): Mean Nitrate = 9.0 mg/L (-50%) | Mean Zinc = 0.60 mg/L (-75%) | Clogged in Storm 4 -> 28% unfiltered overflow bypass | Annual Maintenance = $900\nPrototype v2 (Biochar + Upstream Gravel Sediment Trap, 25 cm bed): Mean Nitrate = 5.4 mg/L (-70%) | Mean Zinc = 0.36 mg/L (-85%) | Overflow Bypass = 0% across all 4 storms | Annual Maintenance = $1,800",
    teach:
      "Designing a technological solution to reduce human pollution does not end when the first prototype works on a sunny test bench—engineers evaluate performance records across realistic stress conditions to find hidden failure modes and refine the design. In the Stormwater Biochar-Filter Log, Prototype v1 initially cut nitrate by 50% and zinc by 75%, yet silt accumulated inside its pores and caused a 28% unfiltered bypass during Storm 4. Adding an upstream gravel sediment trap and deepening the biochar bed to 25 cm in Prototype v2 eliminated overflow bypass completely while boosting pollutant capture to 70% for nitrate and 85% for zinc. Assessing whether a mitigation upgrade is worthwhile weighs those quantified environmental gains against higher upkeep costs ($1,800 vs $900/yr) and disposal of spent filter media.",
    guided: {
      prompt:
        "Examine the Stormwater Biochar-Filter Performance Log. Why did adding the upstream gravel sediment trap in Prototype v2 improve reliability during Storm 4 compared to Prototype v1?",
      choices: [
        "Coarse gravel chemically converts dissolved nitrate into liquid zinc before runoff enters the biochar",
        "The gravel trap settled coarse silt first, keeping biochar pores clear and ending the 28% storm bypass",
        "Coarse gravel tripled stormwater peak flow above 360 L/min so suspended pollutants shot past sensors",
      ],
      correct: 1,
      hint: "Look at what caused Prototype v1's failure during Storm 4 and what physical component Prototype v2 placed upstream of the biochar bed.",
    },
    practice: {
      prompt:
        "During a single 100,000 L storm event, Prototype v2 lowers nitrate concentration from 18.0 mg/L in the control drain down to 5.4 mg/L. What total mass of nitrate does Prototype v2 capture and keep out of the river during that storm?",
      choices: [
        "0.54 kg, calculated by multiplying the remaining 5.4 mg/L outflow by 100,000 L",
        "12.6 kg, calculated by misplacing one decimal place when converting mg to kg",
        "1.26 kg, calculated from (18.0 - 5.4) mg/L x 100,000 L = 1,260,000 mg = 1.26 kg",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mitigation-technology diagnostic step to the specific question it answers during prototype evaluation.",
      pairs: [
        ["Measuring pollutant concentrations against an unfiltered control drain", "Quantifies actual percentage reduction achieved by the device"],
        ["Testing across four sequential high-flow storms", "Reveals cumulative clogging and bypass failure modes over time"],
        ["Calculating spent biochar zinc accumulation and disposal method", "Checks whether captured toxins create a secondary landfill hazard"],
        ["Comparing $900/yr vs $1,800/yr maintenance against downstream cleanup cost", "Evaluates lifecycle cost-effectiveness and operational feasibility"],
      ],
    },
    check: {
      prompt:
        "Prototype v2 captures 85% of dissolved zinc (204 g per 100,000 L storm) onto the biochar granules. What critical end-of-life management question must engineers resolve before scaling Prototype v2 across fifty industrial parking lots?",
      choices: [
        "How zinc-saturated biochar will be regenerated or stabilized so heavy metals do not leach into landfill groundwater",
        "Whether aerated stormwater runoff contains enough dissolved oxygen to ignite submerged gravel inside the trap",
        "How to remove the upstream sediment trap so heavy storm flows pass through drains without touching biochar",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating any environmental mitigation device—biochar filters, smokestack scrubbers, catalytic converters, or wetland buffers—run a four-point check: (1) Compare output directly to an untreated control; (2) Convert concentrations into actual mass prevented (mg/L × L = mg; divide by 1,000,000 for kg); (3) Hunt for real-world stress failures like Storm 4's 28% clogging bypass; and (4) Check side effects like maintenance budget and safe handling of captured waste.",
    transfer: {
      setting: "municipal landfill methane-capture upgrade",
      prompt:
        "A landfill installs vertical methane-capture wells that initially collect 78% of escaping biogas for electricity generation, but seasonal settling cracks surface clay covers and drops capture to 51% within two years. Which targeted refinement directly addresses the empirical failure record?",
      choices: [
        "Shutting off the biogas turbine generator so collected methane vents freely through the main exhaust pipe",
        "Adding flexible geomembrane seams and pressure sensors that detect surface cover leaks early for repair",
        "Removing half the vertical capture wells so underground biogas pressure builds higher beneath cracked clay",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A factory manager wants to keep Prototype v1 solely because its $900/yr maintenance costs half as much as Prototype v2 ($1,800/yr), even though environmental permits penalize any storm discharge exceeding 0.50 mg/L zinc or 10% untreated bypass. Which data-backed recommendation should the engineering team present?",
      choices: [
        "Keep Prototype v1 because 75% zinc removal is already close enough to the 0.50 mg/L permit standard during dry spells",
        "Abandon stormwater filtration entirely because both prototype versions require annual maintenance and media checks",
        "Adopt Prototype v2: it clears both zinc (0.36 mg/L) and bypass (0%) limits while capturing 1.26 kg nitrate per storm",
      ],
      correct: 2,
      rubric: {
        what: "Evaluate mitigation technology performance records, diagnose failure modes, and justify evidence-based design refinements",
        notYet: "Judges a mitigation device solely on purchase/maintenance price or ignores storm-bypass and secondary-waste data.",
        partly: "Identifies Prototype v2's higher removal percentages, needing one cue to compute total pollutant mass or weigh secondary waste and reliability.",
        yes: "Accurately calculates pollutant mass removed, diagnoses clogging/bypass failures, checks end-of-life waste impacts, and justifies design refinements.",
      },
    },
  },

  "ngss.hs-ess3-5.impacts": {
    materials: "multi-pathway climate projection table, snowpack runoff curve, and logarithmic ocean-pH reference",
    stimulus:
      "Regional Mountain-Basin & Coastal Climate Model Projections (Relative to 1991–2020 Baseline; Baseline Surface Ocean pH = 8.10)\nLow-Emissions Pathway (SSP1-2.6) at 2050: Mean Temp = +1.3°C | April 1 Snowpack Water Equivalent (SWE) = -18% | Local Sea Level = +0.24 m | Surface Ocean pH = 8.05\nHigh-Emissions Pathway (SSP5-8.5) at 2050: Mean Temp = +2.4°C | April 1 SWE = -41% | Local Sea Level = +0.34 m | Surface Ocean pH = 7.96\nHigh-Emissions Pathway (SSP5-8.5) at 2090: Mean Temp = +4.4°C | April 1 SWE = -72% | Local Sea Level = +0.78 m | Surface Ocean pH = 7.78",
    teach:
      "Climate models do not predict a single locked-in future; they run physics-based simulations across contrasting greenhouse-gas pathways (such as low-emissions SSP1-2.6 versus high-emissions SSP5-8.5) to forecast both the PACE of regional climate change and its cascading impacts on connected Earth systems. In this Mountain-Basin and Coastal Projection, warming accelerates under SSP5-8.5 from +2.4°C in 2050 to +4.4°C in 2090—a pace of +0.50°C per decade—while driving interconnected shifts across the cryosphere (-72% April snowpack), hydrosphere (+0.78 m coastal sea level), and marine chemistry (pH falling 0.32 units to 7.78). Reading both the rate of change and the cross-system linkage lets scientists and communities anticipate summer water shortages, coastal saltwater intrusion, and stress on shell-building marine life.",
    guided: {
      prompt:
        "Using the High-Emissions Pathway (SSP5-8.5) projections between 2050 (+0.34 m) and 2090 (+0.78 m), what is the projected average rate of local sea-level rise over that 40-year interval?",
      choices: [
        "1.1 mm/yr, calculated by misconverting 0.44 meters into 44 millimeters before dividing by 40 years",
        "19.5 mm/yr, calculated by dividing the entire 0.78 m total by 40 years instead of the 2050–2090 increment",
        "11.0 mm/yr, calculated from (0.78 - 0.34) m = 0.44 m = 440 mm divided by 40 years",
      ],
      correct: 2,
      hint: "Subtract 0.34 m from 0.78 m to get the 40-year rise in meters, multiply by 1,000 to convert to millimeters, then divide by 40 years.",
    },
    practice: {
      prompt:
        "Under SSP5-8.5 by 2090, April 1 mountain snowpack water equivalent (SWE) drops by 72% even if total annual precipitation changes very little. What downstream hydrosphere and biosphere impact follows when winter precipitation falls mostly as rain instead of accumulating as mountain snow?",
      choices: [
        "Higher winter runoff and floods followed by low late-summer river baseflow, warmer streams, and irrigation stress",
        "Steady year-round river discharge with cooler August streams because winter rainfall drains slower than snowpack",
        "Permanent summer freezing across lowland valleys because reduced alpine snowpack no longer insulates mountain air",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each projected climate trend in the dataset to the primary downstream Earth-system impact it triggers.",
      pairs: [
        ["April 1 mountain snowpack SWE dropping -41% to -72%", "Earlier spring melt and depleted late-summer reservoir/river baseflow"],
        ["Local coastal sea level climbing +0.34 m to +0.78 m", "Chronic high-tide street flooding and saltwater intrusion into coastal aquifers"],
        ["Surface ocean pH dropping from 8.10 down to 7.78", "Lower carbonate-ion availability slowing shell growth in oysters, pteropods, and corals"],
        ["Regional mean warming of +2.4°C to +4.4°C", "Higher evapotranspiration drying forest fuels and extending wildfire seasons"],
      ],
    },
    check: {
      prompt:
        "Because the pH scale is logarithmic (each 0.30-unit decrease represents roughly a 2x increase in hydrogen ion [H+] concentration), how does seawater acidity under SSP5-8.5 in 2090 (pH 7.78) compare with the 1991–2020 baseline (pH 8.10)?",
      choices: [
        "Hydrogen ion concentration rises by just 4% because 0.32 divided by 8.10 equals a tiny 0.04 change",
        "Hydrogen ion concentration more than doubles (+100% acidity), lowering carbonate ions for shell builders",
        "Seawater becomes slightly more alkaline because smaller pH values correspond to lower dissolved CO2",
      ],
      correct: 1,
    },
    reteach:
      "Three habits make climate-projection analysis rigorous: (1) Always compute the RATE between two timepoints (change divided by years or decades), such as (+4.4°C - +2.4°C) / 4 decades = +0.50°C/decade; (2) Compare across emissions pathways (SSP1-2.6 vs SSP5-8.5) to see how much downstream damage depends on mitigation choices; and (3) Trace the physical chain from atmosphere to cryosphere, hydrosphere, ocean chemistry, and biosphere—remembering that a 0.30 pH drop means double the H+ acidity, not a tiny 4% shift.",
    transfer: {
      setting: "Pacific Northwest shellfish hatchery planning",
      prompt:
        "Commercial oyster hatcheries along an upwelling coast examine the 2050 projections showing surface pH dropping to 8.05 under SSP1-2.6 versus 7.96 under SSP5-8.5. Which downstream biological forecast and adaptation step aligns with the model?",
      choices: [
        "Lower pH hardens larval oyster shells naturally, letting hatcheries expand water intake during acidic upwelling",
        "Oyster larvae experience zero shell stress from CO2 uptake as long as coastal seawater pH stays above 7.0",
        "Lower pH cuts carbonate saturation and impairs larval shells, so hatcheries monitor pH and buffer intake tanks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare the 2050 projections for SSP1-2.6 versus SSP5-8.5 in the Regional Climate Model Table. Which synthesis accurately characterizes both the divergence between pathways and the connected downstream stakes?",
      choices: [
        "By 2050, SSP5-8.5 nearly doubles warming (+2.4°C vs +1.3°C) and snowpack loss (-41% vs -18%) while deepening ocean acidification",
        "Both emissions pathways yield identical snowpack and coastal sea-level outcomes in 2050 because CO2 alters air temperature alone",
        "SSP1-2.6 eliminates warming and sea-level rise completely by 2050, restoring snowpack and marine pH back to pre-industrial baselines",
      ],
      correct: 0,
      rubric: {
        what: "Calculate climate-change rates from multi-pathway projections and forecast cascading downstream Earth-system effects",
        notYet: "Reads climate numbers without computing rates or misses how warming propagates to snowpack, sea level, and ocean pH.",
        partly: "Identifies one downstream impact accurately, needing one cue to compute rates of change or interpret logarithmic ocean pH shifts.",
        yes: "Accurately calculates decadal/annual rates, compares emissions pathways quantitatively, and traces coupled cryosphere, coastal, and ocean-chemistry impacts.",
      },
    },
  },

  // =========================================================================
  // ENGINEERING IN SCIENCE — DESIGN CRITERIA & COUPLED SIMULATIONS (2 skills)
  // =========================================================================

  "ngss.hs-ets1-1": {
    materials: "community engineering brief, criteria-versus-constraints matrix, and potable-water specification card",
    stimulus:
      "Arid-Region Rural Microgrid & Desalination Community Brief\nCommunity Context: 450 residents relying on brackish groundwater measuring 4,200 ppm total dissolved solids (TDS); seasonal grid power blackouts last up to 14 hours; municipal capital grant ceiling = $180,000; environmental code prohibits discharging concentrated brine onto agricultural soils; maintenance crew consists of 2 local technicians with standard mechanical training.\nPotable Health Standard: Output water must measure <= 500 ppm TDS; daily reliable supply must provide >= 100 L per resident (>= 45,000 L/day).",
    teach:
      "Major global challenges—such as clean drinking water in arid off-grid communities—cannot be engineered until vague social goals ('build a good water system') are broken down into testable criteria and hard constraints. Quantitative criteria attach exact measurable thresholds to success (such as delivering at least 45,000 L/day at or below 500 ppm TDS and riding through 14-hour blackouts), while qualitative criteria capture essential usability and social fit (such as modular parts serviceable by two local mechanics without proprietary factory technicians). Hard constraints set non-negotiable boundaries that disqualify any design violating them—here, the $180,000 capital ceiling and strict zero-brine-on-farmland environmental law.",
    guided: {
      prompt:
        "Using the Rural Microgrid & Desalination Community Brief, what minimum percentage of total dissolved solids (TDS) must the desalination system remove to bring 4,200 ppm brackish well water down to the <= 500 ppm potable standard?",
      choices: [
        "At least 88.1% salt removal, calculated from (4,200 - 500) / 4,200 = 3,700 / 4,200",
        "At least 11.9% salt removal, calculated by dividing 500 ppm directly by 4,200 ppm",
        "At least 50.0% salt removal, because cutting salinity in half meets municipal drinking limits",
      ],
      correct: 0,
      hint: "Compute the ppm reduction required (4,200 - 500 = 3,700 ppm) and divide by the starting concentration (4,200 ppm).",
    },
    practice: {
      prompt:
        "Two engineering bids arrive for the community: Bid X costs $165,000, outputs 48,000 L/day at 320 ppm TDS, includes 16-hour battery backup and lined evaporation ponds, and uses standard pumps; Bid Y costs $175,000, outputs 65,000 L/day at 150 ppm TDS, relies on continuous grid power (zero battery), and vents brine into an unlined drainage ditch. Which screening verdict is correct?",
      choices: [
        "Bid Y wins automatically because 65,000 L/day and 150 ppm TDS exceed Bid X in volume and salt purity",
        "Bid X meets all rules, whereas Bid Y violates the zero-farmland-brine law and 14-hr blackout backup",
        "Both bids must be disqualified because neither desalination unit brings drinking water down to 0 ppm",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each engineering specification from the Community Brief as a Quantitative Criterion, a Qualitative Criterion, or a Hard Constraint.",
      pairs: [
        ["Deliver >= 45,000 L/day of potable water at <= 500 ppm TDS", "Quantitative criterion"],
        ["Operate continuously across 14-hour seasonal grid blackouts", "Quantitative criterion"],
        ["Serviceable by 2 local mechanics using non-proprietary standard tools", "Qualitative criterion"],
        ["Total capital cost <= $180,000 with zero brine discharged onto farmland", "Hard constraint"],
      ],
    },
    check: {
      prompt:
        "Why must engineers include the qualitative maintainability criterion ('serviceable by 2 local technicians') alongside quantitative water-output numbers before selecting hardware?",
      choices: [
        "Qualitative maintainability replaces the need to verify output water TDS salinity or total capital cost",
        "Local municipal technicians are legally required to fabricate reverse-osmosis membranes from scratch",
        "A proprietary unit needing overseas technicians can sit offline for months after minor wear, cutting uptime",
      ],
      correct: 2,
    },
    reteach:
      "When translating a messy real-world challenge into engineering rules, sort requirements into three clear buckets: (1) Quantitative Criteria — numbers you can gauge on a meter or test bench (L/day, ppm TDS, backup hours, % removal); (2) Qualitative Criteria — human, cultural, and operational realities (maintainability, safety, community trust); and (3) Hard Constraints — strict budget, legal, environmental, or physical limits that immediately veto a design no matter how impressive its other specs look.",
    transfer: {
      setting: "rural vaccine cold-chain engineering",
      prompt:
        "A health agency seeks solar-powered vaccine refrigerators for clinics serving mountain villages with 4-day cloudy spells, rough unpaved roads, a $4,500 unit cap, and strict 2°C–8°C storage rules. Which design rule properly translates a qualitative societal need into a testable check?",
      choices: [
        "Require shock-mounted latches, icon-based temperature alarms readable in any language, and 96-hr holdover tests",
        "Eliminate the $4,500 budget ceiling so vendors can supply large hospital freezers needing three-phase grid power",
        "Skip 2°C–8°C temperature verification testing whenever the solar array passes visual inspection on the clinic roof",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A town committee originally wrote its project goal as: 'Build an affordable, green water plant that helps residents.' Which revised engineering specification best converts that broad goal into actionable HS-ETS1-1 criteria and constraints?",
      choices: [
        "Install the lowest-bid reverse-osmosis skid right away and set salinity or outage limits later after resident feedback",
        "Set >= 45,000 L/day, <= 500 ppm TDS, 14-hr backup, local serviceability, <= $180,000 cost, and zero-brine-on-soil rules",
        "Prioritize visual appearance and experimental membrane prototypes regardless of capital budget, blackouts, or brine laws",
      ],
      correct: 1,
      rubric: {
        what: "Translate a complex societal and environmental challenge into testable quantitative/qualitative criteria and hard constraints",
        notYet: "Leaves design requirements vague ('affordable', 'clean') or overlooks bids that violate non-negotiable constraints.",
        partly: "Identifies measurable numerical targets, needing one cue to include qualitative maintainability or separate criteria from hard constraints.",
        yes: "Formulates complete quantitative criteria, qualitative usability criteria, and hard environmental/budget constraints and screens competing designs rigorously.",
      },
    },
  },

  "ngss.hs-ets1-4": {
    materials: "coupled heat-stormwater simulation output table, multi-criteria decision rubric, and sensitivity checklist",
    stimulus:
      "Urban Heat-Island & Stormwater Coupled Simulation Output (12 km^2 Metro District; Stress Test: 38°C Heatwave + 65 mm/hr Cloudburst)\nBaseline Asphalt District: Peak Surface Temp = 47.5°C | Peak Grid Cooling Load = 410 MW | Flood Runoff Peak = 92 m^3/s | Capital Cost = $0\nDesign 1 (High-Albedo Cool Roofs Only): Peak Temp = 43.2°C (-4.3°C) | Peak Grid Load = 362 MW (-11.7%) | Flood Peak = 92 m^3/s (0% change) | Cost = $18M | Full effect Year 1\nDesign 2 (Permeable Pavement + 30% Tree Canopy): Peak Temp = 42.1°C (-5.4°C) | Peak Grid Load = 351 MW (-14.4%) | Flood Peak = 54 m^3/s (-41.3%) | Cost = $34M | 10-yr tree maturity lag\nDesign 3 (Hybrid: Cool Roofs + 15% Canopy + Bioswales): Peak Temp = 41.4°C (-6.1°C) | Peak Grid Load = 342 MW (-16.6%) | Flood Peak = 58 m^3/s (-37.0%) | Cost = $26M | Immediate heat relief\nCity Constraints: Capital Budget <= $28M | Must cut Peak Grid Load >= 15% AND Flood Peak >= 30%",
    teach:
      "Real-world engineering problems span coupled physical, economic, and social systems where fixing one variable can leave another untouched—or accidentally worsen it. Computer simulations let teams run thousands of interacting equations simultaneously across extreme scenarios (like a 38°C heatwave paired with a 65 mm/hr cloudburst) before pouring concrete. In the Urban Heat-Island & Stormwater Simulation, Design 1 cuts cooling demand rapidly yet leaves flood runoff completely unchanged (92 m^3/s); Design 2 slashes flooding by 41.3% but exceeds the $28M budget and needs a decade for saplings to mature; while Design 3 (Hybrid) stays under $28M and meets both grid (-16.6%) and flood (-37.0%) targets simultaneously. Critically, engineers must also validate simulation assumptions against real urban sensors and test sensitivity to even stronger storms.",
    guided: {
      prompt:
        "Check all three simulated designs against the City Constraints (Budget <= $28M, Peak Grid Load cut >= 15%, Flood Runoff Peak cut >= 30%). Which design satisfies every criterion and constraint simultaneously?",
      choices: [
        "Design 1 (Cool Roofs Only), because its $18M capital cost is lowest despite leaving flood peaks unchanged",
        "Design 3 (Hybrid), costing $26M while cutting peak grid load by 16.6% and flood runoff peak by 37.0%",
        "Design 2 (Pavement + 30% Canopy), because its 41.3% flood drop automatically overrides the $28M budget cap",
      ],
      correct: 1,
      hint: "Compare each design's Cost, % Grid Load drop, and % Flood Peak drop directly against <= $28M, >= 15%, and >= 30%.",
    },
    practice: {
      prompt:
        "Why did running a COUPLED thermal-and-hydrology computer simulation reveal an advantage of Design 3 over Design 1 that a single-system building-energy model alone would have missed?",
      choices: [
        "A single-system building-energy simulation cannot calculate district-wide megawatts of air-conditioning demand",
        "A coupled urban simulation demonstrates that white roof coatings absorb storm runoff directly into building ducts",
        "Coupling hydrology shows cool roofs leave runoff at 92 m^3/s, whereas bioswales slash floods 37.0% and aid cooling",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each computer-simulation modeling step to its engineering purpose when testing complex multi-system solutions.",
      pairs: [
        ["Calibrating model runoff against past storm-gauge readings", "Validates simulation accuracy against real-world measurements"],
        ["Re-running Design 3 under an 85 mm/hr extreme cloudburst", "Tests sensitivity and failure margins beyond baseline assumptions"],
        ["Tracking tree shading growth from Year 1 through Year 10", "Captures time-lag interactions across system performance"],
        ["Comparing $18M, $34M, and $26M options across heat, grid, and flood metrics", "Quantifies multi-criteria trade-offs before physical construction"],
      ],
    },
    check: {
      prompt:
        "A city analyst calculates capital efficiency for grid relief (capital cost divided by megawatts shaved) for Design 1 ($18M / 48 MW = $0.375M/MW) versus Design 3 ($26M / 68 MW = $0.382M/MW). What key trade-off insight does pairing that ratio with the rest of the table reveal?",
      choices: [
        "At nearly equal cost per MW (~$0.38M/MW), Design 3 shaves 20 MW more peak load and cuts floods by 34 m^3/s",
        "Design 1 saves more total peak megawatts per dollar spent and also eliminates more storm floodwater runoff",
        "Design 3 wastes $8M of public funding because electrical grid relief and flood control work against each other",
      ],
      correct: 0,
    },
    reteach:
      "A computer simulation is a safe digital laboratory for complex systems, yet it is only as trustworthy as its couplings and assumptions. Look for three things in any simulation output: (1) Cross-system interactions—does improving heat leave flooding unsolved, or create a side effect? (2) Time dynamics—do young trees take 10 years to deliver full shade? (3) Sensitivity checks—if rainfall jumps from 65 mm/hr to 85 mm/hr, or if bioswales clog without upkeep, does the chosen design still hold up?",
    transfer: {
      setting: "regional electric-grid & EV charging simulation",
      prompt:
        "Grid engineers simulate shifting 40% of commuter cars to electric vehicles across a city. Model Run A (uncontrolled 6 PM home charging) lowers tailpipe smog by 38% yet overloads neighborhood transformers by +27%; Model Run B (smart off-peak overnight charging rates) achieves the same 38% smog cut while holding peak transformer load to +4%. What cross-system insight did the simulation uncover?",
      choices: [
        "Electric commuter vehicles raise urban smog unless neighborhood transformers operate above 125% capacity",
        "Pairing EV adoption with smart off-peak charging avoids transformer overloads while keeping 38% smog cuts",
        "Regional computer simulations cannot evaluate electrical-grid load and tailpipe air quality simultaneously",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before approving $26M for Design 3, the city council asks what could cause real-world performance to fall short of the simulation's -6.1°C and -37.0% flood forecasts. Which engineering response demonstrates rigorous HS-ETS1-4 model critique?",
      choices: [
        "Assure council members that physics-based urban simulations are exact and never differ from real storm measurements",
        "Discard the coupled simulation completely and choose Design 1 at random because computer models use simplifications",
        "Note key assumptions (clean bioswales, 65 mm/hr storm cap), run heavier-storm tests, and monitor with field sensors",
      ],
      correct: 2,
      rubric: {
        what: "Use and critique coupled computer simulations to evaluate multi-criteria design interactions and trade-offs",
        notYet: "Optimizes one simulated metric while ignoring budget constraints, coupled system impacts, or model limitations.",
        partly: "Screens designs accurately across simulation outputs, needing one cue to analyze time lags, sensitivity limits, or cross-system couplings.",
        yes: "Evaluates coupled simulation metrics quantitatively against all criteria/constraints and articulates model assumptions, time lags, and validation steps.",
      },
    },
  },

  // =========================================================================
  // BIOLOGY — DNA, BODY SYSTEMS, HOMEOSTASIS & ENERGETICS (Part 1: 2 skills)
  // =========================================================================

  "ngss.hs-ls1-1": {
    materials: "mRNA genetic-code wheel, beta-globin DNA/mRNA sequence strip, and amino-acid R-group polarity chart",
    stimulus:
      "Human Beta-Globin (HBB) Exon-1 Transcription & Translation Table\nNormal DNA Template Strand (3' -> 5'): 3'-TAC CAC GTG GAC TGA GGA CTC CTC-5'\nNormal mRNA Transcript (5' -> 3'):     5'-AUG GUG CAC CUG ACU CCU GAG GAG-3'\nNormal Amino Acid Sequence:            Met - Val - His - Leu - Thr - Pro - Glu - Glu\nVariant A (7th DNA triplet CTC -> CAC): mRNA codon becomes GUG -> Hydrophilic charged Glutamic acid (Glu) replaced by hydrophobic nonpolar Valine (Val)\nVariant B (7th DNA triplet CTC -> CTT): mRNA codon becomes GAA -> Still encodes Glutamic acid (Glu)\nGenetic Code Reference: AUG = Met (Start) | GUG = Val (hydrophobic) | CAC = His | CUG = Leu | ACU = Thr | CCU = Pro | GAG, GAA = Glu (hydrophilic) | UAG = Stop",
    teach:
      "Every enzyme, ion channel, structural fiber, and oxygen carrier inside your cells gets its exact three-dimensional shape—and therefore its biological job—from the linear nucleotide sequence stored in DNA. Inside the nucleus, RNA polymerase transcribes a gene's DNA template strand into a complementary messenger RNA (mRNA) strand (A pairing with U, T with A, C with G, and G with C). At the ribosome, transfer RNA reads that mRNA three bases (one codon) at a time to assemble a chain of specific amino acids. Because each amino acid carries a distinct chemical side chain (hydrophilic, hydrophobic, charged, or polar), even a single DNA base change like Variant A (CTC -> CAC, replacing charged hydrophilic Glu with nonpolar hydrophobic Val) alters protein folding, causes hemoglobin molecules to stick into rigid fibers, and disrupts red blood cell oxygen transport.",
    guided: {
      prompt:
        "Examine Variant A in the Human Beta-Globin Table, where a single base substitution changes the 7th DNA template triplet from CTC to CAC. Why does this single-letter DNA alteration disrupt red blood cell shape and function?",
      choices: [
        "Swapping CTC to CAC deletes the entire cell nucleus from immature bone-marrow blood cells during division",
        "Swapping CTC to CAC prevents RNA polymerase from binding to any human chromosome during nuclear transcription",
        "Transcribing CAC to mRNA GUG replaces charged Glu with nonpolar Val, causing hemoglobin chains to stick in rods",
      ],
      correct: 2,
      hint: "Compare the chemical R-group property of the normal amino acid (Glu) with the substituted amino acid (Val) in Variant A.",
    },
    practice: {
      prompt:
        "In Variant B of the Beta-Globin Table, the 7th DNA template triplet mutates from CTC to CTT (transcribed as mRNA codon GAA). Why does Variant B produce completely normal hemoglobin folding and oxygen transport?",
      choices: [
        "Because the genetic code is redundant, both GAG and GAA code for Glutamic acid, keeping folding unchanged",
        "Because ribosomes automatically skip over any mutated codon and resume translation at the next intact gene",
        "Because DNA template base T pairs with mRNA base G during transcription, restoring the original GAG codon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each molecular component or process of gene expression to its exact role in building a functional cellular protein.",
      pairs: [
        ["DNA nucleotide sequence in the nucleus", "Stores permanent genetic instructions specifying amino acid order"],
        ["Transcription by RNA polymerase", "Copies a DNA template strand into complementary single-stranded mRNA"],
        ["Translation at the ribosome", "Reads mRNA three-base codons to link matching amino acids into a polypeptide"],
        ["Amino acid R-group chemical interactions", "Folds the polypeptide chain into the 3D active shape required for cell work"],
      ],
    },
    check: {
      prompt:
        "A researcher examines an enzyme gene where a mutation changes a DNA template triplet from 3'-CTC-5' to 3'-ATC-5' near the start of the sequence. Using the Genetic Code Reference (where mRNA UAG = Stop), what molecular outcome occurs?",
      choices: [
        "The ribosome inserts an extra Glutamic acid at codon 7 and doubles the finished enzyme's catalytic speed",
        "Template 3'-ATC-5' transcribes to mRNA 5'-UAG-3' (Stop), halting translation early into a truncated protein",
        "Template 3'-ATC-5' transcribes to mRNA 5'-AUG-3', adding a second Met residue without interrupting translation",
      ],
      correct: 1,
    },
    reteach:
      "Follow the molecular chain of command step by step: DNA sequence -> complementary mRNA codons (remember RNA uses U instead of T!) -> amino acid chain -> 3D folded shape -> specialized cell job. Because protein function depends directly on 3D shape (like a lock matching its key, or a membrane pump matching its ion), swapping a hydrophilic amino acid for a hydrophobic one alters folding and function—whereas a silent base swap that still encodes the same amino acid leaves shape and function intact.",
    transfer: {
      setting: "cystic fibrosis membrane-channel biochemistry",
      prompt:
        "In epithelial cells lining the lungs, the CFTR gene encodes a chloride-ion channel protein embedded in the plasma membrane. A three-base DNA deletion removes a single phenylalanine amino acid, causing the CFTR polypeptide to misfold and get degraded before reaching the membrane. How does this connect DNA structure to tissue-level lung mucus buildup?",
      choices: [
        "Deleting three DNA bases converts flexible lung epithelial cells into rigid cartilage plates blocking airflow",
        "Dissolved chloride ions directly rewrite the CFTR DNA sequence inside the thick mucus outside airway cells",
        "Losing folded CFTR membrane channels blocks chloride and water export, making airway mucus abnormally thick",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which causal chain most accurately explains from molecular evidence how DNA structure governs essential life processes in specialized cells?",
      choices: [
        "DNA order sets mRNA codons and amino acid sequence; R-group folding builds 3D proteins that carry out cell jobs",
        "DNA molecules exit the nucleus intact to catalyze cellular digestion and bind oxygen without making proteins",
        "Ribosomes link amino acids in random order until outer plasma membranes press chains into needed protein shapes",
      ],
      correct: 0,
      rubric: {
        what: "Construct evidence-based explanations linking DNA base sequence to mRNA, amino acid order, protein folding, and cell function",
        notYet: "Treats DNA as directly executing cellular jobs or assumes every single-base mutation automatically destroys protein function.",
        partly: "Traces DNA -> mRNA -> amino acid order correctly, needing one cue to connect R-group folding or silent vs missense/nonsense mutations to cell function.",
        yes: "Accurately transcribes and translates DNA sequences, distinguishes silent/missense/nonsense mutations, and links 3D protein folding to specialized cellular tasks.",
      },
    },
  },

  "ngss.hs-ls1-2": {
    materials: "hierarchical body-system cards, alveolar-capillary cross-section diagram, and physiological dependency map",
    stimulus:
      "Mammalian Oxygen-Delivery Hierarchical System Map\nLevel 1 — Specialized Cells: Type I alveolar epithelial cells (0.2 um thin diffusion barrier) | Red blood cells (biconcave, enucleated, ~270 million hemoglobin proteins each) | Cardiac myocytes (branched, intercalated discs, dense mitochondria)\nLevel 2 — Tissues: Simple squamous lung epithelium | Blood fluid connective tissue | Cardiac muscle tissue\nLevel 3 — Organs: Lungs (~300 million alveoli creating ~70 m^2 gas-exchange surface) | Four-chambered heart (dual pulmonary & systemic pump)\nLevel 4 — Interacting Organ Systems: Respiratory system (ventilates alveoli, loads O2 & unloads CO2) <-> Circulatory system (pumps O2-loaded blood to body capillaries) <-> Skeletal Muscular system (consumes O2 in mitochondria for ATP during locomotion)",
    teach:
      "Complex multicellular organisms accomplish demanding physiological jobs—like supplying oxygen to trillions of active muscle cells—through a nested hierarchy of specialized parts working in concert. Structurally specialized cells (such as paper-thin 0.2 um alveolar cells and hemoglobin-packed red blood cells) assemble into tissues; distinct tissues integrate into organs like the lungs (~70 m^2 surface area) and four-chambered heart; and organs coordinate across interacting organ systems. Because each layer depends tightly on the layers above, below, and beside it, a breakdown at even the microscopic cellular level—such as fluid thickening the alveolar diffusion barrier or stiffened heart valves—propagates outward to impair whole-organism energy supply.",
    guided: {
      prompt:
        "Using the Mammalian Oxygen-Delivery Hierarchical System Map, how does the cellular structure of Type I alveolar epithelial cells (0.2 um thick) directly enable the organ-level function of the lungs?",
      choices: [
        "Their 0.2 um thin profile cuts diffusion distance across ~70 m^2 of alveoli for brisk O2 and CO2 gas exchange",
        "Their thick muscular walls actively squeeze oxygen molecules mechanically out of inhaled atmospheric nitrogen",
        "Their dense hemoglobin stores pump oxygenated blood straight from lungs into leg muscles without the heart",
      ],
      correct: 0,
      hint: "Connect the 0.2 um thickness of individual alveolar cells to the physical diffusion job performed across the 70 m^2 lung surface.",
    },
    practice: {
      prompt:
        "During pneumonia, inflammatory fluid accumulates inside the lung alveoli, increasing the distance between inhaled air and pulmonary capillaries. Tracing across the System Map, how does this respiratory-organ disruption cascade into the circulatory and muscular systems?",
      choices: [
        "Red blood cells generate replacement oxygen inside leg veins so skeletal muscles maintain normal ATP output",
        "Slower alveolar diffusion lowers blood O2 saturation, straining heart pumping and limiting muscle aerobic ATP",
        "Skeletal muscles switch immediately to cellular photosynthesis, absorbing CO2 across skin to supply the heart",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Place each biological component from the mammalian oxygen-delivery pathway onto its exact level in multicellular hierarchical organization.",
      pairs: [
        ["Biconcave hemoglobin-packed erythrocyte", "Specialized cell"],
        ["Interconnected layer of contractile cardiac myocytes", "Tissue"],
        ["Four-chambered heart with valves, muscle, and nervous pacemaker", "Organ"],
        ["Heart, arteries, capillaries, veins, and blood transporting nutrients", "Organ system"],
      ],
    },
    check: {
      prompt:
        "Why do mature mammalian red blood cells eject their nuclei and mitochondria during development while cardiac myocytes pack up to 35% of their cell volume with mitochondria?",
      choices: [
        "Mature red blood cells contain zero structural proteins, whereas cardiac myocytes synthesize hemoglobin for lungs",
        "Cardiac myocytes divide continuously every hour, whereas red blood cells pump blood by rhythmic muscle spasms",
        "Red cells maximize hemoglobin space without consuming carried O2, while heart myocytes need nonstop aerobic ATP",
      ],
      correct: 2,
    },
    reteach:
      "Map any multicellular job by climbing the four rungs—Cell -> Tissue -> Organ -> Organ System—and then drawing horizontal arrows between partner systems. No single system acts alone: the respiratory system brings oxygen across ultra-thin alveolar cells into blood, the circulatory system uses specialized cardiac muscle to pump that blood under pressure, and the muscular system burns that oxygen in mitochondria. If you disrupt one microscopic rung (say, malformed hemoglobin inside red blood cells or scarred lung epithelium), every coupled system feels the impact.",
    transfer: {
      setting: "plant vascular transport comparison",
      prompt:
        "A botany team maps water and sugar transport in an oak tree from root-hair cells -> xylem and phloem vascular tissues -> roots, stems, and leaves -> whole-plant shoot-and-root transport system. If a fungal pathogen clogs xylem vessels inside the trunk, why do leaf guard cells and photosynthetic mesophyll cells soon halt sugar production?",
      choices: [
        "Blocked xylem halts upward water flow from roots, dropping leaf turgor, closing stomata, and starving photosynthesis",
        "Blocked trunk xylem signals leaf chloroplasts to convert directly into absorptive root-hair cells within minutes",
        "Oak leaves stay unaffected because stomatal guard cells absorb sufficient liquid water directly from dry midday air",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student models human endurance running by drawing only leg muscles and labeling 'muscles create their own energy independently.' Which revision turns this into an accurate HS-LS1-2 multi-system model?",
      choices: [
        "Add only skin cells to the model because sweat glands supply all dissolved glucose and oxygen needed by muscles",
        "Link lung alveoli (O2/CO2 exchange), gut villi (glucose uptake), and heart/blood delivery feeding muscle mitochondria",
        "Replace skeletal muscles with bone marrow alone, since bones perform gas exchange, glucose uptake, and contraction",
      ],
      correct: 1,
      rubric: {
        what: "Model nested cell-to-organ-system hierarchy and explain cross-system interdependence in multicellular organisms",
        notYet: "Confuses levels of organization (such as calling a tissue an organ system) or treats organ systems as functioning in isolation.",
        partly: "Orders cell -> tissue -> organ -> organ system accurately, needing one cue to trace how disruption in one level cascades across partner systems.",
        yes: "Accurately models specialized structure-function links across every organizational level and explains multi-system dependencies and failure cascades.",
      },
    },
  },

  "ngss.hs-ls1-3": {
    materials: "blood-glucose time-series chart, stomatal-aperture microscope table, and controlled-trial protocol sheet",
    stimulus:
      "Human Blood-Glucose & Plant Stomatal Homeostasis Investigation Data\nHuman Trial (50 g oral glucose drink at t = 0 min; healthy fasting set point ~80–100 mg/dL):\n  t = 0 min (Fasting Baseline): Blood Glucose = 88 mg/dL | Plasma Insulin = 6 uU/mL | Plasma Glucagon = 72 pg/mL\n  t = 45 min (Post-Meal Peak):  Blood Glucose = 142 mg/dL | Plasma Insulin = 54 uU/mL | Plasma Glucagon = 38 pg/mL\n  t = 120 min (Recovery):       Blood Glucose = 94 mg/dL | Plasma Insulin = 11 uU/mL | Plasma Glucagon = 66 pg/mL\nPlant Trial (Bean leaf shifted from 75% to 25% relative humidity at constant light & 22°C):\n  Guard-cell turgor drops -> Mean stomatal pore width narrows from 8.2 um to 1.9 um (-76.8%) -> Leaf water-loss rate stabilizes",
    teach:
      "Living organisms survive fluctuating external environments by using negative feedback mechanisms that detect internal drift away from a set point and trigger corrective responses that restore stability—a dynamic balance called homeostasis. In the Human Blood-Glucose dataset, consuming 50 g of carbohydrate raises glucose by +54 mg/dL (88 -> 142 mg/dL); pancreatic beta cells sense the rise and surge insulin from 6 to 54 uU/mL while suppressing glucagon, signaling liver and muscle cells to absorb glucose until blood concentration returns near baseline (94 mg/dL) and insulin falls back toward resting levels. Plants execute parallel stabilizing feedback when dry air triggers guard cells to lose turgor and narrow stomatal pores by 76.8%, curbing dehydration. Planning a rigorous homeostasis lab requires recording a resting baseline, applying one safe reversible perturbation, logging timed recovery points, and holding confounding variables constant.",
    guided: {
      prompt:
        "According to the Human Blood-Glucose Investigation Data, why did plasma insulin climb ninefold (6 to 54 uU/mL) by t = 45 min and then fall sharply back down to 11 uU/mL by t = 120 min?",
      choices: [
        "Pancreatic islet cells ran permanently out of stored insulin after 45 minutes and could not synthesize new hormone",
        "High glucose triggered insulin uptake; as glucose neared baseline (94 mg/dL), negative feedback reduced insulin",
        "Glucagon chemically destroyed every insulin molecule inside the bloodstream the moment glucose exceeded 100 mg/dL",
      ],
      correct: 1,
      hint: "Trace how insulin level tracks blood glucose at t = 0, t = 45, and t = 120 min to see why the corrective signal shuts itself off.",
    },
    practice: {
      prompt:
        "A biology lab group wants to investigate how human thermoregulatory homeostasis restores skin temperature and pulse after mild stationary cycling. Which experimental plan collects valid, controlled evidence of a stabilizing feedback loop?",
      choices: [
        "Measure pulse and skin temperature just once right after cycling, skipping resting baselines and post-exercise recovery",
        "Have one student cycle in a 30°C gym after espresso while a control student rests quietly in an 18°C corridor",
        "Log resting pulse and temperature in a steady room, cycle 5 minutes, and record every 2 minutes until recovery",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each physiological component of blood-glucose regulation to its exact functional role inside a negative feedback control loop.",
      pairs: [
        ["Blood glucose rising from 88 to 142 mg/dL after a meal", "Stimulus (deviation from set point)"],
        ["Pancreatic islet beta cells detecting elevated glucose concentration", "Sensor and control center"],
        ["Liver and skeletal muscle cells taking up glucose and storing glycogen", "Effector organs"],
        ["Blood glucose returning to 94 mg/dL and shutting off excess insulin release", "Negative feedback restoration"],
      ],
    },
    check: {
      prompt:
        "In the Plant Trial, why did researchers keep light intensity and air temperature strictly constant at 22°C while lowering relative humidity from 75% to 25%?",
      choices: [
        "Controlling light and heat isolates low humidity—not darkness or thermal stress—as the cause of stomatal closing",
        "Bean leaf guard cells lose their elastic cell walls unless surrounding air temperature stays fixed at 22°C",
        "Keeping light constant prevents leaf chloroplasts from consuming any atmospheric carbon dioxide during trials",
      ],
      correct: 0,
    },
    reteach:
      "Every stabilizing homeostasis loop shares four parts—Stimulus -> Sensor -> Effector -> Return to Set Point—which means a solid homeostasis experiment MUST measure three stages in time: (1) Before (resting baseline), (2) During/Peak (shift caused by a controlled single stimulus), and (3) Recovery (return toward baseline once the effector acts). Without a baseline you cannot prove anything changed, and without timed recovery readings you cannot prove negative feedback brought the variable back.",
    transfer: {
      setting: "clinical endocrinology diagnostic lab",
      prompt:
        "A patient with untreated Type 1 diabetes completes the same 50 g oral glucose test: fasting glucose starts at 115 mg/dL, climbs to 268 mg/dL at 45 min, and stays elevated at 252 mg/dL at 120 min while plasma insulin remains near 1 uU/mL. Which feedback-loop breakdown explains this trace?",
      choices: [
        "Liver cells are secreting excess insulin that breaks stored glycogen back down into elevated blood glucose",
        "Damaged pancreatic beta cells cannot release insulin to trigger cell uptake, breaking the negative feedback loop",
        "High blood glucose activated a stabilizing feedback loop calibrated to maintain resting glucose above 250 mg/dL",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student designs a lab to test whether freshwater Elodea cells maintain internal water balance when moved into slightly salty pond water, writing: 'Put Elodea in 5% salt water for 10 minutes and look once under a microscope.' How should this protocol be improved to properly test homeostatic feedback?",
      choices: [
        "Raise salinity to 50% and boil the flask so internal vacuoles collapse completely during the single observation",
        "Skip microscopy and estimate internal cell water balance visually from the clarity of the surrounding salt solution",
        "Log freshwater baselines, test mild salinity vs freshwater controls over time, and check recovery in fresh water",
      ],
      correct: 2,
      rubric: {
        what: "Plan controlled homeostasis investigations and explain negative feedback mechanisms restoring internal stability",
        notYet: "Plans a single post-stimulus snapshot with no baseline, control, or recovery interval, or confuses negative feedback with system breakdown.",
        partly: "Identifies negative feedback components accurately, needing one cue to include controlled variables or timed baseline-to-recovery measurements.",
        yes: "Designs controlled baseline-perturbation-recovery protocols and accurately maps stimulus, sensor, effector, and corrective feedback in animals and plants.",
      },
    },
  },

  "ngss.hs-ls1-4": {
    materials: "intestinal-crypt lineage diagram, mitotic cell-cycle model, and gene-expression switch cards",
    stimulus:
      "Intestinal Crypt Stem-Cell Mitosis & Differentiation Lineage Model\nParent Crypt Stem Cell (Diploid, 2n = 46 chromosomes): Replicates DNA during S phase -> Mitosis yields two genetically identical 2n = 46 daughter cells.\nPath A — Crypt Base (High Wnt Signal): Keeps LGR5 stem-cell genes ON -> Continues dividing by mitosis to renew lining every 4–5 days.\nPath B — Villus Side (Low Wnt / High BMP Signal): Turns ON MUC2 mucin-secretion genes and silences LGR5 -> Differentiates into mucus-secreting goblet cell (retains all 46 chromosomes).\nPath C — Villus Tip (Notch-Active Zone): Turns ON microvilli-brush-border & nutrient-transporter genes -> Differentiates into absorptive enterocyte (retains all 46 chromosomes).",
    teach:
      "A single fertilized human egg divides to build roughly 37 trillion cells spanning more than 200 specialized cell types—neurons, cardiac fibers, goblet cells, and enterocytes—through the twin engines of mitosis and differentiation. Mitosis copies every chromosome precisely during S phase and partitions identical diploid (2n = 46) genomes into two daughter cells, driving both embryonic growth and daily repair of worn tissues like the intestinal lining. Differentiation does NOT erase unneeded genes from a cell's DNA; instead, local chemical signals (such as Wnt, BMP, and Notch gradients along an intestinal villus) flip regulatory switches that express one subset of genes while silencing others, producing radically different protein toolkits and specialized cellular roles from the exact same genome.",
    guided: {
      prompt:
        "According to the Intestinal Crypt Lineage Model, both a mucus-secreting goblet cell (Path B) and an absorptive enterocyte (Path C) descend from the same crypt stem cell and carry the exact same 46 chromosomes. Why do their shapes and functions differ so sharply?",
      choices: [
        "Mitosis selectively deletes half of the chromosomes in Path B so mature goblet cells keep only mucin genes",
        "Absorptive enterocytes incorporate brand-new chromosomes directly from digested dietary proteins in the gut",
        "Local BMP and Notch signals activate distinct gene subsets—MUC2 in goblet cells vs transporters in enterocytes",
      ],
      correct: 2,
      hint: "Compare the chromosome count (2n = 46) and which genes are switched ON or OFF along Path B versus Path C.",
    },
    practice: {
      prompt:
        "If one diploid intestinal stem cell (2n = 46) and all of its descendants undergo 5 consecutive rounds of uninterrupted mitosis without any cell death, how many cells result and what is each cell's chromosome count?",
      choices: [
        "32 genetically identical cells (2^5 = 32), each carrying a complete diploid set of 46 chromosomes",
        "10 cells (2 x 5 = 10), each carrying 23 chromosomes because mitosis halves chromosome number",
        "32 cells, each carrying only 9 chromosomes after dividing the original 46 chromosomes across five rounds",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each stage or regulatory mechanism of multicellular development to its exact biological outcome.",
      pairs: [
        ["DNA replication during S phase before mitosis", "Doubles every chromosome so each daughter cell inherits an identical full genome"],
        ["Mitotic division of basal skin or intestinal stem cells", "Replaces shed or injured cells with genetically identical diploid copies"],
        ["Transcription factors activating specific gene sets while repressing others", "Drives cellular differentiation into distinct specialized structures and jobs"],
        ["Loss of cell-cycle checkpoint regulation in dividing cells", "Leads to uncontrolled mitotic proliferation and tumor formation"],
      ],
    },
    check: {
      prompt:
        "Researchers successfully cloned a complete healthy frog by transplanting the nucleus from a fully differentiated adult intestinal epithelial cell into an enucleated frog egg. What fundamental principle of differentiation did this classic Gurdon experiment confirm?",
      choices: [
        "Differentiated intestinal cells permanently delete their nerve and muscle genes during embryonic maturation",
        "Differentiated somatic cells still keep a complete genome able to direct all cell types under egg signals",
        "Enucleated frog eggs construct an entire swimming tadpole from cytoplasm alone without using nuclear DNA",
      ],
      correct: 1,
    },
    reteach:
      "Think of a multicellular organism's genome like an identical 20,000-recipe cookbook placed inside every cell's nucleus. Mitosis is the photocopier that hands every new daughter cell a complete, unedited copy of all 20,000 recipes (2n -> 2n, multiplying cells as 2^n). Differentiation is the kitchen manager's bookmarking system: local chemical cues tell a goblet cell to cook only the mucin recipes while telling its sister enterocyte to cook only the nutrient-transport recipes—same book, completely different specialized cell.",
    transfer: {
      setting: "regenerative medicine & wound healing",
      prompt:
        "After a deep skin scrape removes surface epidermal layers, healthy basal stem cells bordering the wound divide rapidly by mitosis to cover the gap, and then daughter cells migrating upward activate keratin-production genes to form tough protective skin. Why are BOTH mitosis and differentiation necessary to restore functional skin?",
      choices: [
        "Mitosis rewrites epidermal DNA into skeletal muscle DNA while differentiation shrinks overall cell count",
        "Differentiation alone multiplies epidermal cell numbers exponentially without needing DNA synthesis or mitosis",
        "Mitosis generates the new diploid cells to close the wound, while differentiation builds waterproof keratin layers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student draws a diagram showing an embryonic stem cell (46 chromosomes) splitting its chromosomes so a muscle cell receives 15 'muscle chromosomes,' a neuron receives 16 'brain chromosomes,' and a skin cell receives 15 'skin chromosomes.' Which evidence-based correction fixes this model?",
      choices: [
        "Mitosis gives every cell all 46 chromosomes; specialization comes from differential gene expression, not splitting DNA",
        "Keep the split sets, because retaining all 46 chromosomes would force every cell to turn into muscle, brain, and skin",
        "Revise the diagram so only embryonic stem cells hold chromosomes while mature specialized cells shed all nuclear DNA",
      ],
      correct: 0,
      rubric: {
        what: "Model how mitosis preserves identical diploid genomes for growth/repair while differential gene expression drives specialization",
        notYet: "Claims differentiated cells lose unneeded chromosomes/genes or confuses mitotic chromosome preservation with meiotic halving.",
        partly: "Explains mitosis accurately as preserving 2n genomes, needing one cue to model how external signals trigger differential gene expression.",
        yes: "Accurately models S-phase replication, exponential mitotic cell production, and signal-driven differential gene expression from an intact diploid genome.",
      },
    },
  },

  "ngss.hs-ls1-5": {
    materials: "chloroplast two-stage energy flow diagram, Elodea action-spectrum dataset, and atomic stoichiometry board",
    stimulus:
      "Chloroplast Two-Stage Photosynthesis Energy & Action-Spectrum Dataset\nOverall Balanced Reaction: 6 CO2 + 6 H2O + Light Energy -> C6H12O6 + 6 O2\nStage 1 — Light-Dependent Reactions (Thylakoid Membranes): Chlorophyll absorbs photons -> splits H2O, releasing O2 gas -> generates high-energy chemical carriers ATP and NADPH.\nStage 2 — Calvin Cycle (Stroma): Consumes ATP and NADPH to fix atmospheric CO2 into 3-carbon G3P sugars that assemble into glucose (C6H12O6), storing captured light energy in C–H and C–C covalent bonds.\nElodea Wavelength Lab (equal photon flux across LED wavelengths):\n  Blue Light (450 nm): 38 O2 bubbles/min | Green Light (530 nm): 6 O2 bubbles/min | Red Light (660 nm): 34 O2 bubbles/min | Dark Control: 0 O2 bubbles/min",
    teach:
      "Photosynthesis is the biosphere's primary solar converter, transforming radiant electromagnetic energy from sunlight into stored chemical bond energy inside carbohydrate molecules. Inside plant and algal chloroplasts, the process runs in two coupled stages: light-dependent reactions on thylakoid membranes absorb blue and red photons to split water molecules (releasing O2 gas) and charge temporary energy shuttles (ATP and NADPH), which immediately power the Calvin cycle in the surrounding stroma to fix CO2 into glucose (C6H12O6). Both matter and energy are strictly accounted for—every carbon atom in glucose enters from gaseous CO2 rather than soil dirt, every oxygen molecule vented to the air originates from split H2O, and light energy is converted into chemical potential energy rather than turning directly into mass.",
    guided: {
      prompt:
        "Examine the Elodea Wavelength Lab data. Why did blue light (38 O2 bubbles/min) and red light (34 O2 bubbles/min) drive roughly six times more oxygen production than green light (6 O2 bubbles/min) at the exact same photon flux?",
      choices: [
        "Chlorophyll absorbs blue (450 nm) and red (660 nm) light to split H2O, while reflecting most green (530 nm) light",
        "Green photons carry zero electromagnetic energy and cannot penetrate clear aquarium water to reach Elodea leaves",
        "Elodea chlorophyll absorbs green wavelengths exclusively during nighttime cellular respiration rather than daylight",
      ],
      correct: 0,
      hint: "Connect why green leaves look green to our eyes with which LED wavelengths produced high versus low O2 bubble counts.",
    },
    practice: {
      prompt:
        "According to the balanced photosynthesis equation (6 CO2 + 6 H2O + Light -> C6H12O6 + 6 O2), if a spinach leaf synthesizes 3 molecules of glucose (C6H12O6), how many molecules of CO2 must it fix and how many molecules of O2 gas does it release?",
      choices: [
        "3 molecules of CO2 fixed and 3 molecules of O2 released, matching glucose on a 1:1 molecular ratio",
        "18 molecules of CO2 fixed and 18 molecules of O2 released, keeping the 6:1 stoichiometric ratios",
        "12 molecules of CO2 fixed and 6 molecules of O2 released, because half the carbon enters from soil",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each molecular input, intermediate carrier, or output of photosynthesis to the exact chloroplast stage where it participates.",
      pairs: [
        ["Photons absorbed by chlorophyll splitting H2O into O2", "Stage 1: Light-dependent reactions (thylakoid membranes)"],
        ["Charging ATP and NADPH chemical energy shuttles", "Stage 1: Light-dependent reactions (thylakoid membranes)"],
        ["Fixing atmospheric CO2 into 3-carbon G3P and glucose", "Stage 2: Calvin cycle (chloroplast stroma)"],
        ["Returning empty ADP and NADP+ back to thylakoids", "Link cycling carriers from Calvin cycle back to light reactions"],
      ],
    },
    check: {
      prompt:
        "What happens to the Calvin cycle inside a chloroplast a few minutes after a plant is moved from bright sunlight into complete darkness, even if abundant CO2 remains in the air?",
      choices: [
        "The Calvin cycle speeds up in darkness because CO2 diffuses more rapidly into leaves without photon interference",
        "The Calvin cycle keeps synthesizing glucose indefinitely at peak output whenever root water stays abundant",
        "The Calvin cycle stalls once darkness stops light reactions from replenishing the ATP and NADPH needed to fix CO2",
      ],
      correct: 2,
    },
    reteach:
      "Think of a chloroplast as a two-room solar factory connected by rechargeable batteries. Room 1 (thylakoids) catches red and blue sunlight to split H2O, vents O2 out the window, and charges up ATP and NADPH batteries. Room 2 (stroma / Calvin cycle) plugs in those charged batteries to weld gaseous CO2 molecules into energy-rich glucose (C6H12O6), then sends the depleted ADP and NADP+ batteries back to Room 1. Sunlight supplies ENERGY (stored in sugar's covalent bonds), while CO2 and H2O supply the ATOMS.",
    transfer: {
      setting: "controlled-environment vertical greenhouse",
      prompt:
        "Engineers building an indoor hydroponic lettuce farm want to minimize electricity costs while maximizing photosynthetic sugar production per watt of LED power. Based on the Elodea Action-Spectrum Lab, which LED lighting strategy is most energy-efficient?",
      choices: [
        "Use targeted blue (~450 nm) and red (~660 nm) LEDs matching chlorophyll peaks instead of wasted green wavelengths",
        "Install pure green (530 nm) LED panels exclusively so lettuce canopies reflect maximum bright light into the room",
        "Shut off room CO2 ventilation because red and blue LEDs convert light photons directly into solid carbon biomass",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a famous 17th-century experiment, Jan van Helmont grew a willow sapling in a weighed pot of dry soil for five years, adding only water. The tree gained 74 kg of dry mass while the soil lost less than 0.06 kg. Using the HS-LS1-5 photosynthesis model, where did almost all of the tree's new dry carbon mass originate, and what powered its assembly?",
      choices: [
        "Absorbed sunlight photons converted directly into solid wood atoms inside the trunk while air CO2 stayed unused",
        "Carbon entered from air CO2 fixed in the Calvin cycle (with H/O from H2O), powered by light energy via ATP/NADPH",
        "Liquid water molecules converted their hydrogen atoms into carbon atoms through chemical reactions inside roots",
      ],
      correct: 1,
      rubric: {
        what: "Model two-stage photosynthesis as light-to-chemical energy conversion with conserved atomic inputs and outputs",
        notYet: "Claims plant dry mass comes from soil or that sunlight turns directly into matter rather than chemical bond energy.",
        partly: "Identifies reactants and products of photosynthesis, needing one cue to link light-dependent ATP/NADPH generation to Calvin-cycle carbon fixation.",
        yes: "Accurately models thylakoid light capture, ATP/NADPH coupling to Calvin-cycle CO2 fixation, action-spectrum evidence, and mass-energy conservation.",
      },
    },
  },

  "ngss.hs-ls1-6": {
    materials: "biomolecule elemental-formula cards, isotope-tracing data table, and carbon-skeleton assembly kit",
    stimulus:
      "Biomolecule Elemental Composition & Hydroponic Isotope-Tracing Table\nGlucose (monosaccharide): C6H12O6 -> Elements: C, H, O\nPalmitic Fatty Acid (lipid component): C16H32O2 -> Elements: C, H, O\nAlanine (amino acid): C3H7NO2 -> Elements: C, H, O, N\nCysteine (amino acid): C3H7NO2S -> Elements: C, H, O, N, S\nDeoxyadenosine Monophosphate (DNA nucleotide, dAMP): C10H14N5O6P -> Elements: C, H, O, N, P\nHydroponic Bean-Seedling Isotope Trace: Seedlings supplied with heavy-carbon 13CO2 (air) and heavy-nitrogen 15NO3- (root solution) built leaf Rubisco proteins containing BOTH 13C atoms (from rearranged glucose backbones) AND 15N atoms (from absorbed mineral nitrate).",
    teach:
      "Photosynthesis builds simple sugars containing only carbon, hydrogen, and oxygen (C6H12O6), yet living cells also need proteins, nucleic acids, and membrane phospholipids containing nitrogen, sulfur, and phosphorus. Because biochemical reactions rearrange existing atoms rather than creating new elements, cells break glucose into smaller carbon skeletons (like pyruvate and citric-acid-cycle intermediates) and combine those C, H, and O frameworks with mineral ions absorbed from soil (plants) or digested from food (animals). In the Hydroponic Bean-Seedling Isotope Trace, finding both air-derived 13C and root-derived 15N inside newly built leaf enzymes proves directly that large biomolecules assemble by combining sugar-derived carbon backbones with external mineral elements.",
    guided: {
      prompt:
        "Inspect the Biomolecule Elemental Composition Table. Which cell building blocks CAN be assembled solely by rearranging C, H, and O atoms from glucose, and which REQUIRE additional non-sugar elements from the environment?",
      choices: [
        "Alanine and DNA nucleotides need only C, H, and O from glucose, while palmitic acid requires mineral nitrogen",
        "Palmitic fatty acids use only sugar's C, H, O, while amino acids and DNA require external N, S, or P ions",
        "Every large cellular macromolecule requires external phosphorus and sulfur because glucose supplies only H",
      ],
      correct: 1,
      hint: "Scan the element list next to each formula in the table and flag every element other than C, H, and O.",
    },
    practice: {
      prompt:
        "A student grows bean seedlings hydroponically in pure distilled water and normal air (CO2 + O2 + N2) with zero dissolved mineral salts. Even under bright sunlight, the seedlings make plenty of starch yet cannot build new enzymes or replicate DNA. Which evidence-based explanation accounts for this stalled growth?",
      choices: [
        "Pure distilled water prevents chloroplast chlorophyll from absorbing blue and red sunlight for starch synthesis",
        "Bean seedlings can convert surplus carbon atoms from leaf starch into nitrogen and phosphorus once leaves yellow",
        "Plants cannot create N, P, or S from sugar; without mineral nitrate, phosphate, and sulfate, amino acids and DNA stall",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each major class of large carbon-based biomolecule to the exact combination of sugar-derived and external mineral elements required to synthesize it.",
      pairs: [
        ["Starch, cellulose, and neutral triglyceride fats", "Carbon, hydrogen, and oxygen (rearranged directly from sugar)"],
        ["Alanine and glycine amino acids in polypeptides", "Sugar C, H, O backbone + Nitrogen (N)"],
        ["Cysteine and methionine disulfide-bridge amino acids", "Sugar C, H, O backbone + Nitrogen (N) + Sulfur (S)"],
        ["DNA nucleotides (dAMP) and cell-membrane phospholipids", "Sugar C, H, O backbone + Nitrogen (N) + Phosphorus (P)"],
      ],
    },
    check: {
      prompt:
        "In the Hydroponic Bean-Seedling Isotope Trace, researchers found 13C from labeled air CO2 inside leaf enzyme molecules alongside 15N from root nitrate. What specific pathway moved 13C from the air into protein amino acids?",
      choices: [
        "Photosynthesis built 13C-glucose, pathways rearranged its carbon skeletons, and enzymes attached 15N-amino groups",
        "Stomatal leaf pores routed gaseous 13CO2 directly into ribosome active sites while bypassing carbohydrate synthesis",
        "Root hairs extracted 13CO2 out of dissolved nitrate fertilizer while converting 15N atoms directly into glucose rings",
      ],
      correct: 0,
    },
    reteach:
      "Treat cellular biosynthesis like a strict Lego inventory check: glucose gives you endless C, H, and O bricks (enough to build starch, cellulose, and fatty acids). The moment a cell needs to build proteins (amino acids need N, and cysteine/methionine also need S) or DNA/RNA/ATP (nucleotides need N and P), no amount of extra sugar can magically turn a carbon atom into a nitrogen or phosphorus atom! Those extra elements MUST cross into the organism from soil minerals (in plants) or dietary nutrients (in animals) and chemically join the sugar-derived carbon skeleton.",
    transfer: {
      setting: "human sports nutrition & metabolism",
      prompt:
        "An athlete eats a meal consisting exclusively of pure sucrose sports gels (C12H22O11) after strength training, with zero dietary protein. Why can the athlete's cells use sucrose to replenish muscle glycogen and synthesize body fat, yet cannot build new contractile muscle actin without nitrogen-bearing amino acids?",
      choices: [
        "Human cells break all dietary sucrose into exhaled CO2 before any carbon atoms can enter biosynthesis reactions",
        "Sucrose supplies only C, H, and O, whereas building muscle protein requires nitrogen (and sulfur) from amino acids",
        "Contractile muscle actin fibers contain zero carbon atoms and assemble exclusively from mineral calcium and iron",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A lab partner writes: 'Because plants make all their own food via photosynthesis, a potted plant given air, sunlight, and distilled water has every chemical element needed to grow full leaves, proteins, and DNA.' Which evidence-based revision corrects this claim?",
      choices: [
        "The partner's claim holds up because normal air oxygen already carries dissolved phosphorus and sulfur for leaves",
        "Photosynthesis produces only mineral nitrogen and phosphorus, so potted plants need soil solely for carbon atoms",
        "Photosynthesis supplies C, H, and O backbones, yet amino acids (N, S) and DNA/ATP (N, P) strictly need mineral ions",
      ],
      correct: 2,
      rubric: {
        what: "Explain from chemical formulas and isotope data how sugar's C, H, O skeletons combine with N, P, and S to build macromolecules",
        notYet: "Assumes sugar alone supplies all elements for proteins and DNA or misses conservation of element identity during biosynthesis.",
        partly: "Identifies missing elements like nitrogen or phosphorus, needing one cue to trace how sugar-derived carbon skeletons combine with them.",
        yes: "Uses molecular formulas and isotope-tracing evidence accurately to separate C/H/O-only products from N/P/S-dependent amino acids and nucleotides.",
      },
    },
  },

  "ngss.hs-ls1-7": {
    materials: "respiration bond-energy ledger, ATP/thermal partitioning bar chart, and stoichiometry balance cards",
    stimulus:
      "Aerobic Cellular Respiration Bond-Energy & ATP Accounting (per 1.0 mol Glucose)\nBalanced Equation: C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O + Energy (ATP + thermal energy)\nAtom Ledger: Reactants = 6 C, 12 H, 18 O | Products = 6 C, 12 H, 18 O (100% conserved)\nBond-Energy Balance: Energy ABSORBED to break reactant bonds (glucose + 6 O2) = +12,690 kJ | Energy RELEASED forming stronger product bonds (6 CO2 + 6 H2O) = -15,495 kJ | Net Enthalpy Released (ΔH) = -2,805 kJ/mol | Available Free Energy (ΔG) = -2,870 kJ/mol\nCellular Energy Partitioning: ~32 mol ATP synthesized x 30.5 kJ/mol = ~976 kJ (~34% captured as usable ATP energy) | ~1,894 kJ (~66% released as thermal energy)",
    teach:
      "Cellular respiration powers nearly every energy-requiring process in eukaryotic cells—active membrane transport, muscle contraction, nerve signaling, and biosynthesis—by rearranging atoms from food molecules and oxygen into lower-energy products (CO2 and H2O). Crucially, breaking chemical bonds inside glucose and O2 ALWAYS absorbs energy (+12,690 kJ/mol); net energy becomes available ONLY because forming the stronger, more stable covalent bonds in 6 CO2 and 6 H2O releases far more energy (-15,495 kJ/mol), yielding a net release of ~2,805 kJ/mol (ΔG = -2,870 kJ/mol). Rather than dumping all that energy in one destructive burst like a flame, mitochondria step electrons down a controlled cascade that captures roughly 34% (~976 kJ) into ~32 moles of usable ATP while releasing the remaining ~66% (~1,894 kJ) as thermal energy that helps keep organisms warm.",
    guided: {
      prompt:
        "According to the Aerobic Cellular Respiration Bond-Energy Accounting, why does converting 1 mole of glucose and 6 moles of O2 into 6 moles of CO2 and 6 moles of H2O result in a net release of energy?",
      choices: [
        "Breaking covalent bonds in glucose directly releases +12,690 kJ while forming CO2 and H2O bonds absorbs energy",
        "Aerobic respiration destroys six glucose carbon atoms completely and turns their mass directly into 32 mol ATP",
        "Forming stronger CO2 and H2O bonds (-15,495 kJ) releases more energy than breaking reactant bonds (+12,690 kJ)",
      ],
      correct: 2,
      hint: "Compare the sign and magnitude of energy absorbed breaking reactant bonds (+12,690 kJ) versus energy released forming product bonds (-15,495 kJ).",
    },
    practice: {
      prompt:
        "If an active skeletal muscle oxidizes 2.0 moles of glucose completely through aerobic cellular respiration using the table's values, how many moles of CO2 are exhaled and approximately how many moles of ATP are synthesized?",
      choices: [
        "12 moles of CO2 exhaled and ~64 moles of ATP synthesized, scaling both matter and energy yields proportionally by 2x",
        "6 moles of CO2 exhaled and ~32 moles of ATP synthesized, because oxygen supply caps CO2 output at 6 moles",
        "12 moles of CO2 exhaled and ~16 moles of ATP synthesized, because doubling glucose halves mitochondrial efficiency",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each stage or outcome of aerobic cellular respiration to its accurate matter or energy transformation.",
      pairs: [
        ["Glycolysis in cell cytosol", "Splits 6-carbon glucose into two 3-carbon pyruvate molecules with net 2 ATP"],
        ["Citric acid cycle in mitochondrial matrix", "Completes carbon oxidation, releasing CO2 and loading NADH/FADH2 electron carriers"],
        ["Oxidative phosphorylation on inner mitochondrial membrane", "Uses O2 as final electron acceptor forming H2O and drives major ATP synthesis"],
        ["~66% of glucose free energy (~1,894 kJ/mol)", "Transfers to surroundings as thermal energy maintaining body temperature"],
      ],
    },
    check: {
      prompt:
        "When an adult loses 1 kilogram of stored body fat or carbohydrate mass through diet and aerobic exercise, where do the majority of those lost carbon and oxygen atoms physically leave the body?",
      choices: [
        "They vanish from the mass ledger by converting directly into kinetic energy during muscular exercise",
        "They exit primarily as exhaled CO2 gas via the lungs and H2O via breath, sweat, and urine, conserving atoms",
        "They remain sealed permanently inside muscle mitochondria as dense microscopic solid carbon granules",
      ],
      correct: 1,
    },
    reteach:
      "Two rock-solid physical laws govern cellular respiration: (1) Conservation of atoms—every single C, H, and O atom in glucose (C6H12O6) and 6 O2 shows up in 6 CO2 and 6 H2O (6 C, 12 H, 18 O before and after), never turning into energy; and (2) Bond-energy direction—breaking bonds ALWAYS costs energy (+12,690 kJ), while forming stronger bonds in CO2 and H2O pays back MORE energy (-15,495 kJ). The net energy surplus splits roughly one-third (~34%) into rechargeable ATP batteries and two-thirds (~66%) into thermal warmth.",
    transfer: {
      setting: "germinating-seed respirometry lab",
      prompt:
        "In a dark, insulated calorimeter flask containing moist germinating pea seeds, students observe O2 concentration falling, CO2 concentration rising, dry seed mass dropping slightly, and flask air temperature rising by +2.4°C over 24 hours. Which respiration model explains all four simultaneous readings?",
      choices: [
        "Germinating pea seeds run dark-phase photosynthesis, consuming oxygen gas to manufacture cooler starch stores",
        "Insulated glass flasks generate new internal heat energy whenever wet organic seeds sit inside sealed air",
        "Seeds oxidize stored starch with O2 into CO2 and H2O (losing dry mass), capturing ~34% in ATP and ~66% as heat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A biology study guide claims: 'Cellular respiration breaks glucose bonds to release the energy trapped inside those bonds, converting 100% of glucose energy into ATP and turning sugar atoms into energy.' Which accurate critique fixes all three errors in this statement?",
      choices: [
        "Forming CO2/H2O bonds yields the net energy release; atoms are conserved as CO2 and H2O; ~34% goes to ATP and ~66% to heat",
        "Respiration captures 100% of glucose energy in ATP exclusively in plant leaves, whereas animal cells convert sugar into pure O2",
        "Forming CO2 and H2O bonds absorbs energy while breaking O2 bonds turns 100% of sugar mass into heat with zero ATP synthesis",
      ],
      correct: 0,
      rubric: {
        what: "Model aerobic cellular respiration with conserved atoms, accurate bond-breaking/forming energy accounting, and ATP vs thermal partitioning",
        notYet: "Claims breaking bonds releases energy, claims food atoms convert into energy, or assumes 100% ATP conversion efficiency.",
        partly: "Conserves atoms accurately in the balanced equation, needing one cue to distinguish bond-forming energy release or ATP/heat partitioning.",
        yes: "Accurately accounts for atom conservation, endothermic bond breaking vs exothermic product bond formation, and ~34% ATP / ~66% thermal energy transfer.",
      },
    },
  },

  // =========================================================================
  // BIOLOGY — ECOSYSTEMS, CARRYING CAPACITY, CARBON & STABILITY (6 skills)
  // =========================================================================

  "ngss.hs-ls2-1": {
    materials: "logistic-growth equation card, two-scale habitat survey table, and forage-budget calculator",
    stimulus:
      "Mule Deer Carrying Capacity Model — Two Spatial Scales (Logistic Growth: ΔN/Δt = rN(1 - N/K))\nLocal Meadow Scale (4 km^2; intrinsic rate r = 0.40/yr; K = 80 deer):\n  Usable winter browse forage = 48,000 kg/winter | Requirement = 600 kg/deer/winter -> K = 48,000 / 600 = 80 deer (20 deer/km^2)\n  Population Rate Samples: At N = 20 -> ΔN = 0.40(20)(1 - 20/80) = +6.0 deer/yr | At N = 72 -> ΔN = 0.40(72)(1 - 72/80) = +2.88 deer/yr\nRegional Mountain Basin Scale (120 km^2; K = 1,800 deer):\n  Mean regional density = 15 deer/km^2 (lower than meadow's 20 deer/km^2 because steep granite cliffs, deep-snow ridges, and wolf territories reduce usable winter habitat)",
    teach:
      "No wild population grows exponentially forever; carrying capacity (K) represents the maximum sustainable population size a habitat's resources and ecological interactions can support. Mathematically, the logistic model ΔN/Δt = rN(1 - N/K) captures density-dependent feedback: when N is small relative to K, growth climbs briskly, peaking at N = K/2, then slows steadily toward zero as crowding intensifies competition for food, shelter, and mates or amplifies disease transmission. Just as important, carrying capacity changes across spatial scales: extrapolating a lush 4 km^2 meadow's density (20 deer/km^2) straight across a rugged 120 km^2 mountain basin would falsely forecast 2,400 deer instead of the actual 1,800-deer regional capacity because large landscapes include unproductive cliffs, deep snow, and predator territories.",
    guided: {
      prompt:
        "Using the Local Meadow Scale logistic parameters (r = 0.40/yr, K = 80 deer), calculate the annual population growth rate ΔN/Δt when the herd reaches half of carrying capacity (N = 40 deer).",
      choices: [
        "+8.0 deer/yr, calculated from 0.40 x 40 x (1 - 40/80) = 16 x 0.50, marking the maximum annual growth rate",
        "+16.0 deer/yr, calculated by multiplying r = 0.40 by N = 40 without applying the (1 - N/K) density-limiting term",
        "+2.0 deer/yr, because growth rates drop continuously from N = 1 all the way to N = 80",
      ],
      correct: 0,
      hint: "Plug r = 0.40, N = 40, and K = 80 directly into ΔN/Δt = rN(1 - N/K) and evaluate the fraction inside parentheses first.",
    },
    practice: {
      prompt:
        "Suppose a severe multi-year drought cuts the Local Meadow's winter browse production by 25%—from 48,000 kg down to 36,000 kg—while each deer still requires 600 kg per winter. What is the meadow's revised carrying capacity K?",
      choices: [
        "80 deer, because carrying capacity is a fixed mathematical constant unaffected by climate or forage supply",
        "60 deer, calculated by dividing the reduced 36,000 kg winter forage by 600 kg per deer",
        "20 deer, calculated by taking 25% of the original 80-deer carrying capacity",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each ecological factor limiting population size as either Density-Dependent (intensifies as crowding rises) or Density-Independent (acts regardless of herd density).",
      pairs: [
        ["Competition for finite winter browse forage across the meadow", "Density-dependent limiting factor"],
        ["Rapid spread of chronic wasting disease inside crowded winter herds", "Density-dependent limiting factor"],
        ["Unseasonal late-spring freezing ice storm glazing all mountain slopes", "Density-independent limiting factor"],
        ["Volcanic ashfall blanketing both sparse and dense valleys equally", "Density-independent limiting factor"],
      ],
    },
    check: {
      prompt:
        "A wildlife intern estimates the 120 km^2 Regional Mountain Basin's carrying capacity by multiplying the 4 km^2 meadow's density (20 deer/km^2) by 120 km^2, reporting 2,400 deer—600 deer higher than the true 1,800-deer regional K. Why did simple linear scaling fail?",
      choices: [
        "Mule deer double their individual winter browse intake whenever they step outside a 4 km^2 valley meadow",
        "The logistic equation ΔN/Δt = rN(1 - N/K) stops applying mathematically to landscapes larger than 10 km^2",
        "The larger 120 km^2 basin includes cliffs, deep snow, and predator zones that lower mean winter capacity/km^2",
      ],
      correct: 2,
    },
    reteach:
      "Read the logistic formula ΔN/Δt = rN(1 - N/K) as a speedometer with an automatic brake: rN is the gas pedal (more breeders = more offspring), while (1 - N/K) is the ecological brake (as N approaches K, the fraction approaches zero and slows growth). Always remember two realities about K: (1) K is dynamic—droughts, habitat loss, or restored forage immediately shift K down or up; and (2) K rarely scales linearly with area, because a big regional landscape averages prime patches together with barren, risky, or fragmented patches.",
    transfer: {
      setting: "freshwater trout hatchery & river management",
      prompt:
        "Biologists stock 100 young trout into a cold mountain stream whose summer dissolved-oxygen and insect-prey pool supports K = 800 trout (r = 0.50/yr). Later, summer warming lowers dissolved oxygen, dropping K to 500 trout while the population stands at N = 600. What sign does ΔN/Δt = 0.50(600)(1 - 600/500) produce, and what happens to the trout population?",
      choices: [
        "ΔN/Δt = -60 trout/yr; with N above the new K, deaths and emigration exceed births until numbers drop toward 500",
        "ΔN/Δt = +60 trout/yr; because a dense stock of 600 trout forces the stream to add dissolved oxygen automatically",
        "ΔN/Δt = 0 trout/yr; because once any stocked population rises above K, headcounts stay frozen permanently at 600",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare the Local Meadow Scale (N = 20 -> +6.0/yr; N = 72 -> +2.88/yr; K = 80) with the Regional Basin Scale (15 deer/km^2; K = 1,800). Which explanation best integrates mathematical logistic behavior with multi-scale ecological reality?",
      choices: [
        "Local growth slowed at N = 72 solely due to predation on fawns, while regional capacity always surpasses meadow density",
        "Locally, approaching K = 80 tightens competition via (1 - N/K); regionally, varied terrain lowers mean K to 15 deer/km^2",
        "Logistic populations grow slowest at N = 40 and fastest at N = 80, showing carrying capacity depends strictly on area",
      ],
      correct: 1,
      rubric: {
        what: "Use logistic growth mathematics and resource data to explain carrying capacity and limiting factors across two spatial scales",
        notYet: "Treats population growth as unbounded exponential or scales local carrying-capacity density blindly across heterogeneous regions.",
        partly: "Evaluates ΔN/Δt = rN(1 - N/K) accurately, needing one cue to explain how resource shocks shift K or why regional mean density differs from patch density.",
        yes: "Accurately computes logistic rates and revised K values, distinguishes density-dependent/independent limits, and explains multi-scale carrying capacity.",
      },
    },
  },

  "ngss.hs-ls2-2": {
    materials: "prairie burn-patch biodiversity table, Shannon diversity comparison cards, and landscape-mosaic map",
    stimulus:
      "Tallgrass Prairie Prescribed-Burn Biodiversity Survey Across Two Spatial Scales (5-Year Study)\nSingle Plot A (100 m^2, burned this spring): Native Plant Richness = 14 species | Shannon Diversity H' = 1.82 | Ground-Nesting Bees = 42 (down 35.4% vs Plot B)\nSingle Plot B (100 m^2, unburned 4 years): Native Plant Richness = 11 species (woody shrubs shading wildflowers) | Shannon Diversity H' = 1.54 | Ground-Nesting Bees = 65\nWhole Reserve Mosaic (400 ha combining rotational 1-yr, 2-yr, 3-yr, and 4-yr burn units): Total Native Plant Richness = 68 species | Regional H' = 3.41 | Regional Bee Density = 310 bees/ha (up 28.1% over uniform unburned control reserve at 242 bees/ha)",
    teach:
      "Ecological explanations built from a single small field plot frequently break down—and must be mathematically revised—when researchers aggregate counts across a broader landscape scale. In the Tallgrass Prairie Survey, inspecting only Plot A right after a spring prescribed burn shows ground-nesting bees down 35.4% compared with unburned Plot B, which might tempt a hasty observer to conclude that fire harms pollinators. Yet combining data across the entire 400-hectare rotational-burn mosaic flips that conclusion: regional native plant richness jumps to 68 species, Shannon diversity climbs to 3.41, and regional bee density rises +28.1% above a uniform unburned control because rotational patches supply BOTH sun-drenched blooming wildflowers in recently burned units AND undisturbed nesting soil in unburned neighboring units.",
    guided: {
      prompt:
        "Examine the Tallgrass Prairie Survey at both spatial scales. Why did a student who looked ONLY at Plot A (42 bees) vs Plot B (65 bees) have to revise their claim ('prescribed fire reduces bee populations') after viewing the 400 ha Whole Reserve Mosaic data (310 vs 242 bees/ha)?",
      choices: [
        "Ground-nesting bees forage exclusively across reserves over 100 hectares and avoid small 100 m^2 prairie plots",
        "Burned plots dip locally (-35.4%), yet rotating burns pairs fresh blooms with unburned nests, lifting bees +28.1%",
        "The 400 ha mosaic survey must contain a sampling error because regional patterns never oppose single-plot counts",
      ],
      correct: 1,
      hint: "Contrast the immediate local disturbance in Plot A with the complementary nectar and nesting habitats created across the 400 ha rotational mosaic.",
    },
    practice: {
      prompt:
        "Biodiversity metrics consider BOTH species richness (number of distinct species) and species evenness (how evenly individuals are spread across species). Two 1-hectare meadow transects each contain 100 beetles across 4 species: Transect 1 counts (25, 25, 25, 25) while Transect 2 counts (91, 3, 3, 3). Which mathematical comparison is accurate?",
      choices: [
        "Transect 2 yields a higher Shannon diversity H' because one dominant beetle species reached 91 individuals",
        "Both transects yield identical Shannon diversity H' because both share 4 beetle species and 100 individuals",
        "Both share equal richness (4), yet Transect 1 has higher species evenness and a higher Shannon index H'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each biodiversity measurement or ecological pattern to the exact spatial scale or mathematical concept it illustrates.",
      pairs: [
        ["Counting 14 plant species inside one freshly burned 100 m^2 square", "Local alpha-scale richness"],
        ["Aggregating 68 distinct species across 1-, 2-, 3-, and 4-yr burn patches", "Landscape gamma-scale mosaic diversity"],
        ["Comparing (25, 25, 25, 25) against (91, 3, 3, 3) across four species", "Species evenness component of diversity"],
        ["Revising a single-plot fire conclusion using 400 ha control-reserve comparisons", "Scale-dependent evidence revision"],
      ],
    },
    check: {
      prompt:
        "In Plot B (unburned for 4 years), native plant richness fell to 11 species (H' = 1.54) as woody shrubs spread. What ecological consequence would occur across the ENTIRE 400 ha reserve if managers canceled all prescribed burns permanently to protect Plot B's 65 ground-nesting bees?",
      choices: [
        "Spreading shrubs would shade wildflowers reserve-wide, cutting nectar diversity and dropping bees toward 242/ha",
        "Native prairie wildflower richness would double to 136 species because dense shrubs shelter sun-loving forbs",
        "Regional bee density would climb past 500 bees/ha even after woody shrubs eliminated flowering prairie plants",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing biodiversity evidence, never stop at a single plot or a single number! Ask two quantitative questions: (1) Scale check—does a pattern seen inside one small 100 m^2 square (like an immediate post-burn dip) hold up when you pool multiple habitat ages across a 400 ha landscape, or do mobile organisms like bees depend on a mosaic of different patches? (2) Richness vs evenness check—two sites with 4 species are NOT equally diverse if one is balanced (25/25/25/25) and the other is 91% one invasive monoculture.",
    transfer: {
      setting: "coastal marine sanctuary & estuary monitoring",
      prompt:
        "Marine ecologists survey juvenile salmon inside a single newly restored tidal creek (1 ha) after a flood scours gravel bars and find counts dropped 40% that season; however, monitoring all 18 interconnected creeks across the 600 km^2 estuary shows total salmon smolt output jumped +22% over five years as newly scoured gravel beds refreshed spawning habitat downstream. How should managers revise their initial single-creek claim?",
      choices: [
        "Conclude that seasonal floods permanently wipe out estuary salmon and armor every creek bank with concrete walls",
        "Revise the claim: floods dip one creek briefly, yet estuary-wide gravel renewal lifts five-year smolt output +22%",
        "Set aside the 600 km^2 estuary record because one-season counts from 1 hectare reflect regional trends more cleanly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A parks board must decide between (Option 1) burning all 400 ha at once every spring, (Option 2) halting fire completely, or (Option 3) maintaining the rotational 1-to-4-year patch burn mosaic. Which mathematically backed argument from the Prairie Survey justifies the strongest biodiversity strategy?",
      choices: [
        "Choose Option 1 (burn all 400 ha yearly): Plot A had 14 plant species vs Plot B's 11, proving unburned nesting refuge is unnecessary",
        "Choose Option 2 (halt fire completely): Plot B held 65 bees vs Plot A's 42, proving unburned shrub cover maximizes reserve bees",
        "Choose Option 3 (rotational mosaic): it avoids wide nest loss and shrub shading, maximizing richness (68), H' (3.41), and bees (310/ha)",
      ],
      correct: 2,
      rubric: {
        what: "Apply mathematical biodiversity metrics (richness, evenness, percent change) to revise ecological explanations across spatial scales",
        notYet: "Extrapolates a single-plot measurement blindly across an entire landscape or equates species richness alone with complete biodiversity.",
        partly: "Compares local vs regional numbers accurately, needing one cue to incorporate species evenness or explain why mosaic heterogeneity boosts regional persistence.",
        yes: "Uses quantitative richness, evenness/H', and percent-change comparisons to revise local claims when scaling up to landscape mosaics.",
      },
    },
  },

  "ngss.hs-ls2-3": {
    materials: "sealed bioreactor lab dataset, aerobic vs anaerobic stoichiometry cards, and wetland peat core profile",
    stimulus:
      "Yeast & Wetland Sediment Decomposition Lab Dataset (18.0 g Glucose = 0.10 mol C6H12O6 per sealed vessel; 48 hours)\nBioreactor A (Aerated, O2 supplied): Glucose consumed = 0.10 mol | Products = 0.60 mol CO2 + 0.60 mol H2O | ATP Yield = ~3.20 mol | Yeast Biomass Gain = +9.4 g\nBioreactor B (Anoxic, N2-flushed ethanol fermentation): Glucose consumed = 0.10 mol | Products = 0.20 mol CO2 + 0.20 mol Ethanol (C2H5OH) | ATP Yield = ~0.20 mol | Yeast Biomass Gain = +0.7 g\nBioreactor C (Waterlogged anoxic marsh sediment with methanogens): Organic carbon partly converted into methane (CH4) and CO2; decomposition rate = 4x slower than drained aerobic soil, accumulating thick peat layers.",
    teach:
      "Whether an ecosystem sits in sunlit, well-aerated soil or waterlogged, oxygen-free wetland mud fundamentally changes both how rapidly matter cycles and how much usable energy organisms extract from the exact same food molecule. In the Bioreactor Dataset, yeast consuming 0.10 mol of glucose aerobically (Bioreactor A) completely oxidizes all 0.60 mol of carbon to CO2, generating ~3.20 mol of ATP and +9.4 g of new biomass. Without oxygen (Bioreactor B), fermentation yields 16 times less ATP (~0.20 mol) and only +0.7 g of biomass—not because matter vanished, but because two-thirds of the carbon (0.40 mol C) remains locked inside partially broken ethanol (C2H5OH) molecules still holding most of the original chemical bond energy. In anoxic wetlands (Bioreactor C), slow anaerobic breakdown releases potent greenhouse methane (CH4) and buries undecayed carbon as peat.",
    guided: {
      prompt:
        "Verify carbon conservation across Bioreactor B (anoxic ethanol fermentation of 0.10 mol C6H12O6 = 0.60 mol C). Where did the 0.40 mol of carbon NOT released as CO2 go, and why did Bioreactor B generate 16 times less ATP than Bioreactor A?",
      choices: [
        "0.40 mol of carbon converted directly into N2 gas inside the sealed vessel, dropping available ATP energy",
        "Yeast cells locked the remaining 0.40 mol of carbon as pure inorganic graphite inside vacuoles rather than ATP",
        "0.40 mol of carbon stayed in 0.20 mol ethanol (C2H5OH), retaining unoxidized bond energy instead of making ATP",
      ],
      correct: 2,
      hint: "Count carbon atoms in 0.20 mol CO2 (0.20 mol C) plus 0.20 mol C2H5OH (0.20 x 2 = 0.40 mol C) and compare ethanol's remaining combustible bonds against fully oxidized CO2.",
    },
    practice: {
      prompt:
        "During an initial lab draft, a student predicted: 'Removing oxygen stops yeast from consuming glucose completely, so Bioreactor B will show zero CO2 output and zero growth.' How must the student revise that explanation using the 48-hour Bioreactor Dataset?",
      choices: [
        "Revise the draft: fermentation still used 0.10 mol glucose for 0.20 mol CO2 and +0.7 g growth, just at 16x less ATP",
        "Keep the original prediction unchanged because 0.20 mol CO2 and +0.7 g biomass are too minor to represent metabolism",
        "Revise the draft to claim yeast earn MORE ATP without oxygen by splitting ethanol directly into free oxygen gas",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each metabolic product, energy yield, or ecosystem pattern as characteristic of Aerobic Conditions (O2 present) or Anaerobic Conditions (O2 absent).",
      pairs: [
        ["Complete oxidation to CO2 and H2O yielding ~32 ATP per glucose", "Aerobic condition"],
        ["Rapid leaf-litter decay in well-drained forest topsoil", "Aerobic condition"],
        ["Partial breakdown to ethanol or lactic acid yielding ~2 ATP per glucose", "Anaerobic condition"],
        ["Slow decomposition producing CH4 methane and thick peat in bog mud", "Anaerobic condition"],
      ],
    },
    check: {
      prompt:
        "Why do waterlogged northern peatlands store nearly one-third of all terrestrial soil carbon worldwide despite cool summer growth?",
      choices: [
        "Peatland sphagnum mosses never perform cellular respiration or release carbon dioxide at any life stage",
        "Waterlogged mud excludes O2, forcing 4x slower anaerobic decay so dead plant carbon piles up faster than it rots",
        "Methanogenic bog microbes continuously pull carbon dioxide out of bedrock and press it into living moss stems",
      ],
      correct: 1,
    },
    reteach:
      "Compare aerobic and anaerobic breakdown on two axes—CARBON PATH and ENERGY YIELD: With O2 (aerobic), 100% of glucose carbon oxidizes all the way to low-energy CO2, unlocking ~32 ATP per glucose (16x higher!) and fueling fast decomposer growth. Without O2 (anaerobic), microbes stop early—leaving high-energy organic products behind (ethanol C2H5OH in yeast, lactate in sprinting muscles, or methane CH4 in marsh mud). Every carbon atom is STILL conserved, yet far less energy is extracted per sugar molecule.",
    transfer: {
      setting: "restored coastal wetland & carbon management",
      prompt:
        "A landowner drains a waterlogged peat marsh for farmland, allowing atmospheric O2 to penetrate 1.5 meters down into ancient peat soils for the first time in centuries. Drawing on Bioreactors A and C, what rapid shift in matter cycling and gas flux occurs?",
      choices: [
        "Soil microbes stop decaying ancient peat altogether because atmospheric O2 is lethal to all soil decomposers",
        "Draining the wetland immediately pulls atmospheric CO2 downward into deeper, thicker underground peat beds",
        "Oxygen switches microbes to rapid high-ATP aerobic respiration, accelerating peat oxidation and CO2 release",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Suppose a sealed bioreactor initially running under N2 (anaerobic, producing ethanol + 0.20 mol ATP) has clean O2 bubbled into it halfway through a fresh 0.10 mol glucose trial. Which evidence-based forecast describes how both carbon products and yeast growth will shift?",
      choices: [
        "Yeast shift to aerobic respiration, oxidizing glucose fully to CO2 + H2O while multiplying ATP (~16x) and growth",
        "Adding O2 cuts yeast ATP output by 16-fold and doubles ethanol production because oxygen blocks cytosol glycolysis",
        "Carbon conservation breaks down once O2 enters because aerobic yeast turn sugar carbon directly into liquid water",
      ],
      correct: 0,
      rubric: {
        what: "Compare and revise models of matter conservation and energy yield under aerobic versus anaerobic conditions",
        notYet: "Treats anaerobic environments as halting all metabolism or omits remaining carbon and bond energy in fermentation products.",
        partly: "Contrasts 32 ATP vs 2 ATP yields accurately, needing one cue to balance carbon atoms in ethanol/methane or revise claims against experimental data.",
        yes: "Balances carbon stoichiometry across aerobic and anaerobic reactions, explains the 16x ATP gap via residual product bond energy, and applies dynamics to real ecosystems.",
      },
    },
  },

  "ngss.hs-ls2-4": {
    materials: "trophic energy-pyramid worksheet, estuary carbon-budget diagram, and percentage efficiency calculator",
    stimulus:
      "Temperate Estuary Trophic Energy & Carbon-Mass Budget (per m^2 per year)\nLevel 1 — Primary Producers (Marsh Grass & Phytoplankton): Net Primary Production (NPP) = 12,000 kcal/m^2/yr | Dry Carbon Biomass = 1,200 g C/m^2/yr\nLevel 2 — Primary Consumers (Grazing Amphipods & Snails): Assimilated Energy = 1,440 kcal/m^2/yr (12% of NPP) | Respired as Thermal Energy = 1,008 kcal (70%) | Stored in Consumer Growth = 432 kcal (30%)\nLevel 3 — Secondary Consumers (Killifish & Crabs): Production = 144 kcal/m^2/yr (10% of Level 2 assimilated energy)\nLevel 4 — Tertiary Consumers (Ospreys & Herons): Production = 14.4 kcal/m^2/yr (10% of Level 3)\nDecomposer & Detrital Pool: Breaks down ~88% of unconsumed plant biomass and animal waste, returning inorganic CO2, NH4+, and PO4^3- to marsh producers.",
    teach:
      "Ecosystems obey two contrasting mathematical laws at once: energy FLOWS one-way and shrinks steeply at every trophic step, whereas chemical matter (carbon, nitrogen, phosphorus atoms) CYCLES endlessly without disappearing. In the Temperate Estuary Budget, marsh plants capture 12,000 kcal/m^2/yr, yet only 12% (1,440 kcal) is assimilated by grazing primary consumers, and primary consumers radiate 70% of that energy (1,008 kcal) as metabolic heat while breathing and moving—leaving just 144 kcal for secondary consumers and a tiny 14.4 kcal (0.12% of starting NPP!) for top ospreys and herons. Meanwhile, decomposers process dead leaves and wastes so the exact same carbon and mineral atoms return as CO2, ammonium, and phosphate for next spring's marsh grass.",
    guided: {
      prompt:
        "Using the Temperate Estuary Trophic Budget, what percentage of the primary producers' 12,000 kcal/m^2/yr Net Primary Production reaches the tertiary consumer level (14.4 kcal/m^2/yr), and why is the fraction so tiny?",
      choices: [
        "0.12% (14.4 / 12,000), because most energy at each step goes unconsumed or dissipates as respiration heat",
        "12.0% (14.4 / 120), because estuary ospreys graze 12% of marsh grass directly with minimal thermal loss",
        "1.2% (144 / 12,000), because cellular respiration recycles metabolic heat back into sunlight for marsh grass",
      ],
      correct: 0,
      hint: "Divide 14.4 kcal by 12,000 kcal and multiply by 100 to convert the decimal into a percentage.",
    },
    practice: {
      prompt:
        "Look closely at Primary Consumers in the Estuary Budget: they assimilate 1,440 kcal/m^2/yr, respire 1,008 kcal as heat, and store 432 kcal in new growth. Why can a food chain in this estuary rarely support a viable Level 5 or Level 6 apex predator population?",
      choices: [
        "Carbon atoms vanish permanently above Level 4, leaving zero structural matter to build apex predator tissues",
        "Each ~10% transfer leaves only ~1.44 kcal/m^2/yr at Level 5—too little energy to sustain breeding predators",
        "Estuary decomposers capture 100% of living secondary consumers before higher-level predators can hunt them",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each ecosystem quantity or pathway into Energy Flow (one-way dissipation requiring continuous solar input) versus Matter Cycling (conserved closed-loop reuse).",
      pairs: [
        ["1,008 kcal/m^2/yr radiated as metabolic heat by grazing snails", "One-way energy flow (cannot be reused by plants)"],
        ["12,000 -> 1,440 -> 144 -> 14.4 kcal pyramid narrowing across levels", "One-way energy flow"],
        ["Decomposers returning NH4+ and PO4^3- from dead marsh grass to roots", "Conserved matter cycling"],
        ["Carbon atoms moving from phytoplankton -> killifish -> osprey -> CO2 -> grass", "Conserved matter cycling"],
      ],
    },
    check: {
      prompt:
        "A student draws a food-web arrow pointing from 'Metabolic Heat Released by Ospreys' back into 'Marsh Grass Photosynthesis' to make energy cycle just like carbon. Which thermodynamic correction fixes this diagram?",
      choices: [
        "Reverse the carbon arrow instead so carbon atoms stop cycling back to marsh grass through estuary decomposers",
        "Keep the heat-to-grass arrow because marsh grass absorbs warm infrared body heat instead of sunlight to grow",
        "Remove that arrow: dissipated thermal energy cannot drive photosynthesis, so fresh sunlight must enter continuously",
      ],
      correct: 2,
    },
    reteach:
      "Memorize one sharp contrast and one simple math habit: ENERGY FLOWS ONE WAY (multiply by ~0.10—or the exact given transfer efficiency—at every step up the trophic ladder, because ~90% is unconsumed or lost as cellular-respiration heat). MATTER CYCLES IN A LOOP (every gram of C, N, and P eaten, excreted, or decomposed stays conserved inside the ecosystem or surrounding reservoirs). Always verify that sub-budgets add up cleanly: 1,008 kcal respired + 432 kcal growth = 1,440 kcal assimilated!",
    transfer: {
      setting: "prairie rangeland & agricultural calorie planning",
      prompt:
        "A temperate grassland fixes 8,000 kcal/m^2/yr in Net Primary Production, and each upward trophic transfer retains exactly 10% of the previous level's energy. How much energy per m^2/yr is available at Trophic Level 2 (grazing herbivores) versus Trophic Level 3 (carnivores)?",
      choices: [
        "800 kcal/m^2/yr at Level 2 and 80 kcal/m^2/yr at Level 3, showing why grain feeds far more people per hectare",
        "4,000 kcal/m^2/yr at Level 2 and 2,000 kcal/m^2/yr at Level 3, because herbivores retain half of grass energy",
        "80 kcal/m^2/yr at Level 2 and 800 kcal/m^2/yr at Level 3, because carnivores store more total energy than prey",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In the Estuary Budget, 88% of producer carbon (1,056 g C/m^2/yr out of 1,200 g C/m^2/yr) is never eaten by living herbivores and instead enters the detrital/decomposer pool. Why does that decomposer loop keep the entire estuary productive year after year?",
      choices: [
        "Decomposers convert dead organic carbon back into fresh solar energy that replaces sunlight during cloudy seasons",
        "Decomposers return dead biomass as inorganic CO2, NH4+, and PO4^3-, supplying nutrients for next year's 12,000 kcal NPP",
        "Decomposers prevent carbon from re-entering air or water, locking 100% of dead marsh grass permanently inside mud",
      ],
      correct: 1,
      rubric: {
        what: "Use trophic transfer ratios and conservation budgets to distinguish one-way energy flow from closed-loop matter cycling",
        notYet: "Claims energy recycles back to plants as heat or misapplies multiplicative 10% trophic math across levels.",
        partly: "Calculates trophic energy pyramid values accurately, needing one cue to contrast irreversible energy dissipation with decomposer matter cycling.",
        yes: "Accurately computes multi-step trophic efficiencies, balances assimilation = respiration + growth, and explains why energy flows one-way while matter cycles.",
      },
    },
  },

  "ngss.hs-ls2-5": {
    materials: "Mauna Loa seasonal CO2 sawtooth graph, marine biological-pump diagram, and carbon-atom pathway cards",
    stimulus:
      "Seasonal Atmospheric CO2 & Marine Biological Pump Carbon Pathways\nNorthern Hemisphere Growing Season (May -> September): Atmospheric CO2 drops by ~6.5 ppm as terrestrial photosynthesis removes more CO2 than ecosystem respiration releases.\nNorthern Hemisphere Dormant Season (October -> April): Atmospheric CO2 rises by ~8.5 ppm as plant, animal, and decomposer cellular respiration continues while deciduous photosynthesis pauses (plus ongoing fossil emissions; net annual change = +2.0 ppm/yr).\nMarine Biological Pump (Coastal Upwelling Zone): Surface phytoplankton fix 400 g C/m^2/yr of dissolved CO2 (hydrosphere -> biosphere) | Marine food-web cellular respiration returns 85% (340 g C/m^2/yr) to upper seawater | 15% (60 g C/m^2/yr) sinks as organic detritus & CaCO3 shells into deep seafloor sediment (geosphere).",
    teach:
      "Photosynthesis and cellular respiration act as the two biological pumps moving carbon atoms nonstop among Earth's biosphere, atmosphere, hydrosphere, and geosphere. You can see Earth 'breathing' right inside the Mauna Loa CO2 curve: every Northern Hemisphere spring and summer (when vast boreal and temperate forests leaf out), photosynthesis outpaces respiration and pulls atmospheric CO2 down by ~6.5 ppm; every autumn and winter, leaves drop while soil microbes, animals, and roots keep respiring, driving CO2 back up by ~8.5 ppm. In the oceans, photosynthetic phytoplankton pull dissolved CO2 out of seawater into marine food webs—where 85% respired carbon returns rapidly to surface waters while the remaining 15% sinks as marine snow and calcified shells into deep geosphere sediments.",
    guided: {
      prompt:
        "Examine the Seasonal Atmospheric CO2 record. Why does global atmospheric CO2 consistently dip by ~6.5 ppm between May and September and climb by ~8.5 ppm between October and April every single year?",
      choices: [
        "Global factories shut off winter heating in May and double industrial coal combustion every October worldwide",
        "Northern forests dominate land area: summer photosynthesis outweighs respiration, while winter respiration exceeds it",
        "Tropical seawater freezes across the equator every May, locking up CO2 until equatorial ice melts every October",
      ],
      correct: 1,
      hint: "Compare which biological process dominates in Northern Hemisphere forests during May–September versus October–April.",
    },
    practice: {
      prompt:
        "Trace ONE carbon atom entering the Marine Biological Pump in the dataset: it starts as dissolved CO2 in sunlit ocean water, enters a diatom during photosynthesis, is eaten by a copepod, sinks inside a dead copepod shell to the deep abyssal mud, and compacts into limestone rock over millions of years. Which exact sphere sequence did that single carbon atom follow?",
      choices: [
        "Atmosphere -> Geosphere -> Biosphere -> Hydrosphere (air to seafloor rock to living marine organisms to seawater)",
        "Geosphere -> Atmosphere -> Hydrosphere -> Biosphere (sediment rock to air to dissolved ocean gas to copepod shell)",
        "Hydrosphere -> Biosphere -> Geosphere (dissolved seawater CO2 to marine organisms to sedimentary seafloor rock)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each specific biotic carbon movement to the exact biological process and Earth-sphere transfer it accomplishes.",
      pairs: [
        ["Oak trees fixing airborne CO2 into summer leaf cellulose", "Photosynthesis · Atmosphere -> Biosphere"],
        ["Soil fungi breaking down fallen autumn leaves and venting CO2", "Cellular respiration · Biosphere -> Atmosphere"],
        ["Surface phytoplankton converting dissolved marine CO2 into algal sugars", "Photosynthesis · Hydrosphere -> Biosphere"],
        ["Deep-sea zooplankton respiring organic food back into dissolved seawater CO2", "Cellular respiration · Biosphere -> Hydrosphere"],
      ],
    },
    check: {
      prompt:
        "Using the Marine Biological Pump numbers (400 g C/m^2/yr fixed; 85% respired in surface waters; 15% exported downward), suppose ocean warming weakens vertical nutrient upwelling and cuts phytoplankton fixation by half to 200 g C/m^2/yr while the 15% export fraction stays the same. How much carbon per m^2/yr now sinks toward deep seafloor sediments?",
      choices: [
        "30 g C/m^2/yr (15% of 200 g C/m^2/yr), cutting biological carbon sequestration to the deep geosphere in half",
        "60 g C/m^2/yr, because seafloor sediment export remains fixed regardless of surface photosynthesis",
        "170 g C/m^2/yr (85% of 200 g C/m^2/yr), because warming converts respired carbon into sinking shells",
      ],
      correct: 0,
    },
    reteach:
      "Follow any carbon atom's journey by asking two simple questions: (1) Is it entering organic living tissue? That takes PHOTOSYNTHESIS (removing inorganic CO2 from air or water into carbohydrates). (2) Is it returning to inorganic CO2 gas/dissolved gas? That takes CELLULAR RESPIRATION (by plants, animals, or decomposers). When photosynthesis exceeds respiration (Northern summer, or marine snow burial), carbon moves OUT of air/water into living tissues or sediments; when respiration (plus combustion) exceeds photosynthesis (Northern winter), CO2 climbs.",
    transfer: {
      setting: "boreal forest permafrost & wildfire ecology",
      prompt:
        "A vast Canadian spruce forest experiences an unusually warm autumn that keeps soil decomposer microbes respiring vigorously for six extra weeks after spruce needles stop photosynthesizing for winter. How does this shift alter the seasonal CO2 cycle between biosphere and atmosphere?",
      choices: [
        "Autumn atmospheric CO2 drops even further because warm soil microbes run dark photosynthesis underground",
        "Extended soil respiration vents extra biosphere carbon into air in dormancy, widening the Oct–Apr CO2 rise",
        "Soil microbes convert organic leaf carbon directly into liquid water, halting winter CO2 release to air",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the two seasonal swings in the Mauna Loa record: -6.5 ppm (May–Sept) and +8.5 ppm (Oct–Apr), leaving a net rise of +2.0 ppm/yr. Which model accurately explains BOTH the annual zigzag pattern AND the steady upward staircase trend?",
      choices: [
        "Both the annual zigzag and multi-year climb come strictly from volcanoes erupting each October and pausing each May",
        "Photosynthesis and cellular respiration cancel to +0.0 ppm daily, so living ecosystems play zero role in either pattern",
        "Northern photosynthesis (-6.5) vs respiration (+8.5) drives the annual zigzag, while fossil CO2 lifts the mean +2.0 ppm/yr",
      ],
      correct: 2,
      rubric: {
        what: "Model how photosynthesis and cellular respiration cycle carbon atoms among biosphere, atmosphere, hydrosphere, and geosphere",
        notYet: "Treats seasonal CO2 oscillations as unrelated to photosynthesis/respiration or loses track of spheres when tracing carbon atoms.",
        partly: "Links photosynthesis to CO2 drawdown and respiration to release, needing one cue to trace marine-pump burial or explain the net +2.0 ppm/yr staircase.",
        yes: "Accurately traces individual carbon atoms across all four spheres via photosynthesis, respiration, and burial, and explains both seasonal and multi-year trends.",
      },
    },
  },

  "ngss.hs-ls2-6": {
    materials: "multi-decade reef and forest monitoring records, stability-vs-regime-shift graph, and claim-critique rubric",
    stimulus:
      "Coral Reef & Subalpine Forest Multi-Decade Disturbance Records\nReef Site A (Category 3 Cyclone in 2004; normal ocean temp & intact herbivore guild): Pre-storm = 48% live coral, 22 parrotfish/100 m^2 | Year +1 = 19% coral | Year +6 = 37% coral | Year +12 = 46% coral, 21 parrotfish/100 m^2\nReef Site B (2004 Cyclone + Overfishing of parrotfish to 3/100 m^2 + 2010–2016 Marine Heatwaves): Pre-storm = 46% coral, 8% fleshy macroalgae | Year +1 = 18% coral, 34% algae | Year +6 = 9% coral, 62% algae | Year +12 = 6% coral, 71% macroalgae\nSubalpine Forest Record: Moderate single understory wildfire regenerated native Engelmann spruce canopy within 25 yr; extreme crown wildfire followed by multi-decade arid warming converted the slope into persistent sagebrush shrub-steppe with zero spruce seedlings after 35 yr.",
    teach:
      "Complex ecosystems hold their species composition and population numbers relatively steady under stable conditions or modest temporary disturbances—yet that stability has hard ecological limits. At Reef Site A, a Category 3 cyclone knocked coral cover from 48% down to 19%, but intact parrotfish kept algae grazed short and normal water temperatures let coral rebound to 46% within twelve years (ecological resilience). At Reef Site B, however, stacking overfishing of herbivores with repeated marine heatwaves pushed the reef past a tipping point: dense macroalgae (71%) smothered rock surfaces so baby coral larvae could no longer settle, locking the site into a brand-new alternative ecosystem state. Critiquing claims about ecosystem stability means checking long-term species trajectories to tell temporary reversible fluctuations apart from lasting regime shifts.",
    guided: {
      prompt:
        "Compare Reef Site A and Reef Site B twelve years after the exact same 2004 Category 3 cyclone. What ecological mechanism prevented Site B from rebounding like Site A and locked it into a 71% macroalgae regime shift?",
      choices: [
        "Site B received slightly less afternoon sunlight than Site A during the brief 2004 cyclone landfall",
        "Stony coral polyps naturally convert genetically into fleshy macroalgae once reef colonies pass ten years",
        "Parrotfish overfishing and heatwaves let macroalgae cover 71% of the reef, blocking new coral settlement",
      ],
      correct: 2,
      hint: "Compare parrotfish abundance and ocean temperature stressors at Site A versus Site B across Years +1, +6, and +12.",
    },
    practice: {
      prompt:
        "A policy commentator claims: 'Nature always bounces back automatically after any disturbance, so severe wildfires and ocean heatwaves cannot permanently change ecosystems.' Which specific evidence from the Multi-Decade Records directly refutes that absolute claim?",
      choices: [
        "Reef Site B (71% macroalgae at Yr +12) and the crown-burned slope (shrub-steppe at Yr +35) crossed into new states",
        "Reef Site A rebounded from 19% to 46% live coral after 12 years, proving every ecosystem bounces back automatically",
        "Moderate understory burns regenerated Engelmann spruce within 25 years, disproving ecological recovery altogether",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each multi-year ecological trajectory as Temporary Disturbance with Resilient Recovery or Lasting Regime Shift into a New Ecosystem.",
      pairs: [
        ["Reef Site A rebounding from 19% back to 46% live coral within 12 years", "Temporary disturbance with resilient recovery"],
        ["Moderate understory fire followed by full Engelmann spruce regeneration in 25 years", "Temporary disturbance with resilient recovery"],
        ["Reef Site B transitioning from 46% coral to 71% fleshy macroalgae with collapsed herbivores", "Lasting regime shift to new ecosystem"],
        ["Crown-burned subalpine slope converting into persistent shrub-steppe under multi-decade drought", "Lasting regime shift to new ecosystem"],
      ],
    },
    check: {
      prompt:
        "Why did intact herbivorous parrotfish (21–22 per 100 m^2) act as a stabilizing keystone feedback at Reef Site A after the 2004 storm?",
      choices: [
        "Parrotfish physically reattach broken stony coral branches onto reef limestone using secreted mucus",
        "Continuous parrotfish grazing kept fleshy algae short so bare rock stayed open for coral larvae to settle",
        "Dense schools of grazing parrotfish cool tropical reef seawater by 4°C whenever heatwaves arrive",
      ],
      correct: 1,
    },
    reteach:
      "Picture ecosystem stability like a marble resting inside a bowl. A modest temporary disturbance (Site A's cyclone or a moderate understory fire) nudges the marble partway up the wall, and stabilizing biological feedbacks (grazing parrotfish, surviving nearby seed trees) roll it smoothly back to the bottom—that is resilience. Extreme or compounded chronic stressors (overfishing + heatwaves, or crown fire + permanent arid warming) shove the marble right over the rim into a completely different bowl—a lasting regime shift (macroalgae reef or shrub-steppe) that self-reinforces and resists returning even after the storm passes.",
    transfer: {
      setting: "freshwater lake eutrophication monitoring",
      prompt:
        "A clear, macrophyte-rich freshwater lake absorbs a brief 2-week spring fertilizer runoff pulse and returns to clear water with native bass within two months. A sister lake receives heavy farm phosphorus runoff for 15 years until dense green algae blooms block sunlight, kill bottom rooted plants, and release legacy phosphorus from anoxic mud—staying murky green even five years after runoff is cut. Which ecological distinction explains both lakes?",
      choices: [
        "Both freshwater lakes experienced identical temporary fluctuations and will never diverge in species makeup",
        "Submerged rooted plants die out naturally every 15 years regardless of phosphorus runoff or water clarity",
        "Lake 1 showed resilient recovery from a brief pulse; 15-year loading pushed Lake 2 into a turbid-algae shift",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate the scientific claim: 'Under steady conditions or modest disturbances, complex interactions keep ecosystem populations relatively stable, whereas extreme or compounded environmental changes can create a fundamentally different ecosystem.' Which response accurately critiques and defends this claim using the full dataset?",
      choices: [
        "Supported: Site A and moderate fire rebounded to prior communities, while Site B (71% algae) and crown fire + drought shifted states",
        "Refuted: neither tropical coral reefs nor western subalpine spruce forests alter species makeup after extreme climate disturbances",
        "Refuted: stable ecosystems keep every species' exact population headcount frozen at one constant integer from year to year",
      ],
      correct: 0,
      rubric: {
        what: "Critique stability claims using multi-decade data to distinguish resilient recovery from lasting regime shifts",
        notYet: "Claims ecosystems always bounce back automatically or treats any single-year population dip as permanent collapse.",
        partly: "Distinguishes recovery at Site A from shift at Site B, needing one cue to identify the ecological threshold mechanisms (herbivore loss, climate shift).",
        yes: "Critiques absolute stability claims rigorously, citing multi-decade trajectories and threshold feedbacks separating elastic resilience from regime shifts.",
      },
    },
  },
};
