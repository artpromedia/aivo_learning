/**
 * Wave 2 Grade 5 Reading & Language Arts skill lessons (`ela-g5`).
 *
 * Covers all 29 Grade 5 reading and language skills across vocabulary, phonics &
 * word recognition, fluency, informational text, and literature. Every lesson
 * follows the full 7-phase instructional arc with upper-elementary academic models,
 * concrete materials, bespoke Grade 5 passages (`stimulus`), self-paced access,
 * and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (8 skills)
  // =========================================================================

  "ccss.ela.5.l.4": {
    materials: "two-step word-solving strategy cards (Context Logic, Classical Roots, Reference Check), highlighter strips, and a Grade 5 science vocabulary notebook",
    stimulus:
      "Mapping the Mariana Trench\nIn 1960, explorers descended nearly seven miles into the Pacific Ocean inside a thick-walled bathysphere built to withstand crushing pressure. Down in the trench—not a backyard drainage ditch, but a steep underwater canyon—sunlight disappears completely. Yet deep-sea cameras recorded luminescent jellyfish glowing blue-green in the pitch-black water. Biologists still consult specialized abyssal charts to map creatures living in the deepest zone of the sea floor.",
    teach:
      "Strong Grade 5 readers treat unfamiliar and multiple-meaning words with a flexible two-step repertoire instead of relying on a single guess. Step 1 chooses the best opening tool: use context logic when the sentence clarifies a multiple-meaning word like 'trench' (contrasting a backyard ditch with an underwater canyon) or shows 'luminescent' through 'glowing blue-green in the pitch-black water'; use Greek and Latin parts when roots jump out, as 'bathy-' (deep) and 'sphere' (round chamber) unlock 'bathysphere'. Step 2 checks and refines your first idea with a second strategy—for instance, pairing context about 'the deepest zone' with a glossary entry to confirm the exact scientific sense of 'abyssal'.",
    guided: {
      prompt: "In 'Mapping the Mariana Trench', which two-step sequence most reliably clarifies 'bathysphere' before checking a glossary?",
      choices: [
        "Break 'bathy-' (deep) and 'sphere' (round vessel), then check context about descending seven miles under crushing pressure",
        "Assume 'bathysphere' means a bathtub toy because it starts with the letters 'bath'",
        "Skip 'bathysphere' because deep-sea craft names never connect to Greek roots or sentence clues",
      ],
      correct: 0,
      hint: "Combine what the word parts 'bathy-' and 'sphere' suggest with what the explorers climbed inside during their dive.",
    },
    practice: {
      prompt: "A fifth grader reads 'Mapping the Mariana Trench' and notices 'trench' can mean either a garden ditch or an ocean-floor canyon. How should the reader lock in the right sense?",
      choices: [
        "Pick the backyard ditch meaning since that is the first definition listed in a pocket dictionary",
        "Split 'trench' into a prefix and suffix to locate a hidden Greek science root",
        "Use the surrounding Pacific Ocean details and the author's contrast to confirm the ocean-canyon sense",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each target word from 'Mapping the Mariana Trench' to the strongest primary word-solving move.",
      pairs: [
        ["bathysphere ('bathy-' + 'sphere')", "Analyze Greek root parts, then test in context"],
        ["luminescent ('glowing blue-green in pitch-black water')", "Use surrounding effect clues in the sentence"],
        ["trench (backyard ditch vs. underwater canyon)", "Resolve multiple meanings using sentence context"],
        ["abyssal (specialized ocean-zone term)", "Verify exact scientific scope in a glossary"],
      ],
    },
    check: {
      prompt: "Why does checking a glossary after reading context clues improve a reader's grasp of 'abyssal' in the final sentence?",
      choices: [
        "Context clues alone always give the wrong part of speech for ocean adjectives",
        "Context points toward extreme depth, and a glossary refines that guess into the exact ocean-zone definition",
        "A glossary replaces the need to read the paragraph about deep-sea creatures at all",
      ],
      correct: 1,
    },
    reteach:
      "Picture a two-stage word filter on your desk. Stage 1 picks your opening lens: if a word has recognizable classical parts like 'photo-' or 'bathy-', slice the morphemes; if the sentence explains a cause, contrast, or specific setting for a multiple-meaning word, read the context logic. Stage 2 cross-checks your draft meaning: plug it back into the sentence to see whether the logic holds, and if any scientific or technical shade remains blurry, open a dictionary or glossary to sharpen it.",
    transfer: {
      setting: "Botanical conservatory exhibit",
      prompt: "A rainforest greenhouse plaque states: 'Orchids thrive as epiphytes perched high in the canopy, absorbing rain and nutrients from the air rather than from forest-floor soil.' You know 'epi-' means upon and context shows they sit high off the soil, yet you want the exact botanical meaning of 'epiphyte'. What is your strongest next step?",
      choices: [
        "Check a botany glossary or dictionary to confirm 'epiphyte' means a non-parasitic plant growing on another plant, then reread the plaque",
        "Decide 'epiphyte' must mean a burrowing root vegetable because the plaque mentions forest-floor soil",
        "Look only at the word 'canopy' and ignore the scientific prefix 'epi-' completely",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this Grade 5 weather-science note: 'Because the mountain ridge created a rain shadow, the leeward valley remained arid while the opposite slope stayed lush.' Which two-step strategy best unlocks 'leeward'?",
      choices: [
        "Guess that 'leeward' is a person's last name because it starts with the syllable 'lee'",
        "Use the contrast with the lush opposite slope to infer 'sheltered side', then verify the directional sense in a dictionary",
        "Count the vowels in 'leeward' and choose whichever weather word has the same syllable count",
      ],
      correct: 1,
      rubric: {
        what: "running a flexible two-step word-solving strategy across context logic, roots, and references",
        notYet: "Relies on a single surface guess or skips an unfamiliar word without pairing an initial strategy with a verification step.",
        partly: "Applies one helpful strategy such as context or word parts accurately, needing a reminder to cross-check or refine with a second tool.",
        yes: "Selects an appropriate opening strategy for an unfamiliar or multiple-meaning Grade 5 word and verifies or refines the meaning with a second strategy.",
      },
    },
  },

  "ccss.ela.5.l.4a": {
    materials: "cause-effect and comparison clue anchor cards, colored logic arrows, and Grade 5 engineering sentence strips",
    stimulus:
      "Why Steel Bridges Have Gaps\nBecause steel beams expand during intense July heat, civil engineers build toothed expansion joints into bridges so the roadway does not buckle. Unlike brittle cast iron, which snaps abruptly under sudden stress, modern structural steel stays malleable enough to bend slightly without cracking. Just as an insulated thermos preserves warm soup in winter, a zinc coating shields exposed girders from salty coastal mist.",
    teach:
      "Grade 5 authors rarely hand you a word's definition in parentheses; instead, they hide meaning inside sentence logic. Two powerful logical clues are cause-and-effect relationships and comparisons or contrasts. When you see a signal like 'because' or 'so', trace what causes what: beams expanding in heat would cause a roadway to 'buckle', proving 'buckle' means warp or bend out of shape. When you see a contrast signal like 'unlike' or a similarity signal like 'just as', align the two things being compared: 'unlike brittle cast iron, which snaps' narrows 'malleable' to flexible and able to bend without breaking.",
    guided: {
      prompt: "In 'Why Steel Bridges Have Gaps', how does the author's contrast with 'brittle cast iron' clarify the word 'malleable'?",
      choices: [
        "It shows cast iron and structural steel always snap at the same temperature",
        "It contrasts snapping abruptly against bending slightly without cracking, showing 'malleable' means able to bend or shape",
        "It explains that steel bridges are painted with zinc to stop summer heat",
      ],
      correct: 1,
      hint: "Look closely at the contrast signal 'Unlike' and compare what cast iron does with what modern steel does.",
    },
    practice: {
      prompt: "Read the first sentence of 'Why Steel Bridges Have Gaps'. Which logical relationship helps you figure out what 'buckle' means?",
      choices: [
        "A cause-and-effect link showing that expanding steel without gaps would force the roadway to warp out of shape",
        "A direct synonym list naming three other verbs that mean the same as 'buckle'",
        "A chronological timeline listing every bridge built between 1900 and 1950",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence clue from 'Why Steel Bridges Have Gaps' to the logical relationship that narrows the word's meaning.",
      pairs: [
        ["'Because steel beams expand, engineers leave gaps so the roadway does not buckle'", "Cause-and-effect relationship"],
        ["'Unlike brittle cast iron, which snaps, modern structural steel stays malleable'", "Contrast comparison clue"],
        ["'Just as an insulated thermos preserves soup, a zinc coating shields girders'", "Similarity comparison clue"],
        ["'Due to salty coastal mist, unprotected iron corrodes rapidly'", "Cause-and-effect relationship"],
      ],
    },
    check: {
      prompt: "In the comparison 'Just as an insulated thermos preserves warm soup in winter, a zinc coating shields exposed girders', what does the similarity clue tell you about 'shields'?",
      choices: [
        "It means painting girders the same silver color as a metal soup ladle",
        "It means measuring the temperature of bridge cables every afternoon",
        "It means forming a protective barrier that keeps damaging mist away from the metal",
      ],
      correct: 2,
    },
    reteach:
      "When a Grade 5 sentence feels tight and technical, look for the hinge word connecting its two halves. Cause-and-effect hinges ('because', 'therefore', 'since', 'so that') tell you what an unfamiliar word makes happen or reacts to. Comparison hinges ('unlike', 'whereas', 'similar to', 'just as') set the mystery word beside a familiar partner—either as an opposite twin or a matching twin. Name the hinge first, and the mystery word's boundaries snap into focus.",
    transfer: {
      setting: "Regional weather almanac",
      prompt: "A farm almanac notes: 'Since spring rainfall was scarce across the eastern plateau, irrigation canals dropped to half capacity and farmers planted drought-tolerant sorghum.' How does the sentence's logic pin down 'scarce'?",
      choices: [
        "A similarity clue compares spring rain to tall stalks of sorghum",
        "A cause-and-effect link shows that low canal levels resulted from having very little rain",
        "A contrast clue proves the eastern plateau flooded twice during April",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this wildlife note: 'Whereas solitary tigers patrol miles of forest alone, gregarious meerkats live in bustling clans that share lookout duty.' Which explanation names both the logical relationship and the meaning of 'gregarious'?",
      choices: [
        "Contrast clue signaled by 'whereas': opposed to living alone, so 'gregarious' means social and living in groups",
        "Cause-and-effect clue signaled by 'patrol': tigers chase meerkats into underground burrows",
        "Similarity clue signaled by 'bustling': both tigers and meerkats hunt in loud desert herds",
      ],
      correct: 0,
      rubric: {
        what: "using cause-and-effect and comparison context clues to determine word meanings and naming the logical link",
        notYet: "Guesses a word meaning from a single unrelated detail without identifying the cause-effect or comparison link.",
        partly: "Infers a mostly accurate meaning from context, needing support to name whether the clue is cause-effect or comparison.",
        yes: "Determines an accurate meaning from the sentence logic and clearly identifies how the cause-effect or comparison clue narrowed it.",
      },
    },
  },

  "ccss.ela.5.l.4b": {
    materials: "Greek and Latin root family webs (photo-, bio-, geo-, therm-, scop-, chron-), morpheme split strips, and a science root chart",
    stimulus:
      "Light Into Food: Inside a Leaf\nA familiar word like 'photograph' pairs the Greek root 'photo-' (light) with 'graph' (writing or drawing), because a camera draws an image with light. Carry that same root into botany and you unlock 'photosynthesis': 'photo-' (light) plus 'syn-' (together) and 'thesis' (putting), the process by which leaves put water and carbon dioxide together using sunlight. Nearby on a windowsill, a sprout shows 'phototropism' ('trop-' means turning) as its stem bends steadily toward the bright glass. Meanwhile, a biologist studies microscopic leaf pores ('micro-' small + 'scop-' look) that let gases move in and out.",
    teach:
      "Greek and Latin roots are power keys that travel from everyday words into heavy Grade 5 science terms. If you already know 'photograph' uses 'photo-' (light), you can carry 'photo-' straight into 'photosynthesis' and 'phototropism' instead of starting from scratch. Combine the root with its neighbor parts—'syn-' (together) + 'thesis' (putting) or 'trop-' (turning)—and then verify your root-built meaning against the sentence context to make sure the scientific sense fits.",
    guided: {
      prompt: "Using the roots explained in 'Light Into Food: Inside a Leaf', what does 'phototropism' mean when a windowsill sprout bends toward bright glass?",
      choices: [
        "Drawing a picture of a potted plant inside a dark room",
        "Measuring how many water droplets evaporate from a glass jar",
        "A plant's growth or turning movement in response to light",
      ],
      correct: 2,
      hint: "Join the Greek root 'photo-' (light) with 'trop-' (turning) and check what the sprout's stem is doing.",
    },
    practice: {
      prompt: "You know 'telescope' uses 'scop-' (look or see) to view distant stars. How does transferring that root help you understand 'microscopic' leaf pores in the passage?",
      choices: [
        "It shows 'micro-' means far away and 'scop-' means breathing air",
        "Combining 'micro-' (small) with 'scop-' (look) indicates pores so tiny they require a magnifying lens to see",
        "It proves leaf pores can only be viewed at night with an astronomical telescope",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Greek or Latin academic word to the root combination that unlocks its meaning.",
      pairs: [
        ["photosynthesis", "photo (light) + syn/thesis (putting together)"],
        ["geothermal", "geo (earth) + therm (heat)"],
        ["biologist", "bio (life) + logist (specialist who studies)"],
        ["chronometer", "chron (time) + meter (measuring instrument)"],
      ],
    },
    check: {
      prompt: "A science textbook explains that Iceland pumps 'geothermal' steam from deep underground to heat homes. Which known root pair best unlocks 'geothermal'?",
      choices: [
        "'geo-' (earth, as in geography) + 'therm-' (heat, as in thermometer)",
        "'geo-' (ice, as in glacier) + 'therm-' (wind, as in thunderstorm)",
        "'geo-' (light, as in photograph) + 'therm-' (water, as in thermos)",
      ],
      correct: 0,
    },
    reteach:
      "Never treat a long science word like an unbreakable brick—snap it along its Greek and Latin seams. Start with a cousin word you already own: 'photograph' hands you 'photo-' (light), 'geography' hands you 'geo-' (earth), 'thermometer' hands you 'therm-' (heat) and '-meter' (measure). Slide that root meaning into the new word, add the prefix or suffix meaning, and read the whole sentence once more to confirm your root bridge matches the science.",
    transfer: {
      setting: "Planetarium science magazine",
      prompt: "An astronomy article introduces 'astrophotography' as a field where observers attach special cameras to rooftop observatories at night. Transferring familiar Greek roots ('astro-' as in astronaut, 'photo-', 'graph'), what is 'astrophotography'?",
      choices: [
        "Writing fictional biographies about retired space-station pilots",
        "Measuring the underground temperature of rocky craters on Mars",
        "Capturing light images of stars, planets, and other space objects",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this oceanography sentence: 'Researchers lowered a hydrophone beneath the research vessel to record whale songs traveling through deep water.' Using familiar Greek roots ('hydro-' and 'phon-'), what is a 'hydrophone'?",
      choices: [
        "An instrument designed to detect and listen to sound underwater",
        "A solar lantern used to brighten coral reefs during midnight dives",
        "A waterproof notebook for sketching the shapes of humpback fins",
      ],
      correct: 0,
      rubric: {
        what: "transferring Grade 5 Greek and Latin roots and affixes to decode academic vocabulary and verifying in context",
        notYet: "Guesses an academic term's meaning without breaking it into recognizable Greek or Latin roots and affixes.",
        partly: "Identifies one root or affix accurately, needing a cue to combine the remaining word parts or verify the sense in context.",
        yes: "Transfers known Greek and Latin roots and affixes into unfamiliar academic words and confirms the combined meaning fits the text.",
      },
    },
  },

  "ccss.ela.5.l.4c": {
    materials: "sample dictionary, glossary, and thesaurus reference cards, pronunciation key strip, and a revision checklist",
    stimulus:
      "Reference Desk Excerpts\n1) Dictionary Entry — con·duct: (verb) /kən-ˈdəkt/ 1. to direct an orchestra; 2. to carry out an experiment; 3. to transmit heat or electricity. (noun) /ˈkän-ˌdəkt/ 4. a person's behavior.\n2) Science Glossary — watershed (n.): an entire area of land whose streams and rain runoff drain into one shared river or basin.\n3) Thesaurus Entry — persistent (adj.): steady, determined, relentless, stubborn. Usage note: 'determined' suggests admirable focus; 'stubborn' suggests refusing to reconsider even when advice would help.",
    teach:
      "Print and digital references are precision instruments, and Grade 5 readers choose the right tool for the exact job. Reach for a dictionary when you need syllable stress, pronunciation (notice how 'con·duct' shifts stress between the verb /kən-ˈdəkt/ and the noun /ˈkän-ˌdəkt/), or which numbered sense fits a sentence. Reach for a textbook glossary when you need a subject-specific definition like 'watershed' written for that exact unit. Reach for a thesaurus when you already know a word's general idea and want a sharper shade of meaning—always checking usage notes so you do not swap 'determined' for 'stubborn' by mistake.",
    guided: {
      prompt: "Look at the Dictionary Entry for 'con·duct' in the Reference Desk Excerpts. In the sentence 'Copper wires conduct electrical energy to the bulb', which pronunciation and sense fit?",
      choices: [
        "Verb /kən-ˈdəkt/, sense 3: to transmit heat or electricity",
        "Noun /ˈkän-ˌdəkt/, sense 4: a person's behavior",
        "Verb /kən-ˈdəkt/, sense 1: to direct an orchestra",
      ],
      correct: 0,
      hint: "Check whether 'conduct' is acting as an action verb or a naming noun in the copper-wire sentence, then scan the numbered definitions.",
    },
    practice: {
      prompt: "A writer wants to praise a scientist who kept testing new water filters despite three setbacks. Using the Thesaurus Entry above, which replacement fits better than 'stubborn'?",
      choices: [
        "'Watershed', because it appears in the science glossary",
        "'Stubborn', because every synonym in a thesaurus carries the exact same attitude",
        "'Determined', because its shade of meaning highlights steady focus without sounding closed-minded",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Grade 5 reading or writing need to the reference tool designed to answer it best.",
      pairs: [
        ["Check which syllable gets stressed in 'con·duct' (verb vs. noun)", "Print or digital dictionary"],
        ["Find the exact Earth-science meaning of 'watershed' in a textbook", "Subject glossary"],
        ["Compare positive vs. negative shades of 'persistent' during revision", "Thesaurus with usage notes"],
        ["Verify which of four numbered definitions of 'conduct' fits a lab report", "Print or digital dictionary"],
      ],
    },
    check: {
      prompt: "Why should a Grade 5 student open a science glossary before a general thesaurus when encountering the bold term 'watershed' in an earth-science chapter?",
      choices: [
        "A thesaurus lists only verbs and never includes science nouns",
        "A glossary gives the exact discipline-specific definition tailored to the chapter's topic",
        "A glossary replaces the need to check pronunciation guides in any dictionary",
      ],
      correct: 1,
    },
    reteach:
      "Sort your three reference tools by the exact question in your head. Ask 'How is it pronounced, what part of speech is it, and which numbered definition fits this sentence?' -> open a Dictionary. Ask 'What does this bold technical term mean inside this specific science or history book?' -> flip to the Glossary. Ask 'Which near-synonym gives my sentence the sharpest tone or shade of meaning?' -> consult a Thesaurus, and double-check the word's connotation before plugging it in.",
    transfer: {
      setting: "Science fair board editing",
      prompt: "While preparing an oral presentation on Pacific island chains, Priya sees the word 'archipelago' and wants to pronounce every syllable accurately before rehearsing aloud. Which reference tool solves her exact need?",
      choices: [
        "A thesaurus, to trade 'archipelago' for a more dramatic adjective",
        "An alphabetical index at the back of an atlas showing page numbers only",
        "A print or digital dictionary with a phonetic respelling and audio pronunciation",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student drafting a biography writes: 'Clara Barton was a stingy organizer who tracked every bandage.' Checking a thesaurus, the student sees 'stingy', 'careful', and 'meticulous' near 'thrifty'. Which choice shows accurate use of a reference tool to clarify meaning and tone?",
      choices: [
        "Keep 'stingy' because every word listed on the same thesaurus page is interchangeable",
        "Verify 'meticulous' in a dictionary to confirm it means thorough and detail-minded, then replace 'stingy'",
        "Look up 'bandage' in a geography glossary to verify Clara Barton's hometown",
      ],
      correct: 1,
      rubric: {
        what: "selecting and using dictionaries, glossaries, and thesauruses to check pronunciation, exact sense, and word nuance",
        notYet: "Chooses an unsuitable reference tool or swaps in a thesaurus synonym without checking whether its meaning and tone fit.",
        partly: "Selects an appropriate reference tool for a task, needing a prompt to choose the right numbered sense or verify tone.",
        yes: "Matches dictionary, glossary, or thesaurus accurately to the need and verifies pronunciation, exact definition, or shade of meaning in context.",
      },
    },
  },

  "ccss.ela.5.l.5": {
    materials: "figurative-to-literal T-charts, highlighters, and Grade 5 narrative excerpt cards",
    stimulus:
      "The Night of the Lantern Parade\nAn hour before sunset, the harbor wind was a mischievous pickpocket tugging at every paper lantern along the dock. Down on the water, lines of glowing wooden floats drifted like a river of fireflies heading toward the lighthouse. When a gust snapped the bamboo rib on Maya's crane lantern, she sighed and reached for the trash bin. 'Hold your horses,' Grandfather said, pulling brass wire and rice paper from his coat. 'We are not throwing in the towel ten minutes before the march begins.'",
    teach:
      "Authors weave figurative language—similes, metaphors, and idioms—into stories so readers can picture scenes and feel a character's attitude vividly. A metaphor compares two unlike things directly ('the harbor wind was a mischievous pickpocket' compares wind to a clever thief, showing sudden sneaky tugs), while a simile uses 'like' or 'as' ('lines of glowing floats drifted like a river of fireflies', linking lanterns on dark water to shimmering insects). An idiom carries a non-literal meaning as a whole phrase: surrounding clues—Maya reaching for the trash bin while Grandfather grabs repair wire—confirm that 'hold your horses' means wait a moment and 'throwing in the towel' means giving up.",
    guided: {
      prompt: "In 'The Night of the Lantern Parade', the author writes: 'the harbor wind was a mischievous pickpocket tugging at every paper lantern.' Which two things are compared, and what does the metaphor show?",
      choices: [
        "Paper lanterns and lighthouses, showing the dock was too dark to walk safely",
        "The harbor wind and a mischievous pickpocket, showing the gusts pulled playfully and unexpectedly at the lanterns",
        "Grandfather and a parade marshall, showing he collected tickets from every visitor",
      ],
      correct: 1,
      hint: "Name the weather force on the left side of 'was' and the sneaky person on the right side, then state the plain idea they share.",
    },
    practice: {
      prompt: "When Maya's lantern frame snaps, Grandfather says, 'We are not throwing in the towel ten minutes before the march begins.' Which detail in the passage confirms what this idiom actually means?",
      choices: [
        "Grandfather dries off wet rice paper with a clean kitchen cloth",
        "Maya drops her wooden float into the harbor to watch it drift",
        "Maya starts to discard her broken lantern, and Grandfather brings out wire to keep repairing instead of quitting",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each figurative expression from 'The Night of the Lantern Parade' to its figurative type and plain meaning.",
      pairs: [
        ["'the harbor wind was a mischievous pickpocket'", "Metaphor: gusts tugged slyly at the lanterns"],
        ["'glowing floats drifted like a river of fireflies'", "Simile: moving lights flickered gently across dark water"],
        ["'Hold your horses'", "Idiom: slow down and wait a moment"],
        ["'throwing in the towel'", "Idiom: giving up before finishing"],
      ],
    },
    check: {
      prompt: "What plain picture does the simile 'lines of glowing wooden floats drifted like a river of fireflies' create for the reader?",
      choices: [
        "Bright, softly pulsing lights winding together across the dark harbor water",
        "Swarms of biting insects chasing the parade spectators off the wooden dock",
        "Fast motorboats racing out past the lighthouse in broad daylight",
      ],
      correct: 0,
    },
    reteach:
      "Decode figurative language with a two-column translation check. For a simile or metaphor, name Subject A and Image B, then ask: 'What single quality do A and B share right here in the scene?' (Wind + pickpocket = sneaky tugging). For an idiom, ignore the literal picture of horses or towels and inspect the character's exact actions in the sentences before and after—those concrete actions reveal what the speaker truly meant.",
    transfer: {
      setting: "School orchestra rehearsal",
      prompt: "During dress rehearsal, the conductor tells the strings: 'The cello section is the steady anchor of this piece, so do not get cold feet when the spotlight clicks on.' What do the metaphor and idiom mean together?",
      choices: [
        "The cellos must wear heavy winter boots while carrying a real boat anchor onstage",
        "The cellos hold the music steady and grounded, and the players should not let sudden nervousness stop them",
        "The cellos should stop playing whenever the bright hall lights warm the stage",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this story moment: 'Before the chess championship, Mateo's stomach felt like a shaken snow globe, yet he refused to lose his cool when his opponent captured his knight.' What do the simile and idiom show about Mateo?",
      choices: [
        "He caught a winter cold outside and forgot his jacket at the chess club",
        "He shook the wooden chess board so hard that pieces fell onto the carpet",
        "He felt swirling nerves inside, yet stayed calm and composed after losing an important piece",
      ],
      correct: 2,
      rubric: {
        what: "interpreting similes, metaphors, and idioms in Grade 5 context and linking them to surrounding textual details",
        notYet: "Interprets a simile, metaphor, or idiom literally without identifying the comparison or surrounding confirming clues.",
        partly: "Explains the plain meaning of one figurative phrase accurately, needing support to name both compared items or cite confirming details.",
        yes: "Restates similes, metaphors, and idioms in plain language, names the compared items, and connects idioms to confirming actions in context.",
      },
    },
  },

  "ccss.ela.5.l.5b": {
    materials: "proverb-and-adage wisdom cards, scenario matching mat, and a Grade 5 reading journal",
    stimulus:
      "Grandmother's Workshop Signs\nThree carved cedar plaques hung above Grandmother's repair bench: 'Measure twice, cut once,' 'A stitch in time saves nine,' and 'Actions speak louder than words.' On Saturday, Leo insisted his wobbly bicycle wheel meant the handlebars were broken, until Grandmother smiled and said, 'You are barking up the wrong tree—look at the loose spoke.' Later, Leo noticed a tiny frayed thread on his backpack strap. Remembering the middle plaque, he sewed three tight loops before Monday so the whole strap would not tear open on his walk to school.",
    teach:
      "Idioms, adages, and proverbs all pack figurative meaning into short memorable lines, yet proverbs and adages go a step further by condensing practical life wisdom into a general rule. An everyday idiom like 'barking up the wrong tree' describes one situation—blaming the wrong cause. A proverb or adage like 'A stitch in time saves nine' or 'Measure twice, cut once' encodes advice you can transfer to brand-new problems: fixing a small snag early prevents a huge mess later, and double-checking plans prevents costly mistakes.",
    guided: {
      prompt: "In 'Grandmother's Workshop Signs', how does Leo put the proverb 'A stitch in time saves nine' into practice?",
      choices: [
        "He waits until nine straps break before buying a new backpack",
        "He counts nine spokes on his bicycle tire before riding downtown",
        "He repairs a tiny frayed thread right away so the whole strap does not rip apart later",
      ],
      correct: 2,
      hint: "Look at the final sentence of the passage to see how a small early repair prevents a much bigger problem.",
    },
    practice: {
      prompt: "When Leo blames the handlebars for a wobbly wheel, Grandmother says he is 'barking up the wrong tree'. What does she mean?",
      choices: [
        "He is chasing the wrong explanation instead of inspecting the real cause of the wobble",
        "He should lean his bicycle against an oak tree while tightening the chain",
        "He is shouting too loudly inside the quiet woodworking shop",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each proverb, adage, or idiom to the general advice or meaning it encodes.",
      pairs: [
        ["'Measure twice, cut once'", "Check your plan carefully before taking an irreversible step"],
        ["'A stitch in time saves nine'", "Fix a small problem early before it grows much larger"],
        ["'Actions speak louder than words'", "What someone actually does proves more than promises alone"],
        ["'Barking up the wrong tree'", "Looking in the wrong place for an answer or blaming the wrong cause"],
      ],
    },
    check: {
      prompt: "Which classroom situation best illustrates the adage 'Actions speak louder than words'?",
      choices: [
        "A student gives a ten-minute speech promising to recycle, then tosses plastic bottles in the trash",
        "A student quietly organizes the supply shelf every Friday without bragging about being helpful",
        "Two classmates debate which microphone sounds clearer in the auditorium",
      ],
      correct: 1,
    },
    reteach:
      "To unpack any proverb or adage, run a two-step test: first strip away the concrete image (stitches, timber cuts, chickens, or trees), and second state the general rule that fits anywhere—a workshop, a classroom, or a sports team. 'Measure twice, cut once' is never only about wood; it means double-checking your math, recipe, or blueprint before committing. Once you can state the rule without the original object, you can apply it to any new scenario.",
    transfer: {
      setting: "School robotics club",
      prompt: "Before wiring a robot arm, Sofia suggests checking the battery polarity diagram a second time so they do not burn out the motor. Which proverb from Grandmother's bench best matches Sofia's advice?",
      choices: [
        "'Measure twice, cut once', because verifying the diagram prevents a costly mistake",
        "'Barking up the wrong tree', because robots never need wiring checks",
        "'Every cloud has a silver lining', because burned motors always look shiny",
      ],
      correct: 0,
    },
    show: {
      prompt: "Halfway through a fund-raiser, Devon starts spending the prize money he assumes his class will win before all tickets are even sold. His coach cautions, 'Don't count your chickens before they hatch.' Which statement captures the general wisdom of this proverb?",
      choices: [
        "Never raise poultry on a school playground during spring science projects",
        "Wait until every ticket is sold before cleaning the gymnasium floor",
        "Do not plan around results or rewards that are not yet certain to happen",
      ],
      correct: 2,
      rubric: {
        what: "explaining idioms, adages, and proverbs and transferring a proverb's underlying rule to a new situation",
        notYet: "Repeats the literal objects in a proverb or adage without stating the underlying advice or applying it accurately.",
        partly: "Explains a familiar proverb in the original story context, needing support to transfer its general principle to a new setting.",
        yes: "Accurately unpacks idioms, adages, and proverbs and applies the encoded general rule to unfamiliar situations.",
      },
    },
  },

  "ccss.ela.5.l.5c": {
    materials: "synonym-antonym gradient cards, homograph context flip-cards (bass, wind, bow, minute), and highlighters",
    stimulus:
      "Backstage at the Maritime Concert\nBehind the curtain, Jonas tuned his upright bass while leaning beside a painted harbor banner dotted with leaping striped bass. Because coastal wind rattled the dockside doors, the stage manager told him to wind the loose microphone cord neatly onto its reel. After the final encore, Jonas raised his horsehair bow and took a deep bow toward the cheering crowd. Although some folks called the stage manager frugal for reusing old wooden crates as music stands, Jonas admired her thrifty resourcefulness—nothing like the wasteful crew from last summer.",
    teach:
      "Comparing words side by side sharpens both words at once. Pairing synonyms like 'frugal' and 'thrifty' reveals subtle positive shades about careful spending, while setting them against an antonym like 'wasteful' marks the exact boundary of what they do not mean. Homographs—words spelled identically with different meanings and often different pronunciations, such as 'bass' (low instrument /bās/ vs. fish /bas/), 'wind' (moving air /wind/ vs. coil /wīnd/), and 'bow' (violin stick /bō/ vs. bend at the waist /bou/)—rely completely on context to signal both pronunciation and sense.",
    guided: {
      prompt: "In 'Backstage at the Maritime Concert', how do the two uses of the homograph 'wind' differ in meaning and pronunciation?",
      choices: [
        "The first 'wind' (/wind/) means moving coastal air rattling the doors; the second 'wind' (/wīnd/) means coiling the cord onto a reel",
        "Both uses of 'wind' mean spinning a brass weather vane on the roof",
        "The first 'wind' means twisting a guitar string; the second means blowing a flute",
      ],
      correct: 0,
      hint: "Compare what rattled the dockside doors with the verb action Jonas performed on the microphone cord.",
    },
    practice: {
      prompt: "In the final sentence, how does contrasting 'frugal' with the antonym 'wasteful' sharpen your understanding of 'frugal'?",
      choices: [
        "It proves 'frugal' means buying brand-new gear for every single concert",
        "It highlights that 'frugal' means making careful, economical use of resources rather than throwing usable items away",
        "It shows 'frugal' and 'wasteful' are homographs pronounced two different ways",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each word pair from the concert passage to the exact word relationship it illustrates.",
      pairs: [
        ["upright bass (instrument) / striped bass (fish)", "Homograph pair distinguished by context"],
        ["frugal / thrifty", "Synonym pair sharing careful resourcefulness"],
        ["thrifty / wasteful", "Antonym pair showing opposite spending habits"],
        ["horsehair bow / deep bow to the crowd", "Homograph pair distinguished by context"],
      ],
    },
    check: {
      prompt: "Read both sentences: (1) 'The desert receives less than four inches of rain a year.' (2) 'A loyal teammate will never desert a friend during a tough inning.' What kind of word pair is 'desert / desert', and what does each use mean?",
      choices: [
        "Antonyms: both sentences describe dry weather patterns in summer",
        "Synonyms: both sentences describe walking across sand dunes",
        "Homographs: dry sandy region in sentence 1, and abandon or leave behind in sentence 2",
      ],
      correct: 2,
    },
    reteach:
      "Think of word pairs like lenses on a microscope: setting two words next to each other brings details into crisp focus. Ask three quick diagnostic questions: Do the two words point in nearly the same direction with a slight shade shift (synonyms like 'frugal' and 'thrifty')? Do they sit at opposite poles (antonyms like 'cautious' and 'reckless')? Or do they share identical spelling while changing meaning and often sound depending on the sentence (homographs like 'lead', 'bass', and 'minute')?",
    transfer: {
      setting: "Nature documentary script",
      prompt: "A narration script reads: 'Wait one minute and zoom in on the minute grains of pollen clinging to the bee's leg.' How does context disambiguate both readings of 'minute'?",
      choices: [
        "The first 'minute' refers to sixty seconds of time, while the second 'minute' describes extremely tiny pollen grains",
        "Both occurrences of 'minute' name a unit of clock time lasting sixty seconds",
        "The first 'minute' means tiny, while the second means a loud buzzing sound",
      ],
      correct: 0,
    },
    show: {
      prompt: "Consider the sentence: 'The hikers took a cautious route along the ridge rather than a reckless shortcut across loose shale, checking each foothold with care.' Which analysis correctly uses word relationships to explain 'cautious'?",
      choices: [
        "'Cautious' and 'reckless' are homographs spelled alike with different vowel sounds",
        "Contrasting 'cautious' with its antonym 'reckless' and pairing it with 'checking each foothold' sharpens 'cautious' to watchful and risk-aware",
        "'Cautious' and 'loose' are exact synonyms describing how shale rocks crumble on cliffs",
      ],
      correct: 1,
      rubric: {
        what: "using synonym, antonym, and homograph relationships to clarify and disambiguate Grade 5 vocabulary",
        notYet: "Confuses homograph readings or treats synonyms and antonyms interchangeably without checking sentence context.",
        partly: "Identifies one meaning of a homograph or names a synonym/antonym link, needing a cue to state both readings or explain the nuance.",
        yes: "Uses synonym and antonym links to refine word nuance and accurately disambiguates both readings of homographs from context.",
      },
    },
  },

  "ccss.ela.5.l.6": {
    materials: "logical-connector signal strip (Contrast, Addition, Cause-Effect, Similarity), domain word bank, and sentence-linking frames",
    stimulus:
      "Urban Rooftop Gardens\nAcross crowded cities, dark asphalt roofs trap summer heat and send heavy stormwater rushing into street drains. However, buildings topped with lightweight soil and native sedum plants absorb rainfall like a sponge. Moreover, rooftop greenery provides vital corridors for bees and migrating butterflies. Although installing reinforced beams increases upfront construction costs, lower air-conditioning bills often recover that expense over time. Similarly, shaded neighborhood parks cool surrounding city blocks and filter dust from the air.",
    teach:
      "Grade 5 academic writing depends on two kinds of precise vocabulary: subject-specific words ('stormwater', 'corridors', 'reinforced') and logical connectors that steer your reader's thinking from one idea to the next. Words like 'however' and 'although' signal contrast or concession, showing a turn in the argument. Words like 'moreover' signal addition, stacking a stronger supporting point onto the first. Words like 'similarly' signal parallel comparison, while 'consequently' announces a direct result. Choosing the exact connector makes the logic unmistakable.",
    guided: {
      prompt: "In 'Urban Rooftop Gardens', why does the author begin the second sentence with 'However'?",
      choices: [
        "To stack a second problem about clogged drains onto the first sentence",
        "To signal a clear contrast between heat-trapping asphalt roofs and rainfall-absorbing planted roofs",
        "To show that dark asphalt roofs and planted roofs work in the exact same way",
      ],
      correct: 1,
      hint: "Compare what dark asphalt roofs do in sentence 1 with what planted roofs do in sentence 2.",
    },
    practice: {
      prompt: "In the third sentence of 'Urban Rooftop Gardens', what logical job does the word 'Moreover' perform?",
      choices: [
        "It adds a second environmental benefit—supporting pollinators—onto the stormwater advantage",
        "It contradicts the claim that sedum plants absorb heavy summer rainfall",
        "It introduces the final step of installing reinforced ceiling beams",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 5 academic connector to the logical relationship it signals between ideas.",
      pairs: [
        ["however / although", "Signals contrast or concession"],
        ["moreover / furthermore", "Signals addition of another supporting idea"],
        ["similarly / likewise", "Signals likeness or parallel comparison"],
        ["consequently / therefore", "Signals a logical effect or result"],
      ],
    },
    check: {
      prompt: "Read these two facts: 'Solar panels reduce monthly electricity bills. ______, they produce zero smoke while generating power.' Which connector accurately links the second sentence as an added benefit?",
      choices: [
        "However",
        "Although",
        "Moreover",
      ],
      correct: 2,
    },
    reteach:
      "Before choosing a linking word, cover the blank and label the relationship between Clause A and Clause B in plain speech. Are the two clauses pushing in opposite directions? Reach for a contrast word like 'however' or 'although'. Is Clause B piling another helpful fact onto Clause A? Reach for an addition word like 'moreover'. Are two different examples achieving the same outcome? Reach for 'similarly'. Test the finished sentence aloud to hear whether the bridge matches the logic.",
    transfer: {
      setting: "City council youth memo",
      prompt: "A fifth-grade student writes to the library board: '______ installing covered bike racks requires clearing two shrub beds, dozens of students would ride safely to after-school tutoring.' Which connector signals the concession accurately?",
      choices: [
        "Similarly",
        "Moreover",
        "Although",
      ],
      correct: 2,
    },
    show: {
      prompt: "Complete this science report accurately: 'Tidal marsh grasses slow incoming storm waves along the bay. ______, coastal mangrove roots cushion shorelines against tropical swells.' Which choice supplies the best logical connector and explains why?",
      choices: [
        "'Similarly', because it connects two distinct coastal plants that perform the same wave-buffering function",
        "'However', because mangrove roots destroy tidal marsh grasses during tropical storms",
        "'Consequently', because marsh grasses directly cause mangrove trees to grow in winter",
      ],
      correct: 0,
      rubric: {
        what: "selecting and using Grade 5 academic vocabulary and logical connectors (contrast, addition, similarity, cause-effect)",
        notYet: "Inserts a connector that contradicts the logical link between clauses or leaves ideas joined only by vague fillers.",
        partly: "Chooses an accurate connector in a familiar sentence, needing support to explain the relationship or pair it with domain words.",
        yes: "Uses Grade 5 academic and domain terms accurately and deploys connectors such as however, although, moreover, and similarly to mark exact logic.",
      },
    },
  },

  // =========================================================================
  // PHONICS & WORD RECOGNITION (1 skill)
  // =========================================================================

  "ccss.ela.5.rf.3a": {
    materials: "morpheme-layer peel cards (Prefix / Root / Suffix), syllable-division marker strips, and Grade 5 science word cards",
    stimulus:
      "Field Notes from the Glacier Station\n1. unpredictable  ->  un- | predict | -able\n2. hydroelectric  ->  hydro- | electr- | -ic\n3. microorganism  ->  micro- | organ | -ism\n4. decomposition  ->  de- | compos(e) | -ition\n5. interdependence -> inter- | depend | -ence\nJournal Entry: 'Melted glacier water feeds a hydroelectric turbine downstream, while cold-tolerant microorganisms continue slow decomposition inside the silt. Because alpine weather stays unpredictable, scientists track the interdependence of ice melt and valley streams.'",
    teach:
      "When you encounter a long Grade 5 academic word cold, you do not have to sound it out letter by letter. Instead, peel its morpheme layers—prefixes on the front, suffixes on the back, and the sturdy root in the middle—while applying familiar syllable-vowel patterns inside each chunk. In 'interdependence', peeling 'inter-' (between) and '-ence' (state of) exposes the familiar root 'depend', guiding smooth pronunciation (in-ter-de-PEN-dence). In 'decomposition', noticing how '-ition' shifts the stress onto the syllable right before it (de-com-po-SI-tion) keeps every syllable crisp.",
    guided: {
      prompt: "Look at the word 'interdependence' in 'Field Notes from the Glacier Station'. Which morpheme breakdown correctly peels its layers to guide pronunciation?",
      choices: [
        "in-terd | e-pen | dence",
        "int-er | de-pe | nd-ence",
        "inter- (prefix) + depend (root) + -ence (suffix)",
      ],
      correct: 2,
      hint: "Spot the familiar prefix meaning 'between', the everyday base verb in the middle, and the noun suffix at the end.",
    },
    practice: {
      prompt: "How does breaking 'hydroelectric' into 'hydro-' + 'electr-' + '-ic' help a Grade 5 reader decode it accurately out of context?",
      choices: [
        "It tells the reader to silence the 'h' and rhyme the word with 'metric' alone",
        "Each familiar morpheme carries a stable pronunciation pattern (HY-dro-e-LEC-tric) instead of a confusing thirteen-letter string",
        "It proves the word has only two syllables when spoken aloud",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each stacked-morpheme academic word to its accurate prefix, root, and suffix structure.",
      pairs: [
        ["unpredictable", "un- + predict + -able"],
        ["microorganism", "micro- + organ + -ism"],
        ["decomposition", "de- + compose + -ition"],
        ["reconstruction", "re- + construct + -ion"],
      ],
    },
    check: {
      prompt: "When '-ition' attaches to 'compose' to build 'decomposition', which syllable receives the strongest primary stress in pronunciation?",
      choices: [
        "The syllable right before '-tion' (de-com-po-SI-tion)",
        "The very first prefix syllable (DE-com-po-si-tion)",
        "The final syllable '-tion' (de-com-po-si-TION)",
      ],
      correct: 0,
    },
    reteach:
      "Treat big multisyllabic words like nested boxes: open the front lid (prefixes like 'un-', 're-', 'de-', 'inter-', 'micro-'), open the back lid (suffixes like '-able', '-ic', '-ism', '-ition', '-ence'), and read the root sitting calmly inside. Next, blend the peeled chunks smoothly from left to right, listening for natural syllable stress—especially before suffixes like '-ic' and '-tion', which pull the beat right onto the syllable ahead of them.",
    transfer: {
      setting: "Natural history geology display",
      prompt: "A museum sign about eco-friendly packaging uses the unfamiliar 13-letter word 'biodegradable'. Which morpheme split best guides both accurate pronunciation and meaning?",
      choices: [
        "bi-od | e-gra | da-ble, treating it as random syllables",
        "bio- (life) + de- (down) + grad(e) (step/break) + -able (capable of)",
        "bio- + drag + -able, sounding out 'drag' in the middle",
      ],
      correct: 1,
    },
    show: {
      prompt: "A fifth grader encounters 'electrostatic' on a lightning exhibit board without any audio helper. Which decoding step applies Grade 5 morpheme and phonics knowledge accurately?",
      choices: [
        "Guess 'electricity' from the first five letters and move to the next exhibit",
        "Read only the middle letters 'tros' and skip the ending '-ic'",
        "Peel 'electro-' + 'stat' + '-ic', putting the main beat right before '-ic' (e-lec-tro-STAT-ic)",
      ],
      correct: 2,
      rubric: {
        what: "decoding unfamiliar Grade 5 multisyllabic academic words using layered roots, affixes, and syllable patterns",
        notYet: "Guesses from initial letters or omits middle syllables in long academic words without isolating morpheme chunks.",
        partly: "Identifies a prefix or suffix accurately, needing a prompt to decode the internal root or place natural syllable stress.",
        yes: "Cleanly breaks stacked-morpheme academic words into prefixes, roots, and suffixes and blends syllables smoothly with accurate stress.",
      },
    },
  },

  // =========================================================================
  // FLUENCY (3 skills)
  // =========================================================================

  "ccss.ela.5.rf.4a": {
    materials: "purpose-and-strategy reading plan cards, text-feature checklist, and optional read-aloud or assistive audio controls",
    stimulus:
      "How Sonar Maps the Seafloor\nSubheading 1: Sending the Ping — Survey ships emit brief pulses of sound downward through seawater. Unlike light, which fades quickly in ocean depths, sound waves travel clearly for miles.\nSubheading 2: Reading the Echo — Sensors record how long each echo takes to bounce off underwater ridges or canyons and return to the hull.\nFigure 1 Caption: Diagram showing a sound wave leaving a ship's hull, striking a seamount, and returning to the receiver.\nSidebar Table: Echo Return Time -> 2 seconds = 1,500 meters deep; 4 seconds = 3,000 meters deep; 6 seconds = 4,500 meters deep.",
    teach:
      "Fluent Grade 5 readers steer their own reading instead of plowing through every text in one flat gear. Start by naming your purpose: are you studying how a scientific process works, locating one specific measurement, or enjoying a novel chapter? Before diving into a dense science article like 'How Sonar Maps the Seafloor', preview the subheadings, Figure 1 caption, and sidebar table so your brain builds a mental map first. Whether you read silently, aloud, or alongside a speech device, you control your own steady pace—slowing down on technical explanations and pausing after each section to verify you met your purpose.",
    guided: {
      prompt: "Before reading 'How Sonar Maps the Seafloor' to understand how scientists calculate ocean depth, which opening strategy best matches that purpose?",
      choices: [
        "Preview the two subheadings, Figure 1 caption, and sidebar table so you know how the concepts and data connect",
        "Skip the sidebar table and diagram completely so you reach the last word in the fewest minutes",
        "Read only the final row of the table without checking how sonar echoes work",
      ],
      correct: 0,
      hint: "Think about which visual signposts give you a clear roadmap of a science article before reading every sentence closely.",
    },
    practice: {
      prompt: "Suppose your specific purpose is to find the depth linked to a 4-second echo return time in 'How Sonar Maps the Seafloor'. Which self-directed reading move fits best?",
      choices: [
        "Memorize the entire first paragraph word for word until you guess the number",
        "Close the article and search a novel about deep-sea divers instead",
        "Scan directly to the Sidebar Table, read the 4-second row carefully, and confirm 3,000 meters deep",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Grade 5 reading purpose to the self-paced strategy that serves it most effectively.",
      pairs: [
        ["Learn how a new scientific mechanism operates step by step", "Preview displays first, then read steadily and pause to summarize"],
        ["Locate one exact number inside a reference chart", "Scan headings and table rows, then verify units carefully"],
        ["Follow character clues across a chapter of mystery fiction", "Read smoothly at an unhurried pace, tracking dialogue and details"],
        ["Double-check a tricky technical paragraph with assistive audio", "Replay the dense paragraph while following the highlighted text"],
      ],
    },
    check: {
      prompt: "After finishing 'How Sonar Maps the Seafloor' at your own pace, what best proves your reading fluency served comprehension?",
      choices: [
        "You finished the article earlier than your desk partner regardless of what it meant",
        "You can accurately explain how sound pings and echo return times reveal seafloor depth",
        "You pronounced every punctuation mark aloud without pausing at subheadings",
      ],
      correct: 1,
    },
    reteach:
      "Good Grade 5 fluency is purposeful steering, never a sprint. Before you begin any chapter or article, set a 3-point reading plan: (1) Name your goal (learn a process, locate a fact, or follow a story). (2) Pick a matching tool (preview headings and diagrams for science, read steadily with character tracking for fiction, or pair text with audio support when helpful). (3) Adjust your pace whenever the sentences thicken—slowing down to understand is a mark of an expert reader.",
    transfer: {
      setting: "School library research block",
      prompt: "You have two texts on your desk: an atlas entry on Great Lakes shipping routes (to check which lake connects to the St. Lawrence River) and a historical fiction chapter about a sailor's diary. How should you adapt your reading approach between the two?",
      choices: [
        "Use map legends and headings to pinpoint the waterway in the atlas, then switch to an unhurried continuous read for the diary chapter",
        "Read the entire atlas alphabetically from page one before opening the map of the Great Lakes",
        "Skim only the first and last sentences of the diary chapter and skip all dialogue",
      ],
      correct: 0,
    },
    show: {
      prompt: "A fifth grader needs to explain how solar eclipses happen using a four-page science article packed with diagrams and bold vocabulary. Which reading plan demonstrates fluent, purpose-driven Grade 5 reading?",
      choices: [
        "Read straight through without looking at the diagrams so nothing slows down page turning",
        "Look only at the pictures and skip reading the paragraphs beneath the subheadings",
        "Preview headings and diagrams first, read at a steady self-chosen pace—silently or with audio—and pause after each section to check understanding",
      ],
      correct: 2,
      rubric: {
        what: "steering self-paced Grade 5 reading with strategies matched to purpose and demonstrating comprehension",
        notYet: "Reads every text in one unvaried pass without previewing features or checking whether the reading purpose was met.",
        partly: "Applies a helpful strategy when reminded, needing guidance to select the right strategy independently for a new text purpose.",
        yes: "Independently selects a reading pace and strategy suited to the text and purpose, and verifies full comprehension.",
      },
    },
  },

  "ccss.ela.5.rf.4b": {
    materials: "genre delivery cue cards (Poetry Line Breaks, Narrative Dialogue, Speech Emphasis), rehearsal highlighter, and optional voice-output device",
    stimulus:
      "Two Voices on the Same Storm\nPoem — 'October Squall':\nGrey clouds lean low / over the cedar pier;\nthe flag snaps once,\ntwice,\nthen steadies against the salt wind.\n\nProse — 'At the Boathouse Door':\n'Grab the bow rope, Sam!' Elena called over the spray. Sam planted his boots on the slick planks and hauled hard. 'Got it!' he shouted back. Inside the dry shed, both cousins finally exhaled and laughed at their dripping coats.",
    teach:
      "Expressive reading means letting a text's genre shape your voice or speech-device pacing rather than delivering every piece in the same monotone. In a poem like 'October Squall', honor line breaks and punctuation—giving a crisp, deliberate beat on 'once,' and 'twice,' before letting the longer final line stretch out calmly. In narrative prose like 'At the Boathouse Door', shift cleanly between urgent spoken dialogue ('Grab the bow rope, Sam!'), steady narrator action, and the relaxed warmth of the closing sentence. Practiced rereadings at your own comfortable pace let you polish phrasing, tone, and clarity.",
    guided: {
      prompt: "When reading the poem 'October Squall' aloud or through a speech device, how should you handle the short isolated lines 'the flag snaps once,' and 'twice,'?",
      choices: [
        "Run every word together without pausing so the poem sounds like a flat grocery list",
        "Give each short line a crisp beat and brief pause so listeners hear the sharp snapping rhythm of the wind",
        "Shout the entire poem at maximum volume from the first word to the last",
      ],
      correct: 1,
      hint: "Notice why the poet placed 'twice,' on its own tiny line right after 'once,'—let your pacing echo that sudden rhythm.",
    },
    practice: {
      prompt: "Moving from 'October Squall' to the prose scene 'At the Boathouse Door', what delivery shift best honors the change in genre?",
      choices: [
        "Switch from measured poetic rhythm to distinct character voices for the urgent dialogue, then soften your tone when the cousins relax inside",
        "Keep the exact same hushed whisper through both the shouted dock dialogue and the quiet shed ending",
        "Pause for three seconds after every single word in Elena's spoken sentence",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each textual feature from prose, poetry, or speeches to the expressive delivery cue that fits it best.",
      pairs: [
        ["Short stepped lines in 'October Squall' ('once, / twice,')", "Use brief, crisp pauses that echo the poem's rhythm"],
        ["Quotation marks and exclamation ('Grab the bow rope, Sam!')", "Lift energy and pitch to match urgent character speech"],
        ["Calm closing narration ('both cousins finally exhaled')", "Ease pacing and soften tone to show relief"],
        ["Repeated key phrase in a civic speech ('We build together')", "Deliver steady emphasis on the repeated words"],
      ],
    },
    check: {
      prompt: "Why does doing a second practice reading of 'Two Voices on the Same Storm' improve expressive delivery?",
      choices: [
        "Because the reader memorizes random words and stops looking at punctuation cues",
        "Because skipping the dialogue tags makes every line sound identical",
        "Because familiarity with tricky words frees your attention to honor line breaks, dialogue shifts, and mood at a comfortable pace",
      ],
      correct: 2,
    },
    reteach:
      "Before reading a poem or story aloud (or programming phrasing on an assistive communication device), do a quick 'genre scan' with a pencil. Mark poetry line breaks and punctuation pauses with light slashes, underline spoken dialogue so character voices stand apart from the narrator, and circle mood shifts—like storm tension giving way to indoor relief. Rehearse once for accuracy and a second time for expression, always moving at a clear, natural pace you control.",
    transfer: {
      setting: "School heritage assembly",
      prompt: "For a Grade 5 assembly, Devon reads a short inspiring speech about community gardens followed immediately by a quiet four-line nature poem. How should he shift his delivery between the two pieces?",
      choices: [
        "Read both the civic speech and the quiet nature poem in the exact same booming stadium voice",
        "Deliver the speech with clear, steady emphasis on its key points, then pause and shift to a gentler cadence that honors the poem's line breaks",
        "Skip the punctuation in the poem so both selections take the exact same number of breaths",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this two-line drama and verse snippet: Stage line — 'Wait! Did the compass needle just swing west?' Verse line — 'Softly now / the lantern fades / across the meadow.' Which rehearsal plan shows strong Grade 5 genre-adaptive fluency?",
      choices: [
        "Read the stage line with startled curiosity and crisp phrasing, then transition to calm, measured pauses along the verse line breaks",
        "Use a flat robotic cadence for both lines so neither one stands out",
        "Yell the verse line excitedly and whisper the startled question without looking at the question mark",
      ],
      correct: 0,
      rubric: {
        what: "adapting accurate, self-paced expressive delivery to fit poetry, prose dialogue, and speeches across practice readings",
        notYet: "Delivers poems and narrative dialogue in the same flat rhythm without adjusting for line breaks, punctuation, or character shifts.",
        partly: "Adjusts expression for one clear cue such as an exclamation point, needing support to honor poetic line breaks or mood shifts.",
        yes: "Consistently adapts phrasing, emphasis, and tone to match poetry, prose dialogue, or speeches across practice readings at a comfortable pace.",
      },
    },
  },

  "ccss.ela.5.rf.4c": {
    materials: "meaning-check bookmark ('Stop, Flag, Reread, Confirm'), dry-erase sentence strips, and technical vocabulary cue cards",
    stimulus:
      "Inside a Honeycomb Vault\nAfter worker bees sip sweet nectar from clover blossoms, they return to the hive and pass the liquid into wax chambers shaped as hexagonal cells. House bees fan their wings steadily so extra water evaporates, thickening the droplets into golden honey. Once a cell reaches the right thickness, bees seal the opening with a fresh wax cap and coat tiny wall cracks with sticky tree resin gathered from poplars.",
    teach:
      "Even skilled Grade 5 readers occasionally misread a dense technical word—turning 'nectar' into 'vector', 'evaporates' into 'elevates', or 'resin' into 'reason'. What separates strong comprehension from confusion is immediate self-monitoring. The instant a clause stops making logical sense ('extra water elevates, thickening the droplets'), hit pause, flag the exact word that derailed meaning, inspect its letters carefully, and reread the entire clause from the start to confirm the repaired reading fits the science.",
    guided: {
      prompt: "While reading 'Inside a Honeycomb Vault', a student accidentally reads: 'House bees fan their wings steadily so extra water elevates, thickening the droplets.' Which clue should immediately trigger a self-correction?",
      choices: [
        "The word 'steadily' is too short to belong in a Grade 5 science paragraph",
        "Bees do not actually have wings in clover fields",
        "Water 'elevating' does not explain how droplets thicken, whereas rereading 'evaporates' fits fanning wings to dry out extra water",
      ],
      correct: 2,
      hint: "Test the misread verb 'elevates' against the next phrase 'thickening the droplets into golden honey' to hear why the meaning broke.",
    },
    practice: {
      prompt: "In the final sentence of 'Inside a Honeycomb Vault', a reader misreads 'sticky tree resin' as 'sticky tree reason'. What is the strongest repair move?",
      choices: [
        "Keep moving to the next page because 'reason' is a real English word",
        "Flag 'reason' as a meaning slip—trees do not produce sticky reasons—recheck the spelling 'r-e-s-i-n', and reread the clause to confirm it means sap-like sealant",
        "Skip the whole final sentence whenever a word starts with 're-'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each misread slip from a dense science text to the exact context clue that exposes and repairs it.",
      pairs: [
        ["Read 'nectar' as 'vector' ('bees sip sweet ___ from clover')", "Clover blossoms hold sweet liquid, confirming 'nectar'"],
        ["Read 'evaporates' as 'elevates' ('extra water ___, thickening honey')", "Removing water thickens honey, confirming 'evaporates'"],
        ["Read 'resin' as 'reason' ('coat cracks with sticky tree ___')", "A sticky material seals wall cracks, confirming 'resin'"],
        ["Read 'hexagonal' as 'horizontal' ('six-sided ___ wax cells')", "Six-sided geometry matches 'hex-', confirming 'hexagonal'"],
      ],
    },
    check: {
      prompt: "After spotting and fixing a single misread word in the middle of a dense technical sentence, why should you reread the entire sentence instead of jumping straight to the next line?",
      choices: [
        "Rereading the whole sentence restores smooth meaning and confirms the repaired word links logically to every surrounding clause",
        "Rereading proves you forgot all the words you already read accurately",
        "Rereading changes the technical meaning of the sentence into a fictional story",
      ],
      correct: 0,
    },
    reteach:
      "Install a mental 'meaning alarm' while reading dense Grade 5 text. Whenever a sentence suddenly sounds silly or disconnected—like bees coating cracks with 'sticky tree reason'—do not shrug and plow ahead. Follow four steady steps: (1) Stop right at the bump. (2) Point to the exact suspect word or clause. (3) Look closely at every letter and morpheme to decode the real word ('resin'). (4) Back up to the beginning of the sentence and reread smoothly to verify the sense clicks into place.",
    transfer: {
      setting: "Bird-banding field guide",
      prompt: "Reading a wildlife guide aloud, a student says: 'Swainson's hawks begin their autumn magician south to Argentina.' Catching the slip right away, how should the student repair it?",
      choices: [
        "Decide that Swainson's hawks must somehow perform magic tricks during October festivals in South America",
        "Swap 'magician' for 'mountain' based on the initial letter 'm' without checking the remaining printed letters",
        "Flag 'magician', verify 'migration' using the autumn journey context, and reread the full sentence smoothly",
      ],
      correct: 2,
    },
    show: {
      prompt: "A fifth grader reading an astronomy article pronounces: 'At high attitude, mountain telescopes sit above much of Earth's hazy air.' Which response shows complete Grade 5 self-monitoring and self-correction?",
      choices: [
        "Keep reading past the clause because 'attitude' and 'altitude' share almost all of the same printed letters",
        "Flag 'attitude', inspect the 'l' in 'altitude' against the mountain context, and reread the sentence smoothly",
        "Assume the author is explaining that mountaintop astronomers maintain cheerful moods while studying hazy air",
      ],
      correct: 1,
      rubric: {
        what: "detecting meaning slips in dense Grade 5 technical text, pinpointing the error, and rereading to confirm comprehension",
        notYet: "Reads past a context-breaking miscue without pausing to notice that the sentence no longer makes sense.",
        partly: "Notices that a sentence sounds confusing, needing a prompt to pinpoint the exact misread word or reread the full clause.",
        yes: "Flags the exact word or clause where comprehension slipped, repairs recognition using letter and context clues, and rereads to verify meaning.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (9 skills)
  // =========================================================================

  "ccss.ela.5.ri.1": {
    materials: "exact-quote evidence strips, quotation-mark highlighters, and an Explicit-vs-Inference T-chart",
    stimulus:
      "The Floating Gardens of Xochimilco\nMore than six hundred years ago, Mexica engineers built fertile farming islands called chinampas across the shallow waters of Lake Xochimilco. Workers wove sturdy rectangular fences from reeds and stakes, packed the frames with rich lakebed mud, and planted willow trees along every edge. As the willow roots spread downward, they anchored the mud like living wooden walls. Because cool canal water seeped steadily into the soil from below, farmers harvested up to seven crops a year—including squash, maize, and bright marigolds—without hauling buckets for irrigation.",
    teach:
      "In Grade 5 informational reading, summarizing loosely is no longer enough: you must quote the author's exact words inside quotation marks to prove both explicit facts and deeper inferences. For an explicit fact—how farmers stabilized the island borders—lift the exact line: 'As the willow roots spread downward, they anchored the mud like living wooden walls.' For an inference—such as concluding that chinampas saved tremendous physical labor—select the exact words that license that conclusion ('without hauling buckets for irrigation') and explain how the quote supports your reasoning.",
    guided: {
      prompt: "Which exact quotation from 'The Floating Gardens of Xochimilco' directly states how many harvests chinampa farmers could gather each year?",
      choices: [
        "'farmers harvested up to seven crops a year'",
        "'Mexica engineers built boats out of willow logs'",
        "'farmers grew seven kinds of citrus orchards every winter'",
      ],
      correct: 0,
      hint: "Scan the final sentence of the passage for the exact wording stating the yearly harvest total—word for word, with no invented details.",
    },
    practice: {
      prompt: "A student infers that Mexica builders used living plants as part of their engineering structure rather than relying on stone walls alone. Which exact quotation from the passage best supports that inference?",
      choices: [
        "'More than six hundred years ago, Mexica engineers built fertile farming islands'",
        "'As the willow roots spread downward, they anchored the mud like living wooden walls.'",
        "'including squash, maize, and bright marigolds'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each claim or inference about chinampas to the exact quotation from the passage that proves it.",
      pairs: [
        ["Explicit fact: island frames were packed with lake sediment", "'packed the frames with rich lakebed mud'"],
        ["Explicit fact: gardens were built in shallow lake water", "'across the shallow waters of Lake Xochimilco'"],
        ["Inference: crops received reliable natural moisture", "'cool canal water seeped steadily into the soil from below'"],
        ["Inference: farmers avoided heavy manual watering work", "'without hauling buckets for irrigation'"],
      ],
    },
    check: {
      prompt: "Why is quoting 'cool canal water seeped steadily into the soil from below' stronger proof for an inference about drought resilience than simply writing 'the text says they had plenty of water'?",
      choices: [
        "Because quotation marks automatically double the length of any Grade 5 paragraph",
        "Because paraphrasing is forbidden whenever a student reads a history article",
        "Because exact wording shows the author's precise mechanism—steady water seeping from canals—leaving no doubt that the inference comes straight from the source",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Lock and Link' routine whenever you support a nonfiction answer. First, Lock the exact words: put your finger on the sentence in the text, copy the relevant clause accurately inside quotation marks without swapping in invented words, and check spelling. Second, Link the quote to your claim: add one clear phrase starting with 'which proves...' or 'showing that...' so any reader sees how those exact words justify either an explicit fact or an inference.",
    transfer: {
      setting: "National park ranger brief",
      prompt: "A Yellowstone park brochure states in Line 1 that wolves returned in 1995, in Line 2 that elk herds stopped lingering near bare stream banks once wolves patrolled the valleys, and in Line 3 that young aspen and willow shoots tripled in height within ten years. Which citation choice best supports the inference that restoring a predator changed plant growth?",
      choices: [
        "Cite Line 1 alone, because knowing the calendar year 1995 explains why aspen trees grow tall",
        "Quote Line 2 and Line 3 together to show elk moved off stream banks and young trees tripled in height after wolves returned",
        "Rewrite Line 3 in your own words to claim that wolves planted aspen seeds along the river",
      ],
      correct: 1,
    },
    show: {
      prompt: "A reader concludes that chinampa engineering blended careful planning with sustainable farming productivity. Which response uses an exact quotation from 'The Floating Gardens of Xochimilco' to justify that inference?",
      choices: [
        "Citing 'farmers harvested up to seven crops a year' alongside 'wove sturdy rectangular fences from reeds and stakes' proves careful design yielded repeated harvests",
        "Writing 'Mexica farmers liked bright marigolds best' proves how sturdy the wooden stakes were",
        "Saying 'the lake probably never flooded' adds an opinion that does not appear anywhere in the passage",
      ],
      correct: 0,
      rubric: {
        what: "quoting accurately from an informational text to prove explicit facts and defend inferences",
        notYet: "Gives an unsupported opinion or alters key words from the text instead of quoting accurately.",
        partly: "Copies an accurate quotation for an explicit detail, needing a prompt to link a quotation logically to an inference.",
        yes: "Selects exact, unedited quotations from the text for both explicit facts and inferences and explains how the quoted words prove the point.",
      },
    },
  },

  "ccss.ela.5.ri.10": {
    materials: "independent text-navigation bookmark (Structure, Visuals, Data, Synthesis), sticky tabs, and a self-paced science/history log",
    stimulus:
      "The Erie Canal: Lifting Boats Over Hills\nCompleted in 1825, the 363-mile Erie Canal linked Lake Erie to the Hudson River across upstate New York. Because Lake Erie sits 565 feet higher than the Hudson, engineers built 83 stone chambers called locks to lift and lower cargo barges like liquid staircases.\nCanal Lock Sequence:\nStep 1: Downstream gate opens; barge enters the low-water chamber; gate shuts tight.\nStep 2: Upstream sluice valve opens; gravity floods the chamber until water matches the higher canal level.\nStep 3: Upstream gate swings open; barge glides out onto the higher stretch.\nFreight Impact Table:\n- Overland Wagon (1820): 20 days travel | $100 per ton\n- Erie Canal Barge (1826): 6 days travel | $10 per ton",
    teach:
      "Reading independently at the top of the Grades 4–5 informational band means orchestrating all of your reading tools on a dense text without waiting for hints. In 'The Erie Canal: Lifting Boats Over Hills', notice how three layers work together: the opening paragraph frames the engineering challenge (a 565-foot elevation climb), the numbered Canal Lock Sequence explains the gravity-powered mechanism step by step, and the Freight Impact Table quantifies the historic economic shift. Navigating prose, process steps, and numerical displays together at your own pace unlocks complete comprehension.",
    guided: {
      prompt: "Using both the opening paragraph and the Canal Lock Sequence in 'The Erie Canal: Lifting Boats Over Hills', what physical force raises a barge inside a lock chamber?",
      choices: [
        "Teams of draft horses lifting the entire stone chamber vertically with iron pulleys",
        "Gravity flooding water from the higher canal level through the upstream sluice valve until the water levels match",
        "Steam boilers pumping Lake Erie water downward into the Hudson River",
      ],
      correct: 1,
      hint: "Read Step 2 of the Canal Lock Sequence closely to see what fills the sealed stone chamber once the valve opens.",
    },
    practice: {
      prompt: "Compare the two rows of the Freight Impact Table in 'The Erie Canal: Lifting Boats Over Hills'. How did the canal transform cargo shipping costs between 1820 and 1826?",
      choices: [
        "Shipping costs rose from $10 per ton to $100 per ton while travel took 14 more days",
        "Travel dropped from 20 days to 6 days, while shipping cost stayed unchanged at $100 per ton",
        "Shipping cost plunged to one-tenth of the wagon price—from $100 down to $10 per ton—while travel time fell from 20 days to 6 days",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each section of 'The Erie Canal: Lifting Boats Over Hills' to the specific comprehension job it performs.",
      pairs: [
        ["Opening paragraph (363 miles; 565-foot climb; 83 locks)", "Defines the geographic obstacle and engineering scale"],
        ["Canal Lock Sequence (Steps 1 to 3)", "Explains the mechanical process in exact chronological order"],
        ["Freight Impact Table (1820 wagon vs. 1826 barge)", "Quantifies the time and cost transformation"],
        ["Phrase 'like liquid staircases'", "Gives a concrete visual image for stair-stepping elevation"],
      ],
    },
    check: {
      prompt: "Why must the downstream gate shut tight in Step 1 before the upstream sluice valve opens in Step 2?",
      choices: [
        "If the downstream gate remained open, incoming upstream water would rush straight out instead of rising to lift the barge",
        "Because closing the downstream gate turns the stone chamber into a dry wagon road",
        "Because opening both gates at once drops Lake Erie below the Hudson River",
      ],
      correct: 0,
    },
    reteach:
      "When tackling a challenging Grade 5 history, science, or technical text solo, use a four-corner map: Top-Left = Big Problem or Concept (why the Erie Canal needed locks); Top-Right = Mechanism or Sequence (how each lock step relies on the step before it); Bottom-Left = Data Displays (what the numbers compare and by how much); Bottom-Right = So What (how the engineering changed real life). Checking all four corners independently keeps you grounded in dense text.",
    transfer: {
      setting: "Watershed filtration center",
      prompt: "At a municipal water-treatment exhibit, a dense technical placard includes three parts: an overview paragraph on turbidity, a four-step settling-basin diagram (Coagulation -> Flocculation -> Sedimentation -> Sand Filtration), and a Water Clarity Table showing cloudy particles dropping from 80 NTU to 0.2 NTU. How should you synthesize all three parts independently?",
      choices: [
        "Link the turbidity concept in the overview to each removal stage in the diagram, then use the table's drop from 80 to 0.2 NTU to confirm the process's effectiveness",
        "Read only the bold vocabulary words in the diagram and ignore how the numbers in the table relate to clarity",
        "Focus exclusively on the final row of the table so you do not have to trace how particles settle out",
      ],
      correct: 0,
    },
    show: {
      prompt: "Synthesizing every part of 'The Erie Canal: Lifting Boats Over Hills', which statement best summarizes the entire technical and historical selection?",
      choices: [
        "Overland wagons in 1820 were built of stone locks that took six days to cross the Hudson River",
        "New York farmers stopped growing crops in 1826 because canal locks used up all the water in Lake Erie",
        "By constructing 83 gravity-fed stone locks to conquer a 565-foot elevation rise, Erie Canal engineers cut freight travel from 20 days to 6 and reduced shipping costs from $100 to $10 per ton",
      ],
      correct: 2,
      rubric: {
        what: "independently navigating and synthesizing dense high-end Grade 4–5 informational text and visual displays",
        notYet: "Recalls an isolated fact from one section without integrating prose, process steps, and table data.",
        partly: "Explains either the lock mechanism or the freight table accurately, needing support to connect both into a unified understanding.",
        yes: "Independently integrates prose, sequence diagrams, and numerical tables in dense informational text to explain both mechanism and impact.",
      },
    },
  },

  "ccss.ela.5.ri.2": {
    materials: "dual main-idea pillar graphic organizers, color-coded detail highlighters, and a summary-check rubric strip",
    stimulus:
      "Kelp Forests: Underwater Cities\nAlong cool Pacific coastlines, giant kelp anchors to rocky reefs and grows up to two feet a day, towering more than one hundred feet toward sunlight. Gas-filled bladders float its ribbon-like blades upward to create a dense underwater canopy. Just like a multi-story forest on land, kelp shelters hundreds of species—from camouflaged rockfish hiding near the holdfasts to harbor seals gliding between the stalks.\nYet these thriving habitats depend heavily on a furry guardian: the sea otter. Purple sea urchins graze greedily on kelp roots, and without predators, urchin swarms can chew an entire reef bare into an 'urchin barren'. Because a single sea otter devours dozens of urchins every day, healthy otter populations keep urchin numbers in check and allow giant kelp forests to regenerate.",
    teach:
      "Grade 5 informational passages frequently develop two or more intertwined main ideas rather than just one. In 'Kelp Forests: Underwater Cities', Paragraph 1 establishes Main Idea 1: giant kelp grows into a towering multi-layered habitat supporting diverse marine life (backed by details like two-foot daily growth, gas bladders, rockfish, and harbor seals). Paragraph 2 establishes Main Idea 2: sea otters protect kelp forests from collapse by controlling kelp-eating sea urchins (backed by urchin barrens and daily otter feeding). An accurate Grade 5 summary represents EVERY main idea proportionally without inventing outside opinions.",
    guided: {
      prompt: "Which pair correctly states the two main ideas developed across 'Kelp Forests: Underwater Cities'?",
      choices: [
        "(1) Harbor seals build wooden dams; (2) Purple sea urchins swim across the Atlantic Ocean",
        "(1) Giant kelp grows only in warm tropical ponds; (2) Sea otters eat kelp leaves for breakfast",
        "(1) Giant kelp forms a towering, multi-layered marine habitat for diverse species; (2) Sea otters protect kelp forests by controlling kelp-eating sea urchins",
      ],
      correct: 2,
      hint: "Identify the central point of Paragraph 1 first, then identify the distinct central point introduced by the shift 'Yet' in Paragraph 2.",
    },
    practice: {
      prompt: "Which key detail from 'Kelp Forests: Underwater Cities' directly backs up the second main idea about sea otters protecting the habitat?",
      choices: [
        "Each sea otter eats dozens of purple sea urchins daily, preventing swarms from chewing the reef into an urchin barren",
        "Gas-filled bladders lift ribbon-like kelp blades upward toward coastal sunlight",
        "Camouflaged rockfish hide near the rocky holdfasts at the bottom of the forest",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each specific detail from 'Kelp Forests: Underwater Cities' to the main idea it directly supports.",
      pairs: [
        ["Kelp grows up to two feet daily with floating gas bladders", "Supports Main Idea 1: Kelp builds a towering ocean habitat"],
        ["Rockfish hide in holdfasts while harbor seals glide through stalks", "Supports Main Idea 1: Kelp builds a towering ocean habitat"],
        ["Unchecked purple sea urchins strip reefs into urchin barrens", "Supports Main Idea 2: Otters protect kelp by controlling urchins"],
        ["A single sea otter devours dozens of urchins every day", "Supports Main Idea 2: Otters protect kelp by controlling urchins"],
      ],
    },
    check: {
      prompt: "Which summary of 'Kelp Forests: Underwater Cities' represents both main ideas accurately without adding invented facts?",
      choices: [
        "Giant kelp grows rapidly along Pacific reefs and shelters rockfish and harbor seals, making it the prettiest seaweed in every ocean on Earth.",
        "Rapidly growing giant kelp builds a towering Pacific habitat for hundreds of marine species, and sea otters keep that ecosystem intact by eating kelp-destroying sea urchins.",
        "Sea otters sleep wrapped in kelp blades because fishing boats scare away purple sea urchins during winter storms.",
      ],
      correct: 1,
    },
    reteach:
      "When reading a multi-paragraph Grade 5 article, do not force every detail under one umbrella if the text shifts gears! Draw two side-by-side columns labeled 'Main Idea A' and 'Main Idea B'. After each paragraph, ask: 'Is this adding another brick to Column A, or starting a brand-new Pillar B?' Once both pillars have their supporting details sorted underneath, write a tight two-sentence summary that gives each pillar equal footing and leaves personal guesses completely out.",
    transfer: {
      setting: "U.S. history textbook chapter",
      prompt: "A two-section history article on the Pony Express explains in Section 1 how relay riders swapped fresh horses every ten miles to carry mail from Missouri to California in ten days, and in Section 2 how the completion of the transcontinental telegraph in 1861 replaced horse relays almost overnight. Which summary reflects both main ideas accurately?",
      choices: [
        "The Pony Express operated for thirty years across the Midwest because riders preferred horseback travel over trains.",
        "Telegraph poles were built from Missouri oak trees so riders could find their way through snowstorms.",
        "The Pony Express delivered cross-country mail in ten days using rapid horse relays, but the arrival of the transcontinental telegraph in 1861 swiftly ended the service.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short two-part note on urban honeybees: 'Rooftop beehives help city gardens thrive because honeybees pollinate tomatoes, apple blossoms, and clover within a two-mile radius. At the same time, city beekeepers must provide fresh water trays and shade screens because hot tar roofs lack natural streams and tree cover.' Which response identifies both main ideas accurately?",
      choices: [
        "Main Idea 1: Honeybees dislike tomatoes; Main Idea 2: City roofs should all be painted yellow",
        "Main Idea 1: Rooftop bees boost urban plant pollination across nearby gardens; Main Idea 2: Urban beekeepers must supply water and shade to offset harsh rooftop conditions",
        "Main Idea 1: Honeybees fly twenty miles to find clover; Main Idea 2: Every city park bans rooftop gardens",
      ],
      correct: 1,
      rubric: {
        what: "determining two or more main ideas, matching supporting details to each, and summarizing without invented claims",
        notYet: "Names only one main idea or adds personal opinions and invented facts not found in the text.",
        partly: "Identifies two main ideas accurately, needing a prompt to connect specific details to the right main idea or balance both in a summary.",
        yes: "Determines multiple main ideas accurately, links specific supporting details to each, and writes a concise objective summary covering every main idea.",
      },
    },
  },

  "ccss.ela.5.ri.3": {
    materials: "interaction flow-map cards (Person / Event / Concept arrows), text-evidence citation strips, and colored connector bands",
    stimulus:
      "Katherine Johnson and the Orbital Equations\nIn February 1962, NASA prepared to launch astronaut John Glenn aboard Friendship 7 to orbit Earth three times. Although newly installed electronic IBM computers calculated the complex flight trajectory—the exact point to fire retrorockets for a safe ocean splashdown—the machines occasionally glitched. Concerned about his margin for error, Glenn told mission leaders, 'If she says they're good, then I'm ready to go,' referring to mathematician Katherine Johnson. Working for a day and a half with a mechanical desk calculator, Johnson verified every equation by hand, her numbers matched the computer's output, and Glenn's historic orbital flight splashed down safely.",
    teach:
      "History and science rarely happen in isolated boxes—people, events, and technical concepts constantly push and pull on one another. To explain an interaction under Grade 5 RI.5.3, map the exact chain using text evidence: (1) occasional glitches in NASA's new electronic computers created safety doubts for astronaut John Glenn; (2) Glenn's trust in Katherine Johnson's accuracy prompted NASA to request a hand verification of the orbital trajectory; (3) Johnson's confirmed equations gave Glenn the confidence to launch Friendship 7 safely. Always point to the exact sentences establishing each link.",
    guided: {
      prompt: "Based on 'Katherine Johnson and the Orbital Equations', how did NASA's early electronic computers influence John Glenn's request before the Friendship 7 launch?",
      choices: [
        "Because the new electronic computers occasionally glitched, Glenn insisted that Katherine Johnson double-check the trajectory equations by hand before he launched",
        "Because the computers refused to turn on in February 1962, Glenn canceled the entire orbital mission",
        "Because the computers printed maps of the ocean floor, Glenn asked Katherine Johnson to steer the recovery ship",
      ],
      correct: 0,
      hint: "Trace the direct link between what the passage says about the IBM machines' reliability and what Glenn told mission leaders.",
    },
    practice: {
      prompt: "Which interaction best explains how Katherine Johnson's mathematical work connected to the technical concept of the orbital trajectory?",
      choices: [
        "She redesigned the metal heat shield on Friendship 7 after the ocean splashdown",
        "She taught the IBM technicians how to build faster transistors during the flight",
        "She recalculated the exact retrorocket-firing equations by hand over a day and a half, confirming the path needed for a safe ocean splashdown",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each pair of interacting elements from 'Katherine Johnson and the Orbital Equations' to the relationship shown in the text.",
      pairs: [
        ["Glitching IBM computers -> John Glenn", "Triggered safety concern and demand for human verification"],
        ["John Glenn -> Katherine Johnson", "Expressed decisive trust in her mathematical accuracy"],
        ["Katherine Johnson -> Trajectory equations", "Checked every calculation by hand with a mechanical desk calculator"],
        ["Verified trajectory -> Friendship 7 splashdown", "Enabled a confident launch and safe orbital return"],
      ],
    },
    check: {
      prompt: "Which sentence from the passage establishes the direct personal influence between John Glenn and Katherine Johnson?",
      choices: [
        "The sentence noting that Friendship 7 orbited Earth three times in February 1962",
        "The sentence quoting Glenn saying, 'If she says they're good, then I'm ready to go,' about Johnson's verification",
        "The sentence explaining that a trajectory locates where to fire retrorockets",
      ],
      correct: 1,
    },
    reteach:
      "When a history or science text names several people, events, or concepts, sketch a three-node interaction chain: [Node A] --(verb)--> [Node B] --(verb)--> [Node C]. Replace weak arrows with exact action verbs grounded in the text: 'prompted', 'depended on', 'verified', 'triggered', or 'limited'. Then underline the exact sentence proving each arrow—if you cannot point to a sentence, rethink the arrow!",
    transfer: {
      setting: "Forest ecology field panel",
      prompt: "A woodland science panel explains: 'Autumn oak leaves fall onto the forest floor; soil fungi and bacteria break those tough leaves into nitrogen-rich humus; in April, emerging trillium seedlings draw that nitrogen upward through shallow roots.' How do soil microbes link autumn leaves and spring seedlings?",
      choices: [
        "Soil fungi and bacteria decompose fallen leaves into nitrogen-rich humus, converting dead litter into nutrients that spring seedlings absorb to grow",
        "Soil microbes glue fallen oak leaves back onto oak branches before winter snow begins",
        "Spring trillium seedlings block soil bacteria from touching autumn oak leaves",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this historical note on the 1903 Wright Flyer: 'Glider tests at Kitty Hawk showed Wilbur and Orville Wright that older air-pressure tables were inaccurate; in response, they built a small wooden wind tunnel in Dayton, tested 200 tiny wing shapes, and designed curved wings that finally generated dependable lift.' Which analysis accurately maps how an event, an invention, and a concept interacted?",
      choices: [
        "Older air-pressure tables worked accurately, so the Wright brothers shipped their Dayton wind tunnel to Kitty Hawk as an engine",
        "Disappointing glider tests exposed flawed data tables, pushing the brothers to build a wind tunnel whose 200 wing tests unlocked the curved wing shape needed for dependable lift",
        "Curved wings caused strong winds in Dayton, forcing the brothers to discard all 200 miniature models",
      ],
      correct: 1,
      rubric: {
        what: "explaining specific interactions and dependencies among people, events, ideas, or concepts using text evidence",
        notYet: "Lists people, events, or concepts separately without explaining how one influenced or depended on another.",
        partly: "Describes one connection between two elements accurately, needing a prompt to trace the full chain or cite proving details.",
        yes: "Accurately explains how multiple individuals, events, or concepts interact or depend on one another, anchored in specific textual details.",
      },
    },
  },

  "ccss.ela.5.ri.4": {
    materials: "academic-vs-domain vocabulary sorting mats, term-tracking highlighters, and Grade 5 earth-science concept cards",
    stimulus:
      "Tectonic Plates in Motion\nEarth's outer rocky shell, called the lithosphere, is not a single unbroken sphere; instead, it fractures into giant interlocking slabs called tectonic plates. Driven by slow heat currents below, these plates experience gradual movement—shifting only a few centimeters each year. Along a boundary called a fault line, rock edges snag against one another while tremendous pressure continues to accumulate over decades. When locked rock finally snaps, the sudden release can trigger a seismic shock wave that shakes towns miles away. Where an ocean plate slides beneath a lighter continental slab—a process called subduction—deep ocean trenches and volcanic chains gradually form.",
    teach:
      "Grade 5 subject texts weave together two essential kinds of vocabulary: general academic words ('gradual', 'accumulate', 'trigger') that appear across science, history, and math, and domain-specific discipline terms ('lithosphere', 'fault line', 'seismic', 'subduction') that carry precise technical definitions inside one field. Strong readers notice how authors define or anchor a technical term on first mention ('Earth's outer rocky shell, called the lithosphere') and then track that term consistently whenever it reappears across the chapter.",
    guided: {
      prompt: "In 'Tectonic Plates in Motion', what does the general academic verb 'accumulate' mean in the clause 'tremendous pressure continues to accumulate over decades'?",
      choices: [
        "Vanish instantly within a single afternoon",
        "Build up steadily bit by bit over a long period",
        "Slide smoothly downhill like melted wax",
      ],
      correct: 1,
      hint: "Connect 'over decades' with the fact that locked rock edges snag before finally snapping under built-up stress.",
    },
    practice: {
      prompt: "Based on 'Tectonic Plates in Motion', which domain-specific term names the exact process in which an ocean plate slides beneath a lighter continental slab?",
      choices: [
        "subduction",
        "lithosphere",
        "gradual",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each vocabulary term from 'Tectonic Plates in Motion' as either a general academic word used across subjects or a domain-specific Earth-science term.",
      pairs: [
        ["lithosphere (Earth's outer rocky shell)", "Domain-specific Earth-science term"],
        ["subduction (one tectonic plate sliding beneath another)", "Domain-specific Earth-science term"],
        ["accumulate (build up gradually over time)", "General academic word across subjects"],
        ["trigger (set off or spark an event)", "General academic word across subjects"],
      ],
    },
    check: {
      prompt: "Later in the same chapter, a caption reads: 'Seismic stations recorded three tremors after the coastal fault line shifted.' How does tracking 'seismic' and 'fault line' from the passage keep their meanings consistent here?",
      choices: [
        "'Seismic' switches to mean ocean tides, while 'fault line' switches to mean a human mistake",
        "Both terms lose their Earth-science definitions whenever they appear inside a photograph caption",
        "'Seismic' consistently refers to earthquake shock waves and 'fault line' consistently names the fracture boundary where plates snag and shift",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you read a Grade 5 science or social studies unit, run a two-highlighter scan. Highlight domain-specific terms (words you rarely hear outside that subject, like 'subduction' or 'tariff') in blue and verify their exact technical definition on first use. Highlight general academic verbs and adjectives (like 'accumulate', 'gradual', or 'trigger') in yellow and notice how they drive the cause-and-effect action. Every time a blue term pops up again two paragraphs later, carry its exact technical definition with you.",
    transfer: {
      setting: "Colonial history civics packet",
      prompt: "A Grade 5 U.S. history text explains: 'In 1765, Parliament sought extra revenue to pay war debts, so officials placed a tariff—a tax on imported goods—on paper and tea entering colonial ports. Because colonists resisted the tariff, merchants experienced a scarcity of imported cloth.' What does 'tariff' mean across both sentences?",
      choices: [
        "A wooden cargo ship built to haul cloth across the Atlantic",
        "A shortage of cotton and wool in colonial general stores",
        "A government tax charged on imported goods entering ports, consistent in both mentions",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this biology excerpt: 'During drought, desert frogs enter dormancy, slowing their heartbeat until rain returns. Because dormancy conserves stored energy, the frogs survive months underground.' Which statement accurately explains the domain term and how its meaning holds steady across both sentences?",
      choices: [
        "'Dormancy' means an inactive, slowed-down survival state that conserves energy, keeping that exact biological meaning in both the first and second sentences",
        "'Dormancy' means jumping quickly from pond to pond in the first sentence and digging tunnels in the second",
        "'Dormancy' is a general academic transition word that signals contrast between two rainy seasons",
      ],
      correct: 0,
      rubric: {
        what: "determining meanings of general academic and domain-specific Grade 5 terms and tracking consistent technical usage",
        notYet: "Confuses domain-specific terminology with everyday guesses or changes a technical term's meaning mid-passage.",
        partly: "Defines either an academic or domain term accurately on first mention, needing a cue to track its consistent meaning in later sentences.",
        yes: "Accurately defines both general academic and domain-specific terms from text clues and maintains consistent technical meaning across repeated uses.",
      },
    },
  },

  "ccss.ela.5.ri.5": {
    materials: "text-structure blueprint comparison mats (Chronology, Comparison, Cause-Effect, Problem-Solution) and signal-word strips",
    stimulus:
      "Text A — 'A Four-Generation Relay'\nEvery March, adult monarch butterflies lay tiny eggs on tender milkweed shoots in Texas. By May, that newly hatched generation flies north to the Midwest and lays a second wave of eggs. Two summer generations follow, pushing as far as southern Canada. Finally, in late August, a fourth 'super-generation' emerges and migrates up to 3,000 miles southward to overwinter in Mexico's fir forests.\n\nText B — 'Restoring Milkweed Corridors'\nOver the past twenty years, eastern monarch populations shrank sharply because plowing prairies and spraying roadside weeds wiped out millions of milkweed stems—the only plant monarch caterpillars can eat. To counter this crisis, highway departments and schools began seeding native milkweed corridors along sunny roadsides and courtyards. Within three summers, monitored corridors welcomed thousands of egg-laying females back along their route.",
    teach:
      "Authors choose an overall text structure the way architects pick a blueprint: the design serves the author's specific purpose. Setting Text A and Text B side by side makes the structural contrast unmistakable. Text A uses chronology (time order: 'Every March', 'By May', 'Two summer generations follow', 'Finally, in late August') because its goal is tracing the sequential life-cycle journey across seasons. Text B uses problem-solution ('populations shrank sharply... To counter this crisis, highway departments and schools began seeding...') because its goal is showing an environmental threat and a practical fix.",
    guided: {
      prompt: "Compare the overall structures of Text A ('A Four-Generation Relay') and Text B ('Restoring Milkweed Corridors'). Which pair names each blueprint accurately?",
      choices: [
        "Text A uses problem-solution to rescue prairies; Text B uses comparison to weigh Texas against Canada",
        "Both Text A and Text B follow a historical timeline tracing monarch discoveries from 1800 to today",
        "Text A uses chronology across seasons; Text B uses problem-solution linking decline to milkweed corridors",
      ],
      correct: 2,
      hint: "Look at the month-by-month time markers in Text A versus the crisis-and-response framing ('To counter this crisis') in Text B.",
    },
    practice: {
      prompt: "Why does chronology fit Text A's purpose better than a problem-solution structure would?",
      choices: [
        "Because Text A aims to critique highway departments and urge schools to seed roadside flowers",
        "Because Text A traces four sequential generations across one calendar-year migration cycle",
        "Because chronological science passages avoid mentioning states, regions, or winter habitats",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each informational text description to the overall structural blueprint its author chose.",
      pairs: [
        ["Text A: March eggs -> May flight -> Summer waves -> August migration", "Chronology (time order)"],
        ["Text B: Shrinking milkweed crisis -> Seeding roadside corridors", "Problem-solution"],
        ["An article contrasting shield volcanoes' gentle slopes with steep composite cones", "Comparison"],
        ["A science page tracing how warm ocean water fuels rapid hurricane strengthening", "Cause-and-effect"],
      ],
    },
    check: {
      prompt: "How does Text B's problem-solution structure serve its author's goal differently from Text A's chronological blueprint?",
      choices: [
        "Text B highlights why monarchs declined and how restoration helps, while Text A maps the seasonal relay",
        "Text B leaves out all causes of habitat loss so the author can trace each generation month by month instead",
        "Text B argues that eastern monarch butterflies stopped overwintering in Mexico's fir forests twenty years ago",
      ],
      correct: 0,
    },
    reteach:
      "To compare two texts' blueprints cleanly, ignore the shared topic ('monarchs' or 'volcanoes') for thirty seconds and inspect the skeleton underneath. Scan the opening two sentences and transition hinges of Text 1 and Text 2: dates and sequence cues ('First', 'By May', 'Finally') signal Chronology; 'both/unlike/whereas' signals Comparison; 'because/as a result/triggers' signals Cause-Effect; 'threat/crisis/to solve/one remedy' signals Problem-Solution. Then explain WHY each author picked that skeleton for their specific goal.",
    transfer: {
      setting: "Earth-science library shelf",
      prompt: "You inspect two Grade 5 books about volcanoes. Book 1 explains how trapped magma pressure forces gases upward, triggering violent eruptions and ash clouds. Book 2 sets Hawaii's wide, slow-oozing shield volcanoes beside Mount St. Helens's steep, explosive stratovolcanoes. How do their overall text structures differ?",
      choices: [
        "Book 1 uses chronology from January through December, while Book 2 uses problem-solution to cap active craters",
        "Book 1 uses cause-and-effect for eruption drivers, while Book 2 uses comparison to contrast two volcano types",
        "Both books rely strictly on problem-solution to teach hikers how to stop magma pressure beneath Hawaii",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two Grade 5 water-conservation articles: Article 1 traces how a single drop travels through evaporation, condensation, precipitation, and collection in sequence; Article 2 explains how leaky city pipes waste millions of gallons and describes acoustic sensors that help crews locate and patch hidden leaks. Which comparison is most accurate?",
      choices: [
        "Article 1 uses comparison and Article 2 uses chronology because both passages mention rainwater and city streets",
        "Both articles share a pure cause-and-effect structure because neither passage describes a human engineering fix",
        "Article 1 uses chronology to map a water-cycle sequence, while Article 2 uses problem-solution for pipe leaks",
      ],
      correct: 2,
      rubric: {
        what: "comparing overall text structures across two informational texts and explaining how each structure serves its author's goal",
        notYet: "Names only the shared topic of two texts without identifying their distinct organizational structures.",
        partly: "Names the structure of one or both texts accurately, needing support to explain why each blueprint fits the author's purpose.",
        yes: "Accurately names and contrasts the overall structures of multiple texts (chronology, comparison, cause-effect, problem-solution) and explains how each serves its goal.",
      },
    },
  },

  "ccss.ela.5.ri.6": {
    materials: "multi-perspective vantage wheel (Role / Stake / Emphasized Details / Omitted Details) and paired primary-source cards",
    stimulus:
      "Three Accounts of the 1869 Transcontinental Railroad\nAccount 1 (Railroad Director's Ceremony Speech, May 10, 1869): 'Today the golden spike unites Atlantic and Pacific! Journeys that once took six grueling months by wagon will now finish in one week, carrying thriving commerce across a modern nation.'\nAccount 2 (Memoir of a Chinese Track-Crew Worker): 'We dangled in wicker baskets along sheer Sierra granite, setting blasting powder through blizzards and laying ten miles of iron rail in a single day—yet when photographers lined up at Promontory Summit, our crews were pushed outside the camera frame.'\nAccount 3 (Oral History of a Plains Lakota Elder): 'The iron tracks sliced straight through our treaty hunting grounds. Smoke and rifles scattered the buffalo herds that fed and clothed our families for generations.'",
    teach:
      "When you read several accounts of the same historical event, every writer looks through a different lens shaped by their role, vantage point, and personal stake. All three accounts above describe the exact same event—completing the 1869 transcontinental railroad—and all three agree the line physically spanned the continent and transformed travel. Yet their points of view clash sharply: the director celebrates national speed and commerce, the Chinese crew member spotlights dangerous labor and erased credit, and the Lakota elder mourns shattered treaties and buffalo herds. Analyzing BOTH where accounts converge and why their stakes make them diverge builds sharp historical thinking.",
    guided: {
      prompt: "Comparing Account 1 and Account 2 of the 1869 railroad completion, what important similarity and difference appear in their points of view?",
      choices: [
        "Both note the vast feat of linking the rails, yet the director hails commerce while the worker highlights peril and exclusion",
        "Both speakers argue that railroad crews never finished crossing the Sierra granite before winter blizzards shut the line down",
        "Account 1 focuses primarily on protecting Plains buffalo herds, while Account 2 celebrates ticket profits for coastal merchants",
      ],
      correct: 0,
      hint: "Notice what both accounts acknowledge about the railroad's achievement, then contrast what each speaker's role leads them to emphasize.",
    },
    practice: {
      prompt: "How does the Plains Lakota elder's role and stake in Account 3 produce a dramatically different perspective from the railroad director's speech in Account 1?",
      choices: [
        "The elder worked as an official railroad photographer who preferred slow coastal sailing ships over transcontinental trains",
        "Because tracks sliced through Lakota treaty grounds and scattered vital buffalo herds, the elder views completion as severe loss",
        "Because the elder hoped to expand east-coast wagon commerce across Utah, he praised the director's golden spike ceremony",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each account from the 1869 Transcontinental Railroad set to the vantage point and central concern driving its perspective.",
      pairs: [
        ["Account 1: Railroad Director", "Role: corporate leader -> focuses on commerce and cross-country travel gains"],
        ["Account 2: Chinese Track Worker", "Role: frontline builder -> focuses on perilous labor and omitted credit"],
        ["Account 3: Plains Lakota Elder", "Role: Indigenous community member -> focuses on broken treaties and buffalo loss"],
        ["Shared factual core across all three accounts", "Steel tracks were completed across western lands in 1869, altering life permanently"],
      ],
    },
    check: {
      prompt: "Why would a historian studying the 1869 transcontinental railroad get an incomplete picture by reading ONLY Account 1?",
      choices: [
        "Because Account 1 omits the fact that cross-country travelers relied on horse-drawn wagons prior to May 1869",
        "Because Account 1 was recorded by a Plains Lakota elder who refused to attend the golden spike ceremony in Utah",
        "Because Account 1 reflects corporate celebration alone, omitting immigrant workers' hazards and harm to Plains nations",
      ],
      correct: 2,
    },
    reteach:
      "When you compare multiple accounts of one event, fill out three quick columns for each speaker: (1) Who is speaking (role/vantage)? (2) What do they stand to gain or lose (stake)? (3) Which details do they spotlight or leave out? Next, circle one factual anchor all accounts share, and draw a dashed line between the places where their stakes pull them in opposite directions.",
    transfer: {
      setting: "Town hall plaza hearing",
      prompt: "Three residents write about turning Main Street into a car-free Saturday pedestrian plaza. A bakery owner cheers higher foot traffic and outdoor café tables; a delivery-van driver worries that detours add thirty minutes to morning drops; a city planner notes cleaner air alongside the need for a side-street loading zone. How do their perspectives converge and differ?",
      choices: [
        "All three see Saturday street changes, yet the baker stresses sales, the driver stresses delays, and the planner balances air gains with loading access",
        "All three residents demand that the town council permanently ban bakery cafés, Saturday walkers, and morning delivery vans from Main Street alike",
        "Only the delivery-van driver realizes Main Street sits downtown, whereas both the baker and planner oppose creating any outdoor seating or loading zones",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two accounts of a new coastal wind farm: Account A (Town Energy Board) highlights clean electricity powering 4,000 homes and local technician jobs; Account B (Commercial Fishing Co-op) raises concerns about turbine cables narrowing traditional lobster-trap lanes. Which analysis accurately explains how vantage shapes these accounts?",
      choices: [
        "Account B proves offshore wind turbines cannot generate dependable clean electricity anywhere near rocky Atlantic lobster harbors",
        "Both accounts share identical economic stakes and agree that wooden lobster traps supply cleaner power than offshore wind cables",
        "Both examine the same project, yet the energy board emphasizes civic power and jobs while the fishing co-op focuses on trap-lane access",
      ],
      correct: 2,
      rubric: {
        what: "analyzing similarities and differences in points of view across multiple accounts and tying differences to role or stake",
        notYet: "Retells only one account or labels one viewpoint as fake without examining how each speaker's role shapes their emphasis.",
        partly: "Identifies a surface difference between two accounts, needing support to note shared points or explain how role and stake drive the difference.",
        yes: "Analyzes both convergences and clashes across multiple accounts and clearly explains how each author's vantage, role, or stake produces those differences.",
      },
    },
  },

  "ccss.ela.5.ri.7": {
    materials: "multi-source research organizer (Question -> Best Source -> Extracted Fact), digital/print source cards, and map-table tabs",
    stimulus:
      "Planning a School Pollinator Garden — Four Sources\nSource 1 (Regional Frost-Date Almanac Table): Average last spring frost = April 18; safe outdoor planting window for tender seedlings opens April 25.\nSource 2 (Native Plant Database Card): Purple coneflower — needs full sun (6+ hours daily), blooms June–August, attracts native bumblebees and goldfinches.\nSource 3 (Schoolyard Sun-Map Diagram): South Courtyard = 7 hours direct sun; East Lawn = 4 hours sun; North Brick Wall = 2 hours sun.\nSource 4 (School Gardening Digital FAQ): Mix 2 inches of finished compost into clay soil before planting; water deeply twice per week during the first month.",
    teach:
      "Solving a real research question efficiently means matching each sub-question to the exact print or digital source built to answer it—rather than reading every page of every book aimlessly. Suppose our committee must decide WHERE and WHEN to plant purple coneflowers on campus. Source 2 tells us coneflowers require 6+ hours of full sun; pairing that requirement with Source 3's Schoolyard Sun-Map pinpoints the South Courtyard (7 hours). Next, Source 1's Frost-Date Almanac locks in the safe date (after April 25), and Source 4 supplies the soil-prep step. Showing which source delivered each piece proves purposeful multi-source research.",
    guided: {
      prompt: "To determine which campus spot gives purple coneflowers enough sunlight, which two sources from the Pollinator Garden set must you combine?",
      choices: [
        "Source 1 (Regional Frost-Date Almanac Table) paired with Source 4 (School Gardening Digital FAQ)",
        "Source 2 (Native Plant Database Card) paired with Source 3 (Schoolyard Sun-Map Diagram)",
        "Source 1 (Regional Frost-Date Almanac Table) paired with Source 3 (Schoolyard Sun-Map Diagram)",
      ],
      correct: 1,
      hint: "One source tells you how many daily sun hours coneflowers need, and a second source measures sun hours across campus zones.",
    },
    practice: {
      prompt: "Your science team wants to plant coneflower seedlings outdoors on April 10, right beside the North Brick Wall. Using the four sources, what two specific problems must your team fix?",
      choices: [
        "Compost should never be mixed into clay soil in spring, and native bumblebees avoid blooming purple coneflowers",
        "The South Courtyard receives too little afternoon sunlight, and new seedlings should stay dry during their entire first month",
        "April 10 precedes the April 18 frost date (Source 1), and the North Wall's 2 sun hours fall short of 6+ hours (Sources 2–3)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each garden-planning question to the single source that answers it most directly.",
      pairs: [
        ["After what spring date is it safe to set out tender seedlings?", "Source 1: Regional Frost-Date Almanac Table"],
        ["Which pollinators visit purple coneflower blossoms?", "Source 2: Native Plant Database Card"],
        ["How many hours of sunlight reach the South Courtyard each day?", "Source 3: Schoolyard Sun-Map Diagram"],
        ["How much compost should be mixed into clay soil before planting?", "Source 4: School Gardening Digital FAQ"],
      ],
    },
    check: {
      prompt: "Why is Source 4 (School Gardening Digital FAQ) the right place to check watering guidelines rather than Source 1 (Frost-Date Almanac)?",
      choices: [
        "Source 4 covers practical soil-prep and watering steps, while Source 1 tracks spring frost dates only",
        "Source 1 is a narrative story about winter weather rather than a reference table of spring frost dates",
        "Digital FAQs always contain every plant database specification and campus sunlight map on a single page",
      ],
      correct: 0,
    },
    reteach:
      "When you face a multi-part problem across print and digital sources, break the big question into bite-sized sub-questions first ('When?', 'Where?', 'How much?', 'What care?'). Scan each source's title and format—tables give dates and measurements, maps show spatial conditions, database cards give species specs, FAQs give step-by-step procedures. Pull one verified piece from each fitting source and log its source number right beside your note.",
    transfer: {
      setting: "Aquarium field-trip committee",
      prompt: "Fifth graders are planning a Tuesday trip to the Harbor Aquarium using four sources: (A) City Bus Timetable, (B) Aquarium Admission Webpage, (C) Exhibit Floor Map, and (D) School Lunchroom Policy. Which combination accurately answers whether the class can afford group entry AND catch a bus back by 2:30 PM?",
      choices: [
        "Check Source C (Exhibit Floor Map for tank locations) and Source D (School Lunchroom Policy for bag-lunch rules)",
        "Check Source B (Admission Webpage for group rates) and Source A (City Bus Timetable for return times)",
        "Check Source A (City Bus Timetable) alone to calculate aquarium ticket discounts and museum gallery schedules",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using all four Pollinator Garden sources together, which complete planting recommendation accurately cites the right source for each decision?",
      choices: [
        "Plant after April 25 (Source 1) in the 7-hour South Courtyard (Sources 2–3) with 2 inches of compost and twice-weekly deep watering (Source 4)",
        "Plant on April 18 along the 4-hour East Lawn without any compost because Source 3 states clay soil drains best with minimal summer sun",
        "Plant during June along the 2-hour North Brick Wall and skip first-month watering because Source 2 notes purple coneflowers bloom in June",
      ],
      correct: 0,
      rubric: {
        what: "locating and combining information efficiently across multiple print and digital sources to solve a problem",
        notYet: "Searches an unrelated source or misses key constraints from one of the required print or digital sources.",
        partly: "Extracts an accurate fact from one source, needing guidance to pair facts across two or more sources to solve the full problem.",
        yes: "Selects the exact fitting print or digital source for each sub-question, combines the extracted facts accurately, and cites which source supplied each piece.",
      },
    },
  },

  "ccss.ela.5.ri.9": {
    materials: "cross-text synthesis matrix (Shared Fact / Unique Extension / Resolved Contradiction) and color-coded source tabs",
    stimulus:
      "Three Texts on Deep-Sea Bioluminescence\nText 1 ('Lanterns of the Midnight Zone'): Deep-sea creatures produce living light when a molecule called luciferin reacts with oxygen. Because almost no energy turns into heat, scientists call it 'cold light'. Female anglerfish dangle a glowing bacteria-filled lure to attract prey.\nText 2 ('Camouflage by Glowing'): Many people picture glowing sea creatures shining bright yellow like fireflies, yet most ocean bioluminescence shines blue-green because blue wavelengths travel farthest through seawater. Hatchetfish use belly lights for counter-illumination—matching faint overhead light so predators below cannot spot their dark silhouette.\nText 3 ('Signals in the Dark'): Confirming that chemical light wastes almost no heat, marine researchers filmed vampire squids ejecting clouds of glowing mucus to startle attackers and slip away unseen.",
    teach:
      "Becoming genuinely knowledgeable on a topic means weaving multiple texts together instead of copying one source at a time. When you integrate three articles on bioluminescence, sort every fact into three buckets: (1) Overlaps/Confirmations—Texts 1 and 3 both confirm cold chemical light wastes almost no heat; (2) Extensions—each text adds a distinct survival use (anglerfish lure in Text 1, hatchetfish counter-illumination camouflage in Text 2, vampire squid distraction cloud in Text 3); (3) Clarifications/Corrections—Text 2 clears up the common yellow-glow misconception by explaining blue-green wavelengths travel farthest underwater. Merging all three buckets lets you speak or write like an expert in your own words.",
    guided: {
      prompt: "Across the three bioluminescence texts, which idea is confirmed (overlapped) by BOTH Text 1 and Text 3?",
      choices: [
        "Every glowing deep-sea fish uses belly lights for counter-illumination against overhead sunlight",
        "Vampire squids rely on yellow-orange bacteria inside a dangling lure to attract hatchetfish",
        "Deep-sea chemical light is cold light that wastes almost no heat",
      ],
      correct: 2,
      hint: "Compare the chemistry fact introduced in Text 1 with the opening confirmation phrase in Text 3.",
    },
    practice: {
      prompt: "How does Text 2 extend and clarify the information presented in Text 1?",
      choices: [
        "It adds counter-illumination camouflage and clarifies that most ocean glow is blue-green, not yellow",
        "It contradicts Text 1 by claiming female anglerfish cannot produce chemical light in the midnight zone",
        "It repeats the same anglerfish hunting lure example without introducing any new color or survival function",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cross-text observation from the three bioluminescence articles to its exact synthesis category.",
      pairs: [
        ["Both Text 1 and Text 3 note cold light wastes almost no heat", "Overlap / confirmation across sources"],
        ["Text 1 adds hunting lure; Text 2 adds camouflage; Text 3 adds startle cloud", "Unique extensions building full topic expertise"],
        ["Text 2 explains deep-sea glow is blue-green, correcting the yellow-light myth", "Clarification resolving a common misconception"],
        ["Text 1 names luciferin + oxygen as the reaction powering every example", "Foundational mechanism connecting all three texts"],
      ],
    },
    check: {
      prompt: "A student wants to explain how deep-sea animals use bioluminescence to survive, drawing on ALL THREE texts. Which integrated statement succeeds?",
      choices: [
        "Anglerfish glow bright yellow in shallow coastal waters because fireflies live near the sunlit ocean surface all summer.",
        "Using cold blue-green chemical light, deep-sea animals lure prey (anglerfish), hide silhouettes (hatchetfish), and startle attackers (vampire squids).",
        "Marine researchers have documented bioluminescence only in vampire squids because Texts 1 and 2 discuss surface fireflies instead of fish.",
      ],
      correct: 1,
    },
    reteach:
      "Picture braiding three ribbons into one sturdy cord—you do not stack three separate mini-summaries one after another! Make a three-row Synthesis Grid before speaking or writing: Row 1 (Where texts agree), Row 2 (What each text adds that the others skipped), Row 3 (Any myth or disagreement one text clears up). Then compose one smooth explanation in your own words that pulls threads from all three rows.",
    transfer: {
      setting: "Urban wildlife presentation",
      prompt: "You read three short reports on city peregrine falcons: Report 1 explains how tall skyscrapers mimic natural cliff ledges for nesting; Report 2 adds that urban pigeons provide year-round food and notes that banning the pesticide DDT in 1972 sparked their recovery; Report 3 corrects a misconception by clarifying that falcons do not build stick nests—they scrape shallow hollows in gravel. How should you integrate all three for a class talk?",
      choices: [
        "Read Report 1 aloud word for word about cliff-like ledges and leave out Reports 2 and 3 completely so your class presentation stays short",
        "Tell classmates that urban falcons weave giant stick nests atop skyscraper ledges because spraying DDT in 1972 helped sturdy branches grow",
        "Synthesize all three: after the 1972 DDT ban aided recovery, city falcons scraped gravel hollows on skyscraper ledges and hunted urban pigeons",
      ],
      correct: 2,
    },
    show: {
      prompt: "Suppose a classmate drafts a report on deep-sea bioluminescence saying: 'Deep-sea creatures shine warm yellow light strictly to hunt prey like anglerfish.' Using all three texts, which revision accurately integrates the sources and fixes both gaps?",
      choices: [
        "Revise to cool blue-green chemical light and add hatchetfish camouflage plus vampire squid defense clouds alongside hunting lures",
        "Delete the anglerfish hunting example entirely and claim deep-sea creatures generate warm orange light mainly to heat icy water",
        "Keep 'warm yellow light' unchanged in the draft because Text 1 focused on luciferin chemistry and never stated a specific color",
      ],
      correct: 0,
      rubric: {
        what: "integrating information across multiple texts on one topic, noting overlaps, extensions, and clarifications",
        notYet: "Draws details from only one source or leaves unresolved contradictions and gaps across the texts.",
        partly: "Combines facts from two texts accurately, needing a prompt to integrate a third extension or resolve a misconception.",
        yes: "Synthesizes overlapping facts, unique extensions, and clarifications from multiple texts into one cohesive, knowledgeable explanation.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (8 skills)
  // =========================================================================

  "ccss.ela.5.rl.1": {
    materials: "story quotation strips, inference-proof connector cards ('The text states... which shows...'), and colored highlighter flags",
    stimulus:
      "The Brass Compass\nWhen Nadia pushed open her bedroom door after soccer practice, she stopped short beside her desk. Centered on her blotter sat Sam's engraved brass compass—the heirloom he had never once let leave his own backpack—resting atop a folded trail map of Pine Ridge. Tucked beneath its glass lid was a yellow slip in his slanted handwriting: 'Keep your bearings—meet me at the north lookout by noon Saturday.' Nadia slid the compass gently into her coat pocket, checked the battered leather strap twice to make sure the clasp held, and smiled for the first time since Sam drove away for college in August.",
    teach:
      "Reading Grade 5 literature closely means backing up both explicit story facts and between-the-lines inferences with the author's exact words inside quotation marks. If someone asks what Sam left on Nadia's desk, quote the explicit wording: 'Sam's engraved brass compass—the heirloom he had never once let leave his own backpack—resting atop a folded trail map of Pine Ridge.' If you infer that Nadia missed her brother deeply and treasures his trust, quote 'smiled for the first time since Sam drove away for college in August' and 'checked the battered leather strap twice to make sure the clasp held', then explain how those exact words license your inference.",
    guided: {
      prompt: "Which exact quotation from 'The Brass Compass' explicitly states where Sam asked Nadia to meet him on Saturday?",
      choices: [
        "'meet me at the north lookout by noon Saturday'",
        "'wait beside the soccer field gate after dusk Friday'",
        "'return the leather backpack to my college dorm in August'",
      ],
      correct: 0,
      hint: "Look inside the yellow note tucked under the compass lid and match the wording exactly.",
    },
    practice: {
      prompt: "A reader infers that Sam trusts Nadia enormously by leaving his compass on her desk. Which exact quotation from 'The Brass Compass' best proves that inference?",
      choices: [
        "'When Nadia pushed open her bedroom door after soccer practice'",
        "'Centered on her blotter sat a yellow slip'",
        "'the heirloom he had never once let leave his own backpack'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each explicit detail or literary inference about Nadia and Sam to the exact quotation from 'The Brass Compass' that supports it.",
      pairs: [
        ["Explicit detail: when Nadia entered her room", "'after soccer practice'"],
        ["Explicit detail: where the yellow note was placed", "'Tucked beneath its glass lid'"],
        ["Inference: Nadia wants to keep the heirloom completely safe", "'checked the battered leather strap twice to make sure the clasp held'"],
        ["Inference: Nadia had felt lonely since her brother moved away", "'smiled for the first time since Sam drove away for college in August'"],
      ],
    },
    check: {
      prompt: "Why does quoting 'checked the battered leather strap twice to make sure the clasp held' strengthen an inference about Nadia's feelings far better than simply saying 'Nadia liked the compass'?",
      choices: [
        "Because long quotations replace the need to read the beginning of the story",
        "Because the exact detail of checking the clasp twice shows protective care directly through Nadia's observable action",
        "Because the passage explicitly announces on page one that Nadia collects brass watches",
      ],
      correct: 1,
    },
    reteach:
      "Treat every story inference like a courtroom claim that needs a witness statement from the page. Step 1: State your explicit fact or inference cleanly. Step 2: Return to the passage and lift the exact words—without swapping synonyms or inventing dialogue—inside quotation marks. Step 3: Add a bridge explaining why those quoted words prove your claim (for instance, smiling 'for the first time since August' shows how deeply Nadia missed Sam).",
    transfer: {
      setting: "Library mystery book club",
      prompt: "In a mystery chapter, Line 4 notes that Librarian Reyes spotted damp red clay smudges right beside the locked map case, Line 5 states that only the rooftop greenhouse used red potting clay, and Line 6 mentions rain tapped the skylights. Which choice quotes accurately to support the inference that the culprit came from the greenhouse?",
      choices: [
        "Quote Line 6 about rain tapping the skylights, since sudden rainstorms often unlatch wooden library cabinets",
        "Quote Line 4 (red clay smudges by the case) and Line 5 (only the greenhouse uses red clay) to link the culprit there",
        "Paraphrase Line 4 as muddy gym sneakers outside the door and leave out Line 5's greenhouse clue altogether",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate argues that Nadia immediately plans to join Sam for Saturday's hike and feels cheered by his return. Which response cites exact quotations from 'The Brass Compass' and explains how they support the inference?",
      choices: [
        "Claiming Nadia packed five trail sandwiches and extra boots proves she wanted to climb Pine Ridge all summer long",
        "Quoting 'pushed open her bedroom door after soccer practice' alone proves Sam already drove home from college early",
        "Quoting 'slid the compass gently into her coat pocket' and 'smiled for the first time since Sam drove away' proves both",
      ],
      correct: 2,
      rubric: {
        what: "quoting exact wording from literature to verify explicit facts and justify inferences",
        notYet: "Offers a guess about a character without lifting accurate, exact quotations from the story.",
        partly: "Selects an accurate quote for a direct fact, needing support to connect a precise quote logically to an inference.",
        yes: "Quotes exact wording accurately for both explicit story details and inferences and explains clearly how the quoted language licenses the inference.",
      },
    },
  },

  "ccss.ela.5.rl.10": {
    materials: "independent literature arc tracker (Opening -> Turning Point -> Resolution & Theme), bookmark tabs, and reflection prompts",
    stimulus:
      "The Clockmaker's Apprentice\nPart I: Determined to impress the guild inspector visiting at noon, apprentice Tomas filed the teeth on a brass chime gear rapidly, smoothing away tiny scratches without stopping to measure each notch.\nPart II: At twelve o'clock, the town tower struck eleven—and stopped dead. Downstairs in the sunlit workshop, Master Elena did not scold him; instead, she quietly laid a jeweler's loupe beside the stalled gear and asked, 'What does the brass tell you?' Peering through the glass, Tomas saw one shallow tooth slipping past the pawl.\nPart III: Long after the inspector left, Tomas stayed beside the oil lamp filing a replacement gear, pausing after every third stroke to check the gauge. When dawn broke and the tower chimed six steady notes over waking bakers and schoolchildren, Tomas realized a clockmaker's craft served the town's trust, not an inspector's applause.",
    teach:
      "Reading independently at the top of the Grades 4–5 literature band means sustaining deep interpretation across an entire multi-part story without relying on scaffolds. Notice how 'The Clockmaker's Apprentice' shifts smoothly across three movements: Tomas starts motivated by vanity and haste (Part I), faces an honest mechanical consequence paired with Master Elena's calm mentorship (Part II), and transforms his habits and mindset by sunrise (Part III). Tracking motivation, turning point, and character growth across all three parts lets you unpack the story's layered theme solo.",
    guided: {
      prompt: "Across Parts I through III of 'The Clockmaker's Apprentice', how does Tomas's internal motivation change from the opening to the closing scene?",
      choices: [
        "He begins wanting to quit clockmaking and ends wishing he were a baker",
        "He shifts from rushing for the guild inspector's praise to working patiently out of respect for the townspeople who depend on the tower clock",
        "He starts afraid of Master Elena's anger and ends hiding the broken gear in an oil lamp",
      ],
      correct: 1,
      hint: "Compare why Tomas worked rapidly in Part I with what he realizes when the tower chimes over waking bakers and schoolchildren in Part III.",
    },
    practice: {
      prompt: "What role does Master Elena's quiet question—'What does the brass tell you?'—play at the story's turning point in Part II?",
      choices: [
        "Rather than shaming Tomas, her calm mentorship directs him to inspect his own craftsmanship objectively and take responsibility for fixing the shallow tooth",
        "She proves she does not know why the tower stopped striking at noon",
        "She invites the guild inspector to fine Tomas for breaking the jeweler's loupe",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative element from 'The Clockmaker's Apprentice' to its role in sustaining the story's full arc.",
      pairs: [
        ["Tomas skipping measurements to impress the inspector (Part I)", "Establishes the character flaw driving the conflict"],
        ["The tower striking eleven and stalling at noon (Part II)", "Triggers the public turning point exposing flawed work"],
        ["Master Elena handing over the jeweler's loupe (Part II)", "Catalyzes Tomas's self-discovery without harsh scolding"],
        ["Checking the gauge every third stroke before dawn chimes (Part III)", "Demonstrates genuine character change and earned theme"],
      ],
    },
    check: {
      prompt: "Which theme is best sustained across the complete arc of 'The Clockmaker's Apprentice'?",
      choices: [
        "Old mechanical tower clocks should always be replaced before guild inspectors arrive",
        "Apprentices learn fastest when mentors repair broken gears for them overnight",
        "Careful, honest craftsmanship exists to serve the community that depends on it rather than to win quick applause",
      ],
      correct: 2,
    },
    reteach:
      "When reading a longer, layered Grade 5 story, drama, or poem independently, keep a quiet three-beat checkpoint running in your head: (1) Opening—What does the character want and what blind spot do they hold? (2) Pivot—What moment challenges that blind spot and forces an honest look? (3) Closing—What concrete action proves the character truly changed, and what lasting truth emerges? Tracking those three beats lets you comprehend rich literature completely on your own.",
    transfer: {
      setting: "Independent poetry seminar",
      prompt: "You read a standalone four-stanza ballad independently: Stanza 1 shows an aging lighthouse keeper climbing 120 spiral stairs with aching knees; Stanza 2 shows her steady granddaughter matching her stride with the oil tin; Stanza 3 describes a fierce gale rattling the glass prism as both trim the wick side by side; Stanza 4 ends with the elder placing the warm brass tower key into the granddaughter's palm at sunrise. What full-arc interpretation connects all four stanzas?",
      choices: [
        "Through shared endurance during the storm, the elder trusts her granddaughter to carry forward the stewardship of guiding ships safely",
        "The granddaughter complains about the spiral stairs and locks the lighthouse closed before the gale ends",
        "The ballad is strictly an instruction manual listing how many stairs sit inside coastal lighthouses",
      ],
      correct: 0,
    },
    show: {
      prompt: "Synthesizing all three parts of 'The Clockmaker's Apprentice' independently, why does the author include the detail of 'waking bakers and schoolchildren' hearing the six steady dawn chimes?",
      choices: [
        "To introduce two brand-new minor characters who plan to join the clockmakers' guild next winter",
        "To embody the everyday community relying on accurate time, anchoring Tomas's realization that true craft serves others rather than personal applause",
        "To show that Tomas finished filing the gear too late for the morning market",
      ],
      correct: 1,
      rubric: {
        what: "independently sustaining comprehension of character change, turning points, and theme across high-end Grade 4–5 literature",
        notYet: "Recalls isolated plot incidents without connecting character change or closing details to the overarching meaning.",
        partly: "Identifies the character's change accurately, needing a cue to tie the turning point or symbolic closing detail to the theme.",
        yes: "Independently tracks motivation, turning point, character transformation, and theme across an entire complex Grade 5 literary work.",
      },
    },
  },

  "ccss.ela.5.rl.2": {
    materials: "theme-and-arc organizer (Challenge/Reflection -> Response -> Theme -> Arc Summary) and paired story/poem cards",
    stimulus:
      "Story Excerpt — 'The Flooded Greenhouse'\nAfter a spring cloudburst drowned Devon's tray of heirloom tomato seedlings for the neighborhood harvest fair, he sat staring at the muddy flats, ready to withdraw his entry. Then his neighbor Mrs. Alvarez knocked with a packet of extra pepper seeds, and his friend Kai brought dry potting soil. Instead of guarding his six surviving sprouts alone, Devon split them across three shared benches so all three families could grow a combined community table by August.\n\nPoem — 'The Cedar on the Cliff'\nSalt wind twists your branches back,\nyet every winter gale you meet\nfeeds iron grip to hidden roots\nthat clasp the granite at your feet.\nI watch you lean and never break—\nand wonder what fierce storms can make.",
    teach:
      "In Grade 5 literature, a theme is never a single topic word like 'storms' or 'gardening'—it is a full insight about life revealed through how a character responds to hardship or what a poem's speaker repeatedly reflects upon. In 'The Flooded Greenhouse', Devon responds to sudden loss twice: first resisting despair, then choosing to share his six surviving sprouts with neighbors, showing the theme that generosity turns shared setbacks into stronger communities. In 'The Cedar on the Cliff', the speaker keeps circling back to how winter gales deepen the cedar's hidden roots, revealing the theme that enduring hardship can forge deeper inner strength. When summarizing either work, keep the core arc that carries the theme without retelling minor fluff.",
    guided: {
      prompt: "In 'The Flooded Greenhouse', which theme is best backed by TWO specific moments in how Devon meets his setback?",
      choices: [
        "Glass greenhouses should never be placed beside vegetable plots because spring storms flood tomato benches every year",
        "Friendly harvest fairs work best when each gardener protects surviving seedlings privately rather than sharing with neighbors",
        "Generosity turns loss into shared strength: Devon abandons quitting after neighbors help and splits his six sprouts across three benches",
      ],
      correct: 2,
      hint: "Look for a full life lesson backed by both Devon's shift away from withdrawing and his decision to share his remaining sprouts.",
    },
    practice: {
      prompt: "In the poem 'The Cedar on the Cliff', what image does the speaker keep circling back to, and what theme does that reflection reveal?",
      choices: [
        "The speaker reflects on harvesting coastal cedar timber for sturdy fishing boats, revealing that ocean storms aid boatbuilders",
        "The speaker circles back to winter gales deepening the cedar's granite-gripping roots, revealing that hardship builds resilience",
        "The speaker reflects on sheltered sandy coves beside calm water, revealing that coastal trees grow tallest without wind",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each literary observation from the paired texts to whether it states a one-word topic, a character/speaker detail, or a complete Grade 5 theme.",
      pairs: [
        ["Resilience and community", "One-word topic (too broad to be a theme)"],
        ["Devon splits six surviving sprouts across three shared benches", "Character response detail supporting the story's theme"],
        ["Hidden roots clasp granite tighter after every winter gale", "Speaker's repeated reflection supporting the poem's theme"],
        ["Enduring fierce challenges can forge deeper, steadier strength", "Complete theme statement backed by the poem"],
      ],
    },
    check: {
      prompt: "Which brief summary of 'The Flooded Greenhouse' preserves the narrative arc that the theme rides on?",
      choices: [
        "After a cloudburst floods his seedlings and nearly ends his fair entry, neighbor support moves Devon to share his six sprouts in a joint harvest table.",
        "Devon enjoys tending heirloom tomato seedlings inside his warm greenhouse while chatting with Mrs. Alvarez and his friend Kai during sunny spring afternoons.",
        "A sudden spring cloudburst washes away every backyard garden in the neighborhood, proving that pepper packets always outlast heirloom tomatoes.",
      ],
      correct: 0,
    },
    reteach:
      "Build a Grade 5 theme in three crisp steps: (1) For a story or drama, trace Struggle -> Choice -> Outcome (what went wrong, how the character answered it, what changed). For a poem, trace Repeated Image -> Speaker's Wonder (what the speaker keeps returning to and what question or insight closes the poem). (2) Turn that takeaway into a complete, universal sentence—never just one word like 'teamwork'. (3) Summarize the text in 2–3 tight sentences that preserve that exact turning arc without judging the characters.",
    transfer: {
      setting: "Drama circle reflection",
      prompt: "In a short play, sisters Lena (a painter) and Maya (a cellist) argue bitterly over who gets the quiet attic loft until a rainy blackout forces them to share one lantern. Realizing Lena's canvases mute the echo for Maya's cello while Maya's melodies steady Lena's brush, they redesign the loft into a shared creative studio. Which theme and summary arc accurately capture the play?",
      choices: [
        "Topic: Attics and Storms. Summary: Two sisters search their dark attic loft to repair a flickering lantern during an afternoon thunderstorm.",
        "Theme: Working alone prevents creative interruptions. Summary: After a loud argument over music echoes, Maya locks the attic door while Lena moves downstairs.",
        "Theme: Collaboration turns competing needs into mutual gain. Summary: Forced together by a blackout, Lena and Maya find their arts help each other and share the studio.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short poem: 'Old iron bridge, chipped blue with rust, / you carry trucks and market carts / across the canyon's narrow shelf— / unpraised, unbothered, holding fast / while bright new towers steal the view.' Which statement accurately names the speaker's focus, the theme, and a concise summary?",
      choices: [
        "Focus: the worn bridge holding fast while towers grab notice. Theme: Quiet dependability outweighs flashy praise. Summary: The speaker honors a humble bridge serving daily travelers.",
        "Focus: shiny glass towers rising downtown. Theme: Weathered iron bridges should be repainted every spring. Summary: The speaker argues that market trucks are far too heavy for canyons.",
        "Focus: wooden market carts crossing a dry canyon. Theme: City Transportation. Summary: Commuters prefer admiring brand-new skyline towers instead of driving carefully over old steel.",
      ],
      correct: 0,
      rubric: {
        what: "determining a literary theme from character struggles or poetic reflection and summarizing along the core arc",
        notYet: "Names a single topic word or lists disconnected plot details without connecting challenges or reflections to a theme.",
        partly: "States a reasonable theme accurately, needing support to back it with two text moments or summarize cleanly along the theme's arc.",
        yes: "Determines a complete, text-backed theme from character struggles or speaker reflection and summarizes concisely while preserving the work's arc.",
      },
    },
  },

  "ccss.ela.5.rl.3": {
    materials: "character-and-setting comparison Venn matrices, dialogue-evidence tabs, and Grade 5 drama script excerpts",
    stimulus:
      "Act I, Scene 2 — Two Captains of the Science Fair\n[Setting A: Quiet supply back-room, morning. A half-wired solar car sits on a clean workbench.]\nPRIYA (tapping her color-coded checklist): 'Voltage is steady, Mateo, but the rear axle rubs the frame. Let's test one variable at a time.'\nMATEO (already sketching wings on scrap cardboard): 'What if we swap in the wider foam wheels and tilt the solar panel five degrees right now?'\nPRIYA (sliding the multimeter across to him with a grin): 'Tilt first—measure second—deal?'\nMATEO (pausing, picking up the meter): 'Deal. Good catch.'\n[Setting B: Buzzing gymnasium floor, two hours later. Crowds press around the test track; the car stalls mid-run. Mateo's shoulders tense as judges lean closer, while Priya calmly kneels beside the track and hands him a loose alligator clip so he can snap it back in place.]",
    teach:
      "Comparing characters, settings, or events in Grade 5 literature goes far beyond stating surface traits like 'nice' or 'smart'—you use specific details and live character interactions as proof. In 'Two Captains of the Science Fair', Priya and Mateo share genuine commitment to building a winning solar car and mutual respect (notice Priya's grin and Mateo's 'Good catch'). Yet their approaches contrast clearly through interaction: Priya works methodically through checklists and single variables, staying steady under gymnasium pressure, while Mateo bursts with rapid creative ideas and tenses when judges gather—until Priya's calm handoff channels his skill right back into action. Notice how contrasting Setting A (quiet workbench) with Setting B (buzzing gym floor) sharpens those differences even more.",
    guided: {
      prompt: "Based on the dialogue and stage directions in 'Two Captains of the Science Fair', how do Priya and Mateo differ in how they troubleshoot the solar car?",
      choices: [
        "Priya isolates one variable at a time with a checklist and multimeter, while Mateo leaps rapidly toward multiple bold redesign ideas at once",
        "Priya refuses to let Mateo touch any electrical tools, while Mateo spends the whole morning checking a color-coded list",
        "Both captains abandon the solar car in the supply back-room as soon as the axle rubs",
      ],
      correct: 0,
      hint: "Compare Priya's opening line ('Let's test one variable at a time') with Mateo's immediate response about wheels and tilting the panel.",
    },
    practice: {
      prompt: "Which character interaction in the script provides the clearest evidence that Priya and Mateo complement each other as partners rather than clashing as rivals?",
      choices: [
        "The opening stage direction describing excited school crowds pressing around the gymnasium solar test track",
        "Priya compromising ('Tilt first—measure second'), Mateo replying 'Good catch', and Priya handing him the clip",
        "Mateo sketching foam wings on scrap cardboard while Priya exits the crowded gymnasium before the judges arrive",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific script detail from 'Two Captains of the Science Fair' to the comparison point it supports.",
      pairs: [
        ["Priya checks a color-coded list; Mateo improvises cardboard wings", "Contrast in problem-solving style between characters"],
        ["Both stay focused on improving the car and agree on 'Tilt first—measure second'", "Similarity in shared goal and respectful teamwork"],
        ["Quiet back-room workbench vs. buzzing gymnasium floor with judges", "Contrast in settings raising emotional stakes"],
        ["Mateo's shoulders tense at the stall; Priya kneels calmly with the clip", "Contrast in how each responds to the same crisis event"],
      ],
    },
    check: {
      prompt: "How does shifting the setting from Setting A (the quiet back-room) to Setting B (the buzzing gymnasium floor) change the action and reveal new details about both characters?",
      choices: [
        "The quiet supply back-room creates much heavier stress than the gymnasium, causing Priya to misplace her checklist",
        "Shifting from the workbench to the gymnasium leaves both captains unchanged because the solar car finishes cleanly",
        "Crowds and judges heighten pressure during the stall, exposing Mateo's public tension alongside Priya's calm help",
      ],
      correct: 2,
    },
    reteach:
      "To compare two characters, settings, or events at a Grade 5 level, build a three-row Evidence Bridge: Row 1 (Alike)—name a shared goal, bond, or pattern backed by a concrete action. Row 2 (Different)—set one specific line or gesture of Character A directly beside Character B's reaction in the exact same moment. Row 3 (Interaction)—explain how the two characters change or balance each other when they speak or act together. Specific interactions beat vague adjectives every time!",
    transfer: {
      setting: "Adventure novel discussion",
      prompt: "In an adventure chapter set along a foggy ridge, older brother Andre carefully marks compass bearings and trail cairns in a waterproof field notebook, while younger sister Tessa scouts ten paces ahead reading lichen on tree bark and shifting wind gusts. When thick mist erases the trail ahead, Andre holds up his logged bearings and Tessa spots a sheltered cedar hollow just below the wind line. How do their interactions show both contrast and partnership?",
      choices: [
        "Andre and Tessa rely on identical field notebooks and refuse to trust each other's route choices once thick mist covers the ridge",
        "Andre's systematic mapping contrasts with Tessa's field instincts, yet both strengths unite in the mist to guide them safely",
        "Tessa hides Andre's brass compass inside a cedar hollow so she can scout down the foggy mountain ridge completely on her own",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this pair of story events: In Chapter 2, Julian freezes when his science slide projector shuts off and whispers an apology before sitting down; in Chapter 7, when the microphone cuts out during the town council speech, Julian steps calmly to the front of the room, projects his voice clearly, and finishes using his index cards. Which comparison best analyzes the two events?",
      choices: [
        "Both scenes show Julian dislikes public speaking and forgets to prepare sturdy index cards before presenting to adult audiences",
        "Chapter 2 and Chapter 7 depict the exact same nervous reaction because both scenes take place around broken classroom gear",
        "Both test Julian with onstage tech glitches, yet contrasting his silent retreat in Chapter 2 with his poised recovery in Chapter 7 shows real growth",
      ],
      correct: 2,
      rubric: {
        what: "comparing and contrasting characters, settings, or events using specific story details and character interactions",
        notYet: "Uses broad general labels ('nice', 'different') without citing specific dialogue, actions, or interactions from the text.",
        partly: "Identifies one accurate similarity or difference with a text detail, needing support to incorporate character interaction evidence.",
        yes: "Draws specific textual details and character interactions to compare and contrast characters, settings, or events insightfully.",
      },
    },
  },

  "ccss.ela.5.rl.4": {
    materials: "figurative-vs-literal impact cards, sensory highlighters, and Grade 5 literary craft strips",
    stimulus:
      "Winter Across the Frozen Lake\nBy dusk, the frozen lake had become a sheet of dark glass cracking with low sighs beneath the January moon. Along the boathouse windows, frost stitched silver lace across every pane, turning the old timber shed into a crystal lantern. Stepping onto the shore trail with her message pouch, Elena felt her courage like a pilot light—small, steady, and stubborn against the bitter draft.",
    teach:
      "In Grade 5 literature, interpreting figurative language means doing two linked jobs: first decoding what a metaphor or simile means in the scene, and second explaining what mood, precision, or sensory depth that figurative choice adds that plain literal wording would lose. Saying 'the frozen lake had become a sheet of dark glass cracking with low sighs' does not merely mean 'the lake was frozen and made noise'—the glass metaphor evokes slick, fragile beauty while 'low sighs' lends an eerie, living hush. Likewise, comparing Elena's courage to 'a pilot light—small, steady, and stubborn against the draft' conveys quiet endurance far more vividly than writing 'Elena was a little bit brave'.",
    guided: {
      prompt: "In 'Winter Across the Frozen Lake', what does the simile 'Elena felt her courage like a pilot light—small, steady, and stubborn against the draft' mean?",
      choices: [
        "Elena carried a heavy gas stove inside her leather message pouch across the shore trail",
        "Although Elena felt nervous in the harsh winter evening, a quiet, constant flame of determination kept burning inside her without going out",
        "Elena felt completely fearless and laughed loudly at the cold January wind",
      ],
      correct: 1,
      hint: "Think about what a tiny pilot light inside a furnace does—it never blazes huge, yet it stays reliably lit even when cold drafts blow.",
    },
    practice: {
      prompt: "Compare the author's metaphor 'frost stitched silver lace across every pane' against the literal rewrite 'ice froze on the windows'. What does the figurative wording add to the scene that the literal wording loses?",
      choices: [
        "It tells readers the exact temperature in degrees Fahrenheit outside the boathouse",
        "It proves someone hung real cloth curtains outside the wooden shed during January",
        "It evokes delicate, intricate woven patterns catching the moonlight, creating an atmosphere of quiet winter craft and beauty",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each figurative phrase from 'Winter Across the Frozen Lake' to the exact meaning and literary effect it contributes.",
      pairs: [
        ["'a sheet of dark glass'", "Metaphor highlighting smooth, fragile, reflective ice at dusk"],
        ["'cracking with low sighs'", "Personification creating an eerie, breathing winter hush"],
        ["'frost stitched silver lace'", "Metaphor picturing delicate, shimmering ice patterns"],
        ["'courage like a pilot light'", "Simile conveying quiet, enduring resolve despite cold fear"],
      ],
    },
    check: {
      prompt: "If an editor replaced 'the frozen lake had become a sheet of dark glass cracking with low sighs' with 'the lake froze hard and was loud', what key literary tone would vanish?",
      choices: [
        "The eerie, fragile stillness of dusk ice that feels glassy and almost alive beneath the moon",
        "The geographical fact that the scene takes place beside a lake in winter",
        "The detail that Elena is carrying a leather pouch along the shore trail",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you meet a vivid metaphor or simile in a story or poem, run the 'Swap Test'. First, write the plain literal translation ('ice formed on the windows' or 'she stayed quietly brave'). Second, put the author's figurative phrase right next to your plain version and ask: 'What picture, feeling, or subtle truth vanishes if I keep only the plain sentence?' That missing glow—fragility, quiet persistence, eerie hush—is exactly why the author chose figurative language.",
    transfer: {
      setting: "Poetry critique circle",
      prompt: "A poem describing an approaching summer squall reads: 'Thunder rolled like heavy barrels down cellar stairs, while sudden rain hammered tin roofs into frantic drums.' What do these two figurative images contribute beyond writing 'It thundered and rained hard'?",
      choices: [
        "They let readers physically hear the deep tumbling boom overhead and the rapid metallic pounding on the roof, creating mounting tension",
        "They explain how wooden storage barrels are constructed inside farmhouse cellars",
        "They soften the storm so the evening sounds peaceful and quiet",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this story sentence: 'During the tense silence after the dropped baton, Marcus's regret sat like wet gravel inside his running shoes.' Which analysis accurately explains both the simile's meaning and what it contributes beyond literal wording?",
      choices: [
        "It means Marcus forgot to tie his track shoes, adding technical footwear advice to the race scene",
        "It conveys nagging, inescapable discomfort that weighs on every step Marcus takes—capturing physical heaviness that 'Marcus felt sorry' would flatten",
        "It means the running track was flooded with rain puddles, making the other relay runners slip",
      ],
      correct: 1,
      rubric: {
        what: "interpreting metaphors and similes in context and explaining what figurative wording contributes beyond literal language",
        notYet: "Reads figurative phrasing literally or paraphrases vaguely without noting the added mood, image, or precision.",
        partly: "States the plain meaning of a metaphor or simile accurately, needing a prompt to explain what literal wording would lose.",
        yes: "Accurately interprets metaphors and similes in context and clearly articulates the specific imagery, tone, or nuance added beyond literal language.",
      },
    },
  },

  "ccss.ela.5.rl.5": {
    materials: "story-structure interlocking puzzle strips (Scene 1 / Scene 2 / Scene 3 / Stanza progression) and 'Remove-a-Part' test cards",
    stimulus:
      "Three-Scene Play Outline — 'The Missing Orchard Key'\nScene 1 (The Locked Gate): Cousins Clara and Ben learn the town plans to pave over Grandfather's overgrown heirloom orchard unless the family unlocks the original stone wellhouse and produces the 1924 land deed by sunset—but the iron key is missing.\nScene 2 (The Attic Trunk): Searching rain-spotted journals inside Grandfather's attic trunk, Clara uncovers a faded seed packet bearing his handwritten riddle: 'Where the oldest Russet bows east at noon, dig beneath its hollow stone.'\nScene 3 (Dusk in the Orchard): Tracing the noon shadow line beneath the gnarled Russet apple tree, Ben lifts a moss-covered stone, finds the brass key tin, unlocks the wellhouse, and presents the deed just before the town clerk closes the ledger.",
    teach:
      "Chapters in a novel, scenes in a drama, and stanzas in a poem are not random episodes tossed into a basket—they lock together like load-bearing arches to build a work's overall structure. In 'The Missing Orchard Key', Scene 1 establishes the urgent conflict and ticking deadline; Scene 2 supplies the turning discovery—Grandfather's riddle—that bridges mystery to action; Scene 3 pays off both earlier scenes by turning the riddle into the resolution at the orchard gate. Testing what happens if you pull out one block ('What breaks if Scene 2 disappears?') proves exactly how each part serves the whole.",
    guided: {
      prompt: "In 'The Missing Orchard Key', how does Scene 2 (The Attic Trunk) connect Scene 1 to Scene 3 to build the play's overall structure?",
      choices: [
        "Scene 2 opens an unrelated comic subplot about entering heirloom apples at an autumn county fair",
        "Scene 2 merely repeats the locked-gate argument from Scene 1 without offering the cousins any new lead",
        "Scene 2 uncovers Grandfather's seed-packet riddle, giving Clara and Ben the exact clue solved in Scene 3",
      ],
      correct: 2,
      hint: "Ask what Clara discovers in the attic that makes Ben's search under the Russet tree in Scene 3 possible.",
    },
    practice: {
      prompt: "Suppose an editor deleted Scene 2 (The Attic Trunk) completely from 'The Missing Orchard Key'. What structural breakdown would occur when readers moved straight from Scene 1 to Scene 3?",
      choices: [
        "Ben digging by the Russet tree would feel unexplained because readers would never see how the cousins got the clue",
        "The town clerk would vanish from Scene 3 altogether because the clerk only delivers lines inside Grandfather's attic",
        "Readers would lose the opening conflict and never learn that the town planned to pave over the heirloom orchard",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural block across drama, poetry, and novels to its function in building the whole work.",
      pairs: [
        ["Scene 1: The Locked Gate (missing key + sunset deadline)", "Establishes stakes, setting, and central conflict"],
        ["Scene 2: The Attic Trunk (seed-packet riddle discovered)", "Provides the pivotal discovery bridging problem to solution"],
        ["Scene 3: Dusk in the Orchard (riddle solved + deed presented)", "Resolves the conflict by paying off earlier clues"],
        ["Stanza 1 (quiet snow) -> Stanza 2 (cracking ice) -> Stanza 3 (spring rush)", "Builds a chronological seasonal shift across linked stanzas"],
      ],
    },
    check: {
      prompt: "In a three-stanza poem about a seed—Stanza 1 underground in dark winter soil, Stanza 2 pushing a pale hook through April mud, Stanza 3 unfurling broad sunflower leaves in July—how do the three stanzas fit together structurally?",
      choices: [
        "Each stanza contradicts the preceding stanza to argue that tall sunflowers cannot germinate in damp April soil",
        "They step through sequential growth stages, so removing Stanza 2 skips the vital struggle to break through the surface",
        "All three stanzas can be rearranged in any random sequence without disrupting the poem's seasonal progression",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Pull-One-Brick Test' to explain how chapters, scenes, or stanzas build a text's overall structure. Line up the sections in order: Part 1 -> Part 2 -> Part 3. Label each brick with a strong structural verb: 'sets the stakes', 'plants a clue', 'deepens the tension', 'shifts the mood', or 'pays off the setup'. Then imagine sliding one brick out—describe the exact hole that opens in logic, suspense, or emotional arc without it.",
    transfer: {
      setting: "Mystery novel book-club map",
      prompt: "In a Grade 5 mystery novel, Chapter 1 shows a museum curator locking a rare meteorite inside a display case with a broken brass hinge; Chapter 4 clears the nervous night guard after security logs prove he was helping a lost visitor; Chapter 8 reveals how the real culprit slipped a slender wire through that exact broken hinge. How do Chapters 1, 4, and 8 fit together structurally?",
      choices: [
        "Chapter 4 erases the setup from Chapter 1 so the broken brass hinge on the display case becomes completely irrelevant",
        "All three chapters act as disconnected short stories set inside three separate natural-history museum wings",
        "Chapter 1 plants the broken hinge, Chapter 4 redirects suspense by clearing a suspect, and Chapter 8 pays off the clue",
      ],
      correct: 2,
    },
    show: {
      prompt: "Consider a four-scene play about building a neighborhood footbridge: Scene 1 shows a swollen creek stranding walkers; Scene 2 shows neighbors arguing over costs and walking out; Scene 3 shows two students sketching a low-cost recycled-timber bridge that wins over both sides; Scene 4 celebrates the first crossing. What would the overall structure lose if Scene 2 were cut?",
      choices: [
        "Cutting Scene 2 removes the community clash and tension, making Scene 3's compromise and Scene 4's joy feel unearned",
        "Cutting Scene 2 would cause the swollen creek to dry up completely before Scene 1's walkers even reached the bank",
        "Cutting Scene 2 would tighten the play by deleting every mention of recycled timber and student bridge sketches",
      ],
      correct: 0,
      rubric: {
        what: "explaining how chapters, scenes, or stanzas interlock to form overall literary structure and what removing a part would lose",
        notYet: "Summarizes one isolated scene or stanza without explaining how sequential parts depend on one another.",
        partly: "Describes how two adjacent scenes connect accurately, needing a prompt to explain what removing a key section would break.",
        yes: "Clearly explains how a sequence of chapters, scenes, or stanzas locks into the overall structure and specifies what the work would lose without a given part.",
      },
    },
  },

  "ccss.ela.5.rl.7": {
    materials: "graphic-novel panel analysis frames, audio/visual layer comparison cards ('Words Alone' vs. 'Words + Image/Sound'), and tone cue cards",
    stimulus:
      "Graphic Novel Spread & Audio Cue Sheet — 'Icarus Above the Maze'\nPanel 1 (Tall narrow frame): Muted slate-gray stone walls press tightly around Daedalus and Icarus; speech balloons have cramped jagged edges ('We leave before dawn'). Audio cue: hollow dripping water and slow, echoing footsteps.\nPanel 2 (Full-width borderless splash page): Radiant gold and azure sky fills the entire page with zero dialogue balloons; feathered wings sweep upward past the margin. Audio cue: a soaring solo violin swells cleanly.\nPanel 3 (Tight close-up panel): Bright orange drops of melting wax glisten beside loose white feathers drifting downward against pale cloud. Caption: 'Too high.' Audio cue: the violin pitch tightens sharply, then cuts to sudden silence.",
    teach:
      "In graphic novels, illustrated myths, and multimedia poems, visual choices (panel size, color palette, framing, facial close-ups) and audio cues (music, silence, ambient sound) do far more than decorate the page—they carry meaning, tone, and beauty that printed words alone do not hold. Notice how 'Icarus Above the Maze' transforms between panels: Panel 1's cramped slate-gray borders and echoing drips evoke trapped dread; Panel 2 drops words completely and lets a borderless golden splash plus swelling violin deliver pure breathless freedom; Panel 3's tight close-up on melting orange wax and sudden silence convey immediate danger far more chillingly than the two-word caption 'Too high.' could carry alone.",
    guided: {
      prompt: "In Panel 2 of 'Icarus Above the Maze', there are zero spoken words. What specific tone and meaning do the full-width borderless golden splash and swelling solo violin add?",
      choices: [
        "They break out of Panel 1's gray confinement into soaring freedom and beauty without needing dialogue",
        "They indicate that Daedalus and Icarus remain trapped deep beneath the stone labyrinth waiting for sunrise",
        "They show that the scriptwriter accidentally skipped printing Daedalus's flight instructions on that page",
      ],
      correct: 0,
      hint: "Contrast Panel 1's cramped gray borders and hollow drips with Panel 2's wide golden sky and rising violin music.",
    },
    practice: {
      prompt: "Compare reading ONLY the two-word caption 'Too high.' from Panel 3 against experiencing the full panel with its close-up of glowing orange wax drops and sudden audio silence. What do the visual and audio layers contribute?",
      choices: [
        "They rewrite the Greek myth so Icarus glides gently onto a coastal island with unbroken white feathers",
        "The close-up shows the exact cause of disaster (melting wax) while sudden silence adds dread words alone lack",
        "They merely echo the printed words 'Too high.' in a larger font without adding any new plot detail or mood",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each visual or multimedia element from 'Icarus Above the Maze' to the exact meaning, tone, or beauty it adds.",
      pairs: [
        ["Narrow slate-gray borders + echoing footsteps (Panel 1)", "Creates claustrophobic tension and trapped tone"],
        ["Borderless golden splash page + feathers crossing margin (Panel 2)", "Conveys exhilarating freedom and visual beauty"],
        ["Tight close-up of orange melting wax + drifting feathers (Panel 3)", "Reveals critical plot meaning (the wings failing) without prose explanation"],
        ["Violin note tightening then snapping to silence (Panel 3)", "Triggers sudden suspense and emotional dread"],
      ],
    },
    check: {
      prompt: "Why did the artist shift from jagged speech balloons in Panel 1 to no speech balloons at all in Panel 2?",
      choices: [
        "Because characters in illustrated Greek myths never exchange dialogue once they step outside into daylight",
        "Because designing a borderless page left the book printer with zero room to place lettering anywhere in the sky",
        "Jagged balloons matched cramped urgency in the maze, while wordless art and music let soaring awe speak alone",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you analyze a graphic novel page or multimedia poem, run the 'Mute-and-Cover Comparison'. First, read ONLY the bare printed text aloud and note what facts it gives ('We leave before dawn... Too high.'). Next, restore ONE visual or audio element at a time—color palette, panel framing, camera angle, background music, or sudden silence—and ask: 'Did this layer add hidden plot meaning, shift the emotional tone, or deepen visual/musical beauty?' Name the exact cue and the exact gain.",
    transfer: {
      setting: "Multimedia fable showcase",
      prompt: "A plain printed fable says only: 'The red fox stepped onto the narrow snowy bridge and looked back at the silent pine forest.' An animated multimedia version adds a sweeping overhead shot showing how tiny the fox looks against towering blue-shadowed pines, a slow solo cello chord, and soft crunching snow sounds. What does the multimedia layer add that the printed sentence alone lacks?",
      choices: [
        "It inserts a brand-new fox character arguing loudly over winter hunting trails inside the snowy pine forest",
        "The wide shot, blue shadows, and slow cello build vast solitude and visually show the forest's towering scale",
        "It contradicts the original printed sentence by relocating the narrow bridge beside a busy sunlit city highway",
      ],
      correct: 1,
    },
    show: {
      prompt: "In a graphic novel adaptation of a storm poem, the text prints only 'Hold fast to the lantern.' Across the page, the illustrator draws dark indigo waves towering over a tiny warm yellow circle of light around two clasped hands, while the audio edition layers howling gusts over a steady heartbeat drum. Which analysis explains how these multimedia elements elevate the text?",
      choices: [
        "The dark indigo waves and warm yellow light prove the poem is set during a bright summer picnic along a calm beach",
        "The visual drawings and heartbeat drum merely repeat the four printed words without shifting mood, meaning, or beauty",
        "Contrasting giant indigo waves with a tiny warm glow heightens vulnerability and care, while wind and drumbeats add suspense",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how visual and multimedia elements add specific meaning, tone, or beauty beyond printed words alone",
        notYet: "Describes a picture or sound generally ('cool art', 'loud music') without linking it to added meaning, tone, or beauty.",
        partly: "Identifies one helpful mood cue from an image or sound, needing a prompt to compare it directly against what the words alone convey.",
        yes: "Pinpoints specific visual or audio choices, contrasts them against words alone, and articulates the exact meaning, tone, or beauty each layer contributes.",
      },
    },
  },

  "ccss.ela.5.rl.9": {
    materials: "same-genre comparison charts (Shared Convention / How Story A Uses It / How Story B Bends It / Theme Approach) and paired genre summaries",
    stimulus:
      "Two Grade 5 Mysteries — Same Genre, Different Takes\nMystery A ('The Case of the Stolen Observatory Lens'): When the school telescope's glass lens vanishes before astronomy night, amateur sleuth Theo tracks smudged chalk, a bent cabinet latch, and an ink-stained hall pass. At a tense after-school meeting, he exposes a classmate who accidentally cracked the lens and hid it out of fear—showing that covering up an honest mistake makes harm grow worse.\n\nMystery B ('The Secret of the Quiet Library'): When damaged picture books keep disappearing overnight from the repair bin and reappearing freshly mended by morning, twins Maya and Eli follow timestamped return slips and glue smudges expecting a prankster. Instead of catching a villain, they uncover a shy retired custodian sneaking in with a spare key to mend books for younger readers—showing that rushing to suspicious assumptions can blind us to quiet kindness.",
    teach:
      "Stories inside the same genre—like two mysteries or two survival adventures—often rely on shared genre conventions (a puzzling disappearance, physical clues, young investigators piecing together a reveal), yet each author can bend those conventions to explore a fresh angle on a similar theme. Both Mystery A and Mystery B use clue trails and surprise reveals to investigate hidden truths and honesty. However, Mystery A plays the classic detective convention straight—uncovering guilt after a fearful cover-up—while Mystery B flips the expected 'catch-the-culprit' twist into a heartwarming reveal that challenges hasty suspicion.",
    guided: {
      prompt: "What shared mystery-genre convention do BOTH 'The Case of the Stolen Observatory Lens' and 'The Secret of the Quiet Library' rely on to drive their plots?",
      choices: [
        "Both mysteries take place aboard wooden sailing ships navigating stormy uncharted oceans by starlight",
        "Both follow young sleuths tracing physical clues toward a final reveal of hidden actions",
        "Both mysteries conclude with a formal courtroom trial presided over by a retired astronomy teacher",
      ],
      correct: 1,
      hint: "Look at the classic detective steps Theo uses in Mystery A and the twins use in Mystery B before their final discoveries.",
    },
    practice: {
      prompt: "How does Mystery B bend the traditional mystery convention differently from Mystery A?",
      choices: [
        "Mystery B deletes all physical clues from the library so the twins guess the culprit by flipping a brass coin",
        "Mystery B shifts the school setting into a medieval stone castle filled with enchanted talking picture books",
        "Mystery A plays the culprit reveal straight, while Mystery B flips the expected villain into a secret helper",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each comparison statement about the two mysteries to whether it names a shared genre element, Mystery A's unique approach, or Mystery B's unique twist.",
      pairs: [
        ["Young investigators follow physical clues to explain missing items", "Shared mystery-genre convention in both stories"],
        ["Uncovers a classmate who hid an accidental mistake out of fear", "Mystery A's approach: theme about honesty vs. cover-ups"],
        ["Replaces an expected prankster with a retired custodian mending books", "Mystery B's bent convention: theme about hasty assumptions"],
        ["Both examine why people keep secrets and what truth reveals", "Shared thematic territory approached from two angles"],
      ],
    },
    check: {
      prompt: "Comparing how both mysteries handle the topic of 'keeping secrets', which contrast is most accurate?",
      choices: [
        "Mystery A shows fearful secrecy worsening a mistake, while Mystery B shows humble kindness misread as guilt",
        "Both mysteries conclude that keeping any secret inevitably harms every student and staff member in the school",
        "Mystery A reveals a generous retired custodian repairing telescopes, while Mystery B exposes a greedy book thief",
      ],
      correct: 0,
    },
    reteach:
      "When comparing two stories from the same genre (two mysteries, two myths, or two adventure tales), divide your notebook into three crisp lanes: Lane 1 (Genre Playbook)—what classic tools do BOTH stories pull from their shared genre? Lane 2 (The Bend)—how does Story A use that tool straight while Story B twists, softens, or reverses it? Lane 3 (Theme Angle)—how does that difference send readers home with two distinct lessons about a similar topic?",
    transfer: {
      setting: "Adventure genre reading seminar",
      prompt: "Compare two Grade 5 survival-adventure stories about courage in harsh wilderness: Story 1 ('Island of Salt') follows a solo castaway who survives a rocky cove by rationing rainwater and mastering solitary patience; Story 2 ('Whiteout on Cedar Pass') follows four young hikers trapped in an early snow squall who survive only by pooling gear, sharing warmth, and listening to one another's strengths. How do these same-genre stories treat survival courage differently?",
      choices: [
        "Both test resourcefulness in harsh nature, yet Story 1 centers solo endurance while Story 2 bends it into teamwork",
        "Neither book fits the survival-adventure genre because one features a warm rocky island and the other features snow",
        "Story 1 argues that rationing fresh water never helps castaways, while Story 2 claims sharing gear slows down hikers",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two fantasy quests sharing the convention of a magical map: Quest 1 ('The Sunken Crown') sends a young knight racing across three kingdoms to claim a glittering scepter and win royal honor, only to learn true leadership means serving villagers; Quest 2 ('The Cartographer's Compass') sends an apprentice healer following a blank map that draws new roads only when she pauses to help stranded travelers along the way. Which analysis best compares their genre craft and themes?",
      choices: [
        "Quest 1 and Quest 2 share zero fantasy-quest conventions because one centers on a royal knight and the other on a healer",
        "Both use a magic-map quest to test worth, yet Quest 1 humbles pride at the goal while Quest 2 bends the map so kindness draws it",
        "Quest 2 argues that enchanted maps never function properly in fantasy quests unless a glittering scepter sits at the end",
      ],
      correct: 1,
      rubric: {
        what: "comparing how same-genre stories handle similar themes and topics and analyzing how each uses or bends genre conventions",
        notYet: "Summarizes two stories separately without naming a shared genre convention or comparing how their themes diverge.",
        partly: "Identifies a shared topic or convention accurately, needing support to explain how each story bends the convention toward a distinct theme angle.",
        yes: "Clearly compares how two same-genre stories approach similar themes, names shared genre conventions, and explains how each story uses or bends them differently.",
      },
    },
  },
};
