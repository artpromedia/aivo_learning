/**
 * Wave 3 Grade 6 Reading & Language Arts skill lessons (`ela-g6`).
 *
 * Covers all 28 Grade 6 reading and language arts skills across vocabulary,
 * informational text, and literature. Every lesson delivers the full 7-phase
 * instructional arc with authentic middle-school passages (`stimulus`),
 * disciplinary reading models, concrete reference supports, self-paced access,
 * balanced assessment keys, and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (10 skills)
  // =========================================================================

  "ccss.ela.6.l.4": {
    materials:
      "three-tool Word-Solving Decision Card (Context Clues | Roots & Affixes | Reference Verification), sticky-note tabs, and an archaeology reading log",
    stimulus:
      "Cisterns of the Limestone Plateau\nOn Mexico's Yucatán Peninsula, ancient Maya engineers faced a six-month dry season with almost no surface rivers. Because porous limestone karst drains rainwater straight underground, builders carved bottle-shaped chambers called chultunes into bedrock and coated the interior walls with an impermeable lime plaster so precious monsoon water would not seep away. Archaeologists excavating these subterranean reservoirs still find polished ceramic jars resting on the plaster floor, confirming how families stored drinking water for months.",
    teach:
      "When Grade 6 texts introduce specialized or multiple-meaning words, strong readers select the right tool first and then verify their working definition with a second check. Start by scanning the word and its sentence: for 'impermeable', classical parts ('im-' = not, 'per-' = through, 'meare' = pass) combine with the clause 'so precious monsoon water would not seep away' to show it means blocking liquid from passing through. For a multiple-meaning word like 'reservoirs' or 'carved', sentence context locks in the archaeological sense rather than an unrelated everyday meaning. Whenever a technical term like 'karst' still feels partial after reading context, a quick check in a glossary or dictionary turns a rough guess into an exact definition.",
    guided: {
      prompt:
        "In 'Cisterns of the Limestone Plateau', which combination of strategies best determines and verifies the meaning of 'impermeable'?",
      choices: [
        "Pair 'im-' (not) with the root for 'pass through', then check against the clue that water cannot seep away",
        "Assume 'impermeable' means permanent and unbreakable because it starts with 'im-' and 'per-'",
        "Skip 'impermeable' and infer the plaster's quality solely from 'monsoon' at the sentence's end",
      ],
      correct: 0,
      hint: "Pair the prefix 'im-' (not) with the effect described right afterward: rainwater could not seep away through the plaster.",
    },
    practice: {
      prompt:
        "Read the final sentence of 'Cisterns of the Limestone Plateau'. Which multi-step plan best unlocks 'subterranean' before confirming it in a reference source?",
      choices: [
        "Treat 'subterranean' as a synonym for polished ceramic jars found inside the cisterns",
        "Combine Latin 'sub-' (under) and 'terra' (earth) with the earlier bedrock-carving clue",
        "Count the syllables in 'subterranean' and match its ending pattern against 'peninsula'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each target word from 'Cisterns of the Limestone Plateau' to the strongest word-solving sequence.",
      pairs: [
        [
          "impermeable ('im-' + 'not seep away')",
          "Decode prefix/root, then confirm with cause-effect context",
        ],
        [
          "karst (geological term for porous limestone terrain)",
          "Gather rough clue from 'porous limestone', then verify exact sense in a glossary",
        ],
        [
          "excavating ('ex-' + 'cav-' hollow out)",
          "Use Latin root for digging out, then verify against archaeologists finding buried jars",
        ],
        [
          "reservoirs (water-storage sense vs. metaphor for patience)",
          "Use sentence context about storing drinking water to pick the fitting sense",
        ],
      ],
    },
    check: {
      prompt:
        "A sixth grader reads the phrase 'porous limestone karst' and guesses 'karst' means 'any dry desert cliff'. How should the student check and refine that guess?",
      choices: [
        "Keep the desert-cliff guess because the opening sentence mentions a six-month dry season",
        "Skip 'karst' completely because recognizing 'porous limestone' explains everything needed",
        "Test the guess against the drainage clue and confirm the dissolved-limestone sense in a dictionary",
      ],
      correct: 2,
    },
    reteach:
      "Think of Grade 6 vocabulary problem-solving as a two-move check rather than a single lucky shot. Move 1 picks the fastest reliable entry point: slice recognizable Greek or Latin parts when prefixes and roots stand out, or read the sentence's overall logic when a familiar word is acting in a specialized sense. Move 2 audits your draft meaning: substitute your definition back into the sentence to test whether the logic holds, and open a dictionary or subject glossary whenever a technical boundary—like what separates 'karst' from ordinary rock—needs exact precision.",
    transfer: {
      setting: "Solar-observatory museum exhibit",
      prompt:
        "A planetarium panel reads: 'During a total eclipse, the moon blocks the sun's dazzling photosphere, allowing astronomers to study the faint outer corona.' You know 'photo-' means light and 'sphere' means globe, yet you are unsure whether 'corona' refers to a crater or an atmosphere. What is your strongest combined approach?",
      choices: [
        "Use 'faint outer' to infer an outer solar atmosphere, then verify the exact sense in the exhibit glossary",
        "Decide 'corona' names a shadowed moon crater because the sentence opens by mentioning the moon",
        "Substitute 'sunlight' for both 'photosphere' and 'corona' so you can finish without checking references",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this Grade 6 hydrology note: 'When spring snowmelt inundates the lowland floodplains, silt settles across the fields and replenishes soil minerals.' Which strategy sequence accurately resolves and verifies 'inundates'?",
      choices: [
        "Assume 'inundates' means freezes solid overnight because spring snowmelt begins cold in the mountains",
        "Pair Latin 'unda' (wave) with the floodplain silt clue for 'floods', then verify the verb in a dictionary",
        "Look up 'replenishes' first and assume 'inundates' shares that exact definition in the sentence",
      ],
      correct: 1,
      rubric: {
        what: "choosing among context clues, roots/affixes, and reference tools to determine and verify Grade 6 word meanings",
        notYet:
          "Relies on a single unverified hunch or surface spelling similarity without combining context, morphology, or a reference check.",
        partly:
          "Uses one accurate clue such as a prefix or surrounding sentence detail, needing a prompt to cross-check or refine the meaning with a second strategy.",
        yes: "Selects an effective opening strategy for an unfamiliar or multiple-meaning Grade 6 word and verifies or sharpens the definition through context or a reference tool.",
      },
    },
  },

  "ccss.ela.6.l.4a": {
    materials:
      "Sentence-Function Strip Cards (Subject | Action Verb | Modifier | Object), colored underline markers, and a dark-sky city ordinance brief",
    stimulus:
      "Turning Down the City Glow\nAcross growing suburbs, unshielded streetlights cast harsh glare upward, washing out constellations and confusing migrating songbirds. To curb this wasted skyglow, several towns now require fixtures that shield the bulb from above and diffuse warm amber light gently across sidewalks rather than blasting it into bedroom windows. Even a modest cap on billboard brightness can restore views of the Milky Way within a single season.",
    teach:
      "In Grade 6 reading, a word's position in a sentence and the grammatical job it performs are powerful meaning clues—especially when the same spelling works as more than one part of speech. Look at 'curb' in 'To curb this wasted skyglow': sitting right after 'to' and before a direct object ('this wasted skyglow'), 'curb' cannot mean a concrete sidewalk edge; it functions as an action verb meaning 'restrain or limit'. Similarly, 'shield' follows 'that' as a verb ('fixtures that shield the bulb'), pointing to the action of covering or protecting rather than a metal object. Checking overall sentence meaning alongside syntactic position keeps you from locking onto the wrong sense.",
    guided: {
      prompt:
        "In 'Turning Down the City Glow', how do position and grammatical function clarify the meaning of 'curb' in 'To curb this wasted skyglow'?",
      choices: [
        "Because 'curb' appears near 'sidewalks', it must name the concrete border lining suburban streets",
        "Sitting right after 'to' before 'this wasted skyglow' marks 'curb' as an action verb meaning to restrain",
        "Sitting near the clause opening marks 'curb' as an adjective describing bright suburban streetlights",
      ],
      correct: 1,
      hint: "Notice what comes immediately before ('To') and immediately after ('this wasted skyglow') to determine whether 'curb' names a thing or an action.",
    },
    practice: {
      prompt:
        "Examine the final sentence of 'Turning Down the City Glow': 'Even a modest cap on billboard brightness can restore views of the Milky Way.' How does the word's slot between 'a modest' and 'on billboard brightness' clarify 'cap'?",
      choices: [
        "It functions as an action verb meaning to screw a tight cover onto electrical panels",
        "It acts as an adverb explaining how carefully astronomers align telescopes at night",
        "It acts as a noun modified by 'modest', naming an upper limit placed on brightness",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each bold-role phrase from 'Turning Down the City Glow' to the grammatical function that unlocks its exact meaning.",
      pairs: [
        [
          "'cast' in 'unshielded streetlights cast harsh glare'",
          "Action verb meaning to project or throw light outward",
        ],
        [
          "'shield' in 'fixtures that shield the bulb'",
          "Action verb meaning to screen or cover from above",
        ],
        [
          "'diffuse' in 'and diffuse warm amber light gently'",
          "Action verb meaning to spread light softly over a wide area",
        ],
        [
          "'modest' in 'a modest cap on billboard brightness'",
          "Adjective describing a reasonable, not extreme, limit",
        ],
      ],
    },
    check: {
      prompt:
        "In the sentence 'fixtures that shield the bulb from above and diffuse warm amber light gently across sidewalks', why can 'diffuse' NOT mean 'wordy or unfocused' here?",
      choices: [
        "Paired with 'shield' before 'warm amber light', it acts as an action verb meaning to spread softly",
        "The word 'diffuse' is limited to science passages and never functions as an adjective",
        "The adjective 'amber' signals that the preceding verb must describe concrete street work",
      ],
      correct: 0,
    },
    reteach:
      "When a familiar-looking word makes a sentence feel strange, pause and map its job on a quick grammar track: Who is doing what to whom? Words right after 'a', 'an', 'the', or an adjective act as nouns ('a modest cap'). Words right after 'to' or paired with a subject and an object act as verbs ('to curb skyglow', 'fixtures diffuse light'). Once you pin down the part of speech from its slot in the clause, plug in the sentence's overall message—and the right meaning snaps cleanly into place.",
    transfer: {
      setting: "Youth civic-planning meeting",
      prompt:
        "A transit planner writes: 'To weather winter ice storms without canceling morning buses, the depot will house six electric snow-sweepers inside a heated bay.' Based on position and function, what do 'weather' and 'house' mean in this sentence?",
      choices: [
        "'Weather' names icy winter forecasts, and 'house' names the street address of a bus driver",
        "'Weather' acts as a verb meaning to endure safely, and 'house' acts as a verb meaning to shelter",
        "'Weather' acts as an adjective describing winter, and 'house' acts as a noun for a private home",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this oceanography note: 'Strong coastal currents channel cold, nutrient-rich water upward, fueling spring plankton blooms.' How do the word's slot and the overall sentence meaning explain 'channel'?",
      choices: [
        "Sitting after 'currents', 'channel' acts as a noun naming a television broadcast about oceans",
        "Sitting directly before 'cold', 'channel' acts as an adjective describing chilly currents",
        "Sitting between subject 'currents' and object 'water', 'channel' is a verb meaning to direct along a path",
      ],
      correct: 2,
      rubric: {
        what: "using a word's grammatical position, syntactic function, and overall sentence meaning as context clues",
        notYet:
          "Chooses an everyday noun or verb definition without checking the word's grammatical slot or role in the sentence.",
        partly:
          "Identifies the general meaning from the sentence topic, needing support to explain how the word's grammatical position confirms its part of speech.",
        yes: "Uses both syntactic position/function and overall sentence meaning to determine the exact contextual sense of an unfamiliar or multiple-meaning word.",
      },
    },
  },

  "ccss.ela.6.l.4b": {
    materials:
      "Greek & Latin Morpheme Matrix (Prefix | Root | Suffix), word-family web cards, and an ancient acoustics article",
    stimulus:
      "The Whispering Amphitheater of Epidaurus\nBuilt in Greece over two thousand years ago, the open-air theater of Epidaurus seats fourteen thousand spectators in semicircular limestone rows. Even from the topmost tier, an actor tearing a single sheet of paper onstage remains clearly audible to the entire audience. Acoustic engineers investigating this remarkable auditory clarity discovered that the corrugated stone benches act as natural filters, suppressing low background murmur so spoken dialogue carries without electronic amplification.",
    teach:
      "Grade 6 texts are packed with academic word families built from Greek and Latin roots and affixes. Notice how one Latin root—'aud-' (hear)—threads through three words in 'The Whispering Amphitheater of Epidaurus': 'audible' ('aud-' + '-ible' = able to be heard), 'audience' ('aud-' + '-ence' = a group gathered to listen), and 'auditory' ('aud-' + '-ory' = relating to hearing). Watch how suffixes shift each word's role: '-ible' forms an adjective about capability, '-ence' forms a noun, and '-ory' forms an adjective linking to a sense or system. Adding a prefix like 'in-' ('inaudible') flips the meaning to 'unable to be heard'. Spotting the shared root unlocks an entire family at once.",
    guided: {
      prompt:
        "In 'The Whispering Amphitheater of Epidaurus', how do the root 'aud-' and the suffixes '-ible' and '-ory' differentiate 'audible' from 'auditory'?",
      choices: [
        "'Audible' names semicircular limestone benches, while 'auditory' names a Greek playwright",
        "'Audible' means whispered from the back tier, while 'auditory' means silent without microphones",
        "'Audible' means able to be heard ('-ible'), whereas 'auditory' means relating to hearing ('-ory')",
      ],
      correct: 2,
      hint: "Both words share the Latin root 'aud-' (hear); look at how '-ible' (capable of being) differs from '-ory' (pertaining to).",
    },
    practice: {
      prompt:
        "The passage notes that the theater holds 'fourteen thousand spectators'. Using the Latin root 'spect-' (look/watch) and suffix '-or' (one who performs an action), what does 'spectators' literally signify, and which related word shares the same root?",
      choices: [
        "People who watch an event; linked to 'inspect' (look into closely)",
        "Stonecutters who carve semicircular benches; linked to 'spectrum' (a musical sound)",
        "Performers who project dialogue onstage; linked to 'respect' (to echo aloud)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Grade 6 academic word to the Greek or Latin root-and-affix breakdown that explains its meaning.",
      pairs: [
        [
          "inaudible ('in-' + 'aud-' + '-ible')",
          "Not able to be heard",
        ],
        [
          "semicircular ('semi-' + 'circ-' + '-ular')",
          "Shaped like half a ring or circle",
        ],
        [
          "construct ('con-' + 'struct-')",
          "Build or put parts together",
        ],
        [
          "contradict ('contra-' + 'dict-')",
          "Speak against or assert the opposite",
        ],
      ],
    },
    check: {
      prompt:
        "If an acoustic technician says a stage whisper became 'inaudible' once wind gusts swept across the hillside, which morpheme analysis explains the word?",
      choices: [
        "'in-' (inside) + 'aud-' (air) + '-ible' (full of) = filled with hillside air",
        "'in-' (not) + 'aud-' (hear) + '-ible' (able to be) = not able to be heard",
        "'in-' (toward) + 'aud-' (seat) + '-ible' (resembling) = like an inner row",
      ],
      correct: 1,
    },
    reteach:
      "Treat long academic words like interlocking building blocks instead of memorizing every word separately. First, underline the core root—such as 'aud-' (hear), 'spect-' (look), 'dict-' (say), 'struct-' (build), or 'port-' (carry)—to find the word's central topic. Second, check the prefix on the front ('in-' = not, 'semi-' = half, 'contra-' = against, 'tele-' = far) to see how direction or polarity shifts. Third, check the suffix on the end ('-ible/-able' = capable of, '-ory' = relating to, '-ion/-ence' = noun state) to nail down how the word works in the sentence.",
    transfer: {
      setting: "Middle-school science lab",
      prompt:
        "A biology lab handout directs students to 'record all visible changes before comparing microscopic structures'. How do the roots 'vis-' (see), 'micro-' (small), 'scop-' (look), and 'struct-' (build) clarify this instruction?",
      choices: [
        "Listen for faint equipment sounds in the lab before sketching exterior classroom walls",
        "Measure liquid weight in every beaker before warming glass slides over a lab burner",
        "Note changes seen directly before comparing tiny built parts viewed through a scope",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An ancient-history textbook states: 'Roman aqueducts transported mountain spring water across valleys so every public fountain stayed supplied.' Using Latin roots and prefixes ('aqua-', 'duct-', 'trans-', 'port-'), which breakdown accurately explains BOTH 'aqueducts' and 'transported'?",
      choices: [
        "'Aqueducts' are channels leading ('duct-') water ('aqua-'); 'transported' means carried ('port-') across ('trans-')",
        "'Aqueducts' are limestone statues guarding harbors, and 'transported' means evaporated into valley clouds",
        "'Aqueducts' are underground copper drains, and 'transported' means stored silently inside town wells",
      ],
      correct: 0,
      rubric: {
        what: "using Grade 6 Greek and Latin roots and affixes to determine meanings across word families",
        notYet:
          "Guesses meanings from partial sound-alikes without isolating the shared Greek or Latin root and affix meanings.",
        partly:
          "Identifies a familiar root such as 'aud-' or 'port-', needing guidance to combine prefix and suffix shifts into an exact definition.",
        yes: "Breaks unfamiliar Grade 6 words into prefixes, roots, and suffixes accurately and connects words across shared classical families.",
      },
    },
  },

  "ccss.ela.6.l.4c": {
    materials:
      "annotated Dictionary & Thesaurus Entry Cards (Pronunciation Key | Part of Speech | Numbered Senses | Usage Note) and a science-magazine draft",
    stimulus:
      "Reference Excerpt Panel\n1. minute\n   • min·ute (MIN-it) n. 1. Sixty seconds; one sixtieth of an hour. 2. An official written note of a meeting (usually pl. minutes).\n   • mi·nute (my-NOOT) adj. Extremely small; paying close attention to tiny details.\n2. harbor\n   • har·bor (HAR-ber) n. A sheltered body of water where ships anchor safely.\n   • har·bor (HAR-ber) v. 1. To give shelter or refuge to. 2. To hold a thought or feeling in the mind over time (e.g., harbor a doubt).\n3. Thesaurus note for 'thrifty': economical, frugal, sparing. Usage note: 'stingy' implies an unwillingness to share and carries a negative tone.",
    teach:
      "Dictionaries and thesauruses do far more than hand out a single quick definition—they resolve pronunciation, part of speech, exact numbered sense, and tone before a misunderstanding creeps into your reading or writing. Look at the Reference Excerpt Panel: 'minute' is spelled identically in both entries, yet pronunciation and part of speech separate 'MIN-it' (a noun for sixty seconds) from 'my-NOOT' (an adjective meaning extremely small). Similarly, when a sixth grader reads 'Even after the trial run succeeded, the engineer continued to harbor one doubt', checking the verb entries under 'harbor'—not the noun definition about ships—leads straight to sense 2: holding a feeling in mind over time. A thesaurus then helps you weigh synonyms carefully using usage notes rather than swapping words blindly.",
    guided: {
      prompt:
        "A science article says: 'The geologist examined minute fractures along the sandstone rim.' Using the Reference Excerpt Panel, which pronunciation and entry match this sentence?",
      choices: [
        "Pronounced 'my-NOOT', adj.: extremely small fractures along the rim",
        "Pronounced 'MIN-it', noun (sense 1): fractures lasting sixty seconds each",
        "Pronounced 'MIN-it', plural noun (sense 2): official written meeting notes about sandstone",
      ],
      correct: 0,
      hint: "Look at the word right after 'minute' ('fractures'): does 'minute' name a unit of time here or describe the size of the cracks?",
    },
    practice: {
      prompt:
        "Read this sentence from a historical essay: 'Coastal caves along the cove helped fishermen harbor stray dinghies during sudden autumn squalls.' Which entry from the Reference Excerpt Panel fits best?",
      choices: [
        "harbor (n.): a sheltered body of water where ships anchor safely",
        "harbor (v., sense 2): to hold a lingering feeling or doubt in mind",
        "harbor (v., sense 1): to give physical shelter or refuge to small boats",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Grade 6 reading or writing question to the specific reference feature that resolves it most directly.",
      pairs: [
        [
          "Is 'conduct' pronounced KON-dukt or kon-DUKT in 'conduct an experiment'?",
          "Dictionary pronunciation guide & stress marks",
        ],
        [
          "Does 'harbor' act as a place or an action in 'harbor a lingering doubt'?",
          "Dictionary part-of-speech label & numbered verb senses",
        ],
        [
          "Which synonym for 'thrifty' praises careful budgeting without sounding rude?",
          "Thesaurus synonym list paired with a usage note",
        ],
        [
          "What specialized biology sense of 'culture' fits 'grow a bacterial culture'?",
          "Dictionary subject-labeled definition (Biol.)",
        ],
      ],
    },
    check: {
      prompt:
        "A student uses a digital thesaurus to replace 'economical' in the sentence 'Our club chose an economical bus route' and clicks 'stingy' from the list. Using the Reference Excerpt Panel, what should the student recognize?",
      choices: [
        "'Stingy' works cleanly because any synonym printed inside the same thesaurus box shares identical tone and register",
        "The usage note warns 'stingy' sounds critical and ungenerous, so 'economical' or 'thrifty' fits better",
        "A thesaurus places antonyms at the bottom of each entry, proving 'stingy' actually means overly expensive",
      ],
      correct: 1,
    },
    reteach:
      "When you open a print or digital reference entry, run a three-point check instead of grabbing the very first line you see. First, verify the part-of-speech tag ('n.', 'v.', 'adj.') so your definition matches the word's job in the sentence. Second, scan the pronunciation key and stress capitalization ('MIN-it' vs. 'my-NOOT', 'KON-dukt' vs. 'kon-DUKT') whenever one spelling carries two different words. Third, read through ALL numbered senses—and any thesaurus usage notes—until the example phrase matches the context and tone of your passage.",
    transfer: {
      setting: "School debate prep room",
      prompt:
        "During debate practice, a partner reads aloud: 'The committee praised her novel approach to composting cafeteria waste' and wonders if 'novel' means a long fictional book. Which dictionary check clears up the confusion?",
      choices: [
        "Reading only the first noun entry to confirm the student committee published a book about cafeteria composting",
        "Opening a thesaurus to replace 'cafeteria' with a more formal synonym without verifying 'novel' at all",
        "Checking the adjective entry for 'novel' ('new or original'), matching its slot before 'approach'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at these dictionary snippets for 'project': (1) proj·ect (PRAH-jekt) n. A planned piece of work. (2) pro·ject (pruh-JEKT) v. 1. To estimate future trends from data. 2. To throw a voice or image forward. In the sentence 'Meteorologists project a five-inch rainfall surplus this April', which reference match is exact?",
      choices: [
        "pro·ject (pruh-JEKT), verb, sense 1: to estimate or forecast future trends from data",
        "proj·ect (PRAH-jekt), noun: a planned science poster about April rainfall",
        "pro·ject (pruh-JEKT), verb, sense 2: to cast a bright weather slide onto a screen",
      ],
      correct: 0,
      rubric: {
        what: "consulting dictionary and thesaurus features to determine exact pronunciation, part of speech, sense, and nuance",
        notYet:
          "Selects the first listed definition or thesaurus synonym automatically without checking part of speech, pronunciation, or numbered senses.",
        partly:
          "Finds a plausible definition in a reference entry, needing a cue to verify part-of-speech alignment, stress pronunciation, or tone notes.",
        yes: "Uses dictionary pronunciation guides, part-of-speech labels, numbered senses, and thesaurus usage notes to verify exact word meaning and fit.",
      },
    },
  },

  "ccss.ela.6.l.4d": {
    materials:
      "Draft-and-Verify Word Log (Initial Guess | Context Test | Dictionary Verification | Revised Meaning) and a coastal-ecology field note",
    stimulus:
      "Field Notes: Red Mangrove Nurseries\nAlong tropical estuaries where river freshwater meets ocean tides, red mangroves drop pencil-shaped seed pods called propagules straight into the brackish current. Because each pod is buoyant, it can drift on salty water for months until its lower tip snags on a mudflat and sends down arching prop roots. Biologists refer to these tangled underwater root mazes as coastal nurseries because juvenile snapper and crabs shelter inside them away from larger open-sea predators.",
    teach:
      "First guesses are great starting points—not final verdicts. Middle-school texts often use familiar everyday words in unexpected scientific or figurative ways, creating 'false friend' traps if you never verify your initial hunch. Look at 'nurseries' and 'prop' in 'Field Notes: Red Mangrove Nurseries': a hasty reader might picture a hospital room for human babies or a stage item used in a school play. Testing those draft guesses against the sentence immediately rings an alarm: underwater root mazes sheltering young snapper and crabs require the ecological sense of 'nursery' (a protected habitat where young organisms grow), and 'prop roots' must mean sturdy supporting struts—confirmed in a dictionary as 'to support or keep from falling'.",
    guided: {
      prompt:
        "A student first guesses that 'prop' in 'arching prop roots' means a plastic object held by an actor onstage. How does verifying that guess against context and a dictionary correct it?",
      choices: [
        "The nearby mention of drifting pods confirms that tropical theaters stage outdoor plays along estuary mudflats",
        "Plugging in 'stage item' clashes with context; a dictionary confirms 'prop' means a sturdy support",
        "Because 'prop' is a short everyday word, its primary theater meaning stays unchanged across science passages",
      ],
      correct: 1,
      hint: "Substitute 'theater object' into 'sends down arching ___ roots'—does that make biological sense for a tree standing in shifting mud?",
    },
    practice: {
      prompt:
        "While reading 'Field Notes: Red Mangrove Nurseries', a sixth grader initially guesses that 'buoyant' means 'heavy enough to sink straight into the mud'. Which verification test disproves that draft guess immediately?",
      choices: [
        "The very next clause—'drift on salty water for months'—shows it floats, which a dictionary confirms",
        "Checking the spelling shows 'buoyant' contains three consecutive vowels, proving it measures mudflat depth",
        "Re-reading the title 'Red Mangrove Nurseries' shows that all seed pods bury themselves under ocean tides",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each student's preliminary guess from the mangrove field note to the verification outcome that tests it honestly.",
      pairs: [
        [
          "Guess: 'brackish' means icy cold water",
          "Revised after context check: mixed freshwater and salty tidewater",
        ],
        [
          "Guess: 'buoyant' means able to float on water",
          "Confirmed by context ('drift for months') and dictionary",
        ],
        [
          "Guess: 'nurseries' means indoor greenhouses with flower pots",
          "Refined after context check: protected underwater habitats for juvenile sea life",
        ],
        [
          "Guess: 'juvenile' means young and not yet full-grown",
          "Confirmed by contrast with 'larger open-sea predators'",
        ],
      ],
    },
    check: {
      prompt:
        "Why is substituting your preliminary meaning directly back into the original sentence an essential verification habit?",
      choices: [
        "It replaces dictionaries and subject glossaries permanently across every middle-school reading unit",
        "It trims complex academic clauses into shorter phrases so readers can move past technical paragraphs",
        "It exposes right away whether your draft guess fits both the grammar and logic of the sentence",
      ],
      correct: 2,
    },
    reteach:
      "Treat your first idea of a word's meaning like a pencil sketch—useful, quick, and ready to be erased or sharpened. Run the two-step Verify Habit on every tricky word: Step 1 (Plug-In Test): swap your draft definition right into the sentence and read the whole sentence aloud. Does the cause, contrast, or biology still hold together? Step 2 (Reference Audit): if the plug-in sounds clunky or fuzzy—as when 'hospital baby room' clashes with 'underwater root mazes'—check the dictionary's secondary senses until both the grammar and facts align seamlessly.",
    transfer: {
      setting: "Earth-science textbook chapter",
      prompt:
        "A textbook states: 'Because continental plates creep at only a few centimeters per year, stress builds silently along a locked fault until the rock fractures.' A student initially thinks 'fault' means 'someone's moral mistake'. What should the student do next?",
      choices: [
        "Test 'moral mistake' in context, catch the clash, and verify the crust-fracture sense in a glossary",
        "Retain 'moral mistake' because earth-science textbooks frequently blame earthquake damage on careless builders",
        "Delete the phrase 'locked fault' from study notes and copy only the plate speed measured in centimeters",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this music-history snippet: 'The composer's austere symphony stripped away brass fanfares, relying instead on a single unaccompanied cello line.' A reader initially guesses 'austere' means 'bright and festive'. Which verification sequence reaches the accurate meaning?",
      choices: [
        "Keep 'bright and festive' because famous orchestral symphonies are typically performed in grand, brightly lit concert halls",
        "Test it against 'stripped away brass fanfares', catch the clash, and confirm 'plain and stark' in a dictionary",
        "Assume 'austere' refers to Australian folk traditions because the opening five letters closely resemble that country's name",
      ],
      correct: 1,
      rubric: {
        what: "treating preliminary word meanings as hypotheses and verifying or revising them via context and dictionaries",
        notYet:
          "Sticks with a mismatched initial guess even when surrounding sentence details clearly contradict it.",
        partly:
          "Notices when a first guess feels awkward in context, needing a prompt to test a revised definition against the text or a dictionary.",
        yes: "Actively tests initial word-meaning guesses by substituting them into context and verifies or revises them using textual logic and dictionary checks.",
      },
    },
  },

  "ccss.ela.6.l.5": {
    materials:
      "Three-Layer Meaning Lens Card (Figurative Image | Word Relationship | Connotative Shade) and a marshland nature vignette",
    stimulus:
      "Dusk Over Cordgrass Marsh\nAs autumn twilight crept across the tidal flats, brittle cordgrass leaned toward the creek as if trading quiet secrets with the receding water. Herons stood motionless along the bank—stalks of patience waiting for minnows darting through the shallows. Where a careless visitor might call the mudflats dreary and barren, coastal ecologists celebrate the thriving estuary: a vital nursery whose dark peat traps carbon and cushions neighboring towns against storm surge.",
    teach:
      "Middle-school writers rarely use words as plain labels; they layer figurative language, deliberate word relationships, and connotative shades to steer how a reader pictures and feels about a subject. Notice all three layers working together in 'Dusk Over Cordgrass Marsh'. First, figurative language turns the marsh alive: twilight 'crept' and cordgrass 'leaned... as if trading quiet secrets' (personification), while motionless herons become 'stalks of patience' (metaphor). Second, word relationships deepen meaning: 'estuary' connects to 'tidal flats', 'cordgrass', and 'peat' as whole-to-parts, while 'traps carbon / cushions storm surge' establishes cause and effect. Third, connotation pivots the perspective: 'dreary and barren' dismisses the flats, whereas 'thriving' and 'vital' honor their ecological power.",
    guided: {
      prompt:
        "In 'Dusk Over Cordgrass Marsh', what effect is created by pairing the words 'dreary and barren' against 'thriving' and 'vital'?",
      choices: [
        "It proves coastal ecologists and casual visitors are observing the marsh during two different winter and summer seasons",
        "It presents four neutral scientific measurements of tidal depth and plant height along the muddy creek bank",
        "It contrasts negative and positive connotations to show how knowledge shifts a viewer's view of the marsh",
      ],
      correct: 2,
      hint: "Compare how a reader feels about a landscape described as 'dreary and barren' versus one called 'thriving' and 'vital'.",
    },
    practice: {
      prompt:
        "In the second sentence, the author calls the waiting herons 'stalks of patience'. Which layer of word meaning is operating here, and what does it reveal?",
      choices: [
        "A literal botany definition explaining how wading birds sprout green stems along muddy tidal creeks",
        "A metaphor linking the birds' slender, still stance to marsh reeds to highlight calm focus",
        "A cause-and-effect relationship explaining why minnows dart through the shallows during autumn twilight",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each phrase from 'Dusk Over Cordgrass Marsh' into the specific layer of word meaning it demonstrates.",
      pairs: [
        [
          "'cordgrass leaned... as if trading quiet secrets'",
          "Figurative language (personification)",
        ],
        [
          "'herons... stalks of patience'",
          "Figurative language (metaphor)",
        ],
        [
          "'estuary' linked with 'tidal flats', 'creek', and 'peat'",
          "Word relationship (whole to parts)",
        ],
        [
          "'dreary and barren' vs. 'thriving' and 'vital'",
          "Connotation nuance (emotional attitude)",
        ],
      ],
    },
    check: {
      prompt:
        "If the author replaced 'twilight crept across the tidal flats' with 'sunset ended over the tidal flats', what layer of meaning would be lost?",
      choices: [
        "The quiet, stealthy personification that makes evening feel hushed and gradual rather than abrupt",
        "The geographic clue showing the scene sits beside coastal water rather than a dry mountain",
        "The whole-to-part link connecting dark marsh peat to neighboring towns along the creek",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing a rich Grade 6 passage, put on three separate lenses one at a time. Lens 1 (Figurative): spot images that cannot be taken literally—objects acting human or two unlike things fused in a metaphor—and ask what mood or picture they create. Lens 2 (Relationships): notice how vocabulary clusters connect—parts inside a whole, causes triggering effects, or items inside a category. Lens 3 (Connotation): compare the author's chosen word against a neutral synonym to hear whether the writer is nudging you toward admiration, skepticism, warmth, or caution.",
    transfer: {
      setting: "Documentary film review",
      prompt:
        "A student critic writes: 'The camera lingers over the rusted shipyards until the cranes seem to mourn their vanished crews; though some call the waterfront an eyesore, the film reveals a resilient neighborhood.' Which analysis captures BOTH the figurative image and the connotative contrast?",
      choices: [
        "The harbor cranes are literally malfunctioning machines, while 'eyesore' and 'resilient' express identical neutral attitudes",
        "Personifying cranes as mourning sets a solemn mood, while 'eyesore' vs. 'resilient' shifts respect to the neighborhood",
        "The critic pairs 'camera' and 'crews' in a literal item-to-category analogy without relying on figurative tone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short narrative passage: 'Inside the attic, dust motes waltzed through a narrow shaft of noon light while Grandfather's cracked leather satchel sat guarding decades of letters. My cousin dismissed the clutter as junk, yet Mom handled every bundle as an heirloom.' Which statement accurately interprets all meaning layers present?",
      choices: [
        "'Waltzed' and 'guarding' describe literal jobs inside the attic, while 'junk' and 'heirloom' prove both family members value the letters identically",
        "The paragraph relies entirely on neutral inventory terms for household storage without figurative imagery, lexical ties, or emotional shades",
        "Personification ('waltzed', 'guarding') adds quiet reverence, 'attic' links to 'satchel/letters', and 'junk' vs. 'heirloom' contrasts dismissal with value",
      ],
      correct: 2,
      rubric: {
        what: "interpreting figurative language, word relationships, and connotative nuances operating together in a text",
        notYet:
          "Reads figurative phrases literally or treats emotionally loaded synonyms as interchangeable neutral labels.",
        partly:
          "Explains one layer accurately, such as a metaphor or positive connotation, needing a cue to connect the remaining meaning layers in the passage.",
        yes: "Accurately interprets figurative expressions, lexical relationships, and subtle connotative contrasts and explains how they shape a text's meaning.",
      },
    },
  },

  "ccss.ela.6.l.5a": {
    materials:
      "Figure-of-Speech Decoder Cards (Literal Image | Human Trait / Comparison | Contextual Effect) and a prairie-storm prose poem",
    stimulus:
      "Before the Squall Hits Grain Bin Nine\nAll afternoon the prairie wind rifled through dry wheat stalks, restless as an impatient courier hunting for a lost message. Across the gravel road, the old tin grain elevator shouldered the bruising purple dusk, its weathered roof groaning under the first sudden gusts. Down in the creek bed, willow branches bowed low in surrender just before the sky cracked open and hammered the tin with silver nails.",
    teach:
      "Figures of speech—especially personification, vivid metaphor, and simile—compress rich sensory detail and emotional tension into just a few words. To interpret personification accurately in context, ask two questions: (1) What non-human thing is given a human action, body part, or feeling? (2) What real physical look, sound, or atmosphere in the scene does that comparison capture? In 'Before the Squall Hits Grain Bin Nine', saying the grain elevator 'shouldered the bruising purple dusk' and its roof 'groaned' does not mean the building has bones or emotions; it captures how massive, sturdy, and strained the metal tower looks and sounds as heavy storm clouds press over it.",
    guided: {
      prompt:
        "In 'Before the Squall Hits Grain Bin Nine', what does the personification 'the prairie wind rifled through dry wheat stalks' convey in context?",
      choices: [
        "Gusts rustle searchingly through the stalks like someone flipping through papers",
        "A farmer walks steadily down the gravel road carrying an antique rifle before dusk falls",
        "The dry wheat stalks stand completely motionless because the prairie air has grown calm",
      ],
      correct: 0,
      hint: "Think about what 'rifled' means when a person rummages urgently through a drawer—then connect that action to dry wheat stalks in rising gusts.",
    },
    practice: {
      prompt:
        "Look closely at the closing image: 'the sky cracked open and hammered the tin with silver nails.' What actual weather event is the author portraying through this metaphor?",
      choices: [
        "Carpenters climbing onto the elevator roof to repair loose siding during a drizzle",
        "Sharp, heavy rain or hail suddenly pelting the metal roof with loud metallic force",
        "Sunlight breaking gently through thin morning clouds over a quiet wheat pasture",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each figure of speech from 'Before the Squall Hits Grain Bin Nine' to the concrete scene detail it conveys.",
      pairs: [
        [
          "'elevator shouldered the bruising purple dusk'",
          "The tall structure stands solidly beneath dark, heavy storm clouds",
        ],
        [
          "'weathered roof groaning under the first sudden gusts'",
          "Old metal sheets creak and vibrate loudly as wind hits them",
        ],
        [
          "'willow branches bowed low in surrender'",
          "Flexible limbs bend deeply downward under the force of the squall",
        ],
        [
          "'restless as an impatient courier'",
          "Shifting gusts dart back and forth unpredictably before the storm breaks",
        ],
      ],
    },
    check: {
      prompt:
        "Why does describing the twilight clouds as 'bruising purple dusk' add more to the passage than simply writing 'dark clouds'?",
      choices: [
        "It reports the exact afternoon temperature drop recorded on a rural weather-station thermometer",
        "It reassures readers that the high storm front will drift past without dropping rain on the wheat",
        "'Bruising' links deep purple color to physical force, signaling a fierce, heavy storm",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a sentence gives a storm, building, river, or machine human feelings or actions, run a three-step translation. Step 1: Spot the human verb or trait ('groaning', 'bowed in surrender', 'rifled'). Step 2: Picture the real physical world underneath—creaking tin, bending willow boughs, gusting wind. Step 3: Name the mood or tension the image adds (foreboding, tenderness, exhaustion, awe). You never stop at labeling 'personification'—the real skill is translating what that figure makes the reader see and hear inside the context.",
    transfer: {
      setting: "Regional poetry anthology",
      prompt:
        "A poem about an autumn harbor reads: 'October frost nibbled the edges of the pier while fog draped a gray wool coat over every silent trawler.' What do these two figures of speech reveal about the harbor morning?",
      choices: [
        "Cold ice creeps lightly along the wooden boards while thick gray fog hides every silent boat from view",
        "Small harbor animals gnaw damp wooden pilings while crews hang heavy coats along the dock",
        "Crisp autumn sunlight dries the wet wooden pier so fishermen can repaint every trawler",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this excerpt from a middle-school short story: 'After three hours of power outage, the refrigerator sighed into silence, and the kitchen clock's frozen hands refused to budge as shadows pooled across the linoleum.' Which interpretation accurately explains the figurative language in context?",
      choices: [
        "The narrator thinks broken kitchen appliances are literally holding a stubborn argument in the dark",
        "Personifying the refrigerator and clock intensifies how eerie, stalled, and quiet the dark kitchen feels",
        "The scene gives a literal engineering report on how residential power outages affect household wiring",
      ],
      correct: 1,
      rubric: {
        what: "interpreting figures of speech such as personification and metaphor in literary context",
        notYet:
          "Interprets figurative phrases literally or labels a device without explaining what physical detail or mood it communicates.",
        partly:
          "Recognizes that a phrase is non-literal and gives a general gist, needing support to connect the figure's specific imagery to the surrounding scene.",
        yes: "Accurately translates personification and other figures of speech into the physical scene and mood they create in context.",
      },
    },
  },

  "ccss.ela.6.l.5b": {
    materials:
      "Word-Relationship Bridge Cards (Cause -> Effect | Part -> Whole | Item -> Category) and an earth-and-life science comparison chart",
    stimulus:
      "Volcanic Islands from Scratch\nWhen magma rises through an oceanic fissure and erupts underwater, rapid cooling causes lava to solidify into jagged basalt—one of the most common types of igneous rock on Earth. Over centuries, relentless ocean friction weathers rock edges into black sand. Even a seemingly bare lava field holds hidden structure: windblown spores land in tiny crevices, sprouting ferns whose fronds unfurl above delicate rootlets, while obsidian—a glassy volcanic mineral—glints beside pumice along the rim.",
    teach:
      "Words do not live in isolation inside a paragraph; they lock together through logical relationships that sharpen both words at once. Three foundational Grade 6 relationships are: (1) Cause-and-Effect, where one word triggers or results from another ('rapid cooling' -> 'solidify', 'friction' -> 'weathers'); (2) Part-to-Whole, where one word names a component inside a larger structure ('fronds' and 'rootlets' -> 'fern', 'stanza' -> 'poem'); and (3) Item-to-Category, where a specific example belongs inside a broader class ('basalt' -> 'igneous rock', 'obsidian' -> 'volcanic mineral'). Mapping the exact bridge between two words clarifies an unfamiliar term using its known partner.",
    guided: {
      prompt:
        "In 'Volcanic Islands from Scratch', how does the relationship between 'basalt' and 'igneous rock' help you understand 'basalt'?",
      choices: [
        "A cause-and-effect link showing that jagged basalt melts surrounding igneous rock back into hot magma",
        "An item-to-category link placing basalt as one specific example inside igneous rocks",
        "A part-to-whole link showing that basalt is one small leafy layer sprouting across volcanic ferns",
      ],
      correct: 1,
      hint: "Notice the phrasing 'basalt—one of the most common types of igneous rock': which word is the specific item and which is the larger group?",
    },
    practice: {
      prompt:
        "Look at the clause 'sprouting ferns whose fronds unfurl above delicate rootlets'. Which word relationship unlocks 'fronds' even if you have never met the term before?",
      choices: [
        "Cause-and-effect: unfurling fronds trigger volcanic fissures and rapid cooling along the crater rim",
        "Item-to-category: volcanic ferns are one glassy type of dark mineral grouped under the class of fronds",
        "Part-to-whole: fronds are leafy parts of the whole fern, paired alongside its rootlets",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each word pair from 'Volcanic Islands from Scratch' and middle-school study into the exact lexical relationship linking the two words.",
      pairs: [
        ["rapid cooling : solidify", "Cause-and-effect relationship"],
        ["frond : fern", "Part-to-whole relationship"],
        ["obsidian : volcanic mineral", "Item-to-category relationship"],
        ["ocean friction : erosion", "Cause-and-effect relationship"],
      ],
    },
    check: {
      prompt:
        "Complete this Grade 6 verbal analogy using the same relationship type shown in 'frond : fern' -> 'stanza : _____'.",
      choices: [
        "poem (a stanza is a part of a whole poem, like frond to fern)",
        "rhyme (a stanza directly causes every written poem to rhyme at the end)",
        "novel (a stanza is a broad category containing every type of long story)",
      ],
      correct: 0,
    },
    reteach:
      "When two words appear linked in a sentence or analogy, build a short 'bridge sentence' between them to expose their exact relationship. Try three test bridges: '___ causes ___' (cause-effect: drought causes parched soil); '___ is a part of ___' (part-whole: a piston is a part of an engine); '___ is a type of ___' (item-category: a salamander is a type of amphibian). Whichever bridge sentence rings completely true tells you immediately how the known word defines the unfamiliar partner.",
    transfer: {
      setting: "Orchestra rehearsal program",
      prompt:
        "A concert program reads: 'Because the timpani—a tuned percussion instrument—anchors the finale, a worn calfskin head can muffle resonance across the hall.' Which two word relationships appear in this sentence?",
      choices: [
        "Part-to-whole ('timpani' is a structural section of 'hall') and item-to-category ('muffle' is one type of 'worn')",
        "Item-to-category ('timpani' : percussion instrument) and cause-and-effect ('worn head' -> muffled resonance)",
        "Cause-and-effect ('timpani' causes 'percussion') and part-to-whole ('resonance' is a wooden drumstick)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine these three paired examples from a sixth-grade study sheet: (A) 'drought : withered', (B) 'canyon : landform', (C) 'lens : microscope'. Which matching accurately identifies all three word relationships?",
      choices: [
        "(A) Part-to-whole, (B) Cause-and-effect, (C) Item-to-category",
        "(A) Item-to-category, (B) Part-to-whole, (C) Cause-and-effect",
        "(A) Cause-and-effect, (B) Item-to-category, (C) Part-to-whole",
      ],
      correct: 2,
      rubric: {
        what: "identifying and applying cause-effect, part-whole, and item-category word relationships to deepen understanding",
        notYet:
          "Matches words by loose surface topic without distinguishing cause-effect, part-whole, or item-category links.",
        partly:
          "Identifies one relationship type accurately, needing support to test bridge sentences across mixed analogies.",
        yes: "Distinguishes cause-effect, part-whole, and item-category relationships reliably and uses each bridge to clarify unfamiliar terms.",
      },
    },
  },

  "ccss.ela.6.l.5c": {
    materials:
      "Connotation Spectrum Line (Negative <--- Neutral ---> Positive), word-shade tiles, and a school-fundraiser editorial pair",
    stimulus:
      "Two Profiles of the Same Club Treasurer\nProfile A (Club Newsletter): 'As robotics treasurer, Elena proved remarkably thrifty and economical. By repairing salvaged wheel mounts and comparing suppliers before ordering parts, she kept our tournament budget unwasteful without cutting corners on safety.'\nProfile B (Rival Blog Comment): 'Elena's approach felt downright stingy. She spent weeks scrimping over every pack of screws, refusing to authorize extra decals even though our rival squad bought custom jerseys.'",
    teach:
      "Words can share nearly the exact same dictionary definition (denotation) while radiating totally different emotional attitudes (connotation). Compare the five budget-related words in 'Two Profiles of the Same Club Treasurer': 'thrifty', 'economical', 'unwasteful', 'scrimping', and 'stingy' all point to spending very little money. Yet 'thrifty' and 'economical' admire smart, responsible planning; 'unwasteful' leans neutral-to-favorable by focusing on avoiding excess; 'scrimping' suggests tight, anxious pinching; and 'stingy' criticizes someone as selfishly unwilling to spend or share. Noticing these connotative shades exposes an author's hidden attitude—and lets you pick words that say exactly what you mean.",
    guided: {
      prompt:
        "In 'Two Profiles of the Same Club Treasurer', why do both profiles describe the same budgeting actions yet leave opposite impressions of Elena?",
      choices: [
        "Profile A reports on a regional robotics tournament while Profile B describes a completely separate sports league",
        "Profile A sticks exclusively to engineering jargon while Profile B relies on figurative personification throughout",
        "Both describe careful spending, yet Profile A uses positive connotations ('thrifty') and Profile B uses negative ones ('stingy')",
      ],
      correct: 2,
      hint: "List the words each writer chooses for saving money, and notice which words sound like praise versus criticism.",
    },
    practice: {
      prompt:
        "Suppose a neutral school-board auditor wants to summarize Elena's budget work without praising or blaming her. Which revision maintains the most neutral connotation?",
      choices: [
        "Elena kept team spending low by repairing wheel mounts and comparing supplier prices.",
        "Elena acted absurdly stingy with club funds and obsessed over pinching every single spare dollar.",
        "Elena displayed brilliant, heroic thriftiness that put every other club's wasteful habits to shame.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each word from these Grade 6 synonym clusters onto the connotative attitude it typically carries.",
      pairs: [
        ["'economical' (spending wisely)", "Favorable / admiring connotation"],
        ["'stingy' (refusing to spend generously)", "Critical / negative connotation"],
        ["'inquisitive' (eager to learn)", "Favorable / admiring connotation"],
        ["'nosy' (prying into others' business)", "Critical / negative connotation"],
      ],
    },
    check: {
      prompt:
        "How does the connotation of 'scrimping' differ from 'economical' when describing a family's grocery habits?",
      choices: [
        "'Scrimping' suggests splurging freely on luxury snacks, whereas 'economical' means skipping healthy produce",
        "'Economical' implies smart value, whereas 'scrimping' implies cutting back tightly from worry",
        "Both words carry the exact same tone and swap seamlessly in formal writing without shifting meaning",
      ],
      correct: 1,
    },
    reteach:
      "Place near-synonyms along a three-zone emotional thermometer: Admiring (positive), Matter-of-Fact (neutral), and Critical (negative). Take the shared dictionary core first—for example, 'holding firm to an idea'. Then sort the shades: 'determined' warms up with admiration, 'persistent' sits near the balanced middle, and 'stubborn' cools toward criticism. Whenever you read a profile, speech, or review, circle the emotional words and ask: What neutral word could the writer have used instead, and why did they tilt the thermometer?",
    transfer: {
      setting: "Neighborhood architecture article",
      prompt:
        "Two residents describe the same 1920s brick library. Resident 1 calls it 'a vintage landmark with cozy reading nooks'; Resident 2 calls it 'an outdated pile with cramped corners'. What distinguishes the two descriptions?",
      choices: [
        "Resident 1 is reviewing a newly opened glass library tower, whereas Resident 2 is describing an old parking garage",
        "Both residents cite official building square footage using strictly neutral, emotion-free architectural terminology",
        "Both note age and small rooms, yet 'vintage/cozy' sounds admiring while 'outdated/cramped' sounds critical",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A sixth grader is revising a biography of a young inventor and wants to admire her confidence when pitching ideas to adult engineers. Which word choice matches that intended positive connotation without tilting into criticism?",
      choices: [
        "Use 'assertive' (confident and clear) instead of critical terms like 'pushy' or 'bossy'",
        "Use 'pushy' because it shares the exact dictionary core of 'confident' while sounding far bolder",
        "Use 'timid' because formal middle-school biographies avoid words tied to speaking up confidently",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing connotative shades among words sharing similar denotations",
        notYet:
          "Treats words with shared dictionary definitions as interchangeable without noticing positive, neutral, or negative emotional associations.",
        partly:
          "Identifies obvious positive versus negative words, needing support to explain the shared denotation or subtle middle shades like 'scrimping' vs. 'economical'.",
        yes: "Distinguishes fine connotative differences among near-synonyms accurately and explains how each shade shifts tone or perspective.",
      },
    },
  },

  "ccss.ela.6.l.6": {
    materials:
      "Academic & Domain Vocabulary Collector Sheet (Word | Tier 2 vs. Tier 3 | Precision Meaning | Own Sentence) and a watershed-civics brief",
    stimulus:
      "Greening the Mill Creek Watershed\nAfter heavy summer storms flooded downtown basements three years in a row, city engineers studied the surrounding watershed—the entire land area that channels rainwater into Mill Creek. Their data revealed a clear discrepancy between grassy park blocks, where permeable soil absorbed runoff, and paved lots that sent torrents straight into storm drains. To corroborate the computer model, student volunteers measured puddle depth after four rainstorms. Based on those findings, the council drafted a sustainable drainage ordinance requiring new parking lots to include rain gardens as a mandatory design criterion.",
    teach:
      "Grade 6 readers grow faster when they actively collect two high-leverage word groups: general academic (Tier 2) words that unlock reasoning across EVERY subject ('discrepancy', 'corroborate', 'criterion', 'sustainable'), and domain-specific (Tier 3) terms essential to a particular topic ('watershed', 'permeable', 'ordinance'). Rather than memorizing long lists of random words, ask: Which term carries the central logic of this passage? Here, understanding 'discrepancy' (an unexpected mismatch between two sets of facts) and 'corroborate' (confirm with independent evidence) lets you read and write sharply in science, history, and ELA alike.",
    guided: {
      prompt:
        "In 'Greening the Mill Creek Watershed', which pair correctly pairs a Tier 2 cross-subject academic word with its exact contextual meaning?",
      choices: [
        "'corroborate' — to confirm or back up an earlier finding using fresh independent evidence",
        "'corroborate' — to install wide concrete storm drains beneath paved downtown streets",
        "'discrepancy' — a heavy summer downpour that floods neighborhood basements",
      ],
      correct: 0,
      hint: "Look at what the student volunteers did with their puddle measurements in relation to the engineers' computer model.",
    },
    practice: {
      prompt:
        "A sixth grader wants to explain why the city added rain gardens to its building rules using precise vocabulary from the brief. Which sentence uses BOTH 'criterion' and 'permeable' accurately?",
      choices: [
        "The city council voted to make heavy summer rainfall a permeable law while banning every criterion in town.",
        "The downtown rain gardens converted flooded basement blocks into a dry discrepancy over three wet summers.",
        "Adding permeable soil beds that soak up rain became a required design criterion for parking lots.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each essential word from 'Greening the Mill Creek Watershed' into either cross-subject academic vocabulary (Tier 2) or subject-specific domain vocabulary (Tier 3).",
      pairs: [
        [
          "corroborate (confirm with evidence across science, history, or ELA)",
          "Cross-subject academic vocabulary (Tier 2)",
        ],
        [
          "discrepancy (mismatch between two claims or datasets)",
          "Cross-subject academic vocabulary (Tier 2)",
        ],
        [
          "watershed (land area draining into a specific creek or river)",
          "Domain-specific geography/science term (Tier 3)",
        ],
        [
          "ordinance (local municipal law passed by a city council)",
          "Domain-specific civics term (Tier 3)",
        ],
      ],
    },
    check: {
      prompt:
        "When reading an unfamiliar Grade 6 history chapter, which criterion best guides deciding whether to record a new word in your vocabulary collector?",
      choices: [
        "Copy down only short one-syllable words you already spell effortlessly in writing",
        "Prioritize words that unlock the chapter's core ideas or recur across academic subjects",
        "Ignore every academic word unless the textbook prints it bold in the back glossary",
      ],
      correct: 1,
    },
    reteach:
      "Think of building Grade 6 vocabulary like packing a trail toolkit rather than hauling rocks. Every time you finish an article, pick two 'load-bearing' words—one cross-subject academic verb or noun (like 'corroborate', 'evaluate', 'discrepancy', or 'criterion') and one topic-essential term (like 'watershed' or 'ordinance'). Write a short plain-English definition, note one partner word it connects to, and test it in a sentence about a DIFFERENT subject (for instance, using 'corroborate' in a history paragraph). Using a collected word in a new context locks it into permanent command.",
    transfer: {
      setting: "History primary-source seminar",
      prompt:
        "In social studies, two 1849 Gold Rush diaries give conflicting dates for when a ferry began crossing the river, so your group checks a town newspaper ledger. Which academic terms from your vocabulary toolkit express this move most precisely?",
      choices: [
        "Use 'watershed' for the mismatched diary dates and 'permeable' for consulting the old newspaper ledger",
        "Use 'ordinance' for the conflicting journal entries and 'rain garden' for verifying the river ferry date",
        "Use 'discrepancy' for the date mismatch and 'corroborate' for confirming via the newspaper ledger",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student is drafting a science conclusion about solar-oven trials and wants to upgrade the vague sentence: 'Our second thermometer proved the first weird difference was real, so we made foil angle a must-have rule.' Which revision uses Grade 6 academic vocabulary with complete precision?",
      choices: [
        "Our second thermometer corroborated the discrepancy, so we made reflector angle a key design criterion.",
        "Our second thermometer permeable the watershed in trial one, so we passed a sustainable foil ordinance.",
        "Our second thermometer rejected every criterion in trial one, so we deleted all corroboration from the lab chart.",
      ],
      correct: 0,
      rubric: {
        what: "acquiring, selecting, and accurately applying Grade 6 general academic and domain-specific vocabulary",
        notYet:
          "Uses vague everyday phrasing or inserts academic vocabulary into sentences where the word's meaning or grammar mismatches.",
        partly:
          "Recognizes the meaning of Grade 6 academic or domain terms in context, needing support to deploy them accurately in a new subject or sentence.",
        yes: "Deliberately gathers high-utility academic and domain terms and uses them accurately to sharpen comprehension and expression across subjects.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (9 skills)
  // =========================================================================

  "ccss.ela.6.ri.1": {
    materials:
      "Two-Column Evidence T-Chart (Explicit Fact Stated | Text-Backed Inference & Citation), highlighter strips, and a NASA space-history brief",
    stimulus:
      "Checking the Machine by Hand\nIn February 1962, NASA prepared to launch astronaut John Glenn aboard Friendship 7 on the first American orbital flight. For the first time, ground controllers relied on an electronic IBM mainframe to calculate the spacecraft's return trajectory from orbit. Early electronic computers, however, occasionally dropped signals or misread punch cards. Before strapping into the capsule, Glenn asked engineers to have mathematician Katherine Johnson—who had spent years computing flight paths by hand at Langley Research Center—verify the computer's numbers. 'If she says they're good,' Glenn told colleagues, 'then I'm ready to go.' Johnson spent a day and a half working through the equations on a mechanical desk calculator; her figures matched the mainframe's output, and the mission lifted off.",
    teach:
      "Citing textual evidence in Grade 6 informational reading means matching an exact detail from the passage to either an explicit statement (something printed right on the page) or an inference (a logical conclusion you build by connecting text clues). Notice the difference in 'Checking the Machine by Hand': the passage explicitly states that NASA used an electronic IBM mainframe to compute the return trajectory and that Johnson checked the equations on a mechanical desk calculator over a day and a half. What about an inference? The text never writes the exact words 'Glenn trusted Johnson's accuracy more than the unproven mainframe,' yet quoting his remark ('If she says they're good, then I'm ready to go') alongside the note that early computers 'occasionally dropped signals' solidly proves that inference.",
    guided: {
      prompt:
        "Which textual evidence from 'Checking the Machine by Hand' most directly supports the inference that early electronic computers had not yet earned full trust from astronauts?",
      choices: [
        "The opening date noting that NASA scheduled Friendship 7 for a February 1962 launch from Cape Canaveral",
        "Early mainframes 'dropped signals' and Glenn asked Johnson to verify their numbers before launch",
        "The statement that Friendship 7 marked the first American orbital flight piloted by a solo astronaut",
      ],
      correct: 1,
      hint: "Look for two specific details: one explaining a flaw in early mainframes and another showing what Glenn requested before boarding.",
    },
    practice: {
      prompt:
        "Which statement is directly stated in 'Checking the Machine by Hand' rather than inferred between the lines?",
      choices: [
        "Katherine Johnson worked through the trajectory equations on a mechanical calculator for a day and a half.",
        "Katherine Johnson preferred mechanical desk calculators over electronic IBM mainframes throughout her Langley career.",
        "John Glenn personally oversaw mathematical training for the Langley Research Center staff prior to February 1962.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each claim about 'Checking the Machine by Hand' as an explicit fact, a text-backed inference, or an unsupported claim.",
      pairs: [
        [
          "NASA used an IBM mainframe to calculate Friendship 7's return path.",
          "Explicit fact directly stated in the text",
        ],
        [
          "Glenn placed exceptional professional confidence in Johnson's mathematical precision.",
          "Logical inference supported by text clues",
        ],
        [
          "Manual verification required sustained concentration rather than an instant glance.",
          "Logical inference supported by text clues",
        ],
        [
          "Johnson redesigned the heat shield on Friendship 7 before launch.",
          "Unsupported claim absent from the text",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes this inference: 'Johnson's reputation for accuracy was already well established before February 1962.' Which citation from the passage best backs up that analytical claim?",
      choices: [
        "Citing that the orbital launch proceeded once her desk-calculator equations matched the electronic mainframe",
        "Citing that NASA ground controllers decided to test an electronic IBM computer for the very first time",
        "Citing her years computing flight paths at Langley and Glenn's direct request for her check",
      ],
      correct: 2,
    },
    reteach:
      "Strong informational analysis never floats in midair—it sits on two solid legs: your claim and the exact line of text holding it up. Use the Claim + Quote + Link frame: first state whether you are confirming an explicit fact or drawing an inference; next point to the exact phrase or number in the passage; finally explain in one plain sentence how that quote proves your point. Watch out for 'outside-knowledge drift'—even a true historical fact does not count as textual evidence unless this specific passage actually provides it.",
    transfer: {
      setting: "Science museum archaeology plaque",
      prompt:
        "An exhibit plaque states: 'Excavations at Pompeii uncovered over thirty commercial bakeries, each equipped with volcanic-stone rotary mills and brick ovens still holding carbonized round loaves stamped with the baker's seal.' Which inference is best supported by this plaque's exact evidence?",
      choices: [
        "Commercial baking was an organized Pompeii trade where bakers marked loaves to identify their shop",
        "Pompeii households stopped cooking all grain meals inside private kitchens once brick bakeries opened",
        "Every volcanic-stone rotary mill in Pompeii had to be shipped across Europe from northern Britain",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short aviation note: 'During her 1932 solo transatlantic crossing, Amelia Earhart flew through blinding ice storms with a leaking fuel manifold and a broken altimeter, yet landed safely in a Northern Ireland pasture.' Which analytical response cites textual evidence accurately to support an inference?",
      choices: [
        "Earhart mapped out that exact Northern Ireland pasture before takeoff, proved by the phrase 'solo transatlantic crossing'.",
        "Earhart showed strong crisis skill, backed by landing safely despite ice storms, a leaking manifold, and a broken altimeter.",
        "Earhart carried spare electronic backup gauges in her cockpit, which prevented the winter ice storm from affecting navigation.",
      ],
      correct: 1,
      rubric: {
        what: "citing exact informational text evidence to support both explicit statements and logical inferences",
        notYet:
          "Offers general opinions or unstated outside facts without quoting or referencing concrete details from the passage.",
        partly:
          "Identifies a relevant detail from the text, needing a prompt to connect the evidence clearly to an inference rather than repeating a surface fact.",
        yes: "Distinguishes explicit facts from inferences and cites exact, relevant textual details that thoroughly substantiate the analysis.",
      },
    },
  },

  "ccss.ela.6.ri.10": {
    materials:
      "Complex Nonfiction Reading Companion (Chunking Brackets | Syntax Unpacker | Shift Tracker) and a Grade 6–8 literary nonfiction essay excerpt",
    stimulus:
      "From 'The Cartographer of Tide Pools' (Literary Nonfiction Essay)\nAt first glance, the basalt shelf exposed by low tide looks like a barren sidewalk scrubbed gray by winter surf. Kneel for three minutes, however, and an entire architecture surfaces from the wet crevices: emerald sea anemones clenched like cautious fists, ochre sea stars wedged beneath ledges, and hermit crabs trading borrowed shells along inch-deep canyons. Marine naturalist Rachel Carson once observed that the edge of the sea belongs neither wholly to land nor wholly to ocean; it is a restless borderland where survival hinges on holding fast. Whenever I rise from those pools with cold knees and salt-crusted sleeves, the dry road back to town seems curiously simplified—as though human maps mistake smoothness for richness.",
    teach:
      "Grades 6–8 literary nonfiction—such as personal essays, speeches, and narrative science writing—asks readers to navigate layered prose where concrete scene-setting merges into reflection and central ideas. Three habits unlock this complexity without losing the thread: (1) track pivot signals like 'however' and 'Whenever I rise' that shift the essay from surface appearance to close observation to personal takeaway; (2) unpack long descriptive sentences by finding the core subject and verb ('an entire architecture surfaces') before folding in the list of details; and (3) notice how literary touches—like calling anemones 'cautious fists' or citing Rachel Carson—serve an informational point about noticing overlooked ecological richness.",
    guided: {
      prompt:
        "In 'The Cartographer of Tide Pools', how does the pivot word 'however' in sentence 2 guide a reader through the essay's opening shift?",
      choices: [
        "It marks a transition from reporting winter surf conditions to listing walking directions back toward town",
        "It alerts readers that the writer is about to challenge Rachel Carson's view of coastal borderlands",
        "It pivots from a hasty 'barren' glance to the rich ecosystem uncovered by patient watching",
      ],
      correct: 2,
      hint: "Compare what the basalt shelf looks like in sentence 1 ('barren sidewalk') with what appears once the observer kneels in sentence 2.",
    },
    practice: {
      prompt:
        "Read the complex closing sentence of 'The Cartographer of Tide Pools': 'the dry road back to town seems curiously simplified—as though human maps mistake smoothness for richness.' What insight is the essayist expressing?",
      choices: [
        "Paved coastal highways back to town are frequently printed with incorrect mileage numbers on paper tourist maps",
        "Attending closely to rugged tide pools makes neat human spaces feel flat, showing richness hides in rough detail",
        "Coastal towns should smooth over jagged basalt ledges so visitors can inspect marine wildlife with dry sleeves",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each structural element inside 'The Cartographer of Tide Pools' to the comprehension move that unpacks it.",
      pairs: [
        [
          "'an entire architecture surfaces' followed by three marine examples",
          "Locate the core clause first, then link the colon list as vivid proof",
        ],
        [
          "Reference to marine naturalist Rachel Carson",
          "Connect an expert voice to deepen the essay's idea of a restless borderland",
        ],
        [
          "'anemones clenched like cautious fists'",
          "Translate figurative imagery into physical behavior at low tide",
        ],
        [
          "'Whenever I rise... the dry road... seems curiously simplified'",
          "Read the concluding reflection to synthesize the essay's overarching message",
        ],
      ],
    },
    check: {
      prompt:
        "Why does the essayist weave Rachel Carson's observation about a 'restless borderland where survival hinges on holding fast' right after listing anemones, sea stars, and hermit crabs?",
      choices: [
        "To connect the crevice creatures just observed to a wider ecological view of coastal life",
        "To redirect the essay away from basalt tide pools toward a biography of twentieth-century nature writers",
        "To argue that hermit crabs and sea stars adapt easily to dry roads after leaving coastal pools",
      ],
      correct: 0,
    },
    reteach:
      "When a middle-school nonfiction essay packs long sentences, quotations, and metaphors into a single paragraph, slow down and read in three deliberate passes instead of rushing past dense syntax. Pass 1: Bracket the essay's movement—Opening Scene -> Pivotal Evidence -> Concluding Reflection. Pass 2: In any sentence longer than twenty words, underline the main 'who/what does what' core before reattaching modifying phrases. Pass 3: Ask why a real-world essayist mixed poetic imagery with scientific facts—the bridge between the two almost always reveals the text's deepest idea.",
    transfer: {
      setting: "Middle-school civics speech archive",
      prompt:
        "A student reading a 1960s conservation speech hits a long, dense sentence packed with semicolons and a metaphor comparing rivers to 'unclaimed arteries of a shared continent'. Which comprehension strategy best supports understanding this Grade 6–8 literary nonfiction passage?",
      choices: [
        "Skip past the dense semicolon clauses entirely and rely strictly on the speech's title and delivery date",
        "Split the sentence at its semicolons, unpack 'arteries' as shared flow, and link it to conservation",
        "Count how many semicolons appear inside the paragraph without tying the river metaphor to the speaker's point",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this literary nonfiction excerpt: 'A beehive in July hums like an idling engine, yet inside that apparent blur of wings operates an exacting democracy: scout bees dance compass angles on wax comb until the swarm reaches consensus on a new hollow oak.' Which synthesis demonstrates thorough Grade 6–8 comprehension?",
      choices: [
        "The excerpt explains why summer honeybee swarms frequently abandon hollow oak trees to nest near idling engines.",
        "The excerpt strings together unrelated backyard insect observations without connecting sound imagery to colony behavior.",
        "The writer shifts from chaotic sound ('idling engine') to organized group consensus ('exacting democracy') via scout dances.",
      ],
      correct: 2,
      rubric: {
        what: "comprehending Grades 6–8 literary nonfiction by unpacking complex syntax, tracking textual shifts, and synthesizing central insights",
        notYet:
          "Stalls on dense sentences or pulls an isolated literal detail without connecting scene, figurative phrasing, and overarching idea.",
        partly:
          "Grasps the general topic of a literary nonfiction excerpt, needing guidance to unpack a complex closing reflection or explain a quotation's role.",
        yes: "Independently unpacks layered Grades 6–8 literary nonfiction syntax, tracks shifts from observation to reflection, and synthesizes the author's core insight.",
      },
    },
  },

  "ccss.ela.6.ri.2": {
    materials:
      "Central-Idea Pyramid (Central Idea Apex | Key Supporting Details Base) and an Objective Summary Filter (Facts Only — Zero Opinions)",
    stimulus:
      "Cooling a Megacity with Vertical Forests\nDensely packed glass towers and dark asphalt trap heat inside tropical cities, creating 'urban heat islands' that can run several degrees hotter than nearby countryside. Singapore tackled this problem by weaving plant life directly into its skyline. Along Marina Bay, eighteen towering steel-and-concrete frames known as Supertrees—standing up to sixteen stories tall—support more than 160,000 living ferns, orchids, and climbing vines. Their wide canopies shade walkways below, collect rainwater for irrigation, and house photovoltaic solar panels that power evening lighting. Meanwhile, municipal rules encourage apartment developers to replace lost ground-level greenery with rooftop gardens and planted sky-terraces, lowering local air temperatures and trimming building air-conditioning demand.",
    teach:
      "Determining a central idea and crafting an objective summary are twin Grade 6 nonfiction skills. First, find the central idea by asking: What single overarching claim do ALL the major details in 'Cooling a Megacity with Vertical Forests' serve? Not merely 'Singapore has pretty orchids' (too narrow) and not 'Cities are hot' (misses the solution), but: Singapore reduces urban heat by integrating vertical plant structures and green building designs directly into its dense skyline. Second, write an objective summary by distilling the central idea and key supporting facts in your own neutral words—leaving out personal judgments ('amazing', 'boring', 'best city on Earth') and unnecessary trivia.",
    guided: {
      prompt:
        "Which statement captures the central idea of 'Cooling a Megacity with Vertical Forests' and links it to the passage's key supporting details?",
      choices: [
        "Singapore cools its urban heat island by weaving vertical Supertrees and rooftop gardens directly into its skyline.",
        "Tropical orchids and climbing vines consistently grow faster on steel frames than inside natural rainforests.",
        "Dense cities must demolish glass towers and asphalt streets because solar panels cannot power evening lights.",
      ],
      correct: 0,
      hint: "Look for a statement wide enough to cover BOTH the Supertrees along Marina Bay AND the municipal rooftop-garden rules.",
    },
    practice: {
      prompt:
        "Three sixth graders wrote one-sentence summaries of 'Cooling a Megacity with Vertical Forests'. Which summary stays completely objective and free of personal opinions or judgments?",
      choices: [
        "Singapore built the coolest vertical gardens on Earth, proving every careless mayor should immediately imitate Marina Bay.",
        "To curb urban heat, Singapore uses plant-covered Supertrees and rooftop sky-terraces that shade streets and cut cooling demand.",
        "Glass skyscrapers are ugly concrete ovens, so I think Singapore made an inspiring choice when covering steel frames with lush ferns.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each sentence drafted about 'Cooling a Megacity with Vertical Forests' into the category that fits it accurately.",
      pairs: [
        [
          "Singapore integrates vertical plantings and rooftop greenery to cool its dense urban skyline.",
          "Central idea of the passage",
        ],
        [
          "Eighteen Supertree frames support over 160,000 plants and hold solar panels for lighting.",
          "Key supporting detail",
        ],
        [
          "Municipal building policies encourage sky-terraces that lower air-conditioning demand.",
          "Key supporting detail",
        ],
        [
          "Every visitor will agree that Marina Bay is far more breathtaking than boring concrete cities.",
          "Personal opinion / judgment (omit from summary)",
        ],
      ],
    },
    check: {
      prompt:
        "Why does the detail about Supertrees collecting rainwater and housing solar panels strengthen the passage's central idea?",
      choices: [
        "It confirms Singapore experiences severe year-round drought and cannot irrigate ground-level parks naturally",
        "It shifts the passage's focus from urban heat reduction toward comparing tourist admission fees at Marina Bay",
        "It shows the vertical towers work as functional environmental engineering rather than mere decoration",
      ],
      correct: 2,
    },
    reteach:
      "Test every central idea and summary with two quick filters: the Umbrella Filter and the Neutral-Reporter Filter. Under the Umbrella Filter, check that your central idea covers every paragraph or major cluster of details (both the Supertrees AND the rooftop policies, not just one). Under the Neutral-Reporter Filter, scan your summary for judgment adjectives ('awesome', 'terrible', 'foolish', 'should') or first-person commentary ('I think', 'in my view') and strip every one out until only crisp, accurate, text-based facts remain.",
    transfer: {
      setting: "School environmental club newsletter",
      prompt:
        "An article explains how Rotterdam built sunken 'water squares' that double as basketball courts during dry weather and temporary stormwater basins during heavy cloudbursts, preventing neighborhood flooding. Which summary is both accurate and strictly objective?",
      choices: [
        "Rotterdam controls storm flooding with sunken plazas that act as dry-weather courts and temporary flood basins.",
        "Rotterdam's brilliant engineers created the smartest plaza design in modern urban history, shaming cities that ignore it.",
        "Outdoor basketball courts across several European neighborhoods frequently collect autumn rainwater and disrupt evening games.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short history note: 'During the 1930s Dust Bowl, severe drought and deep plowing stripped prairie grasses that once anchored Great Plains topsoil, sending towering dust storms across miles of farmland. In response, the Soil Conservation Service planted millions of windbreak trees and promoted contour plowing to hold soil in place.' Which objective summary accurately captures the central idea and key details?",
      choices: [
        "Plains farmers made reckless mistakes during the 1930s, so I believe planting windbreak trees was a heroic rescue effort.",
        "After drought and deep plowing sparked Dust Bowl erosion, federal programs used tree windbreaks and contour plowing to hold soil.",
        "Native prairie grasses naturally grow taller than young windbreak trees, and federal conservation offices opened during the 1930s.",
      ],
      correct: 1,
      rubric: {
        what: "determining an informational text's central idea, tracing how details convey it, and writing an objective, opinion-free summary",
        notYet:
          "Focuses on a single minor detail or inserts personal opinions and evaluative judgments into the summary.",
        partly:
          "Identifies the overall topic accurately, needing support to connect multiple key details or remove subtle opinion phrasing from the summary.",
        yes: "States a precise central idea supported by key textual details and summarizes the informational text cleanly without personal opinions or judgments.",
      },
    },
  },

  "ccss.ela.6.ri.3": {
    materials:
      "Idea-Development Tracker (Introduced How? | Illustrated With What? | Elaborated How?) and a biographical profile of Wangari Maathai",
    stimulus:
      "One Seedling at a Time: Wangari Maathai's Green Belt\nWhen biologist Wangari Maathai returned to rural Kenya in the late 1960s after studying abroad, she barely recognized the hillside streams of her childhood. Where fig trees had once shaded clear springs, bare red gullies spilled mud after every rain, and village women walked miles farther each week just to gather cooking firewood. Rather than waiting for distant agencies to solve the crisis, Maathai proposed a deceptively simple remedy: plant trees. In 1977 she founded the Green Belt Movement, starting with seven seedlings placed in a Nairobi park. To scale the effort, she trained rural women as 'foresters without diplomas,' paying small stipends for every sapling that survived three months in community nurseries. Over three decades, those village nurseries grew into a nationwide network that planted more than thirty million trees, stabilized eroding watersheds, and earned Maathai the 2004 Nobel Peace Prize.",
    teach:
      "Authors of informational texts do not merely name a key individual, event, or idea—they deliberately craft HOW that focus enters the text and grows across paragraphs. Track three analytical moves in 'One Seedling at a Time': (1) Introduce — the author opens with a vivid personal anecdote of Maathai returning to ruined childhood streams so the reader immediately feels the problem's urgency; (2) Illustrate — concrete examples (bare red gullies, women walking miles for firewood, the first seven seedlings in a Nairobi park) make deforestation tangible rather than abstract; and (3) Elaborate — step-by-step details about training 'foresters without diplomas', survival stipends, and thirty million trees show HOW a tiny idea expanded into lasting change.",
    guided: {
      prompt:
        "How does the author introduce the ecological crisis in the opening two sentences of 'One Seedling at a Time'?",
      choices: [
        "By presenting a multi-decade statistical table comparing seasonal Kenyan rainfall measurements across rural hills",
        "By using a personal homecoming anecdote contrasting clear childhood springs with muddy gullies and firewood walks",
        "By explaining the official nomination procedures required to award a biologist the Nobel Peace Prize",
      ],
      correct: 1,
      hint: "Look at how sentences 1 and 2 set the scene through Maathai's personal return to her home hills and what had visibly changed.",
    },
    practice: {
      prompt:
        "Why does the author include the specific detail of 'seven seedlings placed in a Nairobi park' before reporting 'more than thirty million trees'?",
      choices: [
        "To demonstrate that only seven native Kenyan tree species can take root reliably inside public park soil",
        "To argue that the Green Belt Movement abandoned eroded rural farms to beautify downtown Nairobi parks instead",
        "To highlight the tiny beginning so readers trace how her grassroots plan expanded nationwide",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each passage segment from 'One Seedling at a Time' to the development move the author uses.",
      pairs: [
        [
          "Maathai returning to find muddy gullies where fig-shaded springs once ran",
          "Introduces the key person and problem through an opening anecdote",
        ],
        [
          "Village women walking miles farther each week to gather firewood",
          "Illustrates the human impact of deforestation with a concrete example",
        ],
        [
          "Training 'foresters without diplomas' and paying survival stipends after three months",
          "Elaborates how the solution worked step by step",
        ],
        [
          "Planting over thirty million trees and winning the 2004 Nobel Peace Prize",
          "Elaborates the long-term scale and significance of the idea",
        ],
      ],
    },
    check: {
      prompt:
        "How does the phrase 'paying small stipends for every sapling that survived three months' elaborate the key idea of the Green Belt Movement?",
      choices: [
        "It explains the practical incentive ensuring seedlings were nurtured rather than left unattended",
        "It shifts the profile into an unrelated discussion of commercial banking laws across Nairobi",
        "It undercuts the earlier statement that Maathai proposed an approachable community-led solution",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing how an informational text develops a person, event, or idea, ask three 'HOW' questions instead of just summarizing 'WHAT'. Question 1 (Entrance): Did the author introduce the subject with a story, a surprising question, a historical date, or a contrast? Question 2 (Picture): Which concrete examples, mini-anecdotes, or comparisons make the idea visible? Question 3 (Expansion): What mechanisms, steps, or outcomes build out the idea from a seed into a full explanation? Tracing Entrance -> Picture -> Expansion turns summary into Grade 6 analysis.",
    transfer: {
      setting: "Science biography feature",
      prompt:
        "An article on Braille opens with twelve-year-old Louis Braille tracing raised dots in a darkened Paris dormitory, illustrates early obstacles by describing bulky embossed-letter books weighing twenty pounds each, and elaborates his system by showing how six dots encode letters, punctuation, and musical notes. Which analysis describes the author's development strategy?",
      choices: [
        "The author skips personal anecdotes and builds Louis Braille's profile exclusively from a birth-to-death timeline",
        "It opens with a personal anecdote, illustrates past barriers via heavy books, and elaborates six-dot versatility",
        "The author devotes most of the feature to explaining how nineteenth-century French binderies produced heavy books",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short feature opening: 'On a freezing 1903 morning in New York, Mary Anderson watched a streetcar driver lean out an open window to wipe sleet from the windshield by hand. That single ride sparked her design for a spring-loaded rubber blade controlled by an inside lever. Although transit managers initially dismissed the device as a distraction, by 1916 mechanical windshield wipers had become standard equipment on American automobiles.' How does the author develop Anderson's invention?",
      choices: [
        "By launching with a 1916 automobile sales table and closing with a brief story about rubber-factory wages",
        "By listing technical lever terminology while omitting why winter streetcar drivers struggled to see ahead",
        "By opening with an eyewitness anecdote, showing the simple lever design, and tracing adoption after skepticism",
      ],
      correct: 2,
      rubric: {
        what: "analyzing in detail how an informational text introduces, illustrates, and elaborates a key individual, event, or idea",
        notYet:
          "Retells facts about the topic without analyzing how anecdotes, examples, or causal steps introduce and build out the key focus.",
        partly:
          "Names one authorial move such as an opening anecdote, needing support to trace how later examples and mechanisms elaborate the central idea.",
        yes: "Analyzes specifically how the author introduces, illustrates, and elaborates a key individual, event, or idea using anecdotes, examples, and explanatory detail.",
      },
    },
  },

  "ccss.ela.6.ri.4": {
    materials:
      "Three-Sense Word Matrix (Figurative Sense | Connotative Shade | Technical Definition) and a submarine-cable technology article",
    stimulus:
      "Glass Arteries Beneath the Ocean\nMost people picture internet traffic drifting invisibly through satellites overhead, yet over ninety-five percent of international data actually surges through hair-thin undersea fiber-optic cables—the hidden glass arteries of the modern world. Inside each garden-hose-sized line, laser pulses race along ultra-pure glass fibers wrapped in reflective cladding that traps light even around bends, while underwater repeaters boost weakening signals every sixty miles. Because a single dragged fishing anchor can sever a cable and knock an entire island offline, security analysts describe certain narrow ocean straits not merely as shipping lanes, but as vulnerable choke points along a fragile digital lifeline.",
    teach:
      "Informational authors blend three distinct kinds of word meaning inside a single technical passage: (1) Figurative meanings compare complex systems to vivid everyday images—calling cables 'glass arteries' likens data pipes to blood vessels sustaining a body; (2) Technical meanings carry exact domain definitions—'cladding' (the reflective layer keeping laser light inside a fiber) and 'repeaters' (devices amplifying weakened signals); and (3) Connotative meanings infuse urgency or judgment—calling a narrow strait a 'vulnerable choke point' along a 'fragile digital lifeline' signals high risk far more strongly than calling it a 'busy sea passage'. Sorting all three lets you read technical nonfiction with precision.",
    guided: {
      prompt:
        "In 'Glass Arteries Beneath the Ocean', what does the figurative phrase 'hidden glass arteries of the modern world' communicate about undersea fiber-optic cables?",
      choices: [
        "The cables pump chilled deep-sea water between continents to cool undersea volcanic vents safely",
        "The undersea lines were invented by heart surgeons studying circulation inside human blood vessels",
        "The cables act as vital hidden pathways carrying global data like arteries carry blood",
      ],
      correct: 2,
      hint: "Think about what arteries do inside a living body and connect that essential role to ninety-five percent of international data.",
    },
    practice: {
      prompt:
        "Based on context inside the second sentence of 'Glass Arteries Beneath the Ocean', what is the technical meaning of 'cladding'?",
      choices: [
        "A reflective outer layer around glass fibers that keeps laser light trapped inside bends",
        "A heavy cast-iron fishing anchor dragged unintentionally along crowded continental shipping shelves",
        "A rooftop satellite receiver designed to redirect wireless internet beams across ocean straits",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each expression from 'Glass Arteries Beneath the Ocean' into figurative meaning, technical meaning, or connotative meaning.",
      pairs: [
        [
          "'glass arteries of the modern world'",
          "Figurative meaning (metaphor comparing cables to blood vessels)",
        ],
        [
          "'reflective cladding' and 'underwater repeaters'",
          "Technical meaning (engineering terms with exact functions)",
        ],
        [
          "'vulnerable choke points'",
          "Connotative meaning (alarming tone highlighting danger of disruption)",
        ],
        [
          "'fragile digital lifeline'",
          "Connotative & figurative meaning (stresses both urgency and delicacy)",
        ],
      ],
    },
    check: {
      prompt:
        "How does calling a narrow ocean strait a 'vulnerable choke point' shift the reader's impression compared to calling it a 'narrow transit corridor'?",
      choices: [
        "It reassures readers that deep ocean straits remain completely safe from dragged anchors and storms",
        "Its loaded connotation stresses danger—implying one tight spot could sever vital global links",
        "It supplies an exact nautical measurement telling readers the strait's average shipping depth in meters",
      ],
      correct: 1,
    },
    reteach:
      "When you hit a striking word or phrase in a science or social-studies article, ask which of three hats the word is wearing. Hat 1 (Technical): Does the text define a concrete engineering, scientific, or historical component ('cladding', 'repeater')? Use surrounding function clues to pin down its exact job. Hat 2 (Figurative): Is the author borrowing an image from another world ('arteries', 'backbone') to help you visualize an invisible process? Translate the comparison. Hat 3 (Connotative): Does the word carry emotional charge ('choke point', 'lifeline', 'blight') that nudges how seriously you react?",
    transfer: {
      setting: "Public-health immunization report",
      prompt:
        "A medical brief explains: 'When vaccination rates reach the herd-immunity threshold, communities build an invisible firewall that starves contagious viruses of fresh hosts, whereas pockets of refusal leave dangerous tinder for outbreaks.' How do the technical, figurative, and connotative choices operate here?",
      choices: [
        "'Threshold', 'firewall', and 'tinder' are literal safety terms describing brick fire walls inside hospital basements",
        "The report relies strictly on dry statistical averages without incorporating visual comparisons or warning connotations",
        "'Threshold' is technical, 'firewall' figures protection visually, and 'dangerous tinder' adds urgent warning",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this astronomy report: 'Because Earth's magnetic field—its invisible planetary shield—deflects charged solar wind particles toward the poles, auroras ribbon across polar skies; without that magnetosphere, relentless radiation would strip away our atmosphere.' Which analysis distinguishes the technical, figurative, and connotative meanings accurately?",
      choices: [
        "'Magnetosphere' is technical, 'planetary shield' is figurative, and 'relentless' connotes harsh unceasing threat.",
        "'Magnetosphere' is a playful figurative pun about bar magnets, while 'shield' and 'relentless' are strict solar measurements.",
        "'Ribbon' proves polar auroras consist of fabric strips, while 'relentless' adds a gentle, comforting tone to solar wind.",
      ],
      correct: 0,
      rubric: {
        what: "determining figurative, connotative, and technical word meanings inside informational texts",
        notYet:
          "Treats technical, figurative, and emotionally charged words identically or misinterprets a metaphor as a literal scientific fact.",
        partly:
          "Defines a technical term or spots a metaphor accurately, needing support to explain how connotative wording shapes the author's tone or emphasis.",
        yes: "Accurately distinguishes and interprets figurative, connotative, and technical meanings in informational texts and explains each word's effect.",
      },
    },
  },

  "ccss.ela.6.ri.5": {
    materials:
      "Paragraph-Blueprint Strips (Hook / Misconception | Mechanism | Concrete Proof | Broader Significance) and a numbered Pacific-navigation article",
    stimulus:
      "Wayfinding Across the Open Pacific\n[1] Many modern travelers assume that crossing thousands of miles of open ocean without GPS, paper charts, or magnetic compasses would be impossible. Centuries before European ships entered the Pacific, however, Polynesian navigators routinely linked islands separated by vast horizons using an exacting knowledge system called wayfinding.\n[2] Instead of mechanical dials, wayfinders memorized a mental 'star compass' charting where over 150 stars rise and set along the horizon. When clouds hid the sky, navigators felt subtle ocean swell patterns bouncing off distant islands through the canoe's hull and watched seabirds like white terns that fly home to land at dusk.\n[3] Skeptics once claimed ancient Pacific crossings happened only by accidental drift. In 1976, master navigator Mau Piailug settled that debate by guiding the double-hulled canoe Hōkūleʻa more than 2,400 miles from Hawaiʻi to Tahiti without a single modern instrument.\n[4] Today, Hōkūleʻa's ongoing voyages train a new generation of navigators, transforming an endangered ocean science into a living bridge between ancestral knowledge and modern environmental stewardship.",
    teach:
      "Informational structure is purposeful architecture: every paragraph—and even a single key sentence—holds up a specific part of the author's overall design. Map the four-part blueprint in 'Wayfinding Across the Open Pacific': Paragraph [1] opens by challenging a common modern assumption to spark curiosity and state the central topic; Paragraph [2] explains the core mechanics (stars, swells, seabirds) so the reader sees HOW wayfinding actually works; Paragraph [3] knocks down a historical counterargument ('accidental drift') using the concrete 1976 Hōkūleʻa voyage as proof; and Paragraph [4] widens outward to show why this knowledge still matters today. Removing any one piece would leave an architectural gap in the reader's understanding.",
    guided: {
      prompt:
        "How does Paragraph [3] fit into the overall structure of 'Wayfinding Across the Open Pacific' and develop the article's central ideas?",
      choices: [
        "It refutes the 'accidental drift' theory with the 1976 Hōkūleʻa voyage as proof of Paragraph [2]'s methods",
        "It repeats the exact star-compass memorization steps from Paragraph [2] without adding fresh historical proof",
        "It shifts the article away from navigation to compare modern GPS satellite costs against hand-carved canoes",
      ],
      correct: 0,
      hint: "Look at what Paragraph [2] just explained (the techniques) and how the first sentence of Paragraph [3] ('Skeptics once claimed...') creates a test for those techniques.",
    },
    practice: {
      prompt:
        "Examine the opening sentence of Paragraph [1]: 'Many modern travelers assume that crossing thousands of miles of open ocean without GPS, paper charts, or magnetic compasses would be impossible.' What structural job does this single sentence perform?",
      choices: [
        "It previews the modern environmental stewardship classes described inside Paragraph [4]'s closing sentence",
        "It inventories all three traditional navigation instruments Polynesian mariners packed on double-hulled canoes",
        "It frames a common modern assumption so the next sentence can overturn it and highlight wayfinding",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each numbered paragraph of 'Wayfinding Across the Open Pacific' to its exact structural role in developing the article.",
      pairs: [
        [
          "Paragraph [1] (modern GPS assumption overturned by Polynesian wayfinding)",
          "Frames the topic by challenging a misconception",
        ],
        [
          "Paragraph [2] (star compass, hull-felt swells, dusk-flying seabirds)",
          "Explains the technical methods behind the system",
        ],
        [
          "Paragraph [3] (Mau Piailug sailing Hōkūleʻa 2,400 miles in 1976)",
          "Refutes a counterargument with historical proof",
        ],
        [
          "Paragraph [4] (training new navigators for stewardship today)",
          "Connects historical mastery to present-day legacy",
        ],
      ],
    },
    check: {
      prompt:
        "If an editor deleted Paragraph [2] from 'Wayfinding Across the Open Pacific', how would the article's overall development suffer?",
      choices: [
        "Readers would no longer learn the 1976 date or route of Mau Piailug's crossing from Hawaiʻi to Tahiti",
        "Readers would know wayfinding succeeded without ever seeing the star, swell, and bird cues behind it",
        "The opening hook contrasting modern GPS travelers with ancient Pacific navigators would vanish completely",
      ],
      correct: 1,
    },
    reteach:
      "Never ask only 'What does this paragraph say?'; ask 'What JOB is this paragraph doing for the whole article?' Write a 4-word margin label beside every section: [Challenges Myth], [Explains How It Works], [Gives Turning-Point Proof], [Broadens Significance]. Then try the 'Deletion Test': imagine lifting that one sentence or paragraph right out of the article. Whatever logical bridge collapses—whether proof, transition, contrast, or mechanism—reveals the exact structural contribution of that piece.",
    transfer: {
      setting: "Science journalism feature",
      prompt:
        "An article on bioluminescent deep-sea squid opens with a diver's pitch-black sighting, devotes section 2 to the chemical luciferin reaction, inserts a short section 3 comparing squid light patterns to submarine camouflage, and closes with medical researchers borrowing glow proteins to track cells. What role does section 3 perform?",
      choices: [
        "It retells the opening deep-sea diver's underwater sighting from a second submarine crew's point of view",
        "It introduces unrelated ocean-dumping regulations right before the medical-research conclusion begins",
        "It bridges the chemistry in section 2 to biological purpose by showing how glowing aids survival",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this two-paragraph excerpt on urban honeybees: '[A] When city residents hear about backyard beehives, many immediately worry about crowded sidewalks filled with aggressive stings. [B] Urban apiary studies, however, find that foraging honeybees focus intently on rooftop clover and linden blossoms rather than pedestrians, and cities often produce cleaner honey than heavily sprayed rural monocultures.' How does the transition sentence opening Paragraph [B] function in the structure?",
      choices: [
        "It pivots from Paragraph [A]'s public worry to research showing urban bees stay calm on city blooms.",
        "It demonstrates that Paragraph [A] belongs inside an unrelated news editorial about crowded city sidewalks.",
        "It concludes the entire article by urging municipal leaders to remove rooftop clover gardens promptly.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how a specific sentence, paragraph, or section fits an informational text's overall structure and develops its ideas",
        notYet:
          "Restates a detail inside a paragraph without explaining how that part connects to earlier or later sections of the text.",
        partly:
          "Identifies a paragraph's general topic, needing support to explain its structural role (such as refuting a misconception, explaining a mechanism, or bridging sections).",
        yes: "Accurately analyzes how an individual sentence or section slots into the overall architecture of an informational text and advances its ideas.",
      },
    },
  },

  "ccss.ela.6.ri.6": {
    materials:
      "Author's Perspective Lens (Stated Purpose | Loaded Diction | Chosen Evidence | Concession Check) and a school-grounds opinion essay",
    stimulus:
      "Trade the Baking Blacktop for Pocket Forests\nWalk across most middle-school yards on a sunny September afternoon and waves of heat shimmer off acres of cracked asphalt—vestiges of a mid-century habit of paving everything flat so maintenance crews could sweep quickly. Yes, schools need durable courts for basketball and kickball, and converting corners of asphalt requires upfront planning. Yet keeping half an unused lot paved solely for tradition wastes valuable ground. Schools that replace even twenty percent of surplus blacktop with dense 'pocket forests' of native oaks, mulch paths, and shaded log benches report surface temperatures up to fifteen degrees cooler, calmer afternoon recess behavior, and living outdoor laboratories steps from science classrooms. It is time for school districts to stop treating asphalt as the default landscape of childhood.",
    teach:
      "An author's point of view is their stance or angle on a topic, and their purpose is what they want the text to accomplish (inform, persuade, critique, or inspire). In Grade 6, identifying the stance is only step one—you must explain HOW the text conveys it! Inspect 'Trade the Baking Blacktop for Pocket Forests': the author's clear purpose is to persuade districts to replace excess school asphalt with shaded native mini-forests. Notice four deliberate craft moves carrying that perspective: (1) critical diction for the status quo ('baking blacktop', 'cracked asphalt', 'vestiges'); (2) warm, appealing diction for the alternative ('pocket forests', 'living outdoor laboratories'); (3) a brief, strategic concession ('Yes, schools need durable courts...') that builds credibility before pivoting with 'Yet'; and (4) selective benefit evidence (fifteen degrees cooler, calmer recess) closing with a direct call to action.",
    guided: {
      prompt:
        "How does the author of 'Trade the Baking Blacktop for Pocket Forests' convey a persuasive point of view against excessive school asphalt?",
      choices: [
        "By balancing twenty technical reasons to expand paved parking lots evenly against twenty reasons to plant oak groves",
        "By contrasting harsh asphalt diction ('baking', 'vestiges') with forest cooling gains and a call to action",
        "By presenting neutral engineering blueprints of playground drainage without taking any side on school paving",
      ],
      correct: 1,
      hint: "Look closely at the adjectives describing asphalt versus pocket forests, the evidence highlighted, and the final sentence's plea to districts.",
    },
    practice: {
      prompt:
        "Why does the author include the sentence 'Yes, schools need durable courts for basketball and kickball, and converting corners of asphalt requires upfront planning' right before the word 'Yet'?",
      choices: [
        "To concede fair points and earn credibility before arguing against keeping excess unused blacktop",
        "To withdraw the pocket-forest proposal and recommend paving existing grass sports fields instead",
        "To instruct school facilities managers on official league dimensions for middle-school courts",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each craft choice in 'Trade the Baking Blacktop for Pocket Forests' to how it builds the author's point of view or purpose.",
      pairs: [
        [
          "'baking blacktop', 'cracked asphalt', 'vestiges'",
          "Uses critical diction to make excess paving feel outdated and harsh",
        ],
        [
          "'Yes, schools need durable courts...'",
          "Offers a fair concession to strengthen credibility before pivoting",
        ],
        [
          "'up to fifteen degrees cooler' and 'living outdoor laboratories'",
          "Selects favorable evidence spotlighting practical school gains",
        ],
        [
          "'It is time for school districts to stop...'",
          "Closes with an explicit call to action fulfilling a persuasive purpose",
        ],
      ],
    },
    check: {
      prompt:
        "What information does the author choose to leave out of 'Trade the Baking Blacktop for Pocket Forests', and what does that omission reveal about their purpose?",
      choices: [
        "The author omits naming any native tree species, suggesting little interest in science classrooms",
        "The author omits mentioning afternoon recess activities, indicating students rarely use schoolyards",
        "The author omits exact renovation and watering costs, reflecting a persuasive push over a neutral budget audit",
      ],
      correct: 2,
    },
    reteach:
      "To uncover an author's point of view AND explain how the text delivers it, inspect four fingerprints on the page: (1) Word Tilt — circle admiring versus critical adjectives; (2) Evidence Spotlight — notice which facts get zoomed in and which drawbacks get only a brief nod; (3) Concession Pivot — watch for 'Although...' or 'Yes,... Yet...' where a writer earns trust before steering you back to their thesis; and (4) Closing Move — notice whether the ending stays neutrally informative or urges readers to change policy or habits.",
    transfer: {
      setting: "Local museum visitor brochure",
      prompt:
        "A city transit editorial argues for dedicated bus-only lanes by calling rush-hour traffic 'gridlock paralysis,' noting that one bus carries as many commuters as forty cars, briefly admitting curb parking would shrink by two blocks, and urging voters to back the pilot route. How is the author's point of view conveyed?",
      choices: [
        "Through loaded diction ('gridlock paralysis'), bus-capacity stats, a brief parking concession, and a vote plea",
        "Through neutral historical timelines tracing nineteenth-century streetcar schedules without urging any public vote",
        "Through mechanical engine schematics illustrating how municipal diesel transit buses reduce idling emissions",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short consumer-tech column: 'Smartphone makers unveil sleek new models every autumn, yet most upgrades merely tweak camera lenses while encouraging millions of functional devices into landfills. Repairing a worn battery costs a fraction of a replacement phone and keeps toxic metals out of soil. Manufacturers should guarantee five years of affordable replacement parts.' Which explanation best identifies BOTH the author's point of view and how it is conveyed?",
      choices: [
        "The author aims strictly to train repair technicians on lithium battery soldering, conveyed through step-by-step manuals.",
        "The author advocates phone repair over annual upgrades using minimizing diction ('merely tweak'), waste facts, and 'should guarantee'.",
        "The author praises annual autumn smartphone launches as essential progress, conveyed mainly by calling new devices 'sleek'.",
      ],
      correct: 1,
      rubric: {
        what: "determining an author's point of view or purpose in informational text and explaining the specific techniques that convey it",
        notYet:
          "Identifies only the broad topic or states a hunch about purpose without pointing to word choice, evidence selection, or structural moves.",
        partly:
          "Accurately names the author's stance or purpose, needing support to explain how specific diction, concessions, or omitted details convey that perspective.",
        yes: "Determines the author's point of view and purpose accurately and explains concretely how diction, evidence framing, concessions, and closing moves express it.",
      },
    },
  },

  "ccss.ela.6.ri.7": {
    materials:
      "Multi-Format Synthesis Grid (Prose Claim | Quantitative Table Data | Visual Schematic Cue -> Unified Finding) and a solar-microgrid report",
    stimulus:
      "Keeping the Lights On: Neighborhood Solar Microgrids\n[Written Report] When severe ice storms knock down regional transmission towers, entire cities can lose power for days. A neighborhood microgrid solves this vulnerability by linking rooftop solar panels with shared battery storage inside a local 'islandable' loop. During normal weather, the microgrid trades surplus power with the main utility grid; the instant a regional blackout hits, an automatic transfer switch isolates the local loop so clinics, cooling centers, and homes stay powered independently.\n\n[Table: Four-District Pilot Performance During 48-Hour Regional Outage]\n• Oakridge Hub | Solar Capacity: 420 kW | Battery Reserve: 900 kWh | Hours Powered Offline: 48 / 48 hrs | Priority Facility: Community Clinic\n• Canalview Block | Solar Capacity: 280 kW | Battery Reserve: 500 kWh | Hours Powered Offline: 34 / 48 hrs | Priority Facility: Senior Center\n• Cedar Heights | Solar Capacity: 510 kW | Battery Reserve: 1,100 kWh | Hours Powered Offline: 48 / 48 hrs | Priority Facility: Middle School Shelter\n• Harbor Ward | Solar Capacity: 190 kW | Battery Reserve: 240 kWh | Hours Powered Offline: 15 / 48 hrs | Priority Facility: Public Library\n\n[Diagram Caption: Microgrid Switch Architecture]\nSchematic shows bidirectional arrows between Utility Grid and Automatic Transfer Switch; during outage mode, the switch opens (red break), routing DC solar input through an inverter into the Local Battery Bank and straight to Priority Buildings.",
    teach:
      "Real-world Grade 6 nonfiction rarely puts every answer in prose alone—it splits understanding across words, quantitative tables, and labeled visuals. To build one coherent picture in 'Keeping the Lights On', merge all three formats actively: (1) the prose explains WHY microgrids matter and introduces the 'islandable' concept; (2) the diagram caption visualizes HOW power actually stays inside the loop (opening the Automatic Transfer Switch, converting DC solar through an inverter into the Local Battery Bank); and (3) the table supplies quantitative proof showing that battery reserve size determines whether a district lasts a full 48-hour blackout (Oakridge and Cedar Heights stayed on all 48 hours, whereas Harbor Ward's 240 kWh battery ran out after 15 hours). Only combining all three formats tells the complete engineering story.",
    guided: {
      prompt:
        "By integrating the Written Report and the Four-District Pilot Table, what coherent conclusion explains why Cedar Heights and Oakridge stayed powered all 48 hours while Harbor Ward lost power after 15 hours?",
      choices: [
        "Harbor Ward lacked an automatic transfer switch altogether, preventing its microgrid from ever disconnecting offline",
        "Public libraries consume nearly five times more kilowatt-hours during storms than clinics or middle school shelters",
        "Cedar Heights (1,100 kWh) and Oakridge (900 kWh) held far larger battery reserves than Harbor Ward (240 kWh)",
      ],
      correct: 2,
      hint: "Compare the Solar Capacity and Battery Reserve columns across Oakridge, Cedar Heights, and Harbor Ward alongside the prose's explanation of shared battery storage.",
    },
    practice: {
      prompt:
        "Which crucial technical detail appears ONLY in the Diagram Caption rather than in the Written Report or the Pilot Performance Table?",
      choices: [
        "How many total offline hours Canalview Block powered its Senior Center during the regional ice outage",
        "DC solar input passes through an inverter into the Local Battery Bank once the transfer switch opens",
        "Severe winter ice storms can snap regional transmission towers and knock out city power for several days",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific question about neighborhood microgrids to the media format (or combination of formats) needed to answer it completely.",
      pairs: [
        [
          "Why do regional blackouts happen during ice storms?",
          "Written Report prose alone",
        ],
        [
          "Which pilot district lasted 34 out of 48 offline hours?",
          "Pilot Performance Table alone",
        ],
        [
          "Where does the inverter sit along the electrical path during outage mode?",
          "Diagram Caption schematic alone",
        ],
        [
          "How should Harbor Ward upgrade its islandable loop to keep the library lit all 48 hours?",
          "Integrated synthesis of Prose + Table + Diagram",
        ],
      ],
    },
    check: {
      prompt:
        "If city planners want Canalview Block's Senior Center to run all 48 hours during future storms instead of stopping at 34 hours, which integrated recommendation follows from all three formats?",
      choices: [
        "Raise Canalview's solar and battery capacity toward Oakridge's 420 kW / 900 kWh scale inside its switch loop",
        "Sever Canalview Block permanently from the utility grid so surplus sunny-day power cannot travel outward",
        "Swap the Senior Center's battery bank for a red transfer switch so raw DC solar bypasses the inverter",
      ],
      correct: 0,
    },
    reteach:
      "When a page combines paragraphs, numbers, and a diagram, resist reading only the words and skimming past the chart! Use the 3-Box Merge routine: Box 1 (Words) — write the main concept or problem in one line; Box 2 (Numbers/Table) — spot the highest, lowest, and gap values; Box 3 (Visual/Diagram) — trace the arrows, parts, or sequence that words skipped. Then write ONE bridge sentence linking a fact from Box 1 with a number from Box 2 or a step from Box 3. That bridge sentence is true multi-format comprehension.",
    transfer: {
      setting: "City parks trailhead kiosk",
      prompt:
        "A wetland kiosk combines a short article explaining how beaver dams slow spring floods, a bar chart comparing creek peak flow before (420 cu ft/sec) and after (165 cu ft/sec) dam construction, and a cross-section illustration labeling the submerged pond lodge entrance. What unified takeaway emerges from combining all three?",
      choices: [
        "Beavers inhabit exclusively fast-moving canyons flowing above 420 cubic feet per second without digging lodges",
        "Beaver dams halve peak flood flow (420 to 165 cu ft/sec) while forming calm ponds sheltering underwater lodges",
        "The peak-flow bar chart disproves the written article by showing stream water accelerates behind timber dams",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school nutrition brief includes: (1) Prose explaining that swapping disposable foam trays for washable steel trays cuts landfill waste after an initial dishwasher purchase; (2) A cost table showing Disposable Trays = $14,000/yr ongoing vs. Steel Trays + Dishwasher = $21,000 Year 1 and $2,500/yr afterward; (3) A pie chart showing cafeteria trash volume dropping 62% by weight. Which integrated conclusion pulls all three formats into one accurate picture?",
      choices: [
        "Washable steel trays cost less than disposable foam trays in Year 1 and eliminate 100% of school cafeteria trash.",
        "Disposable foam trays stay less expensive across three school years while cutting landfill trash weight by 62%.",
        "Steel trays cost $7,000 more in Year 1 ($21k vs. $14k), save money by Year 2 ($2,500/yr), and cut trash weight 62%.",
      ],
      correct: 2,
      rubric: {
        what: "integrating written explanations, quantitative data, and visual/diagrammatic information into one coherent understanding",
        notYet:
          "Pulls a fact from only one format or misreads table quantities without linking them to the written explanation or diagram.",
        partly:
          "Reads the prose and table accurately in isolation, needing a cue to combine a quantitative pattern with a visual or textual mechanism.",
        yes: "Integrates prose, quantitative tables/charts, and visual schematics seamlessly to draw accurate, well-supported conclusions about a topic.",
      },
    },
  },

  "ccss.ela.6.ri.9": {
    materials:
      "Dual-Account Comparison Matrix (Insider Memoir vs. Outsider Biography: Focus | Tone | Sensory Detail | Scope) and paired 1894 lighthouse accounts",
    stimulus:
      "Passage A — From 'Lantern Watch on Lake Huron' (Memoir by Clara Lindholm, written 1924)\nOn November 14, 1894, I was fourteen and helping my father crank the heavy brass weights that turned Spectacle Reef's lens. Around midnight the northeast gale struck the limestone tower with such force that our tin mugs rattled across the galley table. Spray froze instantly along the iron railing outside. My fingers went numb refilling the kerosene reservoir, yet every time the white beam swept across the black swells and caught the silhouette of a lumber schooner fighting for clearance, fear stepped aside and a fierce pride steadied my hands.\n\nPassage B — From 'Beacons of the Inland Seas' (Historical Biography by Dr. Samuel Ortiz, 2018)\nBuilt on a submerged reef ten miles off northern Michigan, Spectacle Reef Lighthouse endured one of the nineteenth century's deadliest Great Lakes storms on November 14, 1894. Contemporary shipping logs record winds exceeding sixty miles per hour and sub-freezing spray that encased the lighthouse in two feet of solid ice. Keeper Henrik Lindholm and his teenage daughter maintained continuous illumination throughout the sixteen-hour gale, enabling three commercial schooners—including the damaged freighter Marquette—to steer clear of the limestone shoals without loss of life.",
    teach:
      "Two authors writing about the exact same event often craft noticeably different portraits depending on their vantage point and genre—especially when comparing a first-person insider memoir with a third-person outsider biography. Compare Passage A and Passage B on the 1894 Spectacle Reef storm: Clara Lindholm's memoir puts you INSIDE the tower through sensory immediacy and private emotion (rattling tin mugs, numb fingers, fear giving way to fierce pride), yet she knows only the single schooner she glimpses through the storm. Dr. Ortiz's historical biography zooms OUT using shipping logs and hindsight—supplying wind speeds (60+ mph), ice thickness (two feet), storm duration (sixteen hours), and the wider outcome (three schooners saved, including the Marquette)—while keeping an objective historical tone.",
    guided: {
      prompt:
        "How does Clara Lindholm's presentation of the November 14, 1894 storm in Passage A differ most sharply from Dr. Ortiz's presentation in Passage B?",
      choices: [
        "Passage A highlights lived sensation and emotion inside the tower; Passage B uses archives for wider storm impact",
        "Passage A denies any serious gale struck Lake Huron, whereas Passage B claims the winds passed in twenty minutes",
        "Passage A cites nineteenth-century shipping logs and wind totals, whereas Passage B focuses only on Clara's numb fingers",
      ],
      correct: 0,
      hint: "Contrast what an insider can feel directly ('numb fingers', 'fierce pride') with what a later biographer can gather from archives ('shipping logs', 'three commercial schooners').",
    },
    practice: {
      prompt:
        "Which historical detail about the 1894 storm is emphasized ONLY in Passage B (the biography), and why would Clara's memoir likely leave it out?",
      choices: [
        "That freezing spray coated iron surfaces outside the limestone tower, because Clara slept through the gale",
        "That three schooners including Marquette cleared the reef safely under 60+ mph winds, drawn from later shipping logs",
        "That Spectacle Reef Lighthouse relied on kerosene fuel, because Clara never helped refill the tower lamp",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each feature of the Spectacle Reef accounts into Passage A (Insider Memoir), Passage B (Outsider Biography), or Shared Across Both.",
      pairs: [
        [
          "First-person emotional shift from fear to fierce pride while refilling kerosene",
          "Passage A (Insider Memoir only)",
        ],
        [
          "Shipping-log wind speeds (60+ mph) and exact count of three saved schooners",
          "Passage B (Outsider Biography only)",
        ],
        [
          "Freezing spray during the November 14, 1894 gale at Spectacle Reef",
          "Shared factual core in both accounts",
        ],
        [
          "Sensory close-up of tin mugs rattling across the galley table",
          "Passage A (Insider Memoir only)",
        ],
      ],
    },
    check: {
      prompt:
        "Why is reading BOTH Passage A and Passage B more informative than relying on only one account of the 1894 gale?",
      choices: [
        "Because Passage A proves Passage B recorded the wrong November date and lake for the winter storm",
        "Because historical biographers are legally barred from naming real keepers unless a family memoir survives",
        "Because the memoir conveys lived human courage while the biography adds verified storm data and rescue scope",
      ],
      correct: 2,
    },
    reteach:
      "Think of comparing two authors' accounts of the same event like comparing a helmet-camera video with an aerial drone map. The insider memoir (helmet camera) gives you trembling hands, personal motivation, and immediate sights—but has a narrow field of view. The outsider biography or history (drone map) zooms out to show dates, broader causes, statistics, and how other people were affected—but cannot feel the wind directly. Always ask three parallel questions across both texts: (1) What facts overlap? (2) What does each author spotlight? (3) How does each author's distance shape tone and detail?",
    transfer: {
      setting: "Civil-rights history exhibit",
      prompt:
        "An exhibit displays a 1955 Montgomery bus boycott diary entry describing sore feet, neighborly carpool laughter, and nervous hope beside a 2010 textbook summary analyzing the 381-day boycott's economic pressure on the transit company and the Supreme Court's Browder v. Gayle ruling. How do the two presentations complement each other?",
      choices: [
        "The diary conveys lived daily sacrifice and solidarity, while the textbook tracks long-term legal and economic results",
        "The diary and textbook directly contradict each other because a 1955 diary entry omits the later Supreme Court ruling",
        "Both accounts deliver identical objective transit statistics without offering any personal human vantage point",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two brief accounts of the 1969 Apollo 11 moon landing. Account 1 (Astronaut memoir): 'My heart hammered against my ribs as the fuel gauge ticked down to thirty seconds; when the contact light flashed blue, relief flooded the cramped cabin.' Account 2 (Space-history biography): 'Mission telemetry later confirmed Eagle touched down on the Sea of Tranquility with roughly twenty-five seconds of hover fuel remaining, culminating an eight-year national program employing 400,000 engineers and technicians.' Which comparison best captures how the two authors present the event?",
      choices: [
        "Account 1 emphasizes nationwide workforce numbers while Account 2 focuses strictly on cramped spacecraft dimensions.",
        "Account 1 captures immediate pilot suspense and relief, whereas Account 2 highlights verified telemetry and Apollo's national scale.",
        "Account 2 proves that the astronaut's first-person recollection of low hover fuel inside Eagle was completely invented.",
      ],
      correct: 1,
      rubric: {
        what: "comparing and contrasting how two authors present the same event across differing genres or vantage points (such as memoir vs. biography)",
        notYet:
          "Summarizes only one account or notes superficial differences like length without comparing perspective, emphasis, and evidence.",
        partly:
          "Identifies that one text is first-person and the other third-person, needing support to connect that vantage point to specific differences in scope, tone, and chosen details.",
        yes: "Compares two authors' presentations of the same event insightfully, contrasting insider sensory/emotional detail with outsider historical scope and corroborating shared facts.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (9 skills)
  // =========================================================================

  "ccss.ela.6.rl.1": {
    materials:
      "Literary Evidence Bookmark (Explicit Story Fact | Character Inference | Exact Quote Proof) and an orchestra-audition realistic fiction excerpt",
    stimulus:
      "The Seventh-Chair Audition\nTwo minutes before regional youth orchestra auditions began, Maya tightened her cello bow in the tiled warm-up hallway. Beside the water fountain sat Jonah, the only other sixth grader competing for the final open cello chair. As Jonah drew his bow across a practice scale, a dry snap echoed off the lockers: half the horsehair ribbon tore loose from the frog and dangled uselessly across his knees. His shoulders slumped, and he glanced toward the double doors where the proctor was already calling Number Fourteen—Jonah's number. Maya stared at her zippered case, where her grandfather's spare Pernambuco bow rested wrapped in flannel. Without saying a word, she crossed the hallway, laid the spare bow gently across Jonah's music stand, and stepped back to rosin her own before Number Fifteen was called.",
    teach:
      "In Grade 6 literature, citing textual evidence moves beyond answering simple 'who did what' questions—you use exact quotes and story details to carry an analytical claim about both explicit plot events and implied character traits. Look at 'The Seventh-Chair Audition': the story explicitly states that Maya and Jonah are competing for the single remaining cello chair and that Jonah's bow ribbon snaps just as Number Fourteen is called. Yet the author never directly tells us 'Maya values fairness over an easy victory.' Instead, citing her quiet action—taking her grandfather's flannel-wrapped spare bow and laying it across her rival's music stand without drawing attention—proves that analytical inference cleanly.",
    guided: {
      prompt:
        "Which textual evidence from 'The Seventh-Chair Audition' best supports the inference that Maya wants to win the orchestra seat on true musical merit rather than through a rival's misfortune?",
      choices: [
        "The opening setting detail mentioning that Maya tightened her cello bow beside the tiled lockers",
        "Competing directly against Jonah for the lone chair, she quietly lends him her spare bow before his turn",
        "The background fact that auditions started two minutes before Number Fourteen stepped through the doors",
      ],
      correct: 1,
      hint: "Pair the detail showing the high stakes between Maya and Jonah with the exact action Maya chooses when Jonah's bow snaps.",
    },
    practice: {
      prompt:
        "Which detail is stated directly on the page in 'The Seventh-Chair Audition' rather than inferred by the reader?",
      choices: [
        "Jonah had neglected to inspect his cello bow hair for several months before arriving at the auditorium.",
        "Maya felt secretly relieved for a moment when she heard a dry snap echo down the warm-up hallway.",
        "Half the horsehair ribbon tore loose from Jonah's bow while he played a warm-up scale.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each analytical statement about 'The Seventh-Chair Audition' by whether it cites an explicit plot fact, a text-supported inference, or an unsupported assumption.",
      pairs: [
        [
          "Maya and Jonah are the only two sixth graders auditioning for the final cello chair.",
          "Explicit fact directly stated in the story",
        ],
        [
          "Maya treats her grandfather's spare bow as something cherished and carefully kept.",
          "Inference supported by 'wrapped in flannel'",
        ],
        [
          "Maya avoids embarrassing Jonah or seeking public praise for helping him.",
          "Inference supported by 'Without saying a word... laid the spare bow gently'",
        ],
        [
          "Jonah immediately wins first chair and gives Maya his broken bow after the concert.",
          "Unsupported assumption not found in the text",
        ],
      ],
    },
    check: {
      prompt:
        "A student infers that Jonah feels sudden defeat the moment his bow breaks. Which exact textual detail best corroborates that inference?",
      choices: [
        "'His shoulders slumped' as he glanced toward the doors where his number was already called",
        "The hallway description noting that Maya brought a zippered cello case beside the water fountain",
        "The closing detail showing Maya stepping back to rosin her own bow before Number Fifteen entered",
      ],
      correct: 0,
    },
    reteach:
      "Treat literary evidence like a courtroom exhibit supporting a lawyer's argument. Step 1: State your analytical claim about a character's motive, conflict, or feeling clearly. Step 2: Point straight to the physical action, gesture, dialogue line, or sensory clue in the passage that proves it—such as 'shoulders slumped' or 'wrapped in flannel'. Step 3: Explain the bridge in one crisp sentence: WHY does that concrete detail prove your claim? Never rely on vague feelings ('she seems nice') when an exact textual move tells the whole story.",
    transfer: {
      setting: "Middle-school book club discussion",
      prompt:
        "In a novel excerpt, twelve-year-old Sam tells his aunt he 'loves their tiny new apartment,' yet every night he sketches detailed floor plans of his old house from memory and hides the notebook beneath his mattress. Which textual citation best proves the inference that Sam is concealing homesickness?",
      choices: [
        "Citing strictly Sam's polite spoken remark assuring his aunt that he loves their tiny new apartment",
        "Citing the clash between his upbeat words and secretly sketching his old house nightly under his mattress",
        "Citing general housing facts showing city apartments usually offer smaller storage closets than family homes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short narrative scene: 'When the debate judge handed back the ballot, Priya read the top margin once, folded the sheet cleanly along its crease, and slipped it into her binder before turning to congratulate the opposing captain with an outstretched hand. Only once the classroom emptied did she press her forehead against the cool chalkboard.' Which analytical response cites textual evidence accurately to support an inference?",
      choices: [
        "Priya won the tournament round easily, demonstrated by folding her ballot cleanly along its crease into her binder.",
        "Priya left her handwritten rebuttal notes behind on the tray, explaining why she lingered after everyone walked out.",
        "Priya masks private disappointment with grace: she congratulates her rival calmly, then rests her head on the board alone.",
      ],
      correct: 2,
      rubric: {
        what: "citing specific literary text evidence to support analysis of both explicit story details and character/plot inferences",
        notYet:
          "Makes unsupported character judgments or summarizes loosely without anchoring claims to exact actions, quotes, or details from the text.",
        partly:
          "Quotes a relevant line from the story, needing a cue to explain how that exact detail proves a deeper character inference rather than restating surface plot.",
        yes: "Distinguishes explicit plot details from inferences and cites exact quotes or character actions that thoroughly support the literary analysis.",
      },
    },
  },

  "ccss.ela.6.rl.10": {
    materials:
      "Grades 6–8 Literary Navigation Card (Stage Cues & Subtext | Symbol & Image | Turning Point) and an original middle-school one-act drama excerpt",
    stimulus:
      "From 'Lanterns on the Canal' (One-Act Drama, Scene 2)\n[Setting: The narrow front room of Chen's Used Books after closing. Packed cardboard boxes tower beside empty pine shelves. Rain taps steadily against the painted window sign reading 'Est. 1988.' Paper lanterns dangle unlit from the rafters.]\nLIN (twelve, taping a box labeled 'Poetry' with methodical precision): You left the brass bell screwed onto the doorframe. The new bakery tenants won't want an antique bookshop bell.\nMARCUS (fifteen, standing near the window with a screwdriver resting loosely at his side): Maybe they'll keep it. Bells don't care whether someone walks in asking for sourdough or Sherlock Holmes.\nLIN (pausing, tape suspended midair): You haven't taped a single box since four o'clock, Marcus. You're stalling so tomorrow morning takes longer to arrive.\nMARCUS (quietly setting the screwdriver on the bare counter): I'm just trying to remember how the room sounds before someone paints over the pencil height marks behind the register.",
    teach:
      "Stepping into Grades 6–8 literature—stories, dramas, and poems—means reading BEYOND literal surface dialogue to grasp subtext, stage cues, and symbolic details. Look at 'Lanterns on the Canal': on the surface, Lin and Marcus are debating whether to unscrew a brass door bell and tape boxes. Yet notice how three middle-school literary signals deepen the scene: (1) Stage directions ('taping... with methodical precision', 'screwdriver resting loosely at his side') reveal contrasting coping styles—Lin stays busy to manage sadness while Marcus lingers; (2) Symbolic objects ('Est. 1988', unlit lanterns, pencil height marks behind the register) silently convey decades of family history; and (3) Subtext—what characters mean beneath what they say—surfaces when Marcus admits he is really trying to hold onto memory before change erases it.",
    guided: {
      prompt:
        "In 'Lanterns on the Canal', what do the stage directions contrasting Lin ('taping... with methodical precision') and Marcus ('screwdriver resting loosely at his side') reveal about the siblings?",
      choices: [
        "Lin has never learned how to handle a screwdriver while Marcus has never packed heavy bookshop boxes before",
        "Marcus resents the neighborhood bakery tenants specifically for planning to sell sourdough loaves on their block",
        "Each sibling copes differently with closing the shop: Lin throws herself into tasks while Marcus lingers",
      ],
      correct: 2,
      hint: "Look at how each sibling handles their physical prop in the stage directions and link it to the empty shelves and 'Est. 1988' window sign.",
    },
    practice: {
      prompt:
        "Why does Marcus mention 'the pencil height marks behind the register' in his final line of the scene?",
      choices: [
        "They symbolize their childhood inside the shop, showing he dreads losing family memory more than a bell",
        "He wants the incoming bakery owners to measure the wooden counter accurately before installing display ovens",
        "He misplaced the family's wooden yardstick inside one of the sealed Poetry boxes earlier that afternoon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each craft element inside the Grades 6–8 drama 'Lanterns on the Canal' to the literary insight it unlocks.",
      pairs: [
        [
          "Painted window sign 'Est. 1988' & unlit paper lanterns",
          "Setting details signaling deep history and the end of an era",
        ],
        [
          "'screwdriver resting loosely at his side'",
          "Stage direction revealing hesitation beneath casual dialogue",
        ],
        [
          "'Bells don't care whether someone walks in asking for sourdough or Sherlock Holmes'",
          "Dialogue subtext masking grief with dry humor",
        ],
        [
          "'pencil height marks behind the register'",
          "Concrete symbol of childhood years rooted in the bookshop",
        ],
      ],
    },
    check: {
      prompt:
        "How does the detail 'tape suspended midair' mark a subtle emotional turning point for Lin during Scene 2?",
      choices: [
        "It shows the packing tape roll jammed right in the middle of sealing the Poetry carton",
        "It shows Lin pausing her brisk busyness to name the unspoken grief both siblings are avoiding",
        "It signals that Lin has changed her mind and plans to rehang the unlit paper lanterns across the rafters",
      ],
      correct: 1,
    },
    reteach:
      "When reading complex middle-school stories, dramas, and poems, listen on two channels at once: the Surface Channel (what happens and what gets spoken aloud) and the Undercurrent Channel (what gestures, pauses, symbols, and unspoken feelings really mean). In drama, never skip italicized stage directions—they carry half the characterization! In stories and poems, linger on recurring objects ('brass bell', 'height marks') and ask what larger emotional weight those ordinary objects carry.",
    transfer: {
      setting: "Sixth-grade poetry seminar",
      prompt:
        "While reading a Grades 6–8 lyric poem about an older brother leaving for college, a student sees the lines: 'His soccer cleats sit stiff by the mudroom door / holding dry clay from last October's final match.' What reading move best unlocks the lines' middle-school depth?",
      choices: [
        "Focusing strictly on literal household tips for scrubbing dry mud off leather athletic shoes",
        "Ignoring the mudroom imagery to count total syllables and consonant sounds across both lines",
        "Reading the stiff cleats and dried clay as images of absence and a past season frozen in memory",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this short dramatic exchange set on a train platform: 'AUNT BEA (smoothing an already-flat train ticket): Write when you reach Chicago, okay? And keep your coat buttoned near the lake. DEVON (hoisting his duffel twice though it weighs almost nothing): I'm twelve, Aunt Bea, not six. (He hesitates, then tucks her folded winter scarf into his top pocket.)' Which analysis reflects mature Grades 6–8 literary comprehension?",
      choices: [
        "Words and cues work in tension: Devon asserts independence aloud, yet pocketing her scarf reveals quiet affection.",
        "Aunt Bea assumes Devon cannot decipher printed train schedules, so she smooths his paper ticket flat beforehand.",
        "Devon's canvas duffel bag is packed too heavily for a twelve-year-old traveler to hoist comfortably onto a train.",
      ],
      correct: 0,
      rubric: {
        what: "comprehending Grades 6–8 stories, dramas, and poems by interpreting stage cues, subtext, symbols, and character nuance",
        notYet:
          "Reads dialogue strictly at face value or skips stage directions and symbolic objects that reveal unspoken meaning.",
        partly:
          "Follows the main plot or situation accurately, needing a prompt to unpack subtext or explain what a recurring object symbolizes.",
        yes: "Reads Grades 6–8 literature with strong comprehension, integrating literal plot, stage/descriptive cues, subtext, and symbolic imagery.",
      },
    },
  },

  "ccss.ela.6.rl.2": {
    materials:
      "Theme-vs-Topic Anchor Card (Topic = 1–2 Words | Theme = Universal Insight | Particular Details Proof) and an Objective Summary Checklist",
    stimulus:
      "The Brass Surveyor's Compass\nBefore Saturday's ravine hike, Mateo slipped his grandfather's heavy brass surveyor's compass off the study shelf without asking. He wanted to impress two eighth-grade scouts by taking bearings down Bear Creek without pulling out a phone. Midway across a slick mossy log, Mateo's boot slid; the compass tumbled out of his jacket pocket and struck a granite boulder, snapping a jagged crescent off its crystal glass face. Back home, Mateo hid the damaged compass behind stacked soup cans in the pantry, telling himself Grandfather rarely checked the study shelf anyway. All evening, however, the brass weight felt heavier in his stomach than it ever had in his coat. When Grandfather began searching the desk after supper for a map bearing, Mateo walked quietly to the pantry, placed the cracked compass on the kitchen table, and offered his savings from mowing lawns to pay a watchmaker for new glass. Grandfather traced the chipped rim, let out a long breath, and said softly, 'Glass can be replaced, Mateo—hiding a break is what cracks trust.'",
    teach:
      "In Grade 6 literature, a theme is never a single word like 'honesty' (that is a topic) and never a character-specific summary like 'Mateo broke a compass.' A theme is a universal insight about human life—carried across the story by particular details—such as 'Concealing a mistake damages trust far more deeply than admitting it honestly and taking responsibility.' Notice which concrete details carry that theme: hiding the compass behind soup cans makes the guilt feel 'heavier in his stomach,' and Grandfather's closing line distinguishes replaceable glass from fragile trust. Meanwhile, an objective summary of the story recounts the major plot arc neutrally—without judging Mateo as 'stupid' or adding your own lecture.",
    guided: {
      prompt:
        "Which statement best expresses a central theme of 'The Brass Surveyor's Compass' and identifies the particular details that carry it?",
      choices: [
        "Honest amends protect trust better than secrecy—shown by Mateo's pantry guilt, savings offer, and Grandfather's reply.",
        "Antique brass surveyor's compasses crack too easily along granite creeks, so modern scouts should always carry smartphones.",
        "Mateo behaved carelessly and selfishly because he wanted to show off for two older eighth-grade scouts on Bear Creek.",
      ],
      correct: 0,
      hint: "Look for a universal truth applicable beyond Mateo's specific hike, paired with the exact story details that build it.",
    },
    practice: {
      prompt:
        "Which summary of 'The Brass Surveyor's Compass' is completely accurate AND strictly objective (free of personal opinions or judgments)?",
      choices: [
        "Mateo made a foolish choice to snatch a priceless heirloom, got punished on a mossy log, and luckily learned his lesson in time.",
        "I think Mateo's grandfather acted far too leniently after Mateo carelessly shattered a lovely brass compass on a muddy ravine hike.",
        "After sneaking and cracking his grandfather's compass, Mateo hides it, feels guilty, confesses, and offers his savings for repairs.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each statement written about 'The Brass Surveyor's Compass' into Theme Statement, One-Word Topic, Supporting Detail, or Opinionated Judgment.",
      pairs: [
        [
          "Taking responsibility repairs relationships more reliably than concealing mistakes.",
          "Theme statement (universal insight)",
        ],
        [
          "Accountability and trust",
          "Topic (too brief to be a full theme)",
        ],
        [
          "Mateo hides the chipped compass behind soup cans, yet the guilt feels heavier all evening.",
          "Particular story detail carrying the theme",
        ],
        [
          "Mateo was totally cowardly for sticking the compass in a messy kitchen pantry.",
          "Personal judgment (omit from objective summary)",
        ],
      ],
    },
    check: {
      prompt:
        "How does the specific detail 'All evening, however, the brass weight felt heavier in his stomach than it ever had in his coat' help develop the story's theme?",
      choices: [
        "It hints that Mateo came down with a chill from hiking across wet creek stones all morning",
        "It shows secrecy weighs heavier than the accident itself, pushing Mateo toward honest confession",
        "It proves antique brass surveyor's compasses are far too bulky to fit comfortably inside hiking coats",
      ],
      correct: 1,
    },
    reteach:
      "Keep three separate lanes clear when analyzing literature: Lane 1 (Topic) = 1–2 words ('trust', 'courage'). Lane 2 (Theme) = a full sentence stating what the story reveals about human nature, backed by 2–3 concrete turning-point details—test it by removing every character's name! Lane 3 (Objective Summary) = Somebody -> Wanted -> Problem -> Turning Choice -> Outcome told in neutral reporter voice with ZERO judgment words ('foolish', 'awesome', 'should have').",
    transfer: {
      setting: "Short-story anthology response",
      prompt:
        "In a folktale, two proud sculptors spend months carving rival marble lions while ignoring a crumbling village footbridge; after autumn floods isolate the town, both set aside their rivalry to haul timber together and realize the sturdy bridge outlasts vanity. Which pair correctly states BOTH the theme and an objective summary?",
      choices: [
        "Theme: Bridges need sturdier oak timber than marble lions. Summary: Two foolish sculptors wasted months until a flood taught them better.",
        "Theme: Artists should avoid carving competitions during rainy seasons. Summary: Marble statues washed away while villagers stood watching.",
        "Theme: Shared need outweighs vanity. Summary: During a flood, two rival sculptors set aside competing statues to rebuild the village footbridge.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this micro-story: 'For weeks, Kenji mocked his younger sister's slow origami folds until an art-fair gust scattered his fragile paper crane tower across the gym floor. Watching her patiently refold each bent wing without a word of teasing, Kenji sat down beside her and asked her to teach him her steady crease.' Which response accurately states a theme backed by particular details AND keeps summary phrasing objective?",
      choices: [
        "Theme: Quiet kindness humbles pride and invites learning—shown when Kenji's sister calmly refolds his cranes and he asks her to teach him.",
        "Theme: Kenji acted unkindly toward his younger sister and completely deserved to see his flimsy paper crane tower blown apart in the gym.",
        "Theme: Delicate origami crane displays always require heavier cardboard backing whenever middle schools host crowded indoor art fairs.",
      ],
      correct: 0,
      rubric: {
        what: "determining a literary theme carried by particular details and summarizing the story objectively without personal opinions",
        notYet:
          "Confuses a one-word topic or narrow plot detail with a theme, or inserts personal judgments into the summary.",
        partly:
          "Identifies a sensible theme or mostly clean summary, needing support to connect specific story details to the theme or trim opinion words.",
        yes: "Formulates a universal theme grounded in particular textual details and summarizes the literary work accurately and neutrally.",
      },
    },
  },

  "ccss.ela.6.rl.3": {
    materials:
      "Episodic Plot & Character-Arc Map (Episode 1 -> Episode 2 -> Episode 3 -> Resolution + Character Response Row) and a mural-restoration story",
    stimulus:
      "Three Rungs Up the Mural Wall\n[Episode 1] When the neighborhood library hired sixth-grade volunteers to repaint its faded alley mural, Nadia immediately claimed the lead role. Armed with a laser level and rigid chalk grid, she redid every sketch line her two partners drew, insisting that even a half-inch wobble would ruin the whole brick wall.\n[Episode 2] Midway through Saturday afternoon, a sudden cloudburst streaked Nadia's pristine chalk grid into muddy gray drips. Seeing her blueprints erased, Nadia slammed her palette shut and announced they should cancel the project until someone brought professional waterproof stencils.\n[Episode 3] Before she climbed off the stepladder, nine-year-old Leo dipped a wide sponge in bright ochre and dabbed warm sunlight directly over a damp smudge, while Tariq sketched bold sweeping swallows freehand across the water stains. Watching the loose brushstrokes bring the dull brick alive, Nadia slowly set down her ruler, picked up a broad brush, and painted indigo shadows that echoed Tariq's curved wings.\n[Resolution] By dusk, the finished mural looked nothing like Nadia's stiff original chart—and when the head librarian stepped into the alley, Nadia stepped aside so Leo and Tariq could sign the corner right alongside her name.",
    teach:
      "Plots in middle-school stories and dramas do not teleport from beginning to end—they unfold across linked episodes, and each episode tests how characters respond and gradually change toward a resolution. Trace Nadia's arc across 'Three Rungs Up the Mural Wall': in Episode 1, she clings tightly to solitary perfectionism ('laser level', redoing partners' lines); in Episode 2, the rainstorm setback shatters her control and triggers an urge to quit; in Episode 3, watching Leo and Tariq adapt creatively sparks her turning-point shift—she literally sets down her ruler and blends her strokes with theirs; and by the Resolution, stepping aside so her teammates sign beside her proves her growth from controlling soloist to collaborative artist.",
    guided: {
      prompt:
        "How does the cloudburst in Episode 2 advance the plot and force Nadia's character toward change in 'Three Rungs Up the Mural Wall'?",
      choices: [
        "It damages the library alley wall permanently, forcing the head librarian to cancel the volunteer project",
        "Erasing her chalk grid strips away her rigid control, prompting Leo and Tariq's creativity to shift her mindset",
        "It reveals that Nadia already favored loose, spontaneous freehand painting before arriving at the alley",
      ],
      correct: 1,
      hint: "Look at what the rain destroys (her rigid grid) and compare Nadia's immediate reaction in Episode 2 with her new choice in Episode 3.",
    },
    practice: {
      prompt:
        "Which specific action in Episode 3 visually signals the exact moment Nadia begins to change?",
      choices: [
        "She sets down her ruler and paints indigo shadows echoing Tariq's freehand wings.",
        "She brings out her laser level again and corrects every outline her younger partners started.",
        "She climbs down the stepladder to order waterproof wall stencils from an art supply shop.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each episode of 'Three Rungs Up the Mural Wall' to how Nadia responds or transforms along the plot arc.",
      pairs: [
        [
          "Episode 1 (laser level, redoing teammates' lines)",
          "Establishes Nadia's rigid perfectionism and need for control",
        ],
        [
          "Episode 2 (rain streaks chalk grid; Nadia slams palette shut)",
          "Complication reveals fragility of her perfectionism under pressure",
        ],
        [
          "Episode 3 (sets down ruler and echoes partners' curved brushstrokes)",
          "Turning point: adapts creatively and joins teammates' flow",
        ],
        [
          "Resolution (steps aside so Leo and Tariq sign beside her)",
          "Demonstrates lasting shift toward shared credit and collaboration",
        ],
      ],
    },
    check: {
      prompt:
        "Compare Nadia's behavior in Episode 1 with her gesture in the Resolution. What evidence confirms her character truly transformed rather than merely tolerating the rain?",
      choices: [
        "In both scenes she guards her brushes closely and keeps younger volunteers away from the brick alley",
        "In the Resolution she quietly paints over the alley corner to restore her stiff original chalk blueprint",
        "She moves from redoing teammates' work to stepping aside so Leo and Tariq sign right beside her",
      ],
      correct: 2,
    },
    reteach:
      "Map any middle-school plot on a two-track timeline: Top Track = Episodes (Event 1 -> Obstacle -> Turning Event -> Resolution); Bottom Track = Character Thermostat right underneath each event (How does the character react here? What belief gets challenged? What concrete choice proves they changed?). Characters rarely flip overnight—track the small physical hand-offs (slamming the palette -> setting down the ruler -> stepping aside at the signature corner) to prove every step of the arc.",
    transfer: {
      setting: "School drama-club script study",
      prompt:
        "In a three-scene play, shy stagehand Omar refuses to speak above a whisper in Scene 1, panics when the lead actor loses his voice before curtain in Scene 2, steps onto the spotlight reading lines steadily in Scene 3, and volunteers to audition for spring theater in the final curtain call. How do the episodes shape Omar's change?",
      choices: [
        "Scene 2's crisis pushes Omar onstage, and steadying through Scene 3 builds confidence for spring auditions",
        "Omar remains equally silent and terrified from Scene 1 through the final curtain call without growing at all",
        "The three scenes prove stagehands should stay backstage instead of holding backup scripts during live shows",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this episodic summary: '(1) At summer camp, Rafael guards his canoe paddle nervously and insists on steering solo; (2) When crosswinds spin his canoe toward sunken branches, camper Kai calls steady stroke counts from the bow; (3) Matching Kai's rhythm, Rafael guides them clear of the shoal; (4) Next morning, Rafael invites Kai to plan the river route together.' Which analysis best describes how the plot unfolds and changes Rafael?",
      choices: [
        "The crosswind episode proves solo steering keeps canoes far safer than matching stroke counts with a bow partner.",
        "Through a rising crisis and synchronized teamwork, the episodes shift Rafael from guarded solo control to trust.",
        "Rafael changes his mind randomly between Episode 1 and Episode 4 without any river obstacle prompting growth.",
      ],
      correct: 1,
      rubric: {
        what: "describing how a story or drama unfolds in linked episodes and tracing how characters respond and change toward a resolution",
        notYet:
          "Lists disconnected story events or labels a character trait at the start without tracing how later episodes reshape the character.",
        partly:
          "Outlines the main sequence of episodes accurately, needing support to pinpoint the turning-point response that explains the character's change.",
        yes: "Traces the episodic progression clearly and links specific complications and responses to how the character evolves by the resolution.",
      },
    },
  },

  "ccss.ela.6.rl.4.meaning": {
    materials:
      "Word-Choice & Tone Impact Chart (Exact Loaded Phrase | Figurative/Connotative Meaning | Effect on Mood & Tone) and a coastal-pier story excerpt",
    stimulus:
      "Low Tide at the Cannery Pier\nBy late November, the abandoned sardine cannery leaned over rust-chewed pilings while gray harbor fog swallowed the distant bell buoy whole. Beneath the sagging boardwalk, barnacles clung like cold bone to every beam. When Uncle Ray offered a brittle laugh and said the town would bounce back by spring, Elena did not argue; she simply hoarded the last warm ember of heat inside her coat pockets and watched dark tidewater retreat from the shore.",
    teach:
      "In Grade 6 literature, single word choices act like lighting directors on a stage: figurative images and connotative words shape BOTH what a phrase means in context and the emotional tone of the entire scene. Study four loaded phrases in 'Low Tide at the Cannery Pier': 'rust-chewed pilings' personifies corrosion as something slowly gnawing the dock away; 'fog swallowed the distant bell buoy whole' turns ordinary mist into an eerie, isolating force; 'a brittle laugh' carries a fragile, forced connotation—suggesting Uncle Ray's optimism could snap under pressure; and 'hoarded the last warm ember of heat' implies scarcity and quiet worry rather than comfort. Change those four phrases to neutral synonyms and the melancholic tone evaporates.",
    guided: {
      prompt:
        "In 'Low Tide at the Cannery Pier', what does the connotative phrase 'a brittle laugh' reveal about Uncle Ray's mood and the passage's tone?",
      choices: [
        "It signals that Uncle Ray feels lighthearted because November sardine catches have recovered smoothly",
        "It implies Uncle Ray chipped a tooth on a hard biscuit earlier while strolling down the boardwalk",
        "It suggests a thin, forced laugh—deepening the scene's fragile, uneasy tone despite his hopeful words",
      ],
      correct: 2,
      hint: "Think about what 'brittle' describes physically (hard yet ready to crack or snap) and apply that quality to someone forcing an optimistic laugh.",
    },
    practice: {
      prompt:
        "How does the author's choice of the verb 'hoarded' in 'she simply hoarded the last warm ember of heat inside her coat pockets' shape meaning more strongly than writing 'kept'?",
      choices: [
        "'Hoarded' suggests Elena literally stashed glowing wood embers inside both wool jacket pockets",
        "'Hoarded' connotes desperate scarcity, highlighting how cold and depleted the pier feels around her",
        "'Hoarded' injects a lively, playful tone suggesting Elena delights in crisp November coastal walks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each loaded phrase from 'Low Tide at the Cannery Pier' to how it shapes contextual meaning and tone.",
      pairs: [
        [
          "'rust-chewed pilings'",
          "Personifies decay as gnawing away at the pier's foundation",
        ],
        [
          "'fog swallowed the distant bell buoy whole'",
          "Creates an ominous, isolating sense of disappearance",
        ],
        [
          "'barnacles clung like cold bone'",
          "Harsh simile reinforcing a stark, lifeless atmosphere",
        ],
        [
          "'a brittle laugh'",
          "Connotes forced, fragile optimism that barely hides worry",
        ],
      ],
    },
    check: {
      prompt:
        "Suppose the author revised sentence 1 to read: 'The closed sardine cannery stood on older wooden pilings while light mist drifted past the bell buoy.' How would that edit change the passage's tone?",
      choices: [
        "Neutral phrasing softens the grim, eerie decline into a calm, matter-of-fact harbor scene",
        "The edit intensifies the sinister atmosphere and makes the fog feel more threatening than before",
        "The tone stays identical because factual nouns like 'cannery', 'pilings', and 'buoy' stay untouched",
      ],
      correct: 0,
    },
    reteach:
      "To analyze how a literary word choice drives meaning and tone, run the 'Swap-Out Test.' Pick a potent phrase—like 'brittle laugh' or 'hoarded warmth'—and replace it mentally with a plain everyday substitute ('quiet laugh', 'held warmth'). Notice the exact drop in mood! Whatever tension, fragility, dread, or tenderness vanishes during the swap-out is the precise connotative or figurative work the author engineered.",
    transfer: {
      setting: "Middle-school creative writing workshop",
      prompt:
        "A peer's fantasy draft reads: 'The silver crown squatted atop the velvet pillow while whispers slithered down the marble corridor.' What meaning and tone do the verbs 'squatted' and 'slithered' inject into the royal hall?",
      choices: [
        "They establish a warm, joyful coronation mood celebrating peace across the marble palace",
        "They cast uneasy suspicion, making the crown feel intrusive and court gossip feel sneaky",
        "They notify readers literally that palace guards carried pet frogs and snakes down the hall",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read these lines from a literary poem: 'Before dawn, the furnace coughed awake / and spilled thin coins of amber light / across the floorboards where my father / laced his salted work boots without waking us.' How do the word choices 'coughed awake' and 'thin coins of amber light' shape meaning and tone?",
      choices: [
        "They show the family's brand-new furnace rattled loudly and spilled loose metal change across the floor.",
        "They build a biting, sarcastic tone mocking early winter shifts and worn-out household heating ducts.",
        "'Coughed awake' conveys an aging, weary furnace while 'thin coins' makes scant light feel precious and tender.",
      ],
      correct: 2,
      rubric: {
        what: "determining figurative and connotative meanings in literature and analyzing how specific word choices shape meaning and tone",
        notYet:
          "Interprets evocative literary phrases strictly literally or describes tone vaguely without tying it to specific word choices.",
        partly:
          "Explains the figurative sense of a phrase accurately, needing a prompt to articulate how its connotation shapes the passage's overall tone.",
        yes: "Determines figurative and connotative word meanings precisely and analyzes how specific diction shapes both local meaning and overall literary tone.",
      },
    },
  },

  "ccss.ela.6.rl.5": {
    materials:
      "Stanza-Architecture Map (Stanza 1 Setting | Stanza 2 Turning Spark | Stanza 3 Theme Shift | Stanza 4 Transformed Echo) and a four-stanza observatory poem",
    stimulus:
      "Night Shift at the Hilltop Observatory\n[Stanza 1]\nInside the frost-rimmed iron dome,\nthe gears tick slow, the clock keeps time;\nI log cold stars completely lone\nabove the sleeping valley's rime.\n\n[Stanza 2]\nThen—white as chalk across black slate—\na Perseid tears the northern sky,\nso sudden that I drop my pen\nand let the brass logbook drift by.\n\n[Stanza 3]\nDown in the town a porch light blinks,\na thousand roofs tilt toward that flame;\nthough walls divide each darkened house,\nwe share one fleeting flash by name.\n\n[Stanza 4]\nThe iron dome resumes its hum,\nthe pencil settles in my hand;\nthe night still holds its frosty chill,\nyet I no longer watch alone.",
    teach:
      "Every stanza, scene, chapter, or pivotal sentence in a literary work is a load-bearing piece inside a larger design—it either builds the setting, turns the plot, or deepens the theme. Trace how all four stanzas fit together in 'Night Shift at the Hilltop Observatory': Stanza 1 establishes an isolated, mechanical setting ('frost-rimmed iron dome', 'completely lone'); Stanza 2 inserts a sudden dramatic break ('Then—white as chalk...') that interrupts routine when a bright meteor streaks past; Stanza 3 pivots outward from the dome down to the town, developing the poem's theme of unseen human connection under one sky; and Stanza 4 deliberately echoes Stanza 1's quiet dome and frosty chill—flipping 'completely lone' into 'no longer watch alone' to seal the transformation.",
    guided: {
      prompt:
        "How does Stanza 2 fit into the overall structure of 'Night Shift at the Hilltop Observatory'?",
      choices: [
        "It creates a sudden visual turning point, breaking Stanza 1's routine with a bright meteor",
        "It echoes the drowsy, slow-moving routine of Stanza 1 without introducing any fresh visual shift",
        "It reveals the astronomer nodded off over the brass logbook and missed the Perseid shower completely",
      ],
      correct: 0,
      hint: "Notice the opening dash ('Then—white as chalk...') and how dropping the pen breaks the steady clockwork routine established in Stanza 1.",
    },
    practice: {
      prompt:
        "How does Stanza 3 develop the poem's central theme rather than merely continuing the sky description from Stanza 2?",
      choices: [
        "It details the scientific orbital path of Perseid comet dust burning in Earth's upper atmosphere",
        "It turns downward to town porch lights and rooftops, revealing shared wonder links separate homes",
        "It introduces thick valley fog that forces the astronomer to seal the iron dome ahead of schedule",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each stanza of 'Night Shift at the Hilltop Observatory' to its structural contribution to setting, plot turn, or theme.",
      pairs: [
        [
          "Stanza 1 (frost-rimmed dome, ticking gears, 'completely lone')",
          "Establishes isolated setting and steady routine",
        ],
        [
          "Stanza 2 (sudden Perseid meteor, dropped pen)",
          "Provides the dramatic plot interruption / turning spark",
        ],
        [
          "Stanza 3 (town porch lights, 'share one fleeting flash')",
          "Develops the theme of quiet community under one sky",
        ],
        [
          "Stanza 4 (dome hums again, 'no longer watch alone')",
          "Creates a circular structural echo measuring internal change",
        ],
      ],
    },
    check: {
      prompt:
        "Why does the poet mirror Stanza 1's setting details ('iron dome', 'frosty chill') inside Stanza 4 while changing the final line to 'yet I no longer watch alone'?",
      choices: [
        "To indicate that a second colleague hiked up the frosty ridge and stepped inside the observatory",
        "Because the poet recycled Stanza 1's rhyme sounds to finish the closing lines more effortlessly",
        "To frame a circular contrast showing that while the cold setting stayed unchanged, the speaker feels connected",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing literary structure, imagine the poem, drama, or story as four interlocking gears. Ask two crisp questions about the target sentence, scene, or stanza: (1) What job does THIS piece perform right where it sits—does it build setting, trigger a plot turn, contrast an earlier moment, or crystallize the theme? (2) If this single stanza or scene disappeared, what bridge between before and after would break? Spotting callbacks—like Stanza 4 echoing Stanza 1 with one decisive twist—is a hallmark of strong middle-school analysis.",
    transfer: {
      setting: "Middle-school novel study",
      prompt:
        "In a historical novel about a drought-stricken prairie farm, Chapter 1 opens with a single short sentence: 'The creek bed cracked like an empty teacup,' and the final chapter closes with 'Rainwater brimmed inside the creek's cup.' How does that closing sentence fit the novel's overall structure?",
      choices: [
        "It creates a structural bookend echoing the opening metaphor to signal renewal and resolution",
        "It reveals that the farm family lost their porcelain kitchen dishes during a summer thunderstorm",
        "It introduces a brand-new subplot about opening a prairie tea parlor after the harvest ends",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this three-scene play outline: Scene 1 shows bright festival lanterns and laughing bakers preparing for Harbor Day; Scene 2 inserts a brief two-minute silent vignette of storm buoys clanging furiously against darkening harbor swells; Scene 3 returns to the cheerful bakery unaware of the approaching gale. What structural job does Scene 2 perform inside the play?",
      choices: [
        "It resolves the festival conflict immediately so Scene 3 can unfold as a calm celebratory epilogue.",
        "It builds suspense and foreshadows peril by cutting away to a threat the bakers do not yet see.",
        "It recounts the historical construction of local harbor buoys without influencing the play's plot.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how a specific sentence, chapter, scene, or stanza fits a literary text's overall structure and develops theme, setting, or plot",
        notYet:
          "Paraphrases a stanza or scene in isolation without explaining how it links to earlier or later parts of the work.",
        partly:
          "Notes a surface role like 'begins the poem' or 'adds excitement', needing a prompt to connect that part specifically to setting, plot turn, or theme development.",
        yes: "Analyzes precisely how a single sentence, scene, or stanza functions within the text's overall architecture to advance theme, setting, or plot.",
      },
    },
  },

  "ccss.ela.6.rl.6": {
    materials:
      "Narrator-Voice Craft Lens (What Narrator Claims | What Narrator Notices | Action vs. Words Gap | Interior Tone) and a first-person story excerpt",
    stimulus:
      "The Hallway Chess Ledger\nHonestly, I could not care less about joining the middle-school chess club. Sitting inside Room 204 every Thursday while twelve kids hunch over plastic knights sounds like voluntary detention. Still, since my locker happens to be three hallways over—fine, completely across the building—I occasionally detour past Room 204's glass door just to stretch my legs. Yesterday I noticed seventh grader Sasha left her kingside bishop unguarded on move nine, which any serious player would spot immediately. When I got home, I wrote her exact board layout in the back of my math notebook only to prove to myself that my counter-strategy would have worked in four moves. Definitely not because I want a seat at those tables.",
    teach:
      "Grade 6 point-of-view analysis goes far deeper than merely saying 'It is first person because it uses I.' You analyze the craft moves an author makes to DEVELOP the narrator's or speaker's distinct voice and perspective! Look at how the author builds Devon's guarded, secretly eager point of view in 'The Hallway Chess Ledger': (1) Defensive self-talk ('Honestly, I could not care less...', 'Definitely not because...') shows him trying to convince himself; (2) A funny self-correction ('three hallways over—fine, completely across the building') catches him letting the truth slip; (3) Selective sharp observation (spotting Sasha's unguarded kingside bishop on move nine) reveals deep expertise; and (4) The gap between his dismissive words and his obsessive notebook replay lets the reader see his true desire to belong long before he admits it.",
    guided: {
      prompt:
        "How does the author develop Devon's point of view in 'The Hallway Chess Ledger' through the self-correction 'three hallways over—fine, completely across the building'?",
      choices: [
        "It shows Devon struggles to navigate the hallway layout and locker wings of his new middle school",
        "It exposes the comic gap between Devon's claim of indifference and detouring across school to watch",
        "It shifts the passage abruptly from first-person interior narration into an omniscient third-person voice",
      ],
      correct: 1,
      hint: "Why would someone who claims to hate chess club walk all the way across the building past Room 204—and why does the author let him admit that slip mid-sentence?",
    },
    practice: {
      prompt:
        "Which combination of authorial techniques reveals Devon's genuine passion for chess despite his repeated denials?",
      choices: [
        "Having the principal announce over the morning intercom that Devon captured last year's regional trophy",
        "Formatting the entire passage as a neutral encyclopedia reference entry explaining standard chess rules",
        "Showing him spot an unguarded kingside bishop on move nine and replay a four-move counter at home",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each craft move in 'The Hallway Chess Ledger' to what it builds in the narrator's point of view.",
      pairs: [
        [
          "'Honestly, I could not care less... Definitely not because I want a seat'",
          "Defensive tone revealing pride and fear of rejection",
        ],
        [
          "'three hallways over—fine, completely across the building'",
          "Mid-sentence self-correction exposing unreliable rationalization",
        ],
        [
          "Spotting 'her kingside bishop unguarded on move nine'",
          "Sharp technical detail revealing deep chess knowledge",
        ],
        [
          "Calling club meetings 'voluntary detention' while logging board layouts at home",
          "Contradiction between stated attitude and private behavior",
        ],
      ],
    },
    check: {
      prompt:
        "How would rewriting 'The Hallway Chess Ledger' from Sasha's point of view inside Room 204 fundamentally alter what the reader perceives?",
      choices: [
        "Readers lose Devon's defensive thoughts and notebook sketches, seeing only a classmate watching outside",
        "Sasha would automatically know every board diagram Devon drew inside his math notebook back at home",
        "The tone would remain identical because two middle-school witnesses interpret hallway scenes the same way",
      ],
      correct: 0,
    },
    reteach:
      "To explain HOW an author builds a narrator's or speaker's voice, look under the hood at four storytelling levers—not just pronouns ('I' vs. 'he/she'). Lever 1 (Filter): What details does this narrator zoom in on or ignore? Lever 2 (Voice & Tone): Does the narrator sound sarcastic, defensive, awe-struck, or formal? Lever 3 (Inner Thought): What private worries or self-corrections spill onto the page? Lever 4 (Say-vs-Do Gap): Do the narrator's actions quietly contradict their own claims? Naming these specific levers explains point-of-view development like a literary critic.",
    transfer: {
      setting: "Poetry analysis journal",
      prompt:
        "In a dramatic monologue poem, the speaker is an old city oak tree calling rushing commuters 'ants in shiny shells' and remembering 'when horse hooves clacked like dry rain.' Which craft move primarily develops this speaker's distinctive point of view?",
      choices: [
        "Cataloging contemporary downtown street intersections in strict alphabetical order using neutral prose",
        "Using scale-shrinking metaphors and century-deep memory to build a slow, towering nonhuman vantage",
        "Switching abruptly into objective third-person narration whenever a commuter bus turns past the curb",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short narrative opening: 'My little brother insists our new puppy is a genius. True, Biscuit chewed both my math homework and the couch tassel before noon, yet when he trotted straight to my door carrying my missing left sneaker during a thunderclap, I decided—purely for scientific fairness—to add one extra treat to his bowl.' How does the author develop the narrator's point of view here?",
      choices: [
        "By keeping the narrator strictly irritated and impatient with the puppy from the first line to the last.",
        "By adopting an all-knowing third-person voice that reveals what Biscuit is plotting inside the kitchen.",
        "Through dry, playful inner voice—pairing mock complaints with a witty excuse ('scientific fairness') showing fondness.",
      ],
      correct: 2,
      rubric: {
        what: "explaining the specific narrative techniques an author uses to develop a narrator's or speaker's point of view",
        notYet:
          "Only identifies 'first person' or 'third person' by pronoun without explaining how diction, interior monologue, or detail selection builds the voice.",
        partly:
          "Describes the narrator's attitude accurately, needing support to point out the specific textual techniques (such as self-contradiction or selective detail) the author uses.",
        yes: "Explains clearly how the author constructs a narrator's or speaker's point of view through voice, tone, selective observation, interior monologue, and contrast between words and actions.",
      },
    },
  },

  "ccss.ela.6.rl.7": {
    materials:
      "Page-vs-Performance Comparison Chart (What Print Leaves Open to Imagination | What Audio/Stage Staging Supplies | Shared Core Effect) and a paired drama script & staging guide",
    stimulus:
      "Version 1 — Print Drama Script: 'Two Minutes to Midnight'\n[Setting: High inside a stone bell tower. Massive brass gears surround a cracked pendulum arm. 11:58 PM.]\nHANNAH (leaning over the main gear with a wrench): The escape wheel's jammed! If the tooth doesn't catch before midnight, the whole town square wakes up to silence.\nMASTER EMIL (calmly holding a lantern closer): Stop fighting the brass, Hannah. Listen to the rhythm between the clicks—not the metal.\nHANNAH (exhaling slowly, adjusting her grip): There... wait—it's turning!\n\nVersion 2 — Live Theater & Audio Production Notes\n• Sound Design: A booming mechanical tick-tock reverberates through surround speakers, speeding subtly from 60 to 72 beats per minute during Hannah's opening line, then abruptly halting into three full seconds of stark silence on 'jammed!' before a warm low chime swells when the wheel catches.\n• Lighting & Staging: Harsh blue moonlight cuts diagonally across towering shadowed gears while Master Emil's handheld lantern bathes only Hannah's hands in a tight circle of warm amber.\n• Vocal Delivery: The actor playing Emil pauses two beats before speaking and drops his voice to a quiet, unhurried cadence that steadies the entire theater.",
    teach:
      "Reading a story, drama, or poem on the page and experiencing an audio, video, or live staging are two distinct artistic encounters—neither simply replaces the other. Compare Version 1 and Version 2 of 'Two Minutes to Midnight': when reading the print script, YOU act as director—you hear Hannah's urgency in your own head, imagine how cramped or shadowy the tower feels, and choose how long Hannah pauses before 'it's turning!' In the live/audio staging, production artists lock in concrete sensory choices: accelerating ticking sound effects followed by three seconds of dead silence physically heighten suspense in your chest, while contrasting blue moonlight against Emil's warm amber lantern visually dramatizes calm guidance amid crisis. Comparing what you see and hear each way sharpens critical media literacy.",
    guided: {
      prompt:
        "What specific dramatic effect does the live audio staging add in Version 2 that a silent reader of the print script in Version 1 must invent mentally?",
      choices: [
        "The core plot situation showing Hannah attempting to free a jammed clock gear before midnight",
        "The character names Hannah and Master Emil paired with the 11:58 PM stone bell-tower setting",
        "Accelerating 72-bpm surround ticking that drops abruptly into three seconds of dead silence",
      ],
      correct: 2,
      hint: "Look closely at the Sound Design bullet in Version 2: what happens acoustically right as Hannah says 'jammed!' that is never printed in Version 1?",
    },
    practice: {
      prompt:
        "What creative advantage does reading the print script (Version 1) offer compared with watching a single staged performance (Version 2)?",
      choices: [
        "Print lets readers imagine lighting, voices, and pacing freely—and reread lines—without one fixed staging",
        "Print ensures every silent reader experiences the exact same surround-sound brass chime volume and tempo",
        "Print automatically projects live amber lantern circles and blue moonlight shadows across the paper page",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each experience of 'Two Minutes to Midnight' into Print Reading Only, Live/Audio Staging Only, or Shared by Both Versions.",
      pairs: [
        [
          "Freedom to imagine your own tower lighting, Emil's accent, and pause lengths",
          "Unique to reading the print script",
        ],
        [
          "Accelerating 72-bpm ticking cutting into three seconds of sudden silence",
          "Unique to the live/audio production",
        ],
        [
          "Tight amber lantern circle contrasting against harsh blue moonlight",
          "Unique to the live/audio production",
        ],
        [
          "Master Emil advising Hannah to listen to the rhythm rather than fight the brass",
          "Shared across both print and live versions",
        ],
      ],
    },
    check: {
      prompt:
        "In Version 2, how does the actor playing Master Emil's vocal delivery—pausing two beats and dropping into a quiet, unhurried cadence—interpret the print stage direction '(calmly holding a lantern closer)'?",
      choices: [
        "It overrides the print script by recasting Master Emil as an impatient, shouting tower supervisor",
        "It turns the brief cue 'calmly' into audible pacing so audiences feel Emil steadying the room's panic",
        "It cuts Hannah's spoken dialogue entirely so the brass escape wheel catches without any wrench work",
      ],
      correct: 1,
    },
    reteach:
      "When comparing print with audio, video, or live theater, set up a three-column comparison: Column 1 (My Mental Movie from Print) — what images, voices, and tempos did my imagination build from the words? Column 2 (Director's Concrete Choices) — what camera angles, lighting contrasts, music swells, pauses, or sound effects did the live/recorded version add or emphasize? Column 3 (Trade-Off) — what grew sharper through real sound and sight, and what imaginative openness did print preserve?",
    transfer: {
      setting: "Public library audiobook listening station",
      prompt:
        "A sixth grader first reads Robert Frost's quiet winter poem 'Stopping by Woods on a Snowy Evening' silently, imagining crisp hush and wide white space, and then listens to a professional audio recording featuring hushed cello undertones and long pauses between stanzas. How should the student compare the two experiences?",
      choices: [
        "Decide that adding quiet cello music renders the printed stanzas inaccurate and harder to interpret",
        "Conclude that silent reading and spoken recordings always produce identical sensory impressions for every reader",
        "Contrast print's visual layout and personal pace with the audio's breath pauses and cello stillness",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare reading a print suspense novel chapter—where two paragraphs describe a character's racing inner doubts before opening a cellar door—against watching the film adaptation, which omits the voiceover thoughts and instead zooms tightly onto a trembling hand beside flickering stair shadows while violin strings rise sharply. Which comparison captures what a viewer perceives differently across the two media?",
      choices: [
        "Print directly reveals nuanced inner doubts, whereas film conveys dread through close-ups, shadows, and rising strings.",
        "The film supplies more explicit internal monologue than the novel because close-up lenses capture exact unspoken words.",
        "Both versions depend exclusively on spoken character dialogue without relying on lighting, pacing, or sound cues.",
      ],
      correct: 0,
      rubric: {
        what: "comparing and contrasting the experience of reading a story, drama, or poem with listening to or viewing an audio, video, or live version",
        notYet:
          "States only a personal preference ('the movie was better') without comparing concrete visual, auditory, or interpretive differences between print and performance.",
        partly:
          "Notes one concrete difference such as sound effects or lighting, needing support to compare it with what print reading supplies or leaves open.",
        yes: "Compares print and audio/video/live versions insightfully, analyzing specifically what readers see and hear mentally versus how staging, sound, lighting, or delivery shape perception.",
      },
    },
  },

  "ccss.ela.6.rl.9": {
    materials:
      "Cross-Genre Theme Venn Chart (Historical Fiction Craft | Shared Theme | Lyric Poem Craft) and paired texts on carrying heritage across distance",
    stimulus:
      "Text A — Historical Fiction Excerpt: 'Trunk Two, Pier Nine' (1911)\nInside the crowded tenement kitchen, twelve-year-old Mira watched her grandmother wrap the dented brass samovar in two faded winter shawls. 'We have room for one coat or that kettle, Baba,' Mira's father reminded gently from the doorway, gesturing toward the battered steamer trunk bound for New York. Grandmother did not hesitate. She folded her heavy wool coat onto a neighbor's chair and wedged the samovar snugly beside the family photographs. 'A coat warms one winter,' she told Mira as she snapped the iron clasps shut. 'Boiling tea for strangers in a new land keeps our whole village alive.'\n\nText B — Free-Verse Lyric Poem: 'Cedar Chest, Fourth-Floor Walk-Up'\nThree cities north of mango groves,\nmy grandmother's cedar chest still sighs\nwhenever rain taps our radiator pipes.\nLift the brass latch—no tickets inside,\nonly cardamom pods, embroidered hems,\nand recipe cards stained cinnamon-brown.\nMaps draw borders straight as rulers;\na scent of warm wood crosses every line,\nrebuilding home inside a rented room.",
    teach:
      "Different literary forms and genres can explore the EXACT same universal theme using completely different artistic toolkits. Compare Text A ('Trunk Two, Pier Nine' — historical fiction) and Text B ('Cedar Chest, Fourth-Floor Walk-Up' — free-verse lyric poem): BOTH works illuminate a shared theme—that ordinary family objects carry cultural memory and preserve a sense of home even across geographic displacement. Notice HOW their genres shape their approaches: the historical fiction builds the theme through a specific 1911 emigration moment, character dialogue, and a concrete sacrifice (trading a winter coat to pack the brass samovar), whereas the lyric poem condenses generations of relocation into compressed sensory imagery ('cardamom pods', 'stained cinnamon-brown'), personification ('cedar chest still sighs'), and a closing metaphor contrasting rigid maps against memory.",
    guided: {
      prompt:
        "What central theme unites Text A (historical fiction) and Text B (free-verse lyric poem), even though they belong to different literary genres?",
      choices: [
        "Everyday heirlooms and sensory traditions preserve belonging and heritage across geographic distance",
        "Relocating to a fourth-floor city walk-up requires selling heavy brass cookware before winter snows arrive",
        "Immigrant travelers should always pack warm wool winter coats ahead of recipes or family photographs",
      ],
      correct: 0,
      hint: "Look past the specific objects (a brass samovar vs. a cedar chest) and ask what both objects accomplish for families living far from their original homes.",
    },
    practice: {
      prompt:
        "How does the historical-fiction form of Text A develop this shared theme differently from the lyric-poem form of Text B?",
      choices: [
        "Text A builds rhyming stanzas about rain tapping radiator pipes, whereas Text B uses courtroom speeches",
        "Text A uses dialogue and a packing dilemma, while Text B uses compressed sensory imagery and map metaphor",
        "Text A rejects the notion that physical objects hold memory, whereas Text B argues objects replace family",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each literary strategy into Text A (Historical Fiction), Text B (Lyric Poem), or Shared Across Both Forms.",
      pairs: [
        [
          "Conflict and dialogue over packing a coat versus a brass samovar in 1911",
          "Historical fiction craft (Text A)",
        ],
        [
          "Compressed line breaks, personification ('chest still sighs'), and map metaphor",
          "Lyric poetry craft (Text B)",
        ],
        [
          "Using humble household objects to preserve ancestral home across distance",
          "Shared theme across both genres",
        ],
        [
          "Sensory details of cardamom pods and cinnamon-stained recipe cards",
          "Lyric poetry craft (Text B)",
        ],
      ],
    },
    check: {
      prompt:
        "Compare the closing lines of both texts ('Boiling tea for strangers in a new land keeps our whole village alive' vs. 'a scent of warm wood crosses every line, / rebuilding home inside a rented room'). What nuance distinguishes each genre's ending?",
      choices: [
        "Text A suggests new immigrants avoid rented walk-ups, whereas Text B focuses strictly on 1911 harbor piers",
        "Both endings conclude with bitter regret that ancestral homes vanish permanently after moving across borders",
        "Text A stresses shared hospitality through dialogue; Text B evokes quiet personal memory via figurative scent",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two different forms or genres—like a story and a poem, or historical fiction and fantasy—run the Same-Core / Different-Craft checklist. First, lock down the Same Core: state the shared theme in one clean sentence that fits BOTH texts without naming characters. Second, map Different Craft across three columns: (1) Structure (plot conflict & scenes vs. stanzas & line breaks); (2) Voice (dialogue & narrative action vs. lyrical speaker & metaphor); and (3) Emphasis (how each form spotlights a distinct shade of the same human truth).",
    transfer: {
      setting: "Middle-school literature anthology",
      prompt:
        "A student compares a realistic story about a sixth grader defending a bullied classmate in the cafeteria against a fantasy fable about a tiny wren confronting a looming hawk to shield a nest of field mice. Both treat the theme of moral courage despite unequal size. Which cross-genre comparison is strongest?",
      choices: [
        "The fantasy fable proves realistic middle-school cafeterias face literal hawks swooping above lunch tables",
        "The realistic story grounds courage in social risk and peer dialogue; the fable magnifies it via animal scale",
        "Only realistic fiction expresses a real theme because fantasy fables use talking creatures strictly for humor",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two texts sharing the theme that human curiosity flourishes when people risk stepping past familiar boundaries: (1) A fantasy adventure chapter in which an apprentice cartographer sails past the 'Uncharted Mist' marked with sea serpents to discover friendly island astronomers; (2) A sonnet describing a young stargazer pushing open a shuttered attic window to trade candlelight for constellations. Which analysis compares how the two genres treat the shared theme?",
      choices: [
        "The fantasy chapter uses voyage and mythical peril; the sonnet distills discovery into opening one attic shutter.",
        "The fantasy chapter warns against curiosity because sea serpents live offshore, while the sonnet praises candlelight.",
        "Both genres rely identically on multi-chapter sea voyages and mythical creature battles to build their shared theme.",
      ],
      correct: 0,
      rubric: {
        what: "comparing and contrasting how texts in different literary forms or genres approach similar themes and topics",
        notYet:
          "Describes each text separately or notes only surface topic differences without naming a shared theme or comparing genre craft.",
        partly:
          "Identifies the shared theme accurately across two texts, needing support to compare how each form's structure, imagery, or plot mechanics shapes that theme differently.",
        yes: "Articulates the shared theme clearly and compares concretely how differing literary forms or genres use distinct craft tools to develop that theme.",
      },
    },
  },
};
