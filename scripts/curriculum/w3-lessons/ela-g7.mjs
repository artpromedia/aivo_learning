/**
 * Wave 3 Grade 7 Reading & Language Arts skill lessons (`ela-g7`).
 *
 * Covers all 28 Grade 7 Reading and Language Arts skills across vocabulary
 * (CCSS.ELA-LITERACY.L.7.4–L.7.6), informational text (RI.7.1–RI.7.10), and
 * literature (RL.7.1–RL.7.10). Every lesson delivers a complete 7-phase
 * instructional arc anchored in authentic Grade 7 passages (`stimulus`),
 * concrete middle-school materials, self-paced multi-modal access, balanced
 * answer keys, and observable summative rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (9 skills)
  // =========================================================================

  "ccss.ela.7.l.4": {
    materials:
      "three-tool Word-Solving Matrix card (Context Drift | Classical Morphemes | Specialized Reference), color-coded sticky flags, and a Grade 7 urban-ecology article",
    stimulus:
      "Daylighting Saw Mill Creek\nFor nearly a century, city engineers forced Saw Mill Creek through a dark concrete culvert buried beneath a parking lot. During cloudbursts, stormwater rushed through the rigid underground pipe and overwhelmed downtown drains. Last spring, landscape architects began daylighting the stream—tearing up the asphalt so water could meander through planted banks again. Unlike impermeable parking decks that shed every raindrop, the restored pervious floodway absorbs runoff and lets native sedges filter urban sediment before it reaches the river.",
    teach:
      "Grade 7 texts pack multiple-meaning words, disguised Latin or Greek roots, and technical terms into the very same paragraph, so effective readers combine strategies instead of gambling on a single hunch. Start by matching the tool to the word's signal: in 'Daylighting Saw Mill Creek', paragraph contrast shows 'daylighting' is not ordinary sunshine here—it is an engineering verb meaning uncovering a buried stream. Next, slice recognizable morphemes: 'impermeable' breaks into 'im-' (not) + 'perme-' (pass through) + '-able', which pairs directly with 'pervious' (allowing water through) in the next clause. Finally, when a discipline-specific noun like 'culvert' remains partly approximate from context ('buried concrete pipe'), a specialized civil-engineering glossary locks in its exact structural meaning.",
    guided: {
      prompt:
        "In 'Daylighting Saw Mill Creek', which combined word-solving plan most reliably determines what 'impermeable' means?",
      choices: [
        "Break apart 'im-' (not) and 'perme-' (pass through), then verify with the contrast that parking decks shed every raindrop while the floodway absorbs runoff",
        "Look only at the word 'parking' nearby and guess that 'impermeable' describes how many cars fit on a paved lot",
        "Assume 'impermeable' means permanent or lasting forever because its opening letters look similar to 'imperial'",
      ],
      correct: 0,
      hint: "Pair the negative prefix 'im-' with what the sentence says parking decks do to raindrops compared with the restored floodway.",
    },
    practice: {
      prompt:
        "A seventh grader knows 'daylight' usually names sunlight, yet sees the phrase 'began daylighting the stream' in the passage. How should the reader clarify this technical usage?",
      choices: [
        "Replace the phrase with 'lighting lamps beside the creek' because the familiar noun meaning of daylight always stays fixed",
        "Count the syllables in 'daylighting' and pick a weather word from the glossary that matches its rhythm",
        "Use the appositive explanation after the dash—tearing up asphalt so buried water flows in open banks—then confirm the engineering verb in a reference",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each challenging word from 'Daylighting Saw Mill Creek' to the word-solving strategy that unlocks it most directly.",
      pairs: [
        ["daylighting (used as an urban-design verb)", "Use the dash explanation to resolve a multiple-meaning term"],
        ["impermeable ('im-' + 'perme-' + '-able')", "Combine Greek/Latin morphemes with sentence contrast"],
        ["meander (flowing through planted banks vs. rigid pipe)", "Infer from paragraph-wide contrast against rigid straight flow"],
        ["culvert (buried concrete drainage tunnel)", "Confirm precise engineering definition in a specialized glossary"],
      ],
    },
    check: {
      prompt:
        "Why is pairing root analysis with paragraph context stronger than using a dictionary alone for the word 'pervious' in the final sentence?",
      choices: [
        "Dictionaries never include adjectives that end in '-ous' or describe soil and pavement",
        "Context about absorbing runoff plus the root 'via' (way through) explains how the word works inside the author's water-management argument",
        "Paragraph context lets readers ignore technical science terms whenever an article mentions rivers",
      ],
      correct: 1,
    },
    reteach:
      "Think of Grade 7 word-solving as a three-dial instrument panel rather than a single switch. Dial 1 checks the word's grammar slot and paragraph drift: is a familiar noun like 'channel' or 'daylight' acting as a technical verb here? Dial 2 inspects hidden roots and prefixes like 'im-' (not), 'sub-' (under), or 'per-' (through) to build a working definition. Dial 3 opens a dictionary or subject glossary whenever precision matters—especially for domain words like 'culvert' or 'sediment'—and then plugs that exact meaning back into the sentence to verify the whole thought.",
    transfer: {
      setting: "Earth-science watershed field guide",
      prompt:
        "A watershed handbook states: 'When an aquifer is depleted faster than seasonal snowmelt can recharge it, surrounding clay beds subside, causing roads above them to sink unevenly.' Which strategy sequence best locks down 'subside'?",
      choices: [
        "Split 'sub-' (under/down) and test it against the result clause 'causing roads above them to sink unevenly', then check a dictionary to distinguish this verb from 'subsidize'",
        "Decide 'subside' means financial aid because it shares opening letters with the civic term 'subsidy'",
        "Skip 'subside' and assume the sentence is strictly about winter snowfall totals in mountain valleys",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this Grade 7 civic-planning note: 'After residents flagged the intersection's perennial bottlenecks, planners piloted a roundabout to keep traffic moving without long signal queues.' Which multi-strategy move clarifies 'perennial' here?",
      choices: [
        "Assume 'perennial' strictly describes blooming garden flowers, so the planners must be planting shrubs on the asphalt",
        "Rely solely on the ending '-al' to guess that 'perennial' means an annual holiday parade held downtown",
        "Connect the root 'enn-' (year) with context about recurring traffic delays, then verify the figurative sense of 'continuously returning' in a dictionary",
      ],
      correct: 2,
      rubric: {
        what: "combining context clues, classical word parts, and reference tools to clarify Grade 7 unknown and multiple-meaning words",
        notYet: "Relies on surface letter resemblance or a familiar everyday definition without checking sentence logic, morphemes, or a reference source.",
        partly: "Applies one useful strategy such as context or roots accurately, yet stops before cross-checking an unfamiliar or technical sense.",
        yes: "Flexibly blends paragraph context, Greek/Latin morphemes, and reference verification to establish accurate meanings for Grade 7 terms.",
      },
    },
  },

  "ccss.ela.7.l.4a": {
    materials:
      "Paragraph-Drift Flow Map (Opening Clue -> Syntactic Role -> Whole-Paragraph Meaning) and a coastal-geography excerpt",
    stimulus:
      "Harvesting the Camanchaca\nAlong northern Chile's Atacama coast, rain gauges can sit bone-dry for decades, yet thick banks of ocean fog called camanchaca roll inland nearly every dawn. Villages once hauled water in tanker trucks over steep switchbacks because local springs had grown too sparse to sustain orchards. Today, hillside arrays of polypropylene mesh intercept the drifting mist before it dissipates over the warm desert floor. Droplets coalesce along the woven filaments, trickle into gutters, and feed cisterns that turn an ephemeral morning vapor into a steady year-round supply.",
    teach:
      "In seventh-grade reading, a single nearby word rarely hands you an unfamiliar term's meaning—you have to track both the whole paragraph's drift and the word's grammatical job in its sentence. Look at 'coalesce' in 'Harvesting the Camanchaca': it occupies the main verb slot for 'droplets', sits right before 'trickle into gutters', and moves the action from tiny mist particles toward a steady water supply, proving 'coalesce' means unite or come together into larger drops. Now track 'ephemeral' across the final contrast: it modifies 'morning vapor' and stands opposite 'a steady year-round supply', showing that 'ephemeral' means brief or short-lived. Reading the entire paragraph's cause-and-effect arc prevents narrow single-word misreadings.",
    guided: {
      prompt:
        "Using paragraph-wide drift and syntactic position in 'Harvesting the Camanchaca', what does the verb 'dissipates' most nearly mean in sentence 3?",
      choices: [
        "Freezes into thick ice blocks that remain on the mountainside until winter",
        "Scatters and vanishes into dry air before the water can be collected",
        "Carves deep canyons across the coastal highway during heavy monsoons",
      ],
      correct: 1,
      hint: "Notice the timing clue 'before' and the contrast with 'warm desert floor'—what happens to morning mist if the nets do not catch it?",
    },
    practice: {
      prompt:
        "Look closely at the adjective 'ephemeral' in the final sentence of 'Harvesting the Camanchaca'. Which pair of clues from the paragraph establishes its meaning?",
      choices: [
        "Its position modifying 'morning vapor' paired with the contrast against 'a steady year-round supply'",
        "Its placement near 'cisterns' paired with the mention of steep mountain switchbacks earlier in the text",
        "Its spelling length paired with the Spanish name of the coastal fog in the opening sentence",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each target word from 'Harvesting the Camanchaca' to the syntactic role and paragraph clue that reveal its meaning.",
      pairs: [
        ["sparse (adjective describing local springs)", "Cause clue: forced villages to haul water in tanker trucks"],
        ["intercept (verb linking nets to drifting mist)", "Action-sequence clue: catching mist before warm air scatters it"],
        ["coalesce (verb performed by droplets on filaments)", "Process clue: mist unites so water can trickle into gutters"],
        ["ephemeral (adjective describing morning vapor)", "Contrast clue: set directly against a steady year-round supply"],
      ],
    },
    check: {
      prompt:
        "Notice the word 'mesh' in sentence 3 ('polypropylene mesh'). How does its grammatical position clarify its meaning here?",
      choices: [
        "It works as a verb showing two gears locking tightly inside a water truck engine",
        "It works as an adverb telling how rapidly fog climbs the coastal ridge each morning",
        "It works as a noun modified by 'polypropylene' and described later as 'woven filaments' that trap mist",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a hard word stalls you in a Grade 7 passage, zoom out instead of zooming in. First, tag the word's grammar slot: is it a thing (noun), an action (verb), or a quality (adjective)? Second, read two sentences before and one sentence after to map the paragraph's motion—problem to solution, cause to effect, or contrast A versus B. In the Chile fog passage, 'dissipates' happens to mist over a warm desert floor if nets fail to catch it, and 'ephemeral' stands across a seesaw from 'steady year-round'. Plugging a plain-English synonym into that exact grammar slot confirms whether the whole paragraph still flows cleanly.",
    transfer: {
      setting: "Middle-school archaeology magazine",
      prompt:
        "An archaeology article reports: 'For decades, historians dismissed the mud-brick granary as peripheral to trade; however, newly unearthed bronze weights, imported cedar beams, and tax tallies prove the site stood at the region's economic hub.' What does 'peripheral' mean from paragraph drift?",
      choices: [
        "Central and heavily fortified against neighboring armies",
        "Marginal or sitting on the outer edge of major activity",
        "Constructed entirely from imported stone rather than clay",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this paragraph from a marine-biology report: 'Unlike solitary octopuses that guard lone crevices, cuttlefish sometimes congregate along shallow reefs each spring. Hundreds gather over a single patch of seagrass, flashing striped skin patterns to signal mates and rivals alike.' Which analysis best explains 'congregate'?",
      choices: [
        "It functions as a verb contrasting with 'solitary' and reinforced by 'Hundreds gather over a single patch', meaning assemble in a group",
        "It functions as a noun naming a species of shallow-water seagrass where octopuses hide during storms",
        "It functions as an adjective meaning striped or patterned, shown by the description of flashing skin signals",
      ],
      correct: 0,
      rubric: {
        what: "using overall paragraph meaning plus a word's syntactic position and function to determine unfamiliar Grade 7 vocabulary",
        notYet: "Picks a meaning tied to one neighboring word without identifying the target word's part of speech or the paragraph's overall logic.",
        partly: "Identifies the approximate sense of an unknown word from one local phrase, needing support to connect syntactic role and paragraph-wide contrasts.",
        yes: "Uses both grammatical function and paragraph-wide cause, process, or contrast clues to establish accurate meanings for unfamiliar terms.",
      },
    },
  },

  "ccss.ela.7.l.4b": {
    materials:
      "Classical Root Family Tree cards (bell- / war, chron- / time, dict- / speak, tract- / pull, fer- / carry) and an Early-Republic pamphlet excerpt",
    stimulus:
      "Ink Before Muskets: Broadsides of 1775\nIn the tense spring before open conflict broke out, Boston print shops hummed past midnight. Some essayists struck a bellicose tone, urging townspeople to stockpile powder rather than negotiate another compromise. Loyalists dismissed those fiery writers as belligerent troublemakers and warned that anyone who chose to rebel against royal governors would fracture colonial trade. Meanwhile, a careful chronicler named Hannah Mercer collected both rival broadsides in her ledger, noting how one pamphlet would directly contradict another within a single week. Historians still study those antebellum pages to see how public arguments hardened before the first shots rang out.",
    teach:
      "Latin and Greek roots act like master keys that open whole word families across history, science, and literature. Look at the Latin root 'bell-' (war, fight) threading through 'Broadsides of 1775': 'bellicose' pairs 'bell-' with '-ose' (full of) to mean eager to fight; 'belligerent' joins 'bell-' with 'ger-' (wage or carry on) to describe an aggressively hostile attitude; 'rebel' combines 're-' (back/against) with 'bell-' (war) to mean rising up against authority; and 'antebellum' attaches 'ante-' (before) to 'bell-' to name the period before a war. Pair that same structural habit with other high-utility Grade 7 roots—'chron-' (time) in 'chronicler' and 'contra-' (against) + 'dict-' (speak) in 'contradict'—and dense academic prose turns transparent.",
    guided: {
      prompt:
        "In 'Broadsides of 1775', how does the prefix 'ante-' combine with the Latin root 'bell-' to define 'antebellum'?",
      choices: [
        "It means opposed to printers who published newspapers without a royal license",
        "It means happening inside a town bell tower during a nighttime alarm",
        "It means belonging to the period before a war broke out",
      ],
      correct: 2,
      hint: "Remember 'ante-' means 'before' (as in 'anteroom') and 'bell-' means 'war', matching the sentence's clue 'before the first shots rang out'.",
    },
    practice: {
      prompt:
        "Look at the two root parts inside 'contradict' ('contra-' + 'dict-') in sentence 4 of the excerpt. What action was Hannah Mercer recording?",
      choices: [
        "Printers shipping paper supplies between Boston and Philadelphia by wagon",
        "One broadside speaking directly against the claims made by a rival pamphlet",
        "Town leaders reading tax ledgers aloud at the end of every calendar year",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classical-root word from 'Broadsides of 1775' to the root-plus-affix breakdown that unlocks its meaning.",
      pairs: [
        ["bellicose ('bell-' + '-ose')", "War + full of -> eager to argue or fight"],
        ["belligerent ('bell-' + 'ger-' + '-ent')", "War + waging -> hostile and combative"],
        ["chronicler ('chron-' + '-er')", "Time + one who -> recorder of events in time order"],
        ["contradict ('contra-' + 'dict-')", "Against + speak -> assert the opposite of a claim"],
      ],
    },
    check: {
      prompt:
        "Knowing that 'bell-' means war and 're-' means back or against, which sentence uses 'rebellion' with precision?",
      choices: [
        "The province's organized rebellion rejected the governor's tax decree and formed an independent assembly.",
        "The clockmaker's rebellion chimed every quarter hour from the courthouse roof.",
        "Her quiet rebellion carefully alphabetized all twenty volumes in the village library.",
      ],
      correct: 0,
    },
    reteach:
      "When a long Grade 7 word looks intimidating, separate its bones—prefix, root, and suffix—before looking anywhere else. Keep a small bank of high-mileage middle-school roots on your desk: 'bell-' (war: bellicose, belligerent, rebel, antebellum), 'chron-' (time: chronicle, synchronize, anachronism), 'dict-' (speak: contradict, edict, verdict), 'tract-' (pull: extract, retract, protracted), and 'bene-/mal-' (good/bad: benevolent, malicious). Remember that spelling shifts slightly when roots meet prefixes—'re- + bell-' drops nothing, while 'in- + legal' becomes 'illegal'—so listen for the shared core meaning as well as the letters, then confirm how the suffix sets the part of speech.",
    transfer: {
      setting: "World-history museum exhibit label",
      prompt:
        "A museum caption reads: 'After a protracted border dispute, diplomats issued a benevolent treaty that extracted tariffs on grain shipments.' Using 'pro-' (forward/long), 'tract-' (pull/draw), and 'bene-' (good), what does the caption tell visitors?",
      choices: [
        "A brief afternoon disagreement ended in a harsh penalty that added fresh grain taxes",
        "A disagreement about farm tractors convinced merchants to abandon coastal ports",
        "A drawn-out dispute ended in a generous, goodwill treaty that pulled out grain tariffs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A seventh-grade literary essay says: 'The character's bellicose speech reveals a deeply entrenched skepticism, yet a single chronological error in his timeline exposes his claim as an anachronism.' Using 'bell-' (war), 'chron-' (time), and 'ana-' (back/out of place), what does the essayist mean?",
      choices: [
        "The character speaks calmly about ancient bells while reciting dates from a history textbook",
        "The character delivers a combative speech, yet a time-order mistake places something in the wrong historical period",
        "The character avoids conflict completely and writes a musical score that keeps steady rhythm",
      ],
      correct: 1,
      rubric: {
        what: "analyzing Grade 7 Greek and Latin roots and affixes (including bell-, chron-, dict-, tract-, and bene-) to determine word meanings",
        notYet: "Guesses word meanings from unrelated look-alike English words without isolating classical prefixes, roots, or suffixes.",
        partly: "Recognizes a familiar root such as 'bell-' or 'chron-' in one word, needing prompting to combine prefix and suffix meanings in unfamiliar derivatives.",
        yes: "Accurately decomposes Grade 7 Greek and Latin roots and affixes and synthesizes their parts to explain word meanings across texts.",
      },
    },
  },

  "ccss.ela.7.l.4c": {
    materials:
      "Reference Selector Chart (General Dictionary | Pronouncing Guide | Subject Glossary | Etymology Reference | Thesaurus) and a symphony acoustics brief",
    stimulus:
      "Rehearsal Notes from Hall B — Acoustics & Score Markup\nDuring Tuesday's orchestral run-through, the conductor paused the woodwinds because the oboe's sharp timbre cut too harshly across the muted cellos. She asked the acoustic engineer whether the cedar wall panels were increasing reverberation at high frequencies. Meanwhile, the bassoonist circled an Italian marking—'subito piano'—at measure 42, while the percussionist checked whether the mallet should strike the center or rim to alter pitch rather than volume.",
    teach:
      "Middle-school readers encounter words that require different kinds of reference tools depending on what is still fuzzy: pronunciation, exact part of speech, specialized technical sense, word origin, or stylistic alternatives. A general classroom dictionary gives broad definitions, syllable stress, and parts of speech—for example, distinguishing 'pitch' as a noun (musical frequency) from 'pitch' as a verb (throw or slant). Yet when 'timbre' looks like 'timber' (wood) or 'subito piano' appears in a musical score, a specialized music dictionary or pronunciation guide is far sharper: it shows '/ˈtæmbər/' (tone color, not '/ˈtɪmbər/' lumber) and translates Italian score dynamics accurately. Picking the right reference first saves time and eliminates textbook-style misreadings.",
    guided: {
      prompt:
        "A seventh grader reading 'Rehearsal Notes from Hall B' wants to know how to pronounce 'timbre' aloud and confirm its exact acoustic definition. Which reference tool fits this task best?",
      choices: [
        "A music or standard unabridged dictionary with an IPA/respelling pronunciation key and domain-labeled definitions",
        "A basic synonym-only pocket thesaurus listing words like 'tone', 'shade', and 'quality' without sound keys",
        "A geography atlas indexing cedar forests across the Pacific Northwest",
      ],
      correct: 0,
      hint: "Look for a reference that supplies BOTH a phonetic pronunciation guide and an exact domain definition rather than bare synonyms.",
    },
    practice: {
      prompt:
        "In the excerpt, the bassoonist encounters 'subito piano' at measure 42 and knows 'piano' is a keyboard instrument in everyday English. Which reference clarifies this score direction?",
      choices: [
        "A rhyming dictionary organized by final vowel sounds",
        "A biographical encyclopedia of nineteenth-century piano builders",
        "A specialized musical-terms glossary defining Italian tempo and dynamic markings",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student lookup question from 'Rehearsal Notes from Hall B' to the specialized or general reference designed to answer it.",
      pairs: [
        ["How is 'timbre' pronounced compared with 'timber'?", "Dictionary entry with pronunciation key and audio"],
        ["What does 'subito piano' instruct a player to do at measure 42?", "Specialized music-notation glossary"],
        ["How is 'reverberation' measured in concert-hall physics?", "Acoustics or physics technical glossary"],
        ["Is 'muted' acting as a verb or participle adjective in 'muted cellos'?", "General dictionary with part-of-speech labels and usage notes"],
      ],
    },
    check: {
      prompt:
        "Suppose a dictionary entry for 'pitch' lists four noun senses (musical frequency, sticky tar, sales appeal, sports field) and two verb senses. How should a reader use the entry for the final sentence of Hall B's notes?",
      choices: [
        "Choose sense 1 automatically because the first printed definition always overrides grammar clues",
        "Check the part-of-speech label (noun after 'alter') and domain tag (Music/Acoustics) to select the frequency-of-sound sense",
        "Switch to a thesaurus immediately because dictionaries cannot separate noun and verb usages",
      ],
      correct: 1,
    },
    reteach:
      "Treat reference tools like specialized wrenches in a workshop rather than treating every lookup the same. Need exact spelling, syllable stress, pronunciation symbols, or part of speech? Open a reliable print or digital general dictionary and read ALL the numbered senses plus domain tags like '(Music)' or '(Law)'. Need an exact discipline term such as 'subito piano', 'habeas corpus', or 'mitosis'? Go straight to a subject glossary or specialized encyclopedia. Need to trace how a word shifted across centuries? Consult an etymology dictionary. Need a sharper synonym after you already understand the word? Only then reach for a thesaurus—and verify the new word's nuance back in a dictionary.",
    transfer: {
      setting: "Civics mock-trial preparation",
      prompt:
        "While preparing a mock-trial brief, a student sees the Latin legal phrase 'pro bono' and the verb 'sustain' in 'The judge will sustain the objection.' Which reference strategy resolves both accurately?",
      choices: [
        "Use a thesaurus to replace 'sustain' with 'nourish' and assume 'pro bono' means 'for bonus credit'",
        "Skip both expressions because mock-trial scripts only test public-speaking posture",
        "Consult a legal glossary for 'pro bono' and check a dictionary's '(Law)' sense under 'sustain (v.)' to verify 'uphold as valid'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A seventh-grade science-fair student reads: 'The botanist examined the lichen's thallus under a dissecting scope and noted its symbiotic algae.' The student needs both the pronunciation of 'lichen' and the exact botanical meaning of 'thallus'. Which reference plan works best?",
      choices: [
        "Use an online dictionary's audio/phonetic key to confirm 'lichen' (/ˈlaɪkən/) and a biology glossary to verify 'thallus' as a plant-like body lacking true roots, stems, or leaves",
        "Look up 'lichen' in a thesaurus for synonyms of 'moss' and guess 'thallus' from the Greek name 'Thales'",
        "Search only for the suffix '-us' in a grammar handbook to determine whether 'thallus' is singular or plural",
      ],
      correct: 0,
      rubric: {
        what: "selecting and using general and specialized print or digital references for pronunciation, precise meaning, and part of speech",
        notYet: "Defaults to the first general definition or a synonym list regardless of pronunciation, part of speech, or subject-specific meaning.",
        partly: "Opens a dictionary to find a general definition, needing guidance to read domain labels, pronunciation keys, or specialized glossaries.",
        yes: "Selects the appropriate general or specialized reference and uses pronunciation keys, part-of-speech tags, and domain senses accurately.",
      },
    },
  },

  "ccss.ela.7.l.4d": {
    materials:
      "Two-Column Verification Log (Working Guess | Stress-Test Evidence & Revised Meaning) and a limestone-cave science passage",
    stimulus:
      "Inside Waitomo's Limestone Vault\nAs our guide dimmed the headlamps inside the limestone chamber, thousands of blue-green threads lit the ceiling like an inverted starfield. At first glance, a visitor might assume the mineral-rich mist would precipitate a collapse of the delicate glowworm snares. In fact, geologists use 'precipitate' in two sharp ways here: dissolved calcium carbonate precipitates out of dripping water to build stony stalactites over millennia, whereas a sudden flash of camera light can precipitate an instant shutdown of the larvae's glow. Park rangers also sanction quiet boardwalk tours while strictly prohibiting flash photography, tempering visitor enthusiasm with firm conservation rules.",
    teach:
      "A first guess about an unknown or multiple-meaning word is a hypothesis, not a final verdict—strong Grade 7 readers verify it automatically before building comprehension on top of it. Watch what happens in 'Inside Waitomo's Limestone Vault' if you stop at your first hunch: someone who knows 'sanction' from the news as 'impose a penalty' would misread 'rangers also sanction quiet boardwalk tours' as a ban! Stress-testing that working meaning against the contrast 'while strictly prohibiting flash photography' exposes the contradiction immediately, and a quick dictionary check confirms that 'sanction' is a contranym meaning 'officially approve' here. The same reflex catches 'tempering' (moderating, not losing one's temper) and separates chemical 'precipitate' (form a solid from solution) from everyday 'precipitate' (trigger suddenly).",
    guided: {
      prompt:
        "A student initially guesses that 'sanction' in the final sentence means 'punish or ban'. What happens when the student stress-tests that guess against the rest of the sentence?",
      choices: [
        "The guess holds up because the rangers want to close the limestone cave to every tour group permanently",
        "The contrast with 'while strictly prohibiting flash photography' contradicts 'ban', prompting a dictionary check that verifies 'officially permit'",
        "The guess proves that 'sanction' is strictly a geology term describing how stalactites harden",
      ],
      correct: 1,
      hint: "Look at the contrast signal 'while strictly prohibiting'—if flash photography is prohibited, what must rangers be doing to quiet boardwalk tours?",
    },
    practice: {
      prompt:
        "Suppose a reader guesses 'tempering' in 'tempering visitor enthusiasm with firm conservation rules' means 'making visitors angry'. Which verification step catches and corrects that slip?",
      choices: [
        "Plug 'making angry' back into the sentence, see that it clashes with careful conservation management, and confirm in a dictionary that 'temper (v.)' means moderate or balance",
        "Keep 'making angry' because the noun 'temper' is more common in middle-school stories than the verb form",
        "Ignore the final clause altogether since the paragraph's main focus is calcium carbonate chemistry",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each preliminary word guess from 'Inside Waitomo's Limestone Vault' to the verification finding that confirms or revises it.",
      pairs: [
        ["Guess: 'sanction' = impose a penalty", "Revise: contrast with 'prohibiting' and dictionary verify 'officially approve'"],
        ["Guess: 'precipitates out of dripping water' = causes a sudden crisis", "Revise: chemistry context and glossary verify 'separates as a solid mineral'"],
        ["Guess: 'precipitate an instant shutdown' = trigger abruptly", "Confirm: context about sudden camera flashes matches dictionary verb sense"],
        ["Guess: 'tempering enthusiasm' = losing patience", "Revise: dictionary verb entry verifies 'softening or moderating'"],
      ],
    },
    check: {
      prompt:
        "Why does the author pair two different uses of 'precipitate' inside the same sentence of the cave passage?",
      choices: [
        "To prove that readers should never check a dictionary once they have learned one definition of a word",
        "To highlight that one spelling can carry both a technical chemistry sense and a general cause-and-effect sense that readers must verify by context",
        "To confuse visitors into thinking that camera flashes melt limestone stalactites overnight",
      ],
      correct: 1,
    },
    reteach:
      "Build a two-second verification reflex after every inferred word meaning: Test It, Don't Trust It. Step 1: Substitute your plain-English guess directly into the original sentence and read the entire sentence aloud in your head. Does the logic still agree with the surrounding contrasts, causes, and tone? Step 2: Watch especially for false friends and contranyms—words like 'sanction' (approve OR penalize), 'oversight' (watchful supervision OR accidental omission), and 'temper' (moderate OR angry mood). Whenever a substitution feels bumpy or contradicts the next clause, open a dictionary immediately to check numbered senses and confirm the exact match.",
    transfer: {
      setting: "School newspaper editorial review",
      prompt:
        "A student editorial states: 'Thanks to strict budget oversight by the student treasurer, every club receipt was logged on time.' A reader first guesses 'oversight' means 'a careless mistake'. What should the reader do next?",
      choices: [
        "Keep 'careless mistake' and conclude the editorial is criticizing the treasurer sarcastically",
        "Delete the word 'oversight' mentally because positive sentences never contain multiple-meaning nouns",
        "Notice 'careless mistake' clashes with 'Thanks to strict' and 'logged on time', then verify in a dictionary that 'oversight' also means watchful supervision",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this history excerpt: 'Though the envoy appeared impassive during the heated tariff talks, her private letters reveal sharp anxiety over the harbor blockade.' A student initially guesses 'impassive' means 'impassioned and furious'. Which verification response demonstrates Grade 7 mastery?",
      choices: [
        "Test 'furious' against 'Though' and 'private letters reveal sharp anxiety', then confirm in a dictionary that 'impassive' means showing no outward emotion",
        "Keep 'furious' because 'impassive' shares its opening letters with 'impassioned' and therefore must describe an envoy losing patience during tariff talks",
        "Assume 'impassive' means physically blocked from crossing the harbor because the syllable 'pass' suggests movement through a coastal shipping channel",
      ],
      correct: 0,
      rubric: {
        what: "verifying preliminary word-meaning inferences by re-testing them in context and cross-checking a dictionary",
        notYet: "Sticks with an initial surface guess even when the substituted meaning contradicts surrounding sentences or contrast signals.",
        partly: "Notices when a first guess feels awkward in context, needing a cue to inspect alternate numbered senses in a dictionary.",
        yes: "Habitually stress-tests preliminary word meanings against sentence logic and verifies precise senses in a reference before relying on them.",
      },
    },
  },

  "ccss.ela.7.l.5": {
    materials:
      "Three-Lens Nuance Card (Allusion | Logical Analogy | Register & Tone) and a robotics-competition feature article",
    stimulus:
      "The Sisyphus Bug in Prototype Four\nEvery time our robotics team patched the navigation code, a fresh steering glitch rolled right back down the hill—a true Sisyphus loop. Coach Patel compared debugging without an error log to searching an unlit basement without a map: effort alone does not guarantee progress. Still, our captain refused to treat the battery weight limit as an Achilles' heel. In the formal judging room, she presented the chassis specs as 'an intentional torque optimization,' whereas back in the hallway she grinned and called it 'our scrappy uphill climber.'",
    teach:
      "Mature Grade 7 reading weaves three layers of figurative and lexical nuance together: allusions, analogies, and register shifts. First, an allusion borrows a compact story from mythology, literature, or history—calling a recurring glitch a 'Sisyphus loop' invokes the Greek myth of endlessly pushing a boulder uphill, while 'Achilles' heel' signals a single decisive vulnerability. Second, an analogy clarifies an unfamiliar process by mapping a structural relationship: debugging without a log relates to wandering an unlit basement without a map because both waste energy lacking orientation. Third, word nuance and register shift meaning to fit audience and tone—'intentional torque optimization' projects technical authority for judges, whereas 'scrappy uphill climber' radiates team pride among peers.",
    guided: {
      prompt:
        "In 'The Sisyphus Bug in Prototype Four', what does the mythological allusion 'Achilles' heel' communicate about the battery weight limit?",
      choices: [
        "The team plans to enter a running competition after the robotics tournament finishes",
        "The battery casing was damaged when a teammate accidentally stepped on the wiring harness",
        "The captain refuses to let the weight constraint become the robot's one fatal weakness",
      ],
      correct: 2,
      hint: "Recall that in Greek myth, Achilles was invulnerable everywhere except his heel—a single hidden weak spot.",
    },
    practice: {
      prompt:
        "How does Coach Patel's analogy—comparing debugging without an error log to searching an unlit basement without a map—deepen a reader's grasp of the team's problem?",
      choices: [
        "It shows the robotics lab was moved into a dark basement room before the regional finals",
        "It highlights the shared relationship: hard work without diagnostic tracking leaves you guessing blindly",
        "It argues that traditional paper maps are more dependable than digital navigation sensors",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each phrase from 'The Sisyphus Bug in Prototype Four' into the figurative or word-nuance device the author is deploying.",
      pairs: [
        ["'a true Sisyphus loop'", "Mythological allusion to repetitive, exhausting toil"],
        ["'an Achilles' heel'", "Mythological allusion to a single critical vulnerability"],
        ["'debugging without a log : searching an unlit basement without a map'", "Analogy mapping parallel causes of wasted effort"],
        ["'intentional torque optimization' vs. 'scrappy uphill climber'", "Register shift adjusting word nuance for audience"],
      ],
    },
    check: {
      prompt:
        "Why does the author contrast the captain's judging-room phrasing ('intentional torque optimization') with her hallway phrasing ('scrappy uphill climber')?",
      choices: [
        "To reveal that she misled the tournament judges about how the robot actually performs",
        "To demonstrate that technical vocabulary has no place in middle-school STEM competitions",
        "To show how shifting register and connotation tailors the exact same design truth to formal evaluators versus teammates",
      ],
      correct: 2,
    },
    reteach:
      "When you read a layered Grade 7 essay or story, ask three quick questions about standout expressions. Question 1 (Allusion): Does this phrase name a famous myth, historical figure, or literary work—like Sisyphus, Pandora's box, or a Trojan horse—to pack an entire storyline into two words? Question 2 (Analogy): Is the author lining up two situations that share the same hidden logic, even though the topics look totally different? Question 3 (Nuance & Register): Why did the speaker pick this specific phrasing for THIS audience instead of a casual or formal cousin? Answering all three unlocks both the literal message and the writer's craft.",
    transfer: {
      setting: "Civic environmental-policy podcast",
      prompt:
        "A host remarks: 'Opening the protected wetland to commercial paving could become a Pandora's box for coastal flooding; treating marshes like vacant lots is like pulling mortar out of a brick seawall.' Which analysis captures BOTH devices accurately?",
      choices: [
        "The mythological allusion warns of cascading, hard-to-contain troubles, and the analogy shows marshes hold flood defenses together like mortar holds bricks",
        "The host claims ancient Greek boxes are buried beneath the wetland and recommends building brick walls over the marsh",
        "Both phrases simply decorate the transcript with casual slang meant to entertain younger listeners",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this literary-magazine review: 'In Chapter 6, Devon's generous gift of a free study guide proves to be a Trojan horse—packed with subtle errors meant to sink his rival. Yet while the principal's report labels the scheme \"academic misconduct,\" Devon's classmates whisper that it was \"cold-blooded sabotage.\"' What do the allusion and word-choice contrast accomplish together?",
      choices: [
        "They show Devon built a wooden model horse for history class and received an academic warning for missing deadlines",
        "The allusion signals a deceptive gift hiding an attack, while contrasting official legal register ('academic misconduct') with emotionally charged peer language ('cold-blooded sabotage')",
        "They indicate that classmates approved of Devon's clever trick while the principal felt personally betrayed",
      ],
      correct: 1,
      rubric: {
        what: "interpreting allusions, analogies, and register/word-choice nuances working together in Grade 7 texts",
        notYet: "Reads allusions literally or misses how analogies and shifts in formal versus informal word choice shape meaning.",
        partly: "Explains either an allusion or a tone shift in isolation, needing guidance to connect how multiple language devices reinforce a passage's point.",
        yes: "Accurately interprets allusions, logical analogies, and register/connotation nuances and explains how they work together for meaning and audience.",
      },
    },
  },

  "ccss.ela.7.l.5b": {
    materials:
      "Analogy Relationship Bridge cards (Synonym | Antonym | Degree | Part-to-Whole | Cause-to-Effect | Tool-to-Function) and a studio-craft essay",
    stimulus:
      "From Sketchbook to Civic Mural\nEvery large public mural obeys disciplined relationships between ideas and tools. A thumbnail sketch is to a finished mural what a rough draft is to a published essay: an early small-scale plan that guides the final work. Our lead artist reminded us that damp plaster differs from saturated plaster just as cool air differs from frigid air—intensity matters when pigments bind to brick. She also warned against mistaking a trowel for a chisel, because one spreads fresh mortar smoothly while the other chips hardened stone away. By afternoon, our initial hesitation had shifted into confidence, proving how steady practice turns tentative lines into bold strokes.",
    teach:
      "An analogy is a logical equation written in words—pair A relates to pair B in the exact same way, and naming that exact relationship unlocks unfamiliar words inside either pair. Before picking a match, build a tight bridge sentence for the first pair and test the second pair in the exact same direction. In 'From Sketchbook to Civic Mural', 'damp : saturated :: cool : frigid' is a degree-of-intensity bridge ('saturated' is an extreme level of 'damp', just as 'frigid' is an extreme level of 'cool'). Meanwhile, 'trowel : spread :: chisel : carve' maps tool-to-function, and 'tentative : bold' forms an antonym pair—so even if 'tentative' were new to you, its opposition to 'bold' immediately narrows its meaning to hesitant or uncertain.",
    guided: {
      prompt:
        "Look at the intensity relationship in the mural essay: 'damp : saturated :: cool : frigid'. Which word pair follows the exact same bridge and order?",
      choices: [
        "breeze : gale",
        "storm : umbrella",
        "blizzard : flake",
      ],
      correct: 0,
      hint: "Keep the order mild -> extreme: 'damp' is mild and 'saturated' is extreme, so look for mild wind -> extreme wind.",
    },
    practice: {
      prompt:
        "In the essay's final sentence, the author contrasts 'tentative lines' with 'bold strokes'. How does recognizing that antonym relationship clarify 'tentative'?",
      choices: [
        "It shows 'tentative' is a type of flat paintbrush used only for outdoor brick walls",
        "Because 'bold' means confident and definite, its opposite 'tentative' must mean uncertain or hesitant",
        "It proves 'tentative' and 'bold' are exact synonyms that describe bright primary colors",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Grade 7 word pair inspired by 'From Sketchbook to Civic Mural' to the exact logical relationship connecting its two terms.",
      pairs: [
        ["tentative : bold", "Antonym (opposites in certainty)"],
        ["damp : saturated", "Degree of intensity (mild to extreme)"],
        ["trowel : smooth mortar", "Tool to primary function"],
        ["pigment : palette", "Part to larger whole or collection"],
      ],
    },
    check: {
      prompt:
        "Complete the analogy using a precise bridge sentence: 'rehearsal : concert :: blueprint : ____'.",
      choices: [
        "architect",
        "hammer",
        "skyscraper",
      ],
      correct: 2,
    },
    reteach:
      "Two classic traps trip middle-school readers on analogies: naming a vague connection ('they go together') and flipping the order of the pair. Fix both with the Bridge-Sentence Rule. Write one sharp sentence linking Word 1 to Word 2—for example, 'A [stanza] is a structural section of a [poem].' Now test each candidate pair in that EXACT left-to-right frame: 'A [chapter] is a structural section of a [novel]' fits perfectly, whereas '[novel] : [chapter]' runs backward and '[author] : [novel]' swaps part-to-whole for creator-to-product. That same relationship lens helps you decode hard vocabulary whenever a text pairs an unknown word with a familiar synonym, antonym, or parallel process.",
    transfer: {
      setting: "Biology lab study guide",
      prompt:
        "A life-science review sheet states: 'Mitochondria : cell :: power plant : city.' If a student adds a second analogy—'vaccine : immunity :: brake : ____'—which word preserves the cause-to-effect relationship?",
      choices: [
        "deceleration",
        "highway",
        "mechanic",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this literary-criticism note: 'Verbose : concise :: lethargic : energetic.' Even if a seventh grader has never seen 'verbose' before, what does the parallel antonym bridge reveal about its meaning?",
      choices: [
        "It means exhausted and slow-moving, matching the meaning of 'lethargic' directly",
        "It means brief and sharply edited, matching the meaning of 'concise' as a synonym",
        "Because 'lethargic' is the opposite of 'energetic', 'verbose' must be the opposite of 'concise'—wordy or using far more words than necessary",
      ],
      correct: 2,
      rubric: {
        what: "using synonym, antonym, degree, part-whole, cause-effect, and functional word relationships and analogies to clarify vocabulary",
        notYet: "Matches words by loose topic association or reverses pair order without stating the governing relationship.",
        partly: "Identifies simple synonym or antonym pairs accurately, needing support to preserve exact direction or distinguish intensity and cause-effect analogies.",
        yes: "Formulates precise bridge relationships and uses analogies, synonyms, and antonyms accurately to complete pairs and decode unfamiliar words.",
      },
    },
  },

  "ccss.ela.7.l.5c": {
    materials:
      "Connotation Spectrum Strip (Warm/Respectful <-> Neutral <-> Critical/Dismissive) and a student-council transcript excerpt",
    stimulus:
      "Town Hall Minutes — Media Center Hours\nThree seventh graders reviewed how Principal Ortiz responded to the proposal for extended after-school library hours. In the school bulletin, Maya described Ortiz's reply as 'polite and diplomatic,' noting that she balanced bus budgets against study needs without embarrassing any speaker. In his journal, Devon wrote that her manners seemed 'refined and respectful,' because she cited student survey numbers by name. However, Priya whispered afterward that one remark—'I'm sure you seventh graders tried your best with the math'—sounded 'condescending,' as though she were talking down to younger children rather than debating equals.",
    teach:
      "Words can share nearly the same dictionary definition (denotation) while radiating totally different social attitudes (connotations). Look at the five manner-words clustered in 'Town Hall Minutes': 'polite', 'respectful', 'refined', 'diplomatic', and 'condescending' can all describe calm, courteous-sounding speech on the surface. Yet their social charge splits sharply: 'respectful' signals genuine regard for someone's dignity; 'diplomatic' implies tactful skill in navigating conflicting viewpoints; 'refined' suggests polished elegance; and 'condescending' exposes a patronizing attitude—acting superior while pretending to be pleasant. Tuning your ear to those subtle differences lets you judge both a character's hidden bias and an informational writer's slant.",
    guided: {
      prompt:
        "In 'Town Hall Minutes', why does Priya choose 'condescending' rather than 'polite' to describe the remark about seventh-grade math?",
      choices: [
        "Because 'condescending' means shouting loudly across an auditorium during a heated meeting",
        "Because 'condescending' captures a surface show of niceness paired with a superior, talking-down attitude",
        "Because 'condescending' indicates that Principal Ortiz agreed completely with every line of the budget",
      ],
      correct: 1,
      hint: "Focus on Priya's reason: she felt the remark talked down to seventh graders instead of treating them as capable equals.",
    },
    practice: {
      prompt:
        "Compare Maya's choice of 'diplomatic' with Devon's choice of 'respectful' in the passage. What specific nuance distinguishes 'diplomatic'?",
      choices: [
        "'Diplomatic' implies cold dishonesty, whereas 'respectful' implies shy silence during public meetings",
        "'Diplomatic' applies only to foreign ambassadors, whereas 'respectful' applies only to school principals",
        "'Diplomatic' emphasizes tactfully balancing competing interests without offending either side, while 'respectful' emphasizes genuine regard for the speakers",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each closely related manner-word from 'Town Hall Minutes' to the precise connotative shade it carries.",
      pairs: [
        ["diplomatic", "Tactful and skilled at managing sensitive disagreements"],
        ["respectful", "Showing sincere esteem and taking another person seriously"],
        ["refined", "Polished, cultured, and carefully cultivated in manner"],
        ["condescending", "Patronizing; displaying an air of superiority toward others"],
      ],
    },
    check: {
      prompt:
        "A science teacher praises a lab partner who asks detailed follow-up questions before accepting a claim. Which adjective carries the most favorable, intellectually honest connotation?",
      choices: [
        "inquisitive",
        "nosy",
        "meddlesome",
      ],
      correct: 0,
    },
    reteach:
      "When two words share a dictionary core—like 'thrifty' and 'stingy', or 'candid' and 'blunt'—place them on a Social-Charge Thermometer before choosing or interpreting one. Ask two questions: (1) Would the person being described feel honored, neutral, or stung by this label? (2) What hidden motive does the word assign? 'Diplomatic' credits someone with peacekeeping skill; 'calculating' suggests manipulative scheming; 'condescending' accuses someone of looking down from a pedestal even while smiling. Checking both feeling and motive lets you read between the lines in editorials, dialogue, and peer feedback.",
    transfer: {
      setting: "Book-club character discussion",
      prompt:
        "In a novel, an older sibling carefully double-checks every bus timetable and packs backup rain gear before a class trip. One reader calls him 'meticulous'; another calls him 'obsessive'. How do those two synonyms shift a listener's view of the character?",
      choices: [
        "Both words communicate identical admiration for organized travelers with zero judgment",
        "'Meticulous' admires thorough, careful precision, whereas 'obsessive' suggests an unhealthy, anxious inability to let go",
        "'Meticulous' accuses him of forgetting key details, whereas 'obsessive' praises his relaxed flexibility",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read these three news leads reporting the exact same school-board debate over dress codes. Which sentence uses words whose connotations remain balanced and respectful rather than dismissive or loaded?",
      choices: [
        "Student representatives offered candid, well-documented critiques while board members responded with diplomatic questions about enforcement.",
        "Student representatives launched whiny, nitpicking attacks while board members offered condescending lectures about tradition.",
        "Student representatives delivered reckless tirades while board members gave smug, evasive excuses about policy.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing fine connotative shades among words with similar denotations (such as polite, respectful, refined, diplomatic, and condescending)",
        notYet: "Treats near-synonyms as interchangeable without recognizing positive, neutral, or patronizing social shades.",
        partly: "Sorts strongly positive words from strongly negative ones, needing support to articulate finer distinctions such as diplomatic versus respectful.",
        yes: "Accurately distinguishes subtle connotative differences among near-synonyms and explains how word choice signals attitude and social register.",
      },
    },
  },

  "ccss.ela.7.l.6": {
    materials:
      "Tier 2 Academic & Tier 3 Discipline Word Bank cards and a Grade 7 Silk Road history-economics passage",
    stimulus:
      "Monsoons, Tariffs, and Caravanserais\nBetween 700 and 1300 CE, overland and maritime trade along the Silk Road networks depended on predictable rhythms as much as courage. Across the Indian Ocean, merchants timed departures to seasonal monsoon winds, knowing that freight prices would fluctuate sharply whenever late storms delayed a fleet. Inland along desert routes, fortified inns called caravanserais sheltered pack animals and let traders compare weights before local governors levied a tariff on silk or spice. Modern historians cannot rely on a single traveler's diary to reconstruct these markets; instead, they corroborate written chronicles against sunken cargo manifests and silver coins to establish reliable criteria for ancient trade volume.",
    teach:
      "Every seventh-grade subject relies on two interlocking vocabularies that you must both decode while reading and deploy accurately in your own explanations. Tier 2 academic words—like 'fluctuate' (rise and fall irregularly), 'corroborate' (confirm with independent evidence), and 'criteria' (standards used to judge something)—travel across ELA, science, math, and history because they name how thinkers reason. Tier 3 domain words—like 'monsoon', 'caravanserai', and 'tariff'—carry the exact concepts of a single discipline. Notice how 'Monsoons, Tariffs, and Caravanserais' hinges on those precise terms: replacing 'corroborate' with 'agree with' or 'tariff' with 'money' blurs the entire historical method and economic mechanism.",
    guided: {
      prompt:
        "In 'Monsoons, Tariffs, and Caravanserais', why is the academic verb 'corroborate' more exact than 'copy' in the final sentence?",
      choices: [
        "Because historians rewrite traveler diaries word for word without checking archaeological artifacts",
        "Because 'corroborate' applies only to counting silver coins minted along coastal trade ports",
        "Because 'corroborate' means cross-checking one source against independent evidence—cargo lists and coins—to confirm reliability",
      ],
      correct: 2,
      hint: "Look at what historians place side by side in the final sentence: written chronicles paired with sunken cargo manifests and silver coins.",
    },
    practice: {
      prompt:
        "In the passage, freight prices 'fluctuate sharply' when storms delay fleets. Which Grade 7 science or social-studies sentence uses 'fluctuate' with equal accuracy?",
      choices: [
        "Estuary salinity levels fluctuate between high tide and low tide as ocean water mixes with river runoff.",
        "The sculptor decided to fluctuate a block of marble into a tall courtyard statue.",
        "Our school librarian will fluctuate every overdue paperback onto the top cart before lunch.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each key term from 'Monsoons, Tariffs, and Caravanserais' as either a cross-subject academic word (Tier 2) or a history/geography domain term (Tier 3) with its core role.",
      pairs: [
        ["corroborate (confirm via independent evidence)", "Tier 2 academic reasoning verb"],
        ["criteria (standards for judging evidence)", "Tier 2 academic reasoning noun"],
        ["tariff (government tax on traded goods)", "Tier 3 economics and history term"],
        ["caravanserai (fortified roadside trade inn)", "Tier 3 Silk Road historical term"],
      ],
    },
    check: {
      prompt:
        "A seventh grader writes an essay about Silk Road markets and wants to specify the standards historians use to decide whether a chronicle is trustworthy. Which academic word completes this sentence accurately: 'Archaeologists apply strict ____ before accepting an ancient merchant's claims'?",
      choices: [
        "monsoons",
        "criteria",
        "tariffs",
      ],
      correct: 1,
    },
    reteach:
      "Owning Grade 7 academic and subject vocabulary takes more than memorizing a Friday quiz card—you own a word when you spot when a text hinges on it and place it cleanly inside a new sentence. Sort new subject words into two pockets in your notebook: Pocket A holds cross-discipline power tools ('corroborate', 'fluctuate', 'implication', 'criteria', 'plausible') that sharpen arguments in every class; Pocket B holds discipline specialists ('tariff', 'monsoon', 'photosynthesis', 'soliloquy') that carry exact content. Whenever you meet a hinge word in reading, jot both its precise definition AND one real example from your own subject work.",
    transfer: {
      setting: "Middle-school science lab conclusion",
      prompt:
        "During a water-quality investigation, two lab tables got slightly different dissolved-oxygen readings from the same creek. Which lab conclusion uses Grade 7 academic vocabulary accurately?",
      choices: [
        "Our group decided to tariff the creek water until the dissolved oxygen stopped criteria altogether.",
        "Because temperature readings stayed identical, our group will fluctuate the glass beakers before turning in the chart.",
        "To corroborate our morning reading, we ran a third sensor trial and checked whether afternoon shade caused oxygen levels to fluctuate.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A civics brief states: 'City planners weighed three ____—commute length, wetland impact, and construction cost—before evaluating the ____ of closing a downtown bridge.' Which pair of Grade 7 academic nouns fits both blanks accurately?",
      choices: [
        "caravanserais / monsoons",
        "criteria / implications",
        "tariffs / fluctuations",
      ],
      correct: 1,
      rubric: {
        what: "acquiring and accurately deploying Grade 7 cross-curricular academic words and discipline-specific vocabulary in context",
        notYet: "Substitutes vague everyday words or misapplies academic terms in ways that clash with grammar or subject meaning.",
        partly: "Recognizes common domain terms while reading, needing support to deploy cross-curricular academic verbs and nouns accurately in new contexts.",
        yes: "Accurately interprets and deploys both Tier 2 academic terms and Tier 3 discipline vocabulary when comprehension or expression hinges on precision.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (10 skills)
  // =========================================================================

  "ccss.ela.7.ri.1": {
    materials:
      "Multi-Proof Evidence Stacker card (Claim -> Proof 1 -> Proof 2 -> Inference Link) and a municipal climate-engineering report",
    stimulus:
      "Cooling Asphalt: What Reflective Roofs Measure\nDuring July heat waves, dark tar roofs across Phoenix and Baltimore routinely climb above 150°F, radiating trapped heat into surrounding blocks well past midnight. In a two-year municipal pilot, crews coated forty-eight public-school roofs with high-albedo white elastomer. Rooftop sensors logged peak surface drops of 42°F compared with uncoated neighboring buildings, and school utility bills fell 18 percent during peak cooling months. However, thermal maps also revealed that street-level sidewalks beside unshaded bus stops stayed nearly as hot until the city paired cool roofs with newly planted street trees.",
    teach:
      "Grade 7 informational reading steps beyond finding one matching sentence: strong analysis stacks SEVERAL pieces of textual evidence to prove both explicit facts and deeper inferences. In 'Cooling Asphalt', suppose you argue that cool roofs cut indoor energy stress without solving outdoor heat on their own. One fact is not enough; you cite at least two or three converging proofs—peak rooftop surfaces dropped 42°F, cooling utility bills fell 18 percent, AND thermal maps showed unshaded sidewalks stayed hot until street trees were added. Notice how explicit details (exact temperatures and percentages) combine to lock in an inference (cities need multi-layered heat strategies, not roofs alone) that a single quote could never carry by itself.",
    guided: {
      prompt:
        "Which pair of textual details from 'Cooling Asphalt' best supports the inference that reflective roofs help buildings directly yet require complementary street-level shade?",
      choices: [
        "Coated roofs dropped 42°F and cut utility bills 18 percent, while thermal maps showed unshaded bus-stop sidewalks stayed nearly as hot until trees were planted",
        "Dark tar roofs are common in Phoenix and Baltimore, and public schools run air conditioners during July heat waves",
        "Municipal crews completed the pilot over two years using white elastomer paint on forty-eight different school buildings",
      ],
      correct: 0,
      hint: "Look for a pair that proves BOTH halves of the inference: measurable rooftop benefit AND lingering heat at sidewalk level.",
    },
    practice: {
      prompt:
        "Based on 'Cooling Asphalt', which inference is most thoroughly backed by multiple details in the report?",
      choices: [
        "Every dark roof in Phoenix has already been replaced by public-school gardens and bus shelters",
        "Reflective coatings raise winter heating bills so much that Baltimore canceled its tree-planting effort",
        "Dark building surfaces prolong urban heat after sunset, and lowering roof heat meaningfully reduces school cooling demand",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each reading claim about 'Cooling Asphalt' to the multi-detail textual evidence that backs it up.",
      pairs: [
        ["Dark roofs worsen nighttime urban heat", "Climb above 150°F and radiate trapped heat well past midnight"],
        ["Reflective coatings produce measurable building savings", "Peak rooftop drop of 42°F plus 18 percent lower cooling utility bills"],
        ["Roofs alone do not cool every pedestrian zone", "Thermal maps showed unshaded bus-stop sidewalks stayed hot until trees arrived"],
        ["The pilot tested real public infrastructure over time", "Two-year municipal trial across forty-eight public-school roofs"],
      ],
    },
    check: {
      prompt:
        "A student writes: 'Reflective roofs completely eliminated summer heat discomfort across both cities.' Why does the text's combined evidence refute that claim?",
      choices: [
        "While roofs dropped 42°F and bills fell 18 percent, thermal maps explicitly showed unshaded sidewalks beside bus stops stayed nearly as hot without trees",
        "Because the article never mentions temperatures, utility bills, or outdoor pedestrian walkways anywhere in the paragraph",
        "Because crews coated only wooden residential porches instead of public-school rooftops during the study",
      ],
      correct: 0,
    },
    reteach:
      "Picture a tripod holding up a heavy camera: one leg wobbles, two legs tilt, and three legs stand rock solid. Whenever you make an analytical claim or inference about an informational article, build an Evidence Tripod before moving on. Leg 1 quotes or paraphrases a direct fact or measurement from the text; Leg 2 pulls a second confirming detail from a different sentence or section; Leg 3 states clearly how those details lock together to support your conclusion—and checks whether any sentence in the text qualifies or limits that conclusion.",
    transfer: {
      setting: "School nutrition committee briefing",
      prompt:
        "A cafeteria study reports: 'After middle schools moved fruit bowls to eye level beside registers and sliced apples into wedges, fruit selection rose 34 percent and lunchtime plate waste dropped by one-fifth; however, whole unpeeled oranges remained largely untouched.' Which conclusion uses multiple pieces of evidence responsibly?",
      choices: [
        "Seventh graders dislike all citrus fruit permanently regardless of how cafeterias display healthy snacks",
        "Visibility and easy preparation increased fruit consumption and lowered waste, though whole unpeeled oranges still needed preparation changes",
        "Moving fruit bowls eliminated cafeteria food waste completely within the first week of the semester",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this urban-wildlife brief: 'Peregrine falcons once vanished from eastern rivers due to pesticide thinning of eggshells. After DDT was banned in 1972 and wildlife agencies installed gravel-lined nest boxes on skyscraper ledges, urban breeding pairs rebounded to over 200 cities—yet collision trackers still flag mirrored glass towers as a leading hazard for fledglings.' Which analysis stacks several textual proofs accurately?",
      choices: [
        "Skyscrapers are completely safe habitats for young falcons because over 200 cities installed gravel nest boxes",
        "Pesticide bans alone brought falcons back without any help from city nesting boxes or urban habitat monitoring",
        "Legal action (the 1972 DDT ban) and targeted urban nesting boxes drove falcon recovery across 200+ cities, though collision data shows mirrored glass still endangers young birds",
      ],
      correct: 2,
      rubric: {
        what: "citing several converging pieces of textual evidence to support explicit analysis and inferences in Grade 7 informational texts",
        notYet: "Cites a single isolated fact or makes an unsupported generalization that ignores qualifying evidence in the text.",
        partly: "Locates one relevant fact accurately, needing support to combine multiple details across sentences to justify an inference.",
        yes: "Marshals multiple well-chosen textual details to support both explicit explanations and nuanced, text-bounded inferences.",
      },
    },
  },

  "ccss.ela.7.ri.10": {
    materials:
      "Literary-Nonfiction Reading Notebook (Content Track | Craft Track | Clarify & Reread Checklist) and a personal science essay",
    stimulus:
      "Counting Stars from Fire Escape 4B\nFrom our fourth-floor fire escape, the night sky glows the pale orange of a sodium streetlamp reflected off damp concrete. When I first opened my grandfather's star atlas at age twelve, Orion looked less like a mythic hunter than like three faint pinpricks surviving an urban floodlight. Still, I began logging limiting magnitude—the dimmest star visible to the naked eye—every clear Friday for a year. On most evenings, our borough's skyglow erased everything fainter than magnitude 2.5, hiding nearly ninety percent of the stars listed on Grandfather's rural 1968 charts. Yet the night a municipal crew swapped unshielded alley globes for downward-aimed LEDs, two forgotten stars in Orion's belt flickered back into view like quiet witnesses returning to a courtroom.",
    teach:
      "Grade 7 literary nonfiction—essays, memoirs, and speeches—asks you to run two reading tracks at the exact same time: the informational track and the literary-craft track. On the content track of 'Counting Stars from Fire Escape 4B', you unpack technical astronomy ideas like 'limiting magnitude', 'skyglow', and shielded downward-aimed LEDs using context and self-monitoring. On the craft track, you watch how the author shapes emotion and theme through vivid images—comparing city glare to an 'urban floodlight' and returning stars to 'quiet witnesses returning to a courtroom'. Reading independently in the upper 6–8 band means pausing to untangle unfamiliar concepts while savoring the personal voice and figurative spine holding the essay together.",
    guided: {
      prompt:
        "In 'Counting Stars from Fire Escape 4B', how do the technical concept of 'limiting magnitude' and the concluding simile about 'quiet witnesses returning to a courtroom' work together?",
      choices: [
        "The technical term contradicts the memoir opening by proving Orion cannot be seen from apartment buildings",
        "The measurement grounds the essay in verifiable light-pollution data, while the simile gives the return of two dim stars emotional weight as proof that shielded lighting works",
        "Both details argue that city streetlights should be turned off completely across every neighborhood",
      ],
      correct: 1,
      hint: "Think about what the author accomplishes by pairing hard weekly data with a vivid closing comparison.",
    },
    practice: {
      prompt:
        "When a seventh grader encounters the dense sentence explaining 'limiting magnitude' and 'magnitude 2.5', which independent reading strategy best supports comprehension without skipping the craft?",
      choices: [
        "Use the author's dash definition ('the dimmest star visible to the naked eye') and the 90-percent contrast with 1968 rural charts to confirm what skyglow hid",
        "Skip every number in the paragraph and read only the figurative comparisons at the beginning and end",
        "Assume 'magnitude 2.5' refers to an earthquake rating because that is another common science use of 'magnitude'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each element of 'Counting Stars from Fire Escape 4B' according to whether it primarily advances the factual/technical track or the literary-craft track.",
      pairs: [
        ["Defining limiting magnitude as the dimmest visible star", "Factual and technical information track"],
        ["Comparing 90 percent star loss against 1968 rural star charts", "Factual and technical information track"],
        ["Describing Orion as three pinpricks surviving an urban floodlight", "Literary craft and imagery track"],
        ["Casting returning stars as quiet witnesses in a courtroom", "Literary craft and imagery track"],
      ],
    },
    check: {
      prompt:
        "Why does the narrator mention her grandfather's 1968 rural star charts rather than relying solely on her own Friday logs?",
      choices: [
        "To prove that printed star atlases from the 1960s contained major printing mistakes",
        "To show that her grandfather invented downward-aimed LED alley lamps for the city",
        "To create both a scientific baseline showing how much sky visibility changed and a personal bridge connecting generations",
      ],
      correct: 2,
    },
    reteach:
      "When tackling a challenging Grade 7 essay, memoir, or historical speech, split your margin notes into two quick symbols: a gear icon for Facts & Structure (what real-world problem, data, or claim is explained here?) and a pen icon for Craft & Voice (why did the writer choose that memory, metaphor, or contrast right here?). Whenever a paragraph gets dense—like technical astronomy figures inside a personal story—slow down, re-read the exact sentence holding the definition or contrast, paraphrase it in ten plain words, and then notice how the author's personal voice makes those facts matter.",
    transfer: {
      setting: "Biographical science essay seminar",
      prompt:
        "A literary essay about marine biologist Rachel Carson blends tide-pool field observations with poetic lines describing waves as 'the pulse of a restless archive.' What dual lens helps a seventh grader read this essay effectively?",
      choices: [
        "Track both the ecological evidence Carson documents in coastal habitats and how her figurative phrasing invites readers to respect marine life as living history",
        "Focus solely on memorizing tide-pool Latin species names while treating every metaphor as filler",
        "Read the piece strictly as an imaginary fantasy tale because informational texts never include poetic imagery",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this excerpt from a Grade 7 memoir-speech on public libraries: 'Before our neighborhood branch installed ramps and quiet acoustic booths, the marble stairs felt like a polite locked gate. Last year alone, wheelchair-accessible study tables and evening tutoring doubled seventh-grade homework visits—proof that architecture speaks louder than welcome posters.' Which response shows full Grades 6–8 literary-nonfiction comprehension?",
      choices: [
        "The speaker argues that marble stairs look outdated and urges city officials to demolish historic neighborhood branches and remove all welcome signs",
        "The speaker pairs figurative critique ('polite locked gate') with concrete turnout evidence (doubled homework visits) to show physical access defines inclusion",
        "The passage functions strictly as an architectural manual explaining how library carpenters measure wheelchair ramps and insulate quiet study booths",
      ],
      correct: 1,
      rubric: {
        what: "independently comprehending Grade 7 literary nonfiction by tracking factual content, text craft, and self-monitoring strategies",
        notYet: "Separates facts from literary voice or stalls on unfamiliar domain terms without using text cues to clarify meaning.",
        partly: "Follows either the personal narrative or the factual details accurately, needing cues to connect how literary craft reinforces informational claims.",
        yes: "Reads Grade 7 literary nonfiction independently, integrating domain explanations, figurative craft, and purposeful rereading to synthesize meaning.",
      },
    },
  },

  "ccss.ela.7.ri.2": {
    materials:
      "Dual-Thread Central-Idea Tracker (Thread A | Thread B | Intersection) and an Objective-Summary Filter card",
    stimulus:
      "Corridors and Compromises: Wolves Beyond the Park Boundary\nSection 1 — Trophic Ripples: After gray wolves returned to Yellowstone National Park in 1995, ecologists documented cascading shifts along river valleys. Elk herds stopped lingering indefinitely along exposed stream banks, allowing young willows and aspens to rebound, which in turn stabilized eroding channels and drew beavers back to rebuild wetland ponds.\nSection 2 — Working Landscapes: Yet wolves rarely recognize park boundary lines on a map. Once packs roamed onto neighboring Montana and Wyoming ranches, livestock losses ignited fierce regional disputes. Rather than relying solely on lethal removal, wildlife biologists and ranchers piloted non-lethal tools—solar-powered fladry flagging, range riders on horseback, and compensation funds that reimburse verified cattle losses.\nSection 3 — Shared Stewardship: Over the past decade, data from participating valleys indicates that ecological restoration endures longest when conservation plans pair wildlife science with practical economic support for rural communities.",
    teach:
      "Unlike shorter elementary articles built around one main idea, Grade 7 informational texts frequently weave TWO OR MORE central ideas together and show how they reshape each other across sections. Watch 'Corridors and Compromises': Central Idea A traces how returning an apex predator triggers broader ecological recovery along rivers; Central Idea B traces how wildlife recovery outside park borders requires collaborative economic tools for local ranchers. Section 3 explicitly fuses both threads: lasting restoration depends on pairing ecological science with community stewardship. Finally, an objective summary captures BOTH developing central ideas in neutral, concise third-person prose—strictly excluding personal opinions ('wolves are awesome' or 'ranchers are unfair').",
    guided: {
      prompt:
        "Which pair accurately states the TWO central ideas developing across 'Corridors and Compromises'?",
      choices: [
        "Beaver dams damage Wyoming highways, and solar-powered fences are too expensive for national parks",
        "Elk populations disappeared completely from Yellowstone, and park maps need thicker red boundary lines",
        "Wolf reintroduction sparked multi-species river-valley recovery, and sustaining that recovery beyond park borders depends on practical partnerships with neighboring ranchers",
      ],
      correct: 2,
      hint: "Check Section 1 and Section 2 separately, then look at how Section 3 weaves both threads into one conclusion.",
    },
    practice: {
      prompt:
        "How does Section 2 advance the development of the article's central ideas rather than repeating Section 1?",
      choices: [
        "It simply restates how willow trees grow beside beaver ponds using different ecological vocabulary",
        "It introduces the human-land conflict outside park boundaries and details non-lethal, economic compromises that shape Section 3's conclusion",
        "It argues that Yellowstone scientists fabricated their 1995 elk and aspen observations",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each detail from 'Corridors and Compromises' to the central-idea thread it primarily develops.",
      pairs: [
        ["Rebounding willows stabilize stream banks and attract beavers", "Thread A: Ecological cascade inside the ecosystem"],
        ["Elk herds stop lingering indefinitely along exposed banks", "Thread A: Ecological cascade inside the ecosystem"],
        ["Range riders, solar fladry flagging, and livestock compensation funds", "Thread B: Collaborative ranching tools beyond park borders"],
        ["Restoration endures longest when science pairs with rural economic support", "Synthesis: Intersection of both central ideas"],
      ],
    },
    check: {
      prompt:
        "Which option is the strongest OBJECTIVE summary of 'Corridors and Compromises'?",
      choices: [
        "Yellowstone's 1995 wolf return helped streamside willows and beaver wetlands recover; because roaming packs also affected ranches, biologists and ranchers tested non-lethal tools and reimbursement funds, showing restoration endures when ecology pairs with rural support.",
        "I think bringing back wolves was the smartest conservation choice ever made, and neighboring ranchers who complain about livestock losses should stop raising cattle anywhere near scenic western national parks and river valleys.",
        "Yellowstone is a famous national park stretching across Wyoming and Montana where gray wolves, grazing elk, willow shrubs, and pond-building beavers live beside rivers while range riders patrol nearby pastures carrying solar flags.",
      ],
      correct: 0,
    },
    reteach:
      "To track two central ideas in a multi-section article, draw a two-lane highway down your notes page. Label Lane 1 with the opening section's big idea and Lane 2 with the second major concept that enters midway through the piece. Under each section heading, jot one crisp verb showing how that lane moves—introduces, complicates, proves with data, or merges. When writing or selecting an objective summary, run the 'Two-Lane + No-Opinion Check': (1) Are BOTH major ideas represented proportionally? (2) Does it trace their arc from opening to conclusion? (3) Are all value judgments ('amazing', 'terrible', 'obviously should') stripped completely out?",
    transfer: {
      setting: "Public-transit policy digest",
      prompt:
        "A magazine feature explains (1) how electric city buses slash diesel particulate pollution along dense corridors and (2) how depot charging upgrades strain municipal grids unless utilities stagger overnight charging. Which summary objectively captures both developing central ideas?",
      choices: [
        "Electric buses are clearly superior to every other vehicle, and slow electric utilities need to stop delaying modern transportation immediately.",
        "Transitioning city fleets to electric buses lowers corridor air pollution, yet scaling those fleets requires coordinated overnight charging upgrades so municipal power grids stay balanced.",
        "Many cities run public buses that carry commuters and students along busy streets before returning to depots at night.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this two-part technology brief: 'Part 1: Automated captioning software now transcribes live lectures in seconds, expanding real-time access for deaf, hard-of-hearing, and multilingual students. Part 2: However, classroom audits show error rates climb sharply on technical STEM vocabulary and regional accents, prompting schools to train student editors and build custom subject glossaries so automated tools deliver dependable equity.' Which analysis accurately traces BOTH central ideas and stays strictly objective?",
      choices: [
        "Automated captions are completely unreliable and schools should abandon digital transcription software in favor of handwritten notes.",
        "Automated captions solve every classroom communication barrier immediately, making human note-takers and subject glossaries obsolete.",
        "The brief develops two linked ideas—that live automated captioning widens classroom access and that accuracy gaps on specialized terms and accents require human review and custom glossaries to ensure dependable support.",
      ],
      correct: 2,
      rubric: {
        what: "identifying two or more central ideas, analyzing their development across sections, and producing an objective summary",
        notYet: "Names only one topic or blends personal opinions and minor facts into a summary without tracking multiple central ideas.",
        partly: "Identifies two ideas in the text, needing support to explain how later sections develop or integrate them objectively.",
        yes: "Traces two or more central ideas across sections, explains how they interact, and selects or writes a concise, neutral objective summary.",
      },
    },
  },

  "ccss.ela.7.ri.3": {
    materials:
      "Three-Node Interaction Triangle (Individuals <-> Events <-> Ideas) with directional arrows and a NASA spaceflight history excerpt",
    stimulus:
      "Checking the Machine: Katherine Johnson and Friendship 7\nIn 1961, NASA engineers prepared to shift orbital-trajectory calculations from human mathematicians—known as 'computers'—to room-sized IBM electronic mainframes. The idea promised astonishing computational speed for Project Mercury, yet early mainframes occasionally experienced software glitches and transmission dropouts across global tracking stations. Just days before the February 1962 Friendship 7 launch, astronaut John Glenn faced a pivotal event: becoming the first American to orbit Earth, where a tiny reentry-angle error could prove fatal. Skeptical of trusting unverified machine output alone, Glenn asked specifically for research mathematician Katherine Johnson to rerun the exact orbital equations by hand on her mechanical desk calculator. Johnson's 1.5-day verification matched the mainframe figures, giving Glenn the confidence to launch—and cementing the lasting engineering principle that human oversight must audit automated systems during mission-critical events.",
    teach:
      "Informational texts rarely present people, events, and ideas in sealed jars—they collide and push one another forward in chains of cause and response. Use the Interaction Triangle on 'Checking the Machine': an IDEA (automating orbital math on new IBM mainframes) creates tension around a high-stakes EVENT (John Glenn's 1962 orbital launch). That tension moves an INDIVIDUAL (Glenn) to act—demanding human verification—which brings another INDIVIDUAL (Katherine Johnson) to the center of the event. Her accurate hand calculations then shape BOTH the historical event (a confident, successful launch) and a durable engineering IDEA (human verification must audit automated code). Analyzing RI.7.3 means tracing the exact direction of those arrows rather than listing biography facts separately.",
    guided: {
      prompt:
        "In 'Checking the Machine', how did the emerging idea of electronic mainframe computing directly influence John Glenn's actions before the Friendship 7 launch?",
      choices: [
        "Because early mainframes sometimes suffered glitches and tracking dropouts, Glenn insisted that Katherine Johnson manually verify the orbital numbers before he boarded the capsule",
        "Because mainframes worked flawlessly from day one, Glenn decided to cancel all manual calculations across NASA Langley",
        "Because Glenn wanted to learn computer programming himself, he delayed the February 1962 launch until summer",
      ],
      correct: 0,
      hint: "Trace the arrow from the new computing idea (and its early glitches) to what Glenn specifically requested before launching.",
    },
    practice: {
      prompt:
        "How did Katherine Johnson's individual work on Friendship 7 influence a broader engineering idea beyond that single 1962 mission?",
      choices: [
        "It persuaded NASA to permanently dismantle all IBM mainframes and tracking stations worldwide",
        "Her accurate verification helped establish the lasting principle that human expertise must double-check automated calculations in mission-critical flights",
        "It showed that orbital reentry angles did not require precise mathematical equations after 1962",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each causal arrow from 'Checking the Machine' to the exact pair of interacting text elements it illustrates.",
      pairs: [
        ["Glitches in new IBM mainframes spark astronaut skepticism", "Idea/technology influencing an individual's judgment"],
        ["Glenn requests Katherine Johnson's hand verification before liftoff", "Individual shaping preparation for a major event"],
        ["Johnson's 1.5-day calculation confirms the exact orbital trajectory", "Individual directly enabling a historic event"],
        ["Friendship 7's verification cements human-audit standards in aerospace", "Event and individual reinforcing an enduring engineering idea"],
      ],
    },
    check: {
      prompt:
        "Why would a reader miss the core logic of 'Checking the Machine' by treating the passage solely as a list of Katherine Johnson's personal traits?",
      choices: [
        "Because the excerpt never mentions Katherine Johnson's name or mathematical role at NASA",
        "Because the excerpt is primarily about how tracking-station radio towers are constructed",
        "Because Johnson's significance in the passage emerges from how her skill interacted with an unproven technology and a life-or-death launch event",
      ],
      correct: 2,
    },
    reteach:
      "Think of individuals, events, and ideas like dominoes standing in a triangle—pushing one tips another. When a Grade 7 question asks how elements interact, write a simple three-part sentence: '[Element X] caused/pressured/inspired [Element Y] to [specific change], which led to [Result Z].' For instance: 'Early mainframe glitches [Idea] pushed John Glenn [Individual] to request Katherine Johnson's manual verification before Friendship 7 [Event].' Naming the exact verb of influence—triggered, challenged, verified, reshaped—keeps your analysis sharp and text-grounded.",
    transfer: {
      setting: "Public-health history seminar",
      prompt:
        "A history passage explains how an 1854 London cholera outbreak (event) led physician John Snow (individual) to map neighborhood water pumps, challenging the prevailing 'bad air' theory (idea) and convincing officials to remove the Broad Street pump handle. Which statement best analyzes the interaction?",
      choices: [
        "The Broad Street pump was built in 1854 strictly to prove that London maps were easy to draw",
        "The 'bad air' idea prevented John Snow from ever investigating neighborhood water sources during the outbreak",
        "The cholera crisis prompted Snow to gather spatial evidence that overturned the 'bad air' theory and triggered a direct municipal safety action",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this civics-history excerpt: 'After the 1911 Triangle Shirtwaist factory fire exposed locked stairwell exits, organizer Frances Perkins—who witnessed the tragedy—championed the idea of legally enforceable workplace safety codes. Her investigative commission's testimony pushed New York legislators to enact thirty-six new factory-safety laws within four years.' Which analysis accurately traces how individuals, events, and ideas interact here?",
      choices: [
        "A catastrophic event (the 1911 fire) propelled an individual witness (Frances Perkins) to advance a reform idea (enforceable safety codes), whose evidence moved lawmakers to pass sweeping protective legislation",
        "Enforceable factory safety laws already existed across New York before 1911, so Frances Perkins simply compiled an annual building directory",
        "Workplace reform ideas developed entirely inside university classrooms without any connection to the 1911 factory tragedy",
      ],
      correct: 0,
      rubric: {
        what: "analyzing directional interactions among individuals, events, and ideas in Grade 7 informational texts",
        notYet: "Summarizes a person, event, or idea in isolation without explaining how one influences or alters another.",
        partly: "Identifies one causal link accurately, needing prompting to trace multi-step chains connecting individuals, events, and ideas.",
        yes: "Traces precise cause-and-effect interactions showing how ideas motivate individuals, individuals shape events, and events reshape ideas.",
      },
    },
  },

  "ccss.ela.7.ri.4": {
    materials:
      "Three-Word-Type Lens (Figurative | Connotative | Technical) + Tone-Shift Tracker and an investigative environmental excerpt",
    stimulus:
      "Polyester Dunes: The Afterlife of Fast Fashion\nEvery year, tens of thousands of tons of unsold and barely worn garments arrive at northern Chile's free-trade port, only to be hauled inland and dumped across the arid plains of Alto Hospicio. What clothing brands label 'surplus inventory' quickly morphs into towering polyester dunes that stretch for miles. Because synthetic fabrics rely on petrochemical polymers rather than biodegradable plant fibers, discarded jackets can persist for two centuries while leaching dyes and shedding microscopic plastic fibers into desert winds. Local residents call the sprawling mound a 'sacrifice zone,' a bitter phrase that strips away the glossy sheen of seasonal trend cycles.",
    teach:
      "In Grade 7 informational text, word choice is never merely decorative—it does persuasive and tonal work across three layers: technical, figurative, and connotative. Technical terms in 'Polyester Dunes'—like 'petrochemical polymers', 'biodegradable', and 'microscopic plastic fibers'—build scientific precision and authority. Figurative phrases—calling trash mounds 'polyester dunes' and contrasting them with 'the glossy sheen' of fashion ads—fuse an unnatural industrial material with a natural desert landscape to jolt the reader's imagination. Connotative choices drive the critical, urgent tone: notice how the author sets corporate euphemism ('surplus inventory') beside stark verbs ('dumped', 'leaching') and the residents' charged label ('sacrifice zone') to expose the hidden environmental cost.",
    guided: {
      prompt:
        "In 'Polyester Dunes', why does the author place the corporate phrase 'surplus inventory' in quotation marks right before stating it 'morphs into towering polyester dunes'?",
      choices: [
        "To praise clothing brands for shipping extra winter jackets to desert towns at discounted prices",
        "To contrast neutral business jargon against stark figurative imagery, creating a critical tone that exposes waste disguised by polite marketing language",
        "To confirm that 'surplus inventory' is a standard geological term describing wind-blown sand ridges",
      ],
      correct: 1,
      hint: "Compare how sanitized 'surplus inventory' sounds next to 'dumped' and 'towering polyester dunes'—what attitude toward the brands does that contrast create?",
    },
    practice: {
      prompt:
        "What specific effect do the technical terms 'petrochemical polymers' and 'biodegradable plant fibers' produce in sentence 3 of the article?",
      choices: [
        "They shift the piece into a humorous, lighthearted satire about fashion models",
        "They hide the environmental problem behind confusing jargon so readers skip the sentence",
        "They establish scientific credibility by explaining the exact material chemistry that keeps synthetic waste intact for two centuries",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each expression from 'Polyester Dunes' by the type of word meaning it uses and how it serves the author's tone.",
      pairs: [
        ["'petrochemical polymers' and 'biodegradable'", "Technical meaning grounding the claim in material science"],
        ["'towering polyester dunes'", "Figurative metaphor fusing plastic waste with desert landforms"],
        ["'dumped' and 'leaching'", "Connotative verbs sharpening an urgent, critical tone"],
        ["'the glossy sheen of seasonal trend cycles'", "Figurative contrast exposing polished marketing versus reality"],
      ],
    },
    check: {
      prompt:
        "Suppose an editor replaced the verb 'dumped' in sentence 1 with 'relocated' and cut the residents' term 'sacrifice zone'. How would that edit change the passage's tone?",
      choices: [
        "It would soften the critical, investigative tone into a cooler, bureaucratic tone that downplays environmental harm",
        "It would make the passage far more emotional and angry toward desert port inspectors",
        "It would turn the investigative article into a technical instruction manual for weaving cotton",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing RI.7.4 word choice, run a three-step Swap Test on any standout phrase. Step 1: Identify whether the phrase is technical (domain precision), figurative (metaphor/imagery), or connotative (emotionally charged synonym). Step 2: Mentally swap it for a plain neutral cousin—for example, swap 'dumped' for 'placed', or 'polyester dunes' for 'piles of shirts'. Step 3: Name what disappears after the swap! When 'dumped' becomes 'placed', the accusation of careless disposal vanishes; when 'polyester dunes' becomes 'piles of shirts', the eerie scale of waste swallowing a desert disappears. Naming what the swap destroys reveals the exact impact on meaning and tone.",
    transfer: {
      setting: "Tech-journalism consumer report",
      prompt:
        "An article on smartphone apps states: 'Engineers design infinite scroll feeds to trap attention, using variable-reward notifications that keep thumbs tapping long past midnight.' How do the word choices 'trap attention' and 'variable-reward notifications' shape meaning and tone?",
      choices: [
        "The connotative verb 'trap' creates a critical tone toward manipulative design, while 'variable-reward' names the psychological mechanism precisely",
        "Both phrases express enthusiastic admiration for how seamlessly modern smartphone feeds deliver breaking news alerts to readers late at night",
        "The author uses 'trap' in its strict literal sense to caution readers that glass touchscreens can physically pinch or bruise people's thumbs",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this oceanography report: 'When agricultural fertilizer washes downriver, nitrogen spikes trigger algal blooms that choke coastal waters into oxygen-starved \"dead zones,\" suffocating bottom-dwelling crabs and oysters.' How do the author's figurative, connotative, and technical word choices work together here?",
      choices: [
        "The report relies on playful oceanic metaphors to argue that seasonal fertilizer runoff supplies extra coastal nutrients for crabs and oysters",
        "Technical terms ('nitrogen spikes', 'algal blooms') verify the biology, while charged verbs ('choke', 'suffocating') and 'dead zones' build an alarmed tone",
        "The passage avoids accurate marine-science terminology altogether so the author can rely exclusively on exaggerated emotional warnings",
      ],
      correct: 1,
      rubric: {
        what: "determining figurative, connotative, and technical word meanings in informational texts and analyzing their impact on meaning and tone",
        notYet: "Defines words only at the surface literal level or names a vague mood without linking specific words to meaning and tone.",
        partly: "Identifies one charged or technical word accurately, needing support to explain how figurative, connotative, and technical choices combine to steer tone.",
        yes: "Accurately interprets figurative, connotative, and technical meanings and explains concretely how specific word choices shape an informational text's meaning and tone.",
      },
    },
  },

  "ccss.ela.7.ri.5": {
    materials:
      "Text-Architecture Blueprint card (Section Purpose -> Logical Link -> Contribution to Whole) and a structured indoor-farming article",
    stimulus:
      "Skyscraper Lettuces: Inside Urban Vertical Farms\n[Section 1 — A Storm-Proof Harvest] When January blizzards shut down interstate produce trucks for four days, grocery bins across Newark stayed stocked with crisp basil grown three miles away inside a converted brick warehouse.\n[Section 2 — How Stacked Hydroponics Works] Instead of sprawling sunlit fields, vertical farms suspend seedling trays in twenty-foot towers, misting bare roots with nutrient water under tuned violet LEDs while recycling up to 95 percent of every gallon.\n[Section 3 — The Kilowatt Catch] Yet indoor farming faces an unforgiving physics bill: sunlight arrives free outdoors, whereas artificial grow lamps and climate controls consume heavy electricity, limiting profitable crops mostly to fast-growing leafy greens rather than calorie-dense wheat or corn.\n[Section 4 — A Complementary Role] City food planners therefore view warehouse farms not as replacements for rural grain belts, but as resilient local supplements paired with rooftop solar grids.",
    teach:
      "Middle-school informational authors engineer text structure deliberately so every major section performs a distinct job for the overall thesis. Map the architecture of 'Skyscraper Lettuces': Section 1 opens with a concrete winter-blizzard anecdote to hook readers and establish the real-world benefit (supply resilience). Section 2 shifts to process explanation, equipping readers with the mechanics (hydroponics, LEDs, 95% water recycling). Section 3 introduces a pivotal counter-constraint—the 'Kilowatt Catch'—preventing the piece from reading like one-sided hype. Finally, Section 4 synthesizes Sections 1–3 into a nuanced conclusion: warehouse farms complement rural agriculture rather than replacing it. Analyzing RI.7.5 means explaining what would break in the whole argument if any major section were cut or reordered.",
    guided: {
      prompt:
        "In 'Skyscraper Lettuces', how does Section 3 ('The Kilowatt Catch') contribute to the overall development of the article's ideas?",
      choices: [
        "It repeats the exact water-recycling statistics from Section 2 so readers memorize the percentage",
        "It shifts the topic away from food production to debate interstate snowplow budgets in Newark",
        "It qualifies the promise of Sections 1 and 2 by revealing the energy cost and crop limits, setting up Section 4's balanced conclusion",
      ],
      correct: 2,
      hint: "Look at what happens to the article's conclusion in Section 4 if you remove Section 3's energy constraint—would 'complementary role' still make sense?",
    },
    practice: {
      prompt:
        "Why does the author place Section 1 ('A Storm-Proof Harvest') BEFORE Section 2 ('How Stacked Hydroponics Works')?",
      choices: [
        "Opening with a vivid blizzard-supply scene demonstrates why local indoor farming matters before asking readers to unpack technical hydroponic mechanics",
        "The author forgot to explain how LEDs work until halfway through drafting the newspaper article",
        "Chronological order requires every science feature to start with a winter weather forecast",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each major section of 'Skyscraper Lettuces' to its structural function within the article as a whole.",
      pairs: [
        ["Section 1: A Storm-Proof Harvest", "Hooks readers with a concrete problem-solution scenario"],
        ["Section 2: How Stacked Hydroponics Works", "Explains technical mechanisms and water-saving advantages"],
        ["Section 3: The Kilowatt Catch", "Introduces critical economic and physical limitations"],
        ["Section 4: A Complementary Role", "Synthesizes strengths and limits into a balanced policy takeaway"],
      ],
    },
    check: {
      prompt:
        "If an editor deleted Section 3 ('The Kilowatt Catch') before publication, how would the article's overall meaning change?",
      choices: [
        "Readers would lose all context about which winter storm disrupted produce deliveries to neighborhood markets in Newark",
        "Section 4's claim that warehouse farms cannot replace grain belts would lose its key logical basis, leaving the piece one-sided",
        "The article would gain stronger technical evidence explaining how tuned violet LED wavelengths speed up hydroponic basil",
      ],
      correct: 1,
    },
    reteach:
      "Think of a well-structured informational text like a four-stage bridge—every span carries load for the next one. To analyze structure cleanly, write a one-line JOB TAG beside each section heading using an action verb: 'Illustrates the problem', 'Explains the mechanism', 'Tests a major drawback', or 'Weighs solutions'. Then run the Removal Test: ask 'What happens to the author's final claim if this section vanishes?' If deleting a section leaves the ending unsupported or unbalanced, you have just nailed exactly how that major section contributes to the whole text.",
    transfer: {
      setting: "School science-magazine editing board",
      prompt:
        "An article on robotic surgical arms uses four headings: (1) A High-Precision Operating Room Scene, (2) How Surgeon-Guided Mechanical Wrists Move, (3) Training Costs and Rural Hospital Access Gaps, and (4) Hybrid Models Expanding Regional Care. What structural job does Section 3 perform?",
      choices: [
        "It introduces the basic mechanical vocabulary explaining how surgical sensors translate a doctor's hand motion for the first time",
        "It presents real cost and rural-access barriers explaining why Section 4 proposes hybrid regional models rather than instant clinic-wide adoption",
        "It previews the article's closing recommendation early so readers can skip Section 4 without missing any policy trade-offs",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A Grade 7 history article on the Erie Canal is structured into four major parts: Part 1 traces the slow, costly mountain wagon trails of 1815; Part 2 chronicles how engineers blasted locks through New York bedrock; Part 3 compares shipping prices before and after 1825; Part 4 examines how canal expansion displaced Haudenosaunee homelands and shifted Great Lakes trade. Which statement best analyzes how this organization develops the whole text?",
      choices: [
        "Each section profiles a separate New York geography topic in random order with no causal thread linking the four headings",
        "Part 4 directly contradicts Part 3 by showing that freight prices along Great Lakes routes stayed just as high after 1825",
        "The sequence moves from transit need to engineering feat to economic payoff, then widens to Haudenosaunee and regional impacts for a full view",
      ],
      correct: 2,
      rubric: {
        what: "analyzing an informational text's overall structure and how major sections contribute to developing the whole argument or explanation",
        notYet: "Retells isolated details from one paragraph without naming the organizational pattern or a section's role in the whole text.",
        partly: "Identifies a basic text structure such as problem-solution, needing support to explain how a specific section builds toward the overall central claim.",
        yes: "Analyzes how major sections function sequentially and logically to build, complicate, and synthesize the entire text's ideas.",
      },
    },
  },

  "ccss.ela.7.ri.6": {
    materials:
      "Position-Distinction T-Chart (Rival Viewpoint Acknowledged | How the Author Distinguishes Their Stance) and a middle-school editorial",
    stimulus:
      "Let Seventh Graders Sleep Past Sunrise — Editorial by Dr. Nadia Okafor\nCritics of moving middle-school opening bells from 7:30 a.m. to 8:30 a.m. raise practical concerns that deserve honest answers: families worry about earlier work commutes, and athletic directors note that staggered bus tiers cost extra fuel. Those logistics are real, yet treating them as permanent dealbreakers ignores biological reality. Pediatric sleep studies consistently show that adolescent circadian rhythms shift nearly two hours later during puberty, meaning a 7:30 a.m. homeroom forces twelve-year-olds to take algebra during their biological midnight. Unlike districts that simply lecture tired teens to put phones away earlier—an approach that overlooks natural melatonin timing—communities that shifted opening bells saw tardiness drop and afternoon focus climb, while shared transit passes solved most bus bottlenecks within one semester.",
    teach:
      "In Grade 7 persuasive nonfiction, an author rarely argues in a vacuum; instead, they clarify their own point of view by deliberately contrasting it with rival positions. Watch Dr. Okafor's moves in 'Let Seventh Graders Sleep Past Sunrise': first, she names opposing concerns fairly—parent commutes and bus tiers—calling them 'real' so readers hear reasonableness rather than dismissal. Second, she draws a sharp dividing line ('yet treating them as permanent dealbreakers ignores biological reality'), grounding her stance in circadian-rhythm science. Third, she separates her structural proposal from a rival individual-blame view ('Unlike districts that simply lecture tired teens to put phones away earlier'), explaining exactly why biological melatonin timing renders lectures insufficient and pointing to real transit solutions.",
    guided: {
      prompt:
        "How does Dr. Okafor distinguish her position from critics who worry about bus tiers and parent commutes?",
      choices: [
        "She acknowledges those logistical worries as genuine, yet argues they are solvable transit issues that should not override adolescent sleep biology",
        "She claims bus budgets and family work schedules do not exist in districts that start at 8:30 a.m.",
        "She agrees that bus costs make an 8:30 a.m. start impossible and recommends keeping the 7:30 a.m. bell",
      ],
      correct: 0,
      hint: "Notice how she first calls the concerns 'real' and then pivots with 'yet' and 'shared transit passes solved most bus bottlenecks'.",
    },
    practice: {
      prompt:
        "Why does the author specifically mention districts that 'simply lecture tired teens to put phones away earlier'?",
      choices: [
        "To recommend that schools confiscate every student's phone at noon so homeroom can begin at 7:00 a.m.",
        "To show that parent commutes are caused mainly by middle-schoolers checking messages after dinner",
        "To separate her schedule-reform stance from an individual-habit explanation by pointing out that puberty naturally shifts melatonin timing",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rhetorical move in 'Let Seventh Graders Sleep Past Sunrise' to the way it establishes or differentiates the author's point of view.",
      pairs: [
        ["'practical concerns that deserve honest answers' and 'Those logistics are real'", "Concedes validity of opposing logistical concerns"],
        ["'yet treating them as permanent dealbreakers ignores biological reality'", "Pivots to elevate sleep science above scheduling habit"],
        ["'Unlike districts that simply lecture tired teens to put phones away'", "Contrasts structural reform against individual-blame view"],
        ["'shared transit passes solved most bus bottlenecks within one semester'", "Counters rival objection with practical precedent"],
      ],
    },
    check: {
      prompt:
        "What is Dr. Okafor's overarching purpose in this editorial?",
      choices: [
        "To entertain readers with humorous memories of falling asleep during seventh-grade algebra class",
        "To persuade school leaders and families that aligning middle-school bell schedules with adolescent biology outweighs solvable transit hurdles",
        "To provide an unbiased encyclopedia entry listing school start times across fifty countries without taking a side",
      ],
      correct: 1,
    },
    reteach:
      "When an author sets their stance apart from others, look for three signature signposts—Concession, Pivot, and Contrast. Concession phrases ('Critics fairly note...', 'While cost matters...') show the rival view without straw-manning it. Pivot words ('yet', 'however', 'nevertheless') swing the spotlight back to the author's core priority. Contrast frames ('Unlike those who argue X, evidence shows Y...') draw the clean boundary between the author's reasoning and another group's. Highlighting those three signposts lets you state both the author's purpose AND exactly how they separate their view from competing voices.",
    transfer: {
      setting: "City library board commentary",
      prompt:
        "A neighborhood columnist writes: 'Supporters of converting our branch library into a fully automated kiosk emphasize lower staffing bills. While trimming budgets matters to taxpayers, replacing librarians with touchscreens strips away the human homework help and senior tech workshops that make a branch a civic anchor.' How does the columnist set her stance apart?",
      choices: [
        "She acknowledges budget savings matter, then contrasts transactional kiosk efficiency against the irreplaceable human community services librarians provide",
        "She ignores staffing budgets completely and claims automated kiosks use more electricity than print books",
        "She endorses replacing every branch librarian with self-checkout kiosks to reduce local property taxes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this op-ed excerpt on school grading policies: 'Some educators insist that assigning zeros for missed homework teaches real-world accountability. Accountability does matter, yet a single zero on a 100-point scale mathematically buries months of genuine mastery and often convinces struggling students to quit rather than redo the work. Rather than lowering standards, replacing automatic zeros with mandatory reassessment holds students to the tougher expectation of actually completing the learning.' Which analysis best captures the author's point of view and distinction strategy?",
      choices: [
        "The author opposes accountability in schoolwork and argues that students should receive passing grades without completing assignments",
        "The author agrees completely with assigning zeros because zeros motivate struggling seventh graders to finish overdue homework",
        "The author advocates mandatory reassessment over automatic zeros, distinguishing her stance by endorsing accountability while contrasting punitive score collapse against requiring actual work completion",
      ],
      correct: 2,
      rubric: {
        what: "determining an author's point of view or purpose and analyzing how the author distinguishes their position from rival viewpoints",
        notYet: "States a broad topic or confuses the opposing viewpoint cited by the author with the author's own position.",
        partly: "Identifies the author's stance accurately, needing support to trace the concession and contrast moves that separate it from rival positions.",
        yes: "Determines purpose and point of view accurately and analyzes precisely how the author acknowledges, reframes, and distinguishes their stance from others.",
      },
    },
  },

  "ccss.ela.7.ri.7": {
    materials:
      "Cross-Media Comparison Matrix (Print Transcript | Audio/Video Delivery Elements | Portrayal Impact) and a civic-testimony packet",
    stimulus:
      "Text Version — Excerpt from Amara Bell's City Council Testimony (Oct. 14):\n\"Three bus routes serving the Eastside Middle corridor were cut in August. Students who once walked two blocks now cross a six-lane arterial road without a pedestrian island before 7:15 a.m. Restoring Route 19 is not a luxury—it is a basic safety obligation.\"\n\nMultimedia Video Log — Municipal Broadcast Recording (02:14–02:58):\n[02:14] Camera holds medium close-up on Amara standing calmly at the podium in a rain-damp jacket; behind her, twelve middle-school classmates sit holding hand-lettered route maps.\n[02:26] After stating 'six-lane arterial road without a pedestrian island,' Amara pauses for three full seconds while a projected overhead photo shows dim dawn headlights sweeping across the crosswalk.\n[02:41] Her voice drops softer—not louder—on 'basic safety obligation'; two council members stop typing and look up directly at the projected crosswalk slide.",
    teach:
      "Reading a speech on paper and experiencing its audio or video delivery give you the exact same words—yet each medium portrays the subject through radically different tools. The printed transcript lets you slow down, inspect exact facts ('Three bus routes', 'before 7:15 a.m.'), and study sentence structure ('not a luxury—it is a basic safety obligation') with cool analytical distance. By contrast, the video recording layers visual framing, vocal pacing, and room dynamics on top of the text: the rain-damp jacket, the silent classmates holding maps behind her, the deliberate three-second pause timed to a dim crosswalk photo, and the quiet vocal drop that makes council members stop typing. Comparing both versions shows how multimedia choices heighten immediacy and civic solidarity while text preserves precision for close scrutiny.",
    guided: {
      prompt:
        "How does the video broadcast's portrayal at timestamp [02:26] add meaning that the printed transcript alone cannot deliver?",
      choices: [
        "It alters Amara's factual testimony by changing the count of canceled neighborhood bus lines from three routes to twelve routes",
        "Pairing a three-second silent pause with a dawn crosswalk photo lets viewers see the crossing hazard while officials absorb the risk",
        "It signals to viewers that Amara momentarily lost her place in her printed speech and paused while classmates checked her route map",
      ],
      correct: 1,
      hint: "Look closely at the combination of silence (three-second pause) and the projected crosswalk photo—what does that do for an audience compared with flat black-and-white print?",
    },
    practice: {
      prompt:
        "What distinct advantage does the PRINTED transcript offer a citizen or journalist analyzing Amara Bell's testimony compared with watching the broadcast once?",
      choices: [
        "Readers can verify exact route counts, times, and logical phrasing at their own pace without visual drama distracting from factual accuracy",
        "Printed transcripts automatically include vocal volume shifts, rain-damp clothing details, and council-member facial expressions",
        "Print always persuades city councils faster than spoken testimony with visual slides",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each element from the Eastside Bus Testimony packet to the medium and portrayal effect it demonstrates.",
      pairs: [
        ["Three-second silence beside projected dawn crosswalk slide", "Video/multimedia delivery intensifying visceral urgency"],
        ["Voice dropping softer on 'basic safety obligation'", "Audio vocal pacing commanding focused attention"],
        ["Twelve classmates seated behind podium holding route maps", "Visual framing portraying collective neighborhood backing"],
        ["Exact phrasing 'not a luxury—it is a basic safety obligation'", "Print text enabling close scrutiny of rhetorical contrast"],
      ],
    },
    check: {
      prompt:
        "In the video log, why is Amara's decision to lower her voice—rather than shout—on 'basic safety obligation' significant to analyzing delivery?",
      choices: [
        "Lowering her volume suggests Amara felt uncertain about whether Route 19 truly affected morning safety",
        "Municipal broadcast microphones in council chambers distort louder voices and capture only whispered speeches",
        "Vocal restraint contrasts with expected anger, projecting seriousness that draws distracted officials to look up",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you compare a printed informational text with its audio, video, or live-speech counterpart, never stop at saying 'the video was more exciting.' Instead, name the MEDIUM-SPECIFIC TOOL and its PORTRAYAL EFFECT. Print tools include paragraph architecture, exact figures, and re-readable logic. Audio tools include tempo, pauses, pitch, and emphasis. Video/multimedia tools add camera framing, projected graphics, lighting, and audience reaction shots. Asking 'What can the camera or microphone show that print hides—and what can print anchor that quick video blurs?' keeps your comparison analytical and balanced.",
    transfer: {
      setting: "Documentary versus feature-article review",
      prompt:
        "A science magazine publishes a text profile of glacier melt packed with 40-year elevation charts; a companion 4-minute video cuts between booming thunder-like ice cracks, time-lapse retreat footage, and a hushed voiceover. How do the two mediums portray glacier change differently?",
      choices: [
        "The print profile avoids quantitative elevation science completely, while the video strips away emotional urgency by relying on neutral data tables",
        "The print profile allows slow inspection of 40-year elevation data, while the video uses ice cracks and time-lapse visuals to create sensory immediacy",
        "Both mediums deliver an identical understanding because viewers simply hear the magazine's printed elevation charts read aloud word for word",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two versions of a historical-speech lesson on women's suffrage: Version A is the printed 1913 congressional speech transcript with footnotes explaining voting bills; Version B is a radio-style audio drama adding steady marching cadence in the background, rising vocal urgency on repeated refrains, and recorded crowd applause. Which comparison shows Grade 7 cross-media analysis?",
      choices: [
        "Version A's annotated text supports close study of voting-bill logic, while Version B's cadence, marching rhythm, and applause portray a vivid public movement—though added sound cues can also steer emotion",
        "Version B is automatically more historically trustworthy than Version A because modern radio dramas always preserve original 1913 congressional microphones and crowd noise without creative editing",
        "Version A and Version B portray the suffrage speech in the exact same way because vocal pace, background marching sounds, and audience applause never alter how listeners interpret written claims",
      ],
      correct: 0,
      rubric: {
        what: "comparing a printed informational text with its audio, video, or multimedia counterpart and analyzing how each medium portrays the subject",
        notYet: "States a personal preference for print or video without naming medium-specific techniques or how they shape portrayal.",
        partly: "Notes one visible or audible difference in a multimedia version, needing support to contrast both mediums' distinct strengths and limitations.",
        yes: "Compares text and audio/video/multimedia versions systematically, analyzing how delivery, visuals, audio, and print structure each shape portrayal of the subject.",
      },
    },
  },

  "ccss.ela.7.ri.8": {
    materials:
      "Argument Audit Scorecard (Claim | Sound Reasoning? | Relevant Evidence? | Sufficient Evidence?) and a greenway e-bike proposal",
    stimulus:
      "Proposal to Ban All E-Bikes from Riverwalk Greenway — Public Comment Letter\nClaim: The Parks Board should immediately ban every class of electric bicycle from all twelve miles of the Riverwalk Greenway.\nSupport 1: Last Saturday near the north footbridge, a rider on a throttle-powered bike zoomed past my neighbor's terrier without ringing a bell, proving that e-bike riders refuse to obey trail courtesy.\nSupport 2: City repair logs show greenway lighting poles cost $42,000 to repaint last spring after river flooding.\nSupport 3: According to the regional hospital's three-year trail-injury audit, 68 percent of high-speed trail collisions involved motor-assisted cycles traveling over 20 mph on narrow paved bends under eight feet wide.",
    teach:
      "Evaluating a Grade 7 argument requires three sharp quality tests—not just agreeing or disagreeing with the author's opinion. Test 1 (Sound Reasoning): Does the logic actually follow without a leap or fallacy? In Support 1, jumping from ONE rude rider near a footbridge to 'e-bike riders refuse to obey trail courtesy' is a hasty generalization—unsound reasoning. Test 2 (Relevant Evidence): Does the fact actually bear on the claim? Support 2's $42,000 flood-repainting bill for lighting poles is completely irrelevant to e-bike safety. Test 3 (Sufficient Evidence): Even when Support 3 offers strong, relevant hospital data about bikes exceeding 20 mph on narrow bends, is it sufficient to justify banning EVERY class of e-bike across ALL twelve miles—including slow pedal-assist bikes on wide sections? Weighing soundness, relevance, and sufficiency exposes both solid ground and weak links.",
    guided: {
      prompt:
        "Apply the Relevance Test to Support 2 in the Riverwalk Greenway letter ($42,000 to repaint flood-damaged lighting poles). How should a seventh-grade evaluator judge it?",
      choices: [
        "It is strong, directly relevant proof that e-bikes crack metal light poles along the river",
        "It is sufficient on its own to prove that all bicycles should be barred from public parks",
        "It is irrelevant to the claim because flood repainting costs have no logical connection to whether e-bikes pose a trail-safety hazard",
      ],
      correct: 2,
      hint: "Ask yourself: does knowing how much floodwater repainting cost help decide whether e-bikes belong on the greenway?",
    },
    practice: {
      prompt:
        "Why does Support 1 (one rider passing a terrier without ringing a bell) fail the Sound Reasoning and Sufficiency checks?",
      choices: [
        "Because personal observations about dogs are never allowed to appear in public-comment letters",
        "Because generalizing from a single isolated incident to accuse an entire group of riders is a hasty generalization lacking representative data",
        "Because the writer gave an exact day of the week instead of citing a hospital chart",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Evaluate each piece of support from the Riverwalk Greenway proposal against the three RI.7.8 argument criteria.",
      pairs: [
        ["One rider passing a dog -> 'e-bike riders refuse courtesy'", "Unsound reasoning (hasty generalization from one anecdote)"],
        ["$42,000 spent repainting flooded lighting poles", "Irrelevant evidence unrelated to trail collisions"],
        ["Three-year hospital audit linking >20 mph speed on narrow bends to 68% of crashes", "Relevant, credible evidence targeting high-speed narrow zones"],
        ["Using narrow-bend speed data to ban ALL e-bikes on ALL 12 miles", "Insufficient scope for a total ban (supports speed limits/narrow-zone rules instead)"],
      ],
    },
    check: {
      prompt:
        "Looking closely at Support 3 (68 percent of high-speed collisions involved motor-assisted cycles exceeding 20 mph on narrow bends under eight feet wide), which claim WOULD that evidence solidly support?",
      choices: [
        "The city should enforce speed caps and motor-assist restrictions on narrow greenway curves rather than issuing a blanket twelve-mile ban",
        "All pedestrians and dogs should be prohibited from walking near the north footbridge on weekends",
        "Electric bicycles never travel faster than standard walking speed on paved municipal trails",
      ],
      correct: 0,
    },
    reteach:
      "Keep a three-stamp Inspector Kit on your desk whenever you read an editorial, ad, or debate brief. Stamp 1 — RELEVANT? Ask 'Does this fact actually connect to the claim, or is it a shiny distraction?' Stamp 2 — SOUND? Check for logical leaps like blaming a whole group from one story, attacking a person instead of an idea, or confusing coincidence with cause. Stamp 3 — SUFFICIENT? Ask 'Is there enough credible, representative evidence to justify the FULL size of the claim—especially extreme words like ALL, NEVER, or COMPLETE BAN?' Running all three stamps turns you into an alert critical reader.",
    transfer: {
      setting: "Student-council technology hearing",
      prompt:
        "A speaker urges banning reusable metal water bottles in classrooms because (A) one seventh grader dropped a bottle during a quiet quiz last month, and (B) the school roof needed new gutters last autumn. How should the council evaluate this argument?",
      choices: [
        "The argument is completely sound because both facts really happened inside the school building",
        "The roof-gutter cost provides decisive safety evidence that outweighs every student's hydration needs",
        "Reason A is insufficient anecdotal generalization for a school-wide ban, and Reason B is completely irrelevant to classroom water bottles",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate this short argument: 'Our town should close the community skating rink permanently. First, ticket sales dipped 9 percent during two unusually warm January weeks this year. Second, my cousin prefers playing indoor basketball anyway. Third, the town's summer swimming pool recently hired four new lifeguards.' Which critique demonstrates complete RI.7.8 evaluation?",
      choices: [
        "The argument is completely sound because it lists three numbered points backed by a local attendance percentage, a witness opinion, and municipal hiring records",
        "The two-week 9-percent dip is relevant yet insufficient for permanent closure, the cousin's hobby is unsound anecdote, and pool lifeguards are irrelevant to rink finances",
        "Only the cousin's preference for indoor basketball counts as relevant evidence because local residents' favorite sports determine how cities close winter facilities",
      ],
      correct: 1,
      rubric: {
        what: "tracing an argument's claims and evaluating whether reasoning is sound and evidence is relevant and sufficient",
        notYet: "Judges an argument solely by personal agreement with the topic without testing soundness, relevance, or sufficiency of evidence.",
        partly: "Spots one weak or off-topic detail accurately, needing guidance to distinguish relevance, logical soundness, and sufficiency for a broad claim.",
        yes: "Systematically traces claims and evaluates reasoning soundness, evidence relevance, and sufficiency against the exact scope of the author's claim.",
      },
    },
  },

  "ccss.ela.7.ri.9": {
    materials:
      "Paired-Texts Comparison Grid (Shared Facts | Evidence Stressed by Author A | Evidence Stressed by Author B | Divergent Framing) and two civic downtown briefs",
    stimulus:
      "Topic: Converting Two Lanes of Maple Avenue into a Protected Bikeway (One-Year City Data)\n\nAuthor A — 'Safer Corridors, Steadier Foot Traffic' (Urban Mobility Review):\nOne year after Maple Avenue replaced two curbside car lanes with a concrete-curbed bikeway, emergency-room reports documented a 41 percent drop in cyclist and pedestrian injuries along the corridor. While city tax filings note a 14 percent storefront turnover across the twelve blocks, three new sidewalk cafes and a bike-repair co-op opened in those spaces, lifting weekend pedestrian counts by 28 percent.\n\nAuthor B — 'The Cost of Lost Curb Access' (Downtown Merchants Dispatch):\nBefore celebrating Maple Avenue's bikeway, city council should examine the same twelve-block tax ledger closely: 14 percent of longtime storefronts closed or relocated within twelve months of losing curbside parking. Delivery drivers surveyed by our association report adding twenty minutes per route circling side alleys, and older shoppers with mobility aids told merchants that distant garage ramps discouraged weekday visits—even though injury tallies along the avenue fell.",
    teach:
      "When two reputable authors write on the exact same event using the exact same public data, they can still paint starkly different pictures by choosing WHICH evidence to spotlight and HOW to interpret shared numbers. Look at Author A and Author B on Maple Avenue: both rely on the same municipal report—a 41% injury decline and a 14% storefront turnover. Author A leads with safety gains (41% fewer injuries) and interprets the 14% turnover optimistically as vibrant renewal (three cafes, a bike co-op, +28% weekend walkers). Author B leads with that exact same 14% turnover framed as troubling loss ('longtime storefronts closed or relocated'), adds delivery-driver delays and mobility-aid access barriers, and tucks the injury drop into a brief closing concession. Comparing paired nonfiction trains you to ask not only 'Is this fact true?' but 'Which truths did each writer push to center stage—and which did they push to the margin?'",
    guided: {
      prompt:
        "How do Author A and Author B interpret the exact same 14-percent storefront turnover statistic differently?",
      choices: [
        "Author A frames the 14 percent as renewal bringing cafes and walkers, whereas Author B frames it as displacement of longtime shops after losing curb parking",
        "Author A insists the storefront turnover rate climbed to 41 percent, whereas Author B reports that zero longtime businesses left Maple Avenue all year",
        "Both authors interpret the 14-percent figure identically as conclusive evidence that city tax collectors miscalculated downtown business licenses",
      ],
      correct: 0,
      hint: "Find '14 percent' in both paragraphs and compare the words each author places right beside it ('new sidewalk cafes' vs. 'longtime storefronts closed').",
    },
    practice: {
      prompt:
        "Which key pieces of evidence does Author B stress that Author A leaves completely out of 'Safer Corridors, Steadier Foot Traffic'?",
      choices: [
        "Emergency-room injury declines and weekend pedestrian growth along the twelve blocks",
        "Concrete-curb construction materials and how bicycle co-ops price flat-tire repairs",
        "Delivery-driver route delays in side alleys and weekday access challenges for older shoppers using mobility aids",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each reporting move in the Maple Avenue paired texts to how it shapes the reader's impression of the bikeway.",
      pairs: [
        ["Author A leads with 41% injury drop and +28% weekend foot traffic", "Emphasizes safety and vitality evidence"],
        ["Author B stresses 20-minute delivery delays and mobility-aid barriers", "Emphasizes logistics and accessibility evidence"],
        ["Author A labels 14% turnover as space for new cafes and a co-op", "Interprets shared turnover fact as healthy renewal"],
        ["Author B tucks injury declines into a short closing 'even though' clause", "Minimizes rival evidence through subordinate placement"],
      ],
    },
    check: {
      prompt:
        "Notice that Author B DOES mention falling injuries ('even though injury tallies along the avenue fell'). How does placing that fact in a brief closing clause shape the presentation?",
      choices: [
        "It elevates corridor safety gains into the headline focus and central thesis of Author B's merchant dispatch",
        "It reveals that Author B invented the delivery-driver survey and never spoke with downtown business owners",
        "It concedes the safety drop without citing '41 percent', keeping business and access losses as the main takeaway",
      ],
      correct: 2,
    },
    reteach:
      "When reading two authors covering the same topic, map a Spotlight vs. Shadow diagram. In the center box, list the SHARED FACTS both texts acknowledge—like Maple Avenue's 14% turnover and lower injuries. On Author A's side, ask: what gets the opening spotlight, exact numbers, and bright labels? On Author B's side, ask: what gets pushed into the spotlight there, what brand-new witnesses enter, and what rival fact shrinks into a quick shadow clause? That three-column habit reveals how two writers can cite truthful records yet steer audiences toward opposite conclusions.",
    transfer: {
      setting: "Science-policy news comparison",
      prompt:
        "Two articles report the exact same study finding that artificial turf fields stay playable after heavy rain yet reach surface temperatures 35°F hotter than natural grass on sunny afternoons. Article 1 leads with zero rained-out youth tournaments and omits midday surface readings; Article 2 opens with heat-illness risks for summer athletes and relegates rain drainage to one line. How do the authors shape key information differently?",
      choices: [
        "Both articles contradict each other directly over whether spring storms drop measurable rain on community sports fields",
        "Article 1 spotlights scheduling reliability while omitting heat readings, whereas Article 2 foregrounds player heat safety and minimizes drainage gains",
        "Article 2 demonstrates that artificial turf fields flood more severely than natural mud fields after every spring thunderstorm",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read two brief accounts of a regional dam removal: Account 1 ('River Reborn') emphasizes that Chinook salmon returned to thirty miles of upstream spawning gravel within eighteen months and cites tribal biologists celebrating restored river rapids. Account 2 ('Power and Irrigation Questions') highlights that the retired dam previously generated electricity for 4,000 homes and quotes farmers adjusting irrigation pumps during dry August weeks. Which analysis best explains how these two authors shape the same event?",
      choices: [
        "Account 1 builds a restoration frame by highlighting returning salmon and tribal expertise, while Account 2 builds a resource-tradeoff frame around lost power capacity and farm irrigation shifts",
        "Account 1 and Account 2 must describe two completely different rivers because one focuses on spawning fish habitats while the other discusses hydropower generation and summer farm pumps",
        "Account 2 disproves Account 1's claim about salmon spawning upstream by proving that agricultural irrigation pumps used every gallon of river water during dry August afternoons",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how two or more authors on the same topic shape key information by emphasizing different evidence or interpreting shared facts differently",
        notYet: "Summarizes only one passage or assumes one author must be lying whenever two texts emphasize different facts.",
        partly: "Notes that the two authors hold different attitudes, needing support to specify which evidence each stresses or how they reinterpret the same fact.",
        yes: "Pinpoints shared facts, distinct evidence selections, and contrasting framing/interpretations across paired informational texts.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (9 skills)
  // =========================================================================

  "ccss.ela.7.rl.1": {
    materials:
      "Converging-Evidence Web (Character Inference -> Explicit Clue 1 -> Explicit Clue 2 -> Explicit Clue 3) and a realist short-story excerpt",
    stimulus:
      "The Lantern on Pier Four\nWhen Grandfather lifted the dented brass compass from his coat pocket, Eli kept his gaze fixed on the tarred pilings below the dock. 'Funny,' Grandfather murmured, tilting the glass face toward the harbor lamp. 'The bezel never stuck like this before Tuesday.' Inside his sweatshirt pocket, Eli's thumb traced the jagged edge of a brass screw he had swept off the boathouse floor two nights earlier. He offered to coil the mooring rope twice—a chore he usually avoided—and volunteered to fetch fresh kerosene from the shed at the far end of the pier before Grandfather could open the compass hinge.",
    teach:
      "In Grade 7 literature, skilled authors rarely announce a character's secret emotions directly; instead, they scatter several small behavioral details that point toward one conclusion. To prove an inference strongly under RL.7.1, you must cite SEVERAL converging pieces of textual evidence rather than leaning on a single line. In 'The Lantern on Pier Four', the narrator never writes 'Eli broke Grandfather's compass and feels guilty.' Instead, four concrete proofs stack together: (1) Eli refuses to meet Grandfather's eyes when the compass appears, (2) his thumb fingers a brass screw he secretly swept up Tuesday night, (3) Grandfather notes the bezel stuck right after Tuesday, and (4) Eli suddenly volunteers for distant chores right before Grandfather opens the hinge. Citing multiple clues turns a guess into an airtight literary analysis.",
    guided: {
      prompt:
        "Which combination of textual clues from 'The Lantern on Pier Four' best proves the inference that Eli secretly damaged Grandfather's compass and is trying to delay discovery?",
      choices: [
        "Grandfather wears a heavy wool coat on Pier Four, tilts the brass bezel toward the harbor lamp, and comments on the cool evening breeze",
        "Eli avoids eye contact, fingers a hidden brass screw matching Grandfather's 'Tuesday' remark, and invents distant chores before the hinge opens",
        "Eli regularly practices tying harbor knots every afternoon after school and wants to organize the kerosene shed at the far end of the pier",
      ],
      correct: 1,
      hint: "Gather at least three clues that link Eli's physical reactions, the hidden brass screw, the Tuesday timeline, and his sudden eagerness to leave the dock.",
    },
    practice: {
      prompt:
        "What does the text state EXPLICITLY about Eli's usual attitude toward coiling the mooring rope, and what inference does his sudden offer support?",
      choices: [
        "The text states he usually avoids that chore, supporting the inference that he is inventing busywork to escape before Grandfather inspects the compass hinge",
        "The text states he was assigned rope duty every Tuesday, supporting the inference that he forgot to finish earlier",
        "The text states Grandfather ordered him to leave the pier immediately because the kerosene lamp had gone out",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific textual detail from 'The Lantern on Pier Four' to the analytical role it plays in supporting an inference about Eli.",
      pairs: [
        ["Eli keeps his gaze fixed on the tarred pilings when the compass appears", "Physical avoidance signaling discomfort or guilt"],
        ["Eli's thumb traces a jagged brass screw swept off the floor two nights earlier", "Material evidence tying Eli directly to the broken hinge"],
        ["Grandfather notes the bezel never stuck 'before Tuesday'", "Timeline clue aligning the damage with Eli's secret cleanup"],
        ["Eli offers to coil rope and fetch kerosene from the far end of the pier", "Behavioral diversion aimed at delaying discovery"],
      ],
    },
    check: {
      prompt:
        "Why is citing ONLY the detail that 'Eli kept his gaze fixed on the tarred pilings' weaker than stacking multiple proofs from the scene?",
      choices: [
        "Because looking downward toward the harbor pilings is never described anywhere in the opening paragraph",
        "Because looking down alone could signal shyness, whereas pairing it with the screw, 'Tuesday', and escape chores locks in guilt",
        "Because middle-school literary analysis may cite spoken character dialogue only and cannot use physical gestures as proof",
      ],
      correct: 1,
    },
    reteach:
      "Treat every literary inference like a detective case board with string connecting at least three pins. Pin 1 is an EXPLICIT detail of action or gesture (what the character does with their hands or eyes). Pin 2 is an EXPLICIT object or dialogue clue (a specific prop or date mentioned aloud). Pin 3 is a pattern shift (doing something out of character, like volunteering for a hated chore). If all three pins point to the exact same unspoken motive—and nothing in the passage contradicts them—you have a rock-solid Grade 7 text-based analysis.",
    transfer: {
      setting: "Literature circle seminar",
      prompt:
        "In a novel excerpt, Tessa folds an unsigned award certificate inside her binder whenever classmates approach, answers congratulations with a tight 'It was a group project,' and later leaves a thank-you note on her shy partner Ben's locker reading 'Half of this belongs to you.' Which inference is backed by several converging proofs?",
      choices: [
        "Tessa feels uneasy taking sole credit and quietly wants to acknowledge Ben's overlooked contribution",
        "Tessa dislikes Ben and plans to request a different science partner before the next unit begins",
        "Tessa lost her award certificate in the hallway and thinks Ben accidentally took it home",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short-story moment: 'When the moving van's ramp clanged shut, Malik lingered on the empty porch steps, pressing his palm flat against the pencil height marks beside the doorframe. He slipped a loose cedar shingle from the planter into his backpack and walked to the car without turning around once.' Which analysis cites multiple textual proofs accurately?",
      choices: [
        "Malik feels relieved to leave the old neighborhood behind immediately because he strides toward the car without glancing back once",
        "Malik collects cedar shingles from the porch planter strictly so he can assemble a woodworking project once the moving van unpacks",
        "Touching the height marks, pocketing a shingle keepsake, and avoiding a backward look show deep attachment and guarded grief at leaving",
      ],
      correct: 2,
      rubric: {
        what: "citing several converging pieces of textual evidence to back up explicit analysis and literary inferences",
        notYet: "Offers an impression about a character using zero or only one weak detail without connecting multiple explicit clues.",
        partly: "Cites one accurate textual clue to support an inference, needing prompting to connect corroborating details across the scene.",
        yes: "Synthesizes several explicit behavioral, dialogue, and object clues cleanly to build a convincing, text-grounded literary inference.",
      },
    },
  },

  "ccss.ela.7.rl.10": {
    materials:
      "Close-Reading Bookmark (Track Literal Scene | Unpack Subtext & Symbol | Clarify Shifts & Syntax) and a Grade 7 literary excerpt",
    stimulus:
      "After the Foundry Closed\nSix months after the last furnace cooled at Millbrook Ironworks, the brick smokestack still threw its afternoon blade across our kitchen linoleum at exactly four o'clock. Nobody in the house called it a shadow anymore; Dad called it 'the shift whistle without the steam.' That Friday he laid his steel-toed boots neatly beside the hall closet—not tossed near the radiator to dry as he had for nineteen winters—and spread a community-college electrical catalog across the oilcloth table. When I slid a freshly sharpened pencil beside the course list, he tapped the eraser twice against his palm, and for the first time since October, he opened the blinds wide enough to let the late sun flood the sink.",
    teach:
      "Reading literature confidently in the Grades 6–8 complexity band means holding three layers in mind at once: literal action, symbolic subtext, and subtle emotional shifts. In 'After the Foundry Closed', nothing explosive happens on the surface—a father sets down boots, opens a catalog, and raises the kitchen blinds. Yet an attentive seventh-grade reader monitors dense syntax and figurative cues: the smokestack's 'afternoon blade' signals how the factory closure still cuts into family life; neat un-worn boots contrasted against 'nineteen winters' show a painful break with routine; and tapping the child's sharpened pencil before opening the blinds quietly signals renewed resolve. Independent upper-band reading relies on slowing down at figurative lines, tracking contrasts across time, and verifying subtext against concrete action.",
    guided: {
      prompt:
        "In 'After the Foundry Closed', what does the contrast between Dad setting his boots neatly by the closet and tossing them near the radiator 'for nineteen winters' reveal without stating it directly?",
      choices: [
        "The kitchen radiator broke in October, so wet shoes can no longer dry beside the wall",
        "Dad is packing his winter workwear to move immediately to a warmer coastal town",
        "Dad is quietly accepting that his nineteen-year routine at the foundry has ended and preparing to step into a new chapter",
      ],
      correct: 2,
      hint: "Pair the change in where the boots rest with what Dad immediately spreads out on the kitchen table afterward.",
    },
    practice: {
      prompt:
        "When an upper-band story uses a dense metaphor like 'the brick smokestack still threw its afternoon blade across our kitchen linoleum', which independent comprehension move best unpacks it?",
      choices: [
        "Assume the brick smokestack physically cracked during winter storms and dropped sharp masonry pieces across the kitchen floor",
        "Pair 'blade' with 'Nobody in the house called it a shadow anymore' to see the shadow feels intrusive—a daily reminder of the closed plant",
        "Skip the opening imagery completely because descriptions of neighborhood buildings rarely link to a character's inner conflict",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each subtle literary cue in 'After the Foundry Closed' to the comprehension insight it unlocks for a Grade 7 reader.",
      pairs: [
        ["Smokestack throwing an 'afternoon blade' across linoleum", "Figurative imagery showing grief over the plant closure cutting into home life"],
        ["Boots placed neatly by closet instead of tossed by radiator", "Contrast in habit marking the end of nineteen years of foundry work"],
        ["Narrator sliding a sharpened pencil beside the electrical catalog", "Silent gesture offering practical support without intrusive lecturing"],
        ["Dad opening the blinds to flood the sink with late sun", "Symbolic closing action signaling cautious hope and forward momentum"],
      ],
    },
    check: {
      prompt:
        "Why is the narrator's silent action of sliding a sharpened pencil beside the course list particularly effective in this scene?",
      choices: [
        "It shows the narrator wants Dad to complete her seventh-grade geometry homework first",
        "It demonstrates that the family owns only one writing utensil in the kitchen",
        "It mirrors Dad's quiet restraint, conveying unspoken encouragement and respect without breaking the delicate moment with loud speeches",
      ],
      correct: 2,
    },
    reteach:
      "When a Grade 7 story feels quiet, subtle, or syntactically tangled, run a three-step Close-Reading Checkpoint instead of skimming past. Checkpoint 1 (Anchor the Literal): Who is in the room, what physical objects move, and what time marker ('six months after', 'for nineteen winters') sets the backdrop? Checkpoint 2 (Read the Contrast): Notice what changed from 'before' to 'now'—old habit versus new habit, shadow versus sunlight. Checkpoint 3 (Decode the Quiet Action): In complex middle-school fiction, characters often speak through objects—placing boots, sliding a pencil, lifting blinds—so ask what unspoken feeling each gesture carries.",
    transfer: {
      setting: "Independent library novel journal",
      prompt:
        "Near the end of a realistic novel, a teen whose older sister left for college stops setting an extra soup bowl at dinner, yet hangs her sister's faded rowing pennant straight above the study desk. Which journal reflection shows strong 6–8 band reading?",
      choices: [
        "The narrator miscounted how many family members eat dinner in the apartment and accidentally hung a spare banner on the wrong wall",
        "Stopping the extra bowl signals acceptance of daily absence, while straightening the pennant shows enduring pride and bittersweet connection",
        "The author inserted two unrelated apartment chores right before the chapter closed simply to stretch out the family's dinner conversation",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this literary excerpt: 'All summer, Grandma kept the orchard gate latched with rusted wire while drought cracked the clay beneath the peach trees. After September's first steady rain softened the furrows, she uncoiled the wire with bare hands, propped the gate wide with a river stone, and asked me to fetch the pruning shears.' Which interpretation reflects thorough Grade 7 independent literary comprehension?",
      choices: [
        "Moving from wired-shut drought to rain-softened clay, uncoiled wire, and pruning shears quietly shows Grandma shifting from withdrawal back to active care",
        "The scene demonstrates that Grandma plans to clear out her aging peach orchard and build a decorative river-stone fence before the first autumn frost",
        "Because Grandma never names her mood in spoken dialogue, the passage gives attentive readers no textual clues about how she feels toward the orchard",
      ],
      correct: 0,
      rubric: {
        what: "independently reading and comprehending Grades 6–8 band literature by integrating literal tracking, figurative subtext, and active clarification",
        notYet: "Reads complex literature only for surface plot events, missing figurative imagery, contrasts across time, or quiet symbolic actions.",
        partly: "Follows the literal plot accurately and notes one figurative phrase, needing support to connect subtle character actions to broader meaning.",
        yes: "Comprehends Grade 7 literary passages independently, unpacking figurative language, behavioral contrasts, and subtext with clear textual support.",
      },
    },
  },

  "ccss.ela.7.rl.2": {
    materials:
      "Theme-Evolution Arc card (Opening Tension -> Turning Point -> Closing Shift -> Universal Theme Statement) and an Objective Summary checklist",
    stimulus:
      "The Borrowed Violin\nOpening: When Priya's bow snapped the morning of the district solo festival, she locked herself in Practice Room 3 rather than ask her stand partner, Jonah, for his spare. All autumn she had treated orchestra chairs like a private scoreboard—asking for help felt like handing away first seat.\nTurning Point: Five minutes before her call time, Jonah knocked anyway, holding out his own mahogany bow wrapped in rosin dust. 'Your phrasing on the adagio is better than mine,' he said simply. 'Let the judges hear it.' Priya hesitated, noticing the calluses on his fingers matched hers; she had spent months watching him as an obstacle when he had been studying the same stubborn measures beside her.\nResolution: Onstage, Priya played with steadier breath than she had in any solo rehearsal. Afterward, instead of rushing to check the posted score sheet, she waited by the wings with rosin cloth in hand so Jonah could take the stage next.",
    teach:
      "A theme in Grade 7 literature is never a one-word label like 'music' or 'kindness'—it is a full insight about human experience that GROWS and deepens from beginning to end. Watch how the theme develops across 'The Borrowed Violin': in the Opening, Priya equates independence with winning and hides in a locked practice room out of pride. At the Turning Point, Jonah's generosity—and Priya's notice of their matching calluses—cracks her rivalry mindset. In the Resolution, her choice to skip the score sheet and wait in the wings completes the arc, developing the theme that honest generosity and shared craft carry deeper strength than guarded pride. Meanwhile, an objective summary recounts those exact story beats neutrally without judging Priya as 'silly' or adding personal opinions.",
    guided: {
      prompt:
        "Which statement expresses a well-developed THEME of 'The Borrowed Violin' rather than merely naming a topic or a plot event?",
      choices: [
        "Letting go of guarded pride to embrace generous partnership strengthens both artistry and mutual respect",
        "Violin bows, rosin dust, and district middle-school orchestra competitions held every autumn",
        "Priya borrowed Jonah's mahogany bow after her own bow snapped inside Practice Room 3 before call time",
      ],
      correct: 0,
      hint: "Distinguish a universal insight about human behavior from a two-word topic or a literal summary of one event.",
    },
    practice: {
      prompt:
        "How does the Turning Point moment—Priya noticing that Jonah's finger calluses match hers—advance the development of the story's theme?",
      choices: [
        "It reveals that Jonah broke Priya's original bow on purpose before the festival began",
        "It shifts Priya's perspective from viewing Jonah as a rival to recognizing their shared dedication, preparing her generous change in the resolution",
        "It proves that both violinists practiced too little to qualify for district solo scores",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each stage of 'The Borrowed Violin' to its exact role in developing the theme across the narrative.",
      pairs: [
        ["Priya locks Practice Room 3, viewing chairs as a private scoreboard", "Opening: establishes pride and isolated rivalry"],
        ["Jonah offers his own bow so judges hear Priya's phrasing", "Complication: models generosity over competition"],
        ["Priya sees matching calluses and rethinks Jonah's shared struggle", "Turning point: sparks internal shift from rivalry to solidarity"],
        ["Priya skips the score sheet to wait by the wings with rosin cloth", "Resolution: enacts the theme through reciprocal support"],
      ],
    },
    check: {
      prompt:
        "Which summary of 'The Borrowed Violin' is completely OBJECTIVE and covers the full arc?",
      choices: [
        "When her bow snaps before a festival, Priya hides out of pride until stand partner Jonah lends his bow; recognizing their shared effort, she performs steadily and waits backstage to support his turn instead of checking scores.",
        "Priya behaves unreasonably stubbornly at the beginning, which feels genuinely frustrating to read, until super-generous Jonah rescues her performance and teaches every musician a heartwarming lesson about friendship.",
        "Two seventh-grade orchestra violinists attend a regional solo competition where spare mahogany bows, adagio sheet music, rosin dust, and posted score sheets are kept near Practice Room 3.",
      ],
      correct: 0,
    },
    reteach:
      "Keep two separate checklists on your desk for RL.7.2: one for Theme Development and one for Objective Summary. For Theme Development, trace three checkpoints—How does the character think at the START? What event cracks that assumption in the MIDDLE? What different choice proves the lesson at the END? Then write the theme as a complete insight that could apply beyond these characters' names. For Objective Summary, keep the character names and key beats from start to finish, cut minor props, and scrub out every opinion adjective like 'amazing', 'selfish', or 'annoying'.",
    transfer: {
      setting: "Short-story anthology club",
      prompt:
        "In a short story, a skateboarder hides his bruised knees and skips community park lessons so older riders will think he is fearless; after a veteran skater openly laughs off her own missed trick and asks him to film her landing angle, he joins the group clinic and asks for footwork tips. How does the theme develop?",
      choices: [
        "The story's message stays narrowly focused on practical camera angles for filming outdoor skate tricks on a phone",
        "The veteran skater's missed landing demonstrates that community park clinics pose too many risks for young riders",
        "Shifting from hidden bruises to witnessing veteran openness builds the theme that real growth starts with honest practice",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this three-beat story summary: 'Beat 1: Hoping to impress neighbors, Leo strips wild milkweed from his grandmother's fence line to plant uniform ornamental turf. Beat 2: Weeks later, migrating monarch butterflies pass right over his bare yard without stopping, while his grandmother's unmowed back corner hums with caterpillars. Beat 3: Leo digs out half the turf border and replants native milkweed pods alongside his grandmother.' Which statement BOTH analyzes theme development AND preserves objectivity?",
      choices: [
        "Leo makes a reckless, short-sighted blunder by tearing up milkweed, proving that neat ornamental lawns ought to be banned across every suburban neighborhood.",
        "Migrating monarch butterflies, striped caterpillars, native milkweed pods, and trimmed ornamental grass borders are common backyard topics during warm summer weeks.",
        "Across three beats—clearing milkweed for looks, watching monarchs skip the bare turf, and replanting pods—the story builds the theme that ecosystems need biodiversity over neatness.",
      ],
      correct: 2,
      rubric: {
        what: "determining a literary theme, analyzing how it develops across opening, turning point, and resolution, and writing an objective summary",
        notYet: "Names a single-word topic instead of a theme or inserts personal judgments into a summary.",
        partly: "Identifies a plausible theme or recounts story events neutrally, needing support to trace how specific turning points develop the theme across the text.",
        yes: "Articulates a nuanced theme statement, explains how plot turns and character shifts build it from start to finish, and delivers a neutral objective summary.",
      },
    },
  },

  "ccss.ela.7.rl.3": {
    materials:
      "Story-Element Pressure Grid (Setting -> Pressures Character -> Triggers Plot Decision -> Shifts Conflict) and a one-act drama excerpt",
    stimulus:
      "Snowbound at Signal Box 9 (Scene 2 Excerpt)\n[SETTING: A cramped timber railroad signal tower perched above a mountain switchback, 1924. Wind rattles frost-caked windows; the telegraph key clicks dead as snowdrifts bury the lower doorway. Two junior clerks—CLARA, methodical and rule-bound, and OWEN, impulsive and restless—have barely spoken since a scheduling dispute last week.]\nCLARA (tapping the silent telegraph brass): The east wire is down. Express 14 climbs the pass in twenty minutes, and the lower switch is still locked toward the flooded siding.\nOWEN (yanking a heavy wool coat off the peg): Then I'm climbing out the loft hatch with the red flare lantern.\nCLARA (blocking the ladder): In zero visibility you'll slide straight down the embankment! Wait—the manual semaphore lever outside the north shutter still connects by steel rod. If you brace the jammed pulley while I throw the iron bar from inside, nobody steps onto the ice.\nOWEN (pausing, hand on the coat button, looking squarely at her): You know the linkage weight by heart? All right. Count to three—together.",
    teach:
      "In Grade 7 fiction and drama, setting, character, and plot never sit side by side passively—they actively PUSH on one another. Watch the chain reaction in 'Snowbound at Signal Box 9': first, the brutal SETTING (a blizzard-buried mountain tower with a dead telegraph wire and twenty minutes before Express 14 climbs the pass) creates an urgent PLOT crisis that forces two alienated characters to act. Second, that exact setting collides with each CHARACTER'S contrasting traits: Owen's restlessness makes him grab a coat for a risky outdoor climb, while Clara's rule-bound mastery of the manual semaphore linkage sparks a safer mechanical plan. Third, the crisis reshapes their RELATIONSHIP and steers the PLOT—turning silent resentment into coordinated teamwork ('Count to three—together').",
    guided: {
      prompt:
        "In 'Snowbound at Signal Box 9', how does the setting directly trigger both the central plot crisis AND a shift in Clara and Owen's relationship?",
      choices: [
        "The warm timber interior encourages Clara and Owen to keep arguing about last week's office schedule all evening",
        "The blizzard cuts the telegraph wire and buries the doorway minutes before Express 14 arrives, forcing two estranged clerks to combine their strengths immediately",
        "The mountain switchback provides calm visibility so Owen can walk comfortably down the tracks to wave at the engineer",
      ],
      correct: 1,
      hint: "Trace what the blizzard and dead telegraph wire physically cut off, and see how that emergency forces Clara and Owen to drop last week's grudge.",
    },
    practice: {
      prompt:
        "How do Clara's and Owen's contrasting character traits interact to shape the plot decision in this scene?",
      choices: [
        "Both characters share identical cautious habits, so they decide to ignore Express 14 until the storm ends",
        "Owen refuses to listen to Clara's mechanical knowledge and climbs through the loft hatch alone anyway",
        "Owen's urgent readiness to act physically pairs with Clara's technical knowledge of the indoor semaphore linkage, producing a joint plan neither could execute alone",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each specific moment in 'Snowbound at Signal Box 9' to the exact story-element interaction it demonstrates.",
      pairs: [
        ["Blizzard snaps east telegraph wire and buries doorway", "Setting generates immediate life-or-death plot conflict"],
        ["Restless Owen grabs wool coat to climb through loft hatch", "Character trait drives impulsive first plot response"],
        ["Methodical Clara recalls north-shutter manual semaphore linkage", "Character trait redirects plot toward safer solution"],
        ["'Count to three—together' replaces week-long silence", "Plot crisis reshapes character conflict into trust"],
      ],
    },
    check: {
      prompt:
        "Suppose the playwright moved this exact conversation to a sunny afternoon with a working telegraph line and two hours before the next train. What would happen to the scene's character interaction?",
      choices: [
        "Clara would still block the loft ladder in panic because mountain stations always lose semaphore pulleys",
        "Removing the storm's isolation and time pressure would eliminate the urgency forcing Clara and Owen to break their grudge and trust each other",
        "Owen would gain greater admiration for Clara's knowledge of the iron linkage automatically",
      ],
      correct: 1,
    },
    reteach:
      "When analyzing how story or drama elements interact, run the 'Change-One-Dial' thought experiment. Pick one major dial—Setting, Character Trait, or Plot Event—and ask: 'If I turned this dial down, what would change in the other two?' In 'Signal Box 9', turning off the blizzard removes the jammed switch emergency (Setting -> Plot); swapping Clara's methodical knowledge for impatience means Owen jumps into zero visibility (Character -> Plot); and keeping the emergency forces enemies to count 'together' (Plot -> Character). Naming the arrow between two specific elements is the core of RL.7.3.",
    transfer: {
      setting: "Middle-school playwriting workshop",
      prompt:
        "In a historical novel set during a 1930s Dust Bowl blackout, a stubborn teenager who normally refuses help from her new stepbrother must share one damp scarf and follow his whistle along a fence line to reach the cellar safely. Which analysis explains how story elements interact?",
      choices: [
        "The blinding dust storm strips away safe solo travel, pressuring the stubborn teen to trust her stepbrother's whistle and softening their conflict",
        "The 1930s Dust Bowl storm serves purely as historical backdrop scenery that plays no active part in altering how the two step-siblings treat each other",
        "The stepbrother's sharp whistle along the pasture fence line directly triggers the dust blackout before the family expects afternoon winds",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short narrative excerpt: 'At low tide, the narrow causeway connecting Heron Island to the mainland gleams bare for only ninety minutes before surging currents swallow the gravel road. Because Maya is fiercely protective of her elderly dog's pace, she turns back halfway across the tidal flats instead of chasing the museum bus—giving up the city art contest yet discovering the stranded kayak paddler signaling behind the sea wall.' Which analysis accurately explains the interaction of setting, character, and plot?",
      choices: [
        "The rising tidal causeway collides with Maya's protective care for her dog, driving her turn back—costing the art contest yet sparking a rescue",
        "Maya misses the mainland museum bus primarily because she misread the morning schedule and forgot when the regional art contest opened",
        "Heron Island's ninety-minute tidal window leaves her decision unchanged because the gravel causeway remains dry and passable all afternoon",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how particular elements of a story or drama—such as setting, character traits, and plot events—push on and reshape one another",
        notYet: "Describes setting, character, or plot as separate lists without explaining how one element causes or modifies another.",
        partly: "Identifies one connection between setting and plot, needing support to explain how character traits mediate the outcome or how conflict alters character relationships.",
        yes: "Traces concrete causal interactions across setting, character, and plot, explaining how altering one element would reshape the others.",
      },
    },
  },

  "ccss.ela.7.rl.4": {
    materials:
      "Sound & Sense Poetry Analyzer (Rhyme Pattern | Alliteration & Consonance | Figurative/Connotative Tone) and an original Grade 7 poem",
    stimulus:
      "Night Freight Through Cedar Gorge\nSteel wheels clatter and clank through the dark,\nCinders scatter a crimson spark;\nDown in the gorge where the cold creek curls,\nThe headlight slices the fog into swirls.\n\nHeavy boxcars groan and grind,\nLeaving the sleeping town behind;\nTimber trestles tremble and creak\nOver the rush of the shadowed creek.\n\nThen the whistle thins to a silver sigh,\nSilver smoke drifts across the sky;\nHush returns to the hemlock trees,\nOnly the hush of the canyon breeze.",
    teach:
      "Poets build meaning through your ears as much as through definitions—rhyme, repeated consonants, vowel echo, and figurative word choices physically shape pace and mood. Listen closely to 'Night Freight Through Cedar Gorge': Stanzas 1 and 2 hammer brisk rhyming couplets ('dark/spark', 'grind/behind', 'creak/creek') packed with hard 'k', 't', and 'g' alliteration and consonance ('clatter and clank', 'groan and grind', 'timber trestles tremble'). Those percussive sounds mimic iron wheels hammering rails, while figurative verbs ('slices', 'groan') charge the train with metallic weight. Then Stanza 3 transforms the acoustic texture completely: soft 's' and 'h' sounds ('silver sigh', 'silver smoke', 'hush... hemlock... hush') slow the rhythm and restore canyon calm.",
    guided: {
      prompt:
        "In Stanzas 1 and 2 of 'Night Freight Through Cedar Gorge', what primary effect do the repeated hard consonant sounds ('clatter and clank', 'groan and grind', 'timber trestles tremble') create?",
      choices: [
        "They make the gorge feel completely silent and deserted throughout the entire poem",
        "They indicate that the speaker dislikes riding passenger buses during daytime snowstorms",
        "They mimic the heavy, percussive mechanical clatter and straining weight of a freight train rolling across a wooden bridge",
      ],
      correct: 2,
      hint: "Say 'clatter and clank' and 'timber trestles tremble' aloud silently—what physical sensation of the train do those crisp 'k' and 't' beats imitate?",
    },
    practice: {
      prompt:
        "How does the shift to repeated 's' and 'h' sounds in Stanza 3 ('silver sigh', 'silver smoke', 'hush returns to the hemlock trees') reshape the poem's tone?",
      choices: [
        "Soft sibilant and breathy sounds slow the pace and quiet the scene, conveying peace returning once the freight train fades into the distance",
        "Soft consonants speed the train up even faster as it enters a second rocky tunnel",
        "Repeating 'hush' twice suggests that canyon winds are louder than heavy iron boxcars",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each craft detail from 'Night Freight Through Cedar Gorge' to the sound or figurative technique and effect it creates.",
      pairs: [
        ["'Timber trestles tremble'", "Hard 't' alliteration evoking shuddering bridge beams"],
        ["'whistle thins to a silver sigh'", "Metaphor plus soft 's' alliteration softening the departing sound"],
        ["'headlight slices the fog'", "Sharp figurative verb portraying intense light cutting dark mist"],
        ["Paired end rhymes ('dark/spark', 'grind/behind', 'trees/breeze')", "Rhyming couplets maintaining steady forward track cadence"],
      ],
    },
    check: {
      prompt:
        "Compare the connotative force of the verb 'slices' in line 4 ('The headlight slices the fog') with a neutral verb like 'touches'. What does 'slices' add?",
      choices: [
        "It explains that train engineers carry steel knives inside the locomotive cab",
        "It makes the locomotive's beam feel softer and weaker than pale morning sunlight",
        "It gives the beam sharp, sudden force, reinforcing the train's powerful intrusion into the misty canyon",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing sound devices and figurative diction in Grade 7 poetry, listen with a three-part Ear Check. First, tap the RHYME BEAT: do brisk end-rhyming couplets drive momentum forward, or do widely spaced rhymes slow the breath? Second, sort the CONSONANTS: hard stops ('k', 't', 'g', 'b', 'p') rattle, punch, and clatter; soft whispers ('s', 'sh', 'h', 'l', 'm') hush, glide, and soothe. Third, unpack the FIGURATIVE VERB: ask what hidden quality 'groan', 'slices', or 'silver sigh' assigns to an ordinary object. Linking the exact sound pattern to the scene's shifting tone nails RL.7.4 every time.",
    transfer: {
      setting: "Spoken-word poetry critique",
      prompt:
        "A seventh-grade poet revises a basketball stanza to read: 'Sneakers squeak, the buzzer snaps / Palms slap leather, thunder claps / Silence hangs above the rim / Breathless gym, the court grows dim.' How do the repeated sounds and rhyme shifts affect the stanza?",
      choices: [
        "The stanza ignores rhythm completely because basketball games cannot be described through rhyming couplets",
        "Crisp 's', 'p', and 'k' bursts with punchy couplets capture frantic court action in lines 1–2, then smoother vowels and 'rim/dim' hush the stanza during the suspenseful shot",
        "All four lines maintain an identical frantic tempo from the opening squeak to the final word",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this four-line sea stanza: 'Breakers batter the basalt wall / Booming loud where the sea birds call; / Then slow tide slips through silver sand / Smooth as silk across the strand.' Which analysis accurately explains how sound repetition and figurative language work together here?",
      choices: [
        "The stanza argues literally that strong coastal breakers grind dark basalt cliffs into smooth woven silk every afternoon at low tide",
        "Forceful 'b' alliteration ('breakers batter', 'basalt', 'booming') mimics crashing surf in lines 1–2, before gliding 's' sounds and 'smooth as silk' soften lines 3–4",
        "Paired end rhymes ('wall/call', 'sand/strand') act as the sole sound device in the quatrain, holding the exact same stormy mood throughout",
      ],
      correct: 1,
      rubric: {
        what: "interpreting figurative and connotative language and analyzing how rhyme and repeated sounds impact rhythm, meaning, and tone in verse or scenes",
        notYet: "Names a poetic term like rhyme or alliteration without connecting how specific repeated sounds or word choices shape meaning and tone.",
        partly: "Identifies a sound pattern or figurative phrase accurately, needing support to trace how sound shifts reinforce a stanza's emotional or pacing turn.",
        yes: "Accurately interprets figurative/connotative meanings and explains how rhyme schemes, alliteration, and sound shifts actively create pace, imagery, and tone.",
      },
    },
  },

  "ccss.ela.7.rl.5": {
    materials:
      "Poetic & Dramatic Form Blueprint (Sonnet Quatrains -> Volta -> Couplet | Soliloquy vs. Dialogue) and an original 14-line sonnet",
    stimulus:
      "To an Unfinished Bridge\nTwo granite piers stand anchored in the tide,\nTheir iron girders lifted toward the rain,\nWhile ferries skirt the current dark and wide\nAnd wait to yield their crossing to the train.\n\nFrom shore to shore the hollow trusses reach,\nYet empty air divides the northern bay;\nNo wheel has rolled beyond the gravel beach,\nNo lantern lights the steel suspension way.\n\nYet look again at every bolted beam—\nThe missing center holds a quiet grace,\nFor halfway work reveals the builder's scheme\nBefore completed pavement hides its trace.\n\nSo pause before you judge what stands undone:\nEach honest span begins before it's won.",
    teach:
      "In poetry and drama, FORM is not merely a decorative container—the blueprint itself builds the meaning. Look at 'To an Unfinished Bridge', a classic 14-line Shakespearean sonnet built from three four-line quatrains (ABAB CDCD EFEF) plus a closing rhyming couplet (GG). Quatrains 1 and 2 lay out the problem of incompleteness: empty air still divides the bay, no train crosses, no lantern shines. Then line 9 launches the sonnet's VOLTA—its structural turn signaled by 'Yet look again'—reinterpreting unfinished steel as honest craft visible before pavement covers it. Finally, the tight rhyming couplet (lines 13–14) locks that insight into a memorable conclusion. Drama uses form with equal purpose: a SOLILOQUY leaves one character speaking private thoughts aloud alone onstage, letting the audience weigh inner doubt that public dialogue would hide.",
    guided: {
      prompt:
        "In the sonnet 'To an Unfinished Bridge', what exact structural job does line 9 ('Yet look again at every bolted beam—') perform?",
      choices: [
        "It marks the sonnet's volta (turn), pivoting from noticing what is missing across lines 1–8 to valuing what unfinished craft reveals in lines 9–12",
        "It introduces a brand-new setting in a distant city unrelated to the granite piers and northern bay",
        "It closes the poem's rhyme scheme early so the final two lines do not need to rhyme",
      ],
      correct: 0,
      hint: "Compare the focus of lines 1–8 ('empty air', 'No wheel', 'No lantern') against the sudden pivot introduced by 'Yet look again' at line 9.",
    },
    practice: {
      prompt:
        "How does the final rhyming couplet (lines 13–14: 'undone / won') contribute differently to the poem's meaning than the three preceding quatrains?",
      choices: [
        "It adds four more construction facts about ferries, rainstorms, and gravel beaches",
        "It reverses the volta completely and concludes that unfinished bridges should be dismantled",
        "Its paired punchy rhyme condenses the specific bridge imagery into a broad, epigrammatic lesson about valuing work still in progress",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each structural component of poetry or drama to the way its form builds meaning for readers and audiences.",
      pairs: [
        ["Quatrains 1–2 (lines 1–8 of the sonnet)", "Develop the opening observation of a gap and unfinished structure"],
        ["Volta at line 9 ('Yet look again at every bolted beam')", "Pivots the poem's perspective from absence to hidden beauty"],
        ["Closing couplet (lines 13–14, GG rhyme)", "Seals the speaker's insight in a crisp, memorable takeaway"],
        ["Dramatic soliloquy (character alone onstage)", "Exposes private conflict or motive concealed during public dialogue"],
      ],
    },
    check: {
      prompt:
        "Suppose a playwright wants the audience to see that a confident-sounding student council president secretly doubts whether she should resign, while keeping her rivals onstage unaware. Which dramatic form best achieves this meaning?",
      choices: [
        "A fast-paced crowd chant delivered in unison by twenty background actors",
        "A brief soliloquy delivered after the other characters exit, revealing her unspoken doubts directly to the audience",
        "A silent stage direction listing the exact height of the auditorium curtains",
      ],
      correct: 1,
    },
    reteach:
      "Never ask 'What is the form called?' without immediately asking 'What does that SHAPE make the reader feel or notice?' For a Shakespearean SONNET, map 4 + 4 + 4 + 2: the first two blocks set up a tension or image, line 9 flips the lens (the volta), and the final rhyming pair clicks the argument shut like a latch. For a dramatic SOLILOQUY, ask why the playwright cleared the stage first—because solitude unlocks honesty that dialogue with rivals would censor, creating dramatic tension when other characters walk back in.",
    transfer: {
      setting: "Middle-school theater director's notes",
      prompt:
        "In a one-act play about a disputed science trophy, Scene 1 shows Marco boldly insisting in group dialogue that his experiment worked flawlessly. In Scene 2, once the lab empties, Marco delivers a ten-line soliloquy staring at a smudged data notebook and admitting he skipped a control trial. How does shifting from dialogue to soliloquy build meaning?",
      choices: [
        "It confuses the audience by implying Marco completely forgot what he boasted to classmates in Scene 1",
        "It transforms the realistic school drama into a rhyming fourteen-line poem about lab equipment",
        "The structural shift exposes Marco's private guilt behind public bravado, raising suspense over whether he confesses",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two versions of the same idea: Version A is a flat paragraph stating 'Don't judge half-built projects too quickly because unfinished work shows effort.' Version B is the sonnet 'To an Unfinished Bridge' with eight lines lingering on empty steel, a line-9 turn, and a concluding rhyming couplet. Why does Version B's sonnet form add meaning Version A lacks?",
      choices: [
        "Lingering eight lines on empty steel before pivoting at line 9 and sealing insight in a couplet lets the form enact the shift from doubt to respect",
        "Version B adds deeper literary value strictly because fourteen rhyming lines always supply longer vocabulary words than a single prose sentence",
        "Sonnet structure deliberately hides the speaker's viewpoint so readers can never decide whether the unfinished bridge deserves praise or blame",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how a poem's or drama's form or structure (such as a sonnet's quatrains/volta/couplet or a soliloquy) actively builds meaning",
        notYet: "Names a poetic or dramatic form by surface features alone without explaining how that structure shapes perspective, tension, or meaning.",
        partly: "Identifies a structural part such as a couplet or soliloquy accurately, needing support to articulate how that section shifts or deepens the whole work's meaning.",
        yes: "Explains clearly how specific structural features of sonnets, poems, and dramas organize tension, pivot perspective, and generate meaning.",
      },
    },
  },

  "ccss.ela.7.rl.6": {
    materials:
      "Dual-Perspective Split Board (Narrator/Character A Lens | Shared Moment | Narrator/Character B Lens) and a dual-POV story excerpt",
    stimulus:
      "Two Sides of the Chess Clock\n[Nora's View]\nEight minutes left on my side of the digital clock, and Mateo still hadn't tapped his rook off e8. Every tick sounded like a judge's gavel. Last year I blundered a regional final on move thirty-one, so I rehearsed the Queen's Gambit defense until my fingertips knew every square cold. Across the green vinyl mat, Mateo leaned his chin on one fist and actually smiled at his stranded knight—probably mocking my cramped back rank before springing a trap.\n\n[Mateo's View]\nNora's pawn chain looked like a stone castle wall—solid, patient, almost impossible to crack. I grinned down at my clumsy knight stuck on the edge of the board; Coach always said knights on the rim are dim, and mine looked downright lost. Still, I spotted a wild sacrifice on f6 that might open a diagonal if I dared try it. Judging by Nora's laser-steady stare and clipped posture, she had already calculated five lines deeper than I could—I just hoped my weird idea would make the game interesting.",
    teach:
      "Authors often place two characters inside the exact same scene yet filter it through contrasting points of view so readers see how personality, history, and assumptions bend reality. Look at 'Two Sides of the Chess Clock': both Nora and Mateo stare at the exact same board and the exact same stranded knight. Through Nora's anxious, perfectionist lens—shaped by last year's regional blunder—the clock sounds like a 'judge's gavel' and Mateo's smile looks like arrogant 'mocking'. Switching to Mateo's curious, self-deprecating lens flips the entire scene upside down: he is actually laughing at his own 'clumsy knight', admires Nora's 'stone castle wall', and feels intimidated by her sharp calculation. Comparing how an author builds and plays rival perspectives against each other reveals irony and empathy neither single voice could show alone.",
    guided: {
      prompt:
        "How does contrasting Nora's view of Mateo's smile with Mateo's own internal thoughts develop dramatic irony in 'Two Sides of the Chess Clock'?",
      choices: [
        "Both players privately agree that Nora's pawn defense has already crumbled on move thirty-one and the match is effectively finished",
        "Readers see Nora misread Mateo's grin as hostile mocking after her past blunder, while Mateo is actually chuckling at his own awkward knight",
        "Readers learn that Mateo deliberately slowed the digital tournament clock whenever Nora glanced away from the green chess mat",
      ],
      correct: 1,
      hint: "Set Nora's phrase 'probably mocking my cramped back rank' right beside Mateo's actual reason for grinning at his knight.",
    },
    practice: {
      prompt:
        "Which textual details show how the author builds two distinct character voices—not just two opinions—across the paired perspectives?",
      choices: [
        "Nora's tense phrasing ('judge's gavel', 'cramped back rank') contrasts with Mateo's playful curiosity ('downright lost', 'wild sacrifice')",
        "Nora delivers her entire section through spoken tournament dialogue while Mateo narrates silently from a hallway bench outside",
        "Both characters repeat the exact same opening metaphors and formal chess jargon word for word from opposite sides of the table",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each shared detail from the chess match to how Nora's perspective and Mateo's perspective interpret it differently.",
      pairs: [
        ["Mateo's grin across the green mat", "Nora reads arrogance/mockery; Mateo laughs at his own stranded knight"],
        ["Nora's defensive pawn formation", "Nora feels cramped and guarded; Mateo admires a 'stone castle wall'"],
        ["Mateo's pause over rook and knight", "Nora dreads a rehearsed trap; Mateo weighs a risky experiment"],
        ["Nora's intense silence and posture", "Nora battles fear of blundering; Mateo assumes calm mastery"],
      ],
    },
    check: {
      prompt:
        "What would disappear from the reader's experience if the author told 'Two Sides of the Chess Clock' strictly from Nora's first-person point of view?",
      choices: [
        "Readers would never discover that Nora blundered a tense regional tournament final on move thirty-one last year",
        "Readers would lose every concrete clue identifying which competitive board game the two students are playing",
        "Readers might buy Nora's suspicion that Mateo is mocking her, missing his genuine respect and how anxiety bends his grin",
      ],
      correct: 2,
    },
    reteach:
      "To analyze contrasting points of view cleanly, build a Same-Event Split Mirror. In the narrow middle stripe, write ONE objective camera fact ('Mateo smiles at his knight'). On the left side, quote how Character A interprets that exact gesture AND note what past wound or goal colors their lens. On the right side, quote Character B's actual motive or diction. Comparing both sides of the mirror shows not just THAT two characters disagree, but HOW the author uses word choice, memory, and misinterpretation to make their viewpoints collide.",
    transfer: {
      setting: "Dual-narrator middle-grade novel",
      prompt:
        "In a novel alternating between older brother Kai and younger sister Lin during a power outage, Kai narrates the darkness as a stressful checklist of spoiled groceries and dead phone batteries, while Lin narrates the exact same blackout as a candlelit campout where everyone finally stops scrolling. What does juxtaposing these perspectives achieve?",
      choices: [
        "It demonstrates that the electrical outage struck two separate neighborhoods on completely different winter evenings",
        "It shows how Kai's protective duty and Lin's wish for unhurried family time give the exact same blackout opposite meanings",
        "It suggests that Lin secretly flipped the apartment circuit breaker herself to stop Kai from finishing his chores",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read these paired diary entries about the same seventh-grade group-project presentation: [Sam]: 'Devon grabbed the clicker halfway through slide four and rushed past my graph—classic spotlight stealing.' [Devon]: 'Sam froze staring at his shoe when slide four froze, and the timer hit two minutes left; I tapped the clicker to bridge the glitch before the class noticed—hope I didn't step on his toes.' Which analysis accurately explains how the author develops and contrasts these two points of view?",
      choices: [
        "Filtering one slide-four glitch through Sam's defensive suspicion and Devon's flustered rescue instinct contrasts intent against perception to reveal a misunderstanding",
        "The paired entries confirm that Devon deliberately skipped Sam's carefully prepared data graph because he wanted to claim sole credit from the teacher",
        "Both Sam and Devon leave the classroom sharing the exact same relaxed, upbeat impression of how smoothly slide four went during their presentation",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how an author develops and contrasts differing points of view of characters or narrators in a literary text",
        notYet: "Retells only one character's side or identifies first- versus third-person pronouns without analyzing how contrasting perspectives collide.",
        partly: "Notes that two characters feel differently about an event, needing support to link specific diction, motives, or misinterpretations to the author's craft.",
        yes: "Analyzes how diction, backstory, and contrasting perceptions build distinct character viewpoints and create irony, tension, or deeper understanding.",
      },
    },
  },

  "ccss.ela.7.rl.7": {
    materials:
      "Page-to-Screen Technique Matrix (Written Text Craft | Film/Stage/Audio Tools | Effect on Suspense & Meaning) and a paired mystery storyboard",
    stimulus:
      "Written Excerpt — 'The Attic Key':\n\"Jules hesitated on the top landing. Every reasonable part of her mind insisted the scratching behind the cedar trunk was just autumn wind loosening a shutter, yet her pulse hammered at her collar as she slid the cold brass key into the padlock.\"\n\nFilm Adaptation Storyboard Notes — Scene 14 ('The Attic Key', 00:48–01:16):\n[Shot 1 — High-Angle Wide Shot]: Camera looks steeply down from the attic rafters, making Jules appear small beneath a single swaying tungsten bulb that throws long jagged shadows.\n[Audio Layer]: Background score cuts out completely; sound designer boosts two isolated foley tracks—a slow metallic scrape behind the cedar trunk and loud steady breaths.\n[Shot 2 — Extreme Close-Up]: Frame tightens strictly onto Jules's trembling knuckles guiding the brass key into the padlock; no voiceover narration explains what she is thinking.",
    teach:
      "When a written story moves to film, stage, or audio, adapters do not merely copy prose—they translate interior words into medium-specific tools. Compare both versions of 'The Attic Key'. The WRITTEN TEXT has direct access to Jules's private thoughts: it lets us hear her rational argument ('just autumn wind loosening a shutter') battling her nervous pulse. The FILM ADAPTATION drops verbal narration completely and builds suspense through techniques unique to cinema: a high-angle wide shot makes her look vulnerable, a swaying bare bulb casts unstable shadows, cutting the musical score amplifies tiny scraping sounds, and an extreme close-up on trembling knuckles translates hidden fear visually. Weighing what each medium can and cannot do natively is the heart of RL.7.7.",
    guided: {
      prompt:
        "In the film adaptation of 'The Attic Key', how do the director and sound designer convey Jules's fear WITHOUT using the written story's sentence about her hammering pulse?",
      choices: [
        "They display a glowing banner across the screen stating that Jules is nervous about autumn shutters",
        "They instruct the actor to announce her heartbeat rate aloud to the empty attic before touching the lock",
        "They combine a vulnerability-inducing high-angle shot, swaying shadows, sudden musical silence, amplified breathing, and an extreme close-up on trembling knuckles",
      ],
      correct: 2,
      hint: "Look across Shot 1, Audio Layer, and Shot 2 to see which purely visual and sound choices replace the written narrator's access to inner thoughts.",
    },
    practice: {
      prompt:
        "What element of the WRITTEN excerpt is NOT directly expressed in the silent film storyboard sequence?",
      choices: [
        "The presence of a brass key, a cedar trunk, and a padlock inside the dim attic",
        "Jules's internal logical self-talk trying to convince herself the noise is merely autumn wind rattling a shutter",
        "The suspenseful mood right before Jules attempts to open the locked trunk",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each creative technique from 'The Attic Key' packet to its medium and exact storytelling effect.",
      pairs: [
        ["High-angle shot from attic rafters", "Film camera technique making character appear small and exposed"],
        ["Cutting background music to isolate scraping and breaths", "Audio/film sound technique sharpening claustrophobic tension"],
        ["Extreme close-up on trembling knuckles at the padlock", "Visual framing translating internal nerves without dialogue"],
        ["'Every reasonable part of her mind insisted it was autumn wind'", "Written narration revealing private logical self-talk directly"],
      ],
    },
    check: {
      prompt:
        "Why does cutting the background musical score entirely right before Shot 2 heighten suspense more effectively than blasting loud drums?",
      choices: [
        "Sudden silence removes predictable movie cues and forces viewers' ears onto the quiet scrape behind the trunk and Jules's unsteady breathing",
        "Film adaptations are prohibited from using musical instruments during indoor night scenes",
        "Cutting the score makes the attic scene feel comedic rather than suspenseful",
      ],
      correct: 0,
    },
    reteach:
      "When comparing print with film, stage, or audio, sort techniques into Medium Toolboxes instead of simply asking 'Which one was better?' Print's superpower is interior access—sliding seamlessly inside thoughts, memories, and exact metaphors. Film's toolbox runs on camera angles, lighting, framing, editing cuts, and layered sound/silence. Live stage leans on actor blocking, spatial proximity, live lighting shifts, and audience presence. Audio drama relies entirely on vocal pacing, spatial sound effects, and listener imagination. Naming ONE native tool from each version and comparing what it adds or leaves out guarantees Grade 7 rigor.",
    transfer: {
      setting: "Drama-club adaptation roundtable",
      prompt:
        "A short poem describes a runner's rising panic at the starting line through jagged broken line lengths and racing internal rhymes. An audio recording delivers the same poem over a faint accelerating heartbeat percussion track while the reader slows unexpectedly to a whisper on the final line. How does the audio version interpret the poem differently?",
      choices: [
        "The audio version erases the poem's central athletic tension by burying every spoken line underneath loud stadium cheers",
        "Both versions depend exclusively on printed visual punctuation marks to signal tension to the listening audience",
        "Print enacts panic through jagged line breaks, while audio layers a heartbeat pulse and whispered closing brake for sudden control",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two versions of a dramatic farewell scene at a train platform: In the written novel, three pages unpack the narrator's childhood memories of his uncle while the train idles silently. In the live staged adaptation, no childhood memories are spoken; instead, the actor stands frozen under a narrow cool spotlight downstage while ensemble travelers rush past in warm amber light, leaving a single unpacked suitcase center stage as the whistle fades. Which analysis weighs each medium's unique techniques accurately?",
      choices: [
        "The staged adaptation misunderstood the novel's core emotional farewell strictly because the director cut three pages of spoken childhood flashbacks",
        "The novel uses interior narration to trace emotional history, while live staging uses cool spotlighting, stillness against rushing travelers, and a lone suitcase to make isolation visible",
        "Live theater and written novels rely on identical storytelling techniques because stage spotlights and ensemble blocking work exactly like printed paragraphs",
      ],
      correct: 1,
      rubric: {
        what: "comparing a written literary work with its filmed, staged, or audio version and analyzing techniques unique to each medium",
        notYet: "Lists surface plot differences or personal taste without identifying medium-specific craft techniques such as lighting, framing, sound, or interior narration.",
        partly: "Identifies one film, audio, or stage choice accurately, needing guidance to compare how both the written and multimedia versions create meaning differently.",
        yes: "Evaluates medium-specific techniques across print and audio/film/stage adaptations, explaining clearly what each medium emphasizes, translates, or omits.",
      },
    },
  },

  "ccss.ela.7.rl.9": {
    materials:
      "History-vs.-Fiction Venn Ledger (Historical Fact Preserved | Fictional Character/Detail Invented | Historical Element Altered & Why) and paired 1893 Chicago texts",
    stimulus:
      "Passage A — Historical Fiction Excerpt ('High Above the Midway'):\nOn June 21, 1893, thirteen-year-old Clara—an apprentice messenger who carried warm steel rivets up the scaffolding for George Ferris's crew all spring—slipped into Car 12 just before the inaugural spin of the World's Fair Great Wheel. As the giant 264-foot ring rose above Chicago's shimmering White City, a sudden lakefront squall rattled the glass panes, plunging the fairgrounds into pitch blackness while terrified passengers clutched Clara's steady elbow until the wheel eased back to earth.\n\nPassage B — Historical Account ('George Ferris's Steel Triumph', Archival Summary):\nEngineered by George Washington Gale Ferris Jr. for Chicago's 1893 World's Columbian Exposition, the original Ferris Wheel stood 264 feet tall and carried thirty-six wooden passenger cars holding up to sixty people each. When the wheel officially opened to invited dignitaries and press on June 21, 1893, the afternoon weather was clear and festive, accompanied by a forty-piece band playing 'America' inside one car. Later that July, however, a fierce gale struck the Exposition, and the wheel rode out gusts exceeding 100 miles per hour without structural failure—silencing skeptics who had predicted collapse.",
    teach:
      "Historical fiction writers are neither inventing a fantasy planet nor filing a dry archival report—they stand with one foot in verifiable history and one foot in creative invention. Set Passage A beside Passage B to see ALL THREE moves RL.7.9 tracks: (1) WHAT FICTION BORROWS: the real date (June 21, 1893), real inventor (George Ferris), real 264-foot height, and real Chicago World's Fair setting anchor the story in authentic history. (2) WHAT FICTION INVENTS: Clara, a thirteen-year-old apprentice messenger in Car 12, is an imagined viewpoint character giving young readers an intimate human lens onto giant steel engineering. (3) WHAT FICTION ALTERS AND WHY: Passage A shifts July's real fierce gale backward onto opening day (June 21) and swaps festive band music for sudden pitch blackness—compressing two separate historical events into one dramatic scene to heighten suspense and test Clara's courage.",
    guided: {
      prompt:
        "Comparing Passage A and Passage B, how does the historical-fiction author deliberately ALTER the historical record of June 21, 1893, and for what narrative purpose?",
      choices: [
        "The author moves July's dramatic gale onto the sunny June 21 opening day to compress real engineering danger and opening-night excitement into a single suspenseful scene",
        "The author changes the Ferris Wheel's height from 264 feet to 50 feet so the setting feels safer for young characters",
        "The author relocates the 1893 World's Columbian Exposition from Chicago to Paris to avoid mentioning George Ferris",
      ],
      correct: 0,
      hint: "Compare the weather on June 21 in Passage B with what happens during Clara's June 21 ride in Passage A, and notice when the real storm actually occurred.",
    },
    practice: {
      prompt:
        "Which historical details does the writer of 'High Above the Midway' faithfully PRESERVE from the historical record?",
      choices: [
        "That Clara personally carried rivets up the scaffolding and calmed dignitaries during a blackout on June 21",
        "That a forty-piece band played 'America' inside Car 12 during a 100-mph June gale",
        "The authentic 1893 Chicago World's Fair setting, George Ferris's engineering leadership, the June 21 opening date, and the wheel's 264-foot height",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each element of 'High Above the Midway' according to how the historical-fiction author used, invented, or altered the historical record.",
      pairs: [
        ["June 21, 1893 launch in Chicago at 264 feet tall under George Ferris", "Preserved historical fact anchoring authentic setting"],
        ["Thirteen-year-old apprentice rivet-messenger Clara in Car 12", "Invented fictional character creating relatable youth perspective"],
        ["Placing July's storm on opening day June 21", "Altered timeline compressing two real events for dramatic suspense"],
        ["Omitting the forty-piece band playing 'America'", "Selective omission keeping focus tight on fear and steadiness"],
      ],
    },
    check: {
      prompt:
        "Why might a seventh-grade reader studying the 1893 World's Fair need BOTH Passage A and Passage B rather than treating Passage A as a primary historical source?",
      choices: [
        "Because Passage A proves George Ferris never actually constructed a 264-foot passenger wheel for Chicago's fair",
        "Because Passage A evokes the ride's human awe, while Passage B verifies true dates, weather, and chronology that fiction compressed",
        "Because archival historical summaries rarely preserve accurate engineering measurements, calendar dates, or storm records",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you compare a fictional portrayal with a historical account of the same period, sort every detail into three clean buckets: KEPT (verifiable dates, places, technology, and public figures), CREATED (imagined everyday protagonists, private dialogue, and sensory inner thoughts not recorded in archives), and BENT (compressed timelines, merged storms, or simplified conflicts). Then ask the Grade 7 gold question: 'WHY did the fiction writer bend that exact detail?' Usually the answer is storytelling craft—raising tension, focusing empathy through a young witness, or tightening pace—never careless ignorance, yet readers still rely on history to separate fact from dramatization.",
    transfer: {
      setting: "Social-studies and ELA paired seminar",
      prompt:
        "A historical novel about the 1869 completion of the Transcontinental Railroad invents two fictional teen telegraph clerks who ride on horseback to deliver the Golden Spike five minutes before the Promontory Summit ceremony, whereas historical records confirm the ceremonial spikes arrived safely days earlier by official railroad car. How does the novelist use and alter history?",
      choices: [
        "The novelist keeps the 1869 Promontory Summit milestone yet invents teen clerks and alters the spike's arrival to build personal suspense",
        "The novelist alters history by claiming that steam locomotives, steel rails, and western telegraph lines did not yet exist in 1869",
        "The historical archive and the novel match completely on how the ceremonial Golden Spike traveled to Utah before the celebration",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two short texts on the 1903 Wright Flyer: [Fiction]: 'Standing in shivering dusk on December 17, 1903, fictional fisherman's daughter Nora watches Orville Wright lift twelve seconds above Kitty Hawk dunes—and personally hands Wilbur a spare cedar strut she carved that morning to repair a cracked skid before flight four.' [History]: 'On the freezing morning of December 17, 1903, at Kill Devil Hills near Kitty Hawk, Orville flew 12 seconds on the first powered flight; five local lifesaving-station witnesses assisted the brothers across four flights, though the Flyer was severely damaged by a wind gust after the final 59-second flight and never repaired onscreen that day.' Which analysis thoroughly compares the fiction to the historical account?",
      choices: [
        "The fictional passage reproduces every factual detail of December 17, 1903 faithfully, including Nora carving a spare cedar strut for flight four",
        "The historical record contradicts the fiction completely by asserting that no powered Wright flight lasted twelve seconds near Kitty Hawk dunes",
        "The fiction keeps the date, Kitty Hawk setting, freezing air, and 12-second flight, yet shifts time to dusk, invents Nora, and alters repairs to give her a heroic role",
      ],
      correct: 2,
      rubric: {
        what: "comparing a fictional portrayal of a time, place, or character with a historical account of the same period to analyze how fiction uses or alters history",
        notYet: "Treats historical fiction as literal history or notes only that one text is 'made up' without identifying specific preserved, invented, or altered elements.",
        partly: "Spots one preserved fact or one fictional character accurately, needing support to explain why an author compressed timelines or altered details for narrative effect.",
        yes: "Distinguishes preserved historical facts, invented characters/dialogue, and deliberate historical alterations across paired texts and explains the fiction writer's craft purpose.",
      },
    },
  },
};
