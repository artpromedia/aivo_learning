/**
 * Wave 2 Grade 4 Reading & Language Arts skill lessons (`ela-g4`).
 *
 * Covers all 31 Grade 4 reading and language skills across vocabulary, phonics &
 * word recognition, fluency, informational text, and literature. Every lesson
 * follows the full 7-phase instructional arc with upper-elementary academic models,
 * concrete materials, bespoke Grade 4 passages (`stimulus`), self-paced access,
 * and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (9 skills)
  // =========================================================================

  "ccss.ela.4.l.4": {
    materials: "three-step word-strategy reference cards (Context, Word Parts, Dictionary), colored highlighter strips, and a Grade 4 vocabulary log",
    stimulus:
      "Restoring Cedar Marsh\nLast autumn, a hydrologist visited our town's creek to plan a wetland restoration. She explained that storm runoff was eroding the banks and carving a deeper channel through the mud. Volunteers planted native sedges because their tangled roots hold loose soil in place and make the ground more permeable, allowing rainwater to soak in instead of flooding the road. Before we left, she checked the water's current with a bright yellow float.",
    teach:
      "When you meet an unfamiliar or multiple-meaning Grade 4 word, you do not have to guess blindly—you have three reliable tools you can line up in order. First, scan the surrounding sentences for context clues: in 'Restoring Cedar Marsh', the phrase 'allowing rainwater to soak in' explains 'permeable', and 'water's' proves 'current' means flowing water rather than right now. Second, break longer words into Greek or Latin parts: 'hydro-' means water and '-logist' means a specialist who studies a field, unlocking 'hydrologist'. Third, if context and word parts still leave a gap—as with 'sedges'—open a glossary or dictionary as your smart fallback.",
    guided: {
      prompt: "In 'Restoring Cedar Marsh', the word 'current' has more than one meaning. Which strategy best clarifies what 'current' means in the final sentence?",
      choices: [
        "Check context words like 'water's' and 'yellow float' to confirm it means flowing water",
        "Break 'current' into the Greek root 'hydro-' and the suffix '-logist'",
        "Skip the sentence completely because multiple-meaning words cannot be figured out",
      ],
      correct: 0,
      hint: "Look at the words right next to 'current' to see whether the sentence is talking about time, electricity, or water.",
    },
    practice: {
      prompt: "Suppose a reader tries context clues for the word 'sedges' in 'Restoring Cedar Marsh' and knows only that volunteers planted them for their roots. What is the strongest fallback strategy to learn exactly what kind of plant a sedge is?",
      choices: [
        "Replace 'sedges' with 'boulders' because both sit near creeks",
        "Count the syllables in 'sedges' to figure out its leaf shape",
        "Look up 'sedge' in a print or digital dictionary or field glossary",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each word from 'Restoring Cedar Marsh' to the strategy that unlocks its meaning most directly.",
      pairs: [
        ["permeable ('allowing rainwater to soak in')", "Use the in-text context clue"],
        ["hydrologist ('hydro-' + '-logist')", "Break apart Greek word parts"],
        ["sedges (plant named without a description)", "Consult a dictionary or glossary"],
        ["channel (narrow path vs. television station)", "Check context for the fitting sense"],
      ],
    },
    check: {
      prompt: "Why is breaking apart word parts the smartest first move for 'hydrologist' in 'Restoring Cedar Marsh'?",
      choices: [
        "Because the sentence prints a full definition of 'hydrologist' in parentheses",
        "Because 'hydro-' (water) and '-logist' (scientist who studies) directly reveal a water scientist",
        "Because 'hydrologist' is a multiple-meaning word that means both rain and mud",
      ],
      correct: 1,
    },
    reteach:
      "Think of yourself as a word mechanic carrying a three-drawer toolbox. Drawer 1 holds Context Clues: reread the sentence before and after to see if the author explains the word or narrows down a multiple-meaning term. Drawer 2 holds Word Parts: slice off prefixes, roots, and suffixes you recognize. Drawer 3 holds References: when Drawer 1 and Drawer 2 stall—like an unexplained plant name or technical tool—open a glossary or dictionary and test the definition back inside the sentence.",
    transfer: {
      setting: "Science museum exhibit plaque",
      prompt: "At a space exhibit, a plaque reads: 'Engineers built a lightweight solar rover to explore lunar craters.' You already know 'lunar' relates to the moon, and 'solar' has the root 'sol' (sun), yet the plaque never explains 'crater'. Which strategy plan fits 'crater' best?",
      choices: [
        "Try context first, and if it still feels vague, check the museum glossary or a dictionary",
        "Use the prefix 'sub-' to divide 'crater' into two smaller roots",
        "Assume 'crater' means a wooden shipping box without checking anything else",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this sentence from a weather report: 'The barometer showed a sudden drop in air pressure before the hailstorm arrived.' Which choice matches the best strategy to figure out 'barometer' and explains why it works?",
      choices: [
        "Look for a synonym in the word 'hailstorm' because every storm word means the same thing",
        "Guess that 'barometer' is a type of cloud since it appears near 'air'",
        "Combine the root '-meter' (measuring tool) with context about air pressure, then verify in a dictionary if needed",
      ],
      correct: 2,
      rubric: {
        what: "choosing flexibly among context, word-part, and reference strategies to determine Grade 4 word meanings",
        notYet: "Relies on one fixed guess or skips an unfamiliar word without testing context, word parts, or a reference tool.",
        partly: "Applies one helpful strategy accurately and needs a brief prompt to justify the choice or name a fallback tool.",
        yes: "Selects the best-fitting strategy for an unknown or multiple-meaning word, explains why it fits, and names a sensible fallback.",
      },
    },
  },

  "ccss.ela.4.l.4a": {
    materials: "context-clue bookmark (Definition, Restatement, Example), colored sticky flags, and sentence analysis strips",
    stimulus:
      "Survivors of the Sonoran Desert\nThe Sonoran Desert is an arid, or extremely dry, region where summer afternoons can climb past 105 degrees. Many creatures stay safe by becoming nocturnal, which means they rest in cool burrows by day and become active after sunset. When rare monsoon rains fill temporary pools, desert amphibians—such as spadefoot toads and tiger salamanders—emerge to feed and lay eggs before the puddles evaporate.",
    teach:
      "Authors of Grade 4 nonfiction often tuck the meaning of a tricky word right inside the same sentence using three clear clue signals. A definition clue states what the word means directly with phrases like 'which means' or 'is defined as'—notice how 'nocturnal, which means they rest in cool burrows by day and become active after sunset' spells out the meaning. A restatement clue repeats the idea in simpler words after 'or' or commas, as in 'arid, or extremely dry'. An example clue introduces real instances with 'such as' or 'for example', helping you infer what 'amphibians' are from 'spadefoot toads and tiger salamanders'.",
    guided: {
      prompt: "Look at the sentence in 'Survivors of the Sonoran Desert': 'The Sonoran Desert is an arid, or extremely dry, region...' What kind of context clue unlocks 'arid'?",
      choices: [
        "An example clue listing several desert animals",
        "A restatement clue set off by commas and the word 'or'",
        "A dictionary pronunciation guide printed at the bottom",
      ],
      correct: 1,
      hint: "Notice the signal word 'or' tucked between two commas right after 'arid'.",
    },
    practice: {
      prompt: "In 'Survivors of the Sonoran Desert', which phrase gives an example clue to help a reader understand 'amphibians'?",
      choices: [
        "such as spadefoot toads and tiger salamanders",
        "where summer afternoons can climb past 105 degrees",
        "before the puddles evaporate in the morning sun",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence clue to the exact type of context clue the author used.",
      pairs: [
        ["'nocturnal, which means they... become active after sunset'", "Definition clue"],
        ["'arid, or extremely dry, region'", "Restatement clue"],
        ["'amphibians—such as spadefoot toads and tiger salamanders'", "Example clue"],
        ["'predators, like coyotes, hawks, and rattlesnakes'", "Example clue"],
      ],
    },
    check: {
      prompt: "Read this sentence: 'A cactus stores moisture inside its succulent, or thick and juicy, stems.' Based on the restatement clue, what does 'succulent' mean here?",
      choices: [
        "Brittle and cracked from freezing winds",
        "Tall enough to shade an entire canyon",
        "Thick, fleshy, and able to hold water",
      ],
      correct: 2,
    },
    reteach:
      "Let's flag the author's punctuation and signal words with three colors. Use blue for Definition signals ('means', 'is called', 'is a') where the writer acts like a mini-dictionary. Use yellow for Restatement signals ('or', 'in other words', commas or dashes wrapping a plain synonym). Use green for Example signals ('such as', 'including', 'for instance') where two or three familiar examples show what group the word belongs to. Once you spot the signal word, read the words right beside it to unlock the target term.",
    transfer: {
      setting: "Social studies textbook page",
      prompt: "A history paragraph states: 'Early mapmakers relied on cartography, which is the science and art of drawing accurate maps.' What does 'cartography' mean, and which clue type confirms it?",
      choices: [
        "Sailing wooden ships across oceans, shown by an example clue",
        "The science and art of drawing accurate maps, shown by a definition clue",
        "Carving stone mile markers, shown by a contrast clue",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this science sentence: 'Volcanoes release tephra—for example, glowing ash, cinders, and small rocks—during an explosive eruption.' Using the context clue, what is 'tephra' and what kind of clue did the author give?",
      choices: [
        "Solid pieces blasted out by a volcano, unlocked through an example clue",
        "Cold mountain snowmelt, unlocked through a restatement clue",
        "Underground iron tunnels, unlocked through an explicit definition clue",
      ],
      correct: 0,
      rubric: {
        what: "using in-text definition, restatement, and example clues to determine a word's meaning and naming the clue type",
        notYet: "Selects an unrelated guess without pointing to the signal words or clue phrase inside the sentence.",
        partly: "Determines the word's approximate meaning from context and needs one prompt to classify the clue as definition, restatement, or example.",
        yes: "Uses the surrounding clue phrase accurately to explain the word and correctly names whether it is a definition, restatement, or example clue.",
      },
    },
  },

  "ccss.ela.4.l.4b": {
    materials: "Greek and Latin root tiles (graph, photo, auto, tele, bio, port, aud), prefix/suffix snap cards, and a word-tree mat",
    stimulus:
      "Inside the Communication Hall\nAt the city history museum, a glass case displays three inventions side by side. First sits a brass telegraph key that tapped coded messages across miles of wire in 1850. Next rests an early black-and-white photograph captured when sunlight struck a glass plate. Beside them lies an open notebook bearing the inventor's own autograph, right next to a short biography telling the story of her life.",
    teach:
      "Hundreds of Grade 4 science, history, and reading words were built from Greek and Latin roots that keep the same core meaning wherever they travel. Take the Greek root 'graph', meaning 'write' or 'record': combine it with 'tele-' (far away) and 'telegraph' means writing sent from a distance; combine it with 'photo-' (light) and 'photograph' means an image drawn with light; combine it with 'auto-' (self) and 'autograph' means a signature written by yourself. Recognizing just a handful of classical pieces like 'bio' (life), 'port' (carry), and 'aud' (hear) lets you decode brand-new academic words piece by piece.",
    guided: {
      prompt: "In 'Inside the Communication Hall', look closely at the word 'autograph'. Knowing that 'auto-' means self and 'graph' means write, what does 'autograph' mean?",
      choices: [
        "A camera powered by bright sunlight",
        "A machine that taps wires across a town",
        "A person's own handwritten signature",
      ],
      correct: 2,
      hint: "Snap the two Greek meanings together: 'self' + 'write'.",
    },
    practice: {
      prompt: "The Greek root 'bio' means life and 'graph' means write. Based on those two parts in 'Inside the Communication Hall', what is a 'biography'?",
      choices: [
        "A tall glass display case in a museum hallway",
        "A written account of a person's life",
        "A bright beam used to take indoor pictures",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Greek or Latin word to the classical word parts that build its meaning.",
      pairs: [
        ["telegraph", "tele (far) + graph (write)"],
        ["photograph", "photo (light) + graph (write/draw)"],
        ["audible", "aud (hear) + -ible (able to be)"],
        ["portable", "port (carry) + -able (able to be)"],
      ],
    },
    check: {
      prompt: "The prefix 'tele-' means far and the root 'scope' means look or see. What does a 'telescope' let an astronomer do?",
      choices: [
        "See distant stars and planets that are far away",
        "Record spoken interviews inside a quiet room",
        "Carry heavy rocks across a steep valley",
      ],
      correct: 0,
    },
    reteach:
      "Build a word tree on your mat with the root 'graph' (write) on the trunk. Each branch adds one Greek starter: 'tele-' (far) grows 'telegraph', 'photo-' (light) grows 'photograph', 'auto-' (self) grows 'autograph', and 'bio-' (life) grows 'biography'. Whenever you spot a long word in science or social studies, circle the root first, say its core meaning out loud, and then snap on the prefix or suffix meaning to test whether your new definition fits the sentence.",
    transfer: {
      setting: "School auditorium announcement",
      prompt: "Before the fourth-grade play, Mr. Alvarez tests the speakers so every actor's voice is clear throughout the 'auditorium'. Using the Latin root 'aud' (hear), what makes a room an auditorium?",
      choices: [
        "It is a kitchen designed for baking bread",
        "It is a garden path lined with stone benches",
        "It is a large hall built for an audience to hear and watch performances",
      ],
      correct: 2,
    },
    show: {
      prompt: "A science article explains how plants use 'photosynthesis' to combine sunlight, water, and air into food, while an 'autobiography' tells a writer's own life story. Which statement accurately breaks down 'autobiography' using its Greek parts?",
      choices: [
        "auto (far) + bio (light) + graph (carry) = a lantern carried down a trail",
        "auto (self) + bio (life) + graph (write) = the story of a person's life written by themselves",
        "auto (hear) + bio (sound) + graph (picture) = a loud song recorded on tape",
      ],
      correct: 1,
      rubric: {
        what: "decomposing Grade 4 words into Greek and Latin roots and affixes to derive their meanings",
        notYet: "Guesses a word's meaning from a surface sound match without identifying any Greek or Latin root or affix.",
        partly: "Identifies one root or prefix accurately and needs one prompt to combine all parts into a clear meaning.",
        yes: "Decomposes the word into its classical roots and affixes accurately and explains how each piece builds the whole meaning.",
      },
    },
  },

  "ccss.ela.4.l.4c": {
    materials: "sample print dictionary page, science textbook glossary cards, digital audio pronunciation strip, and a thesaurus chart",
    stimulus:
      "Reference Excerpt — Entry: con•duct\nDictionary:\n1. con•duct /KAHN-duhkt/ (noun) the way a person behaves in a setting. Example: The visitor praised the students' calm conduct during the fire drill.\n2. con•duct /kuhn-DUHKT/ (verb) to direct a group or carry heat or electricity through a material. Example: Copper wires conduct electricity to the lamp.\nGlossary (Science Unit): conductor — a material, such as copper or aluminum, that lets electric current flow easily.\nThesaurus for 'calm' (adjective): steady, composed, tranquil, serene.",
    teach:
      "Print and digital references each do a distinct job when you need a word's exact pronunciation or precise meaning. A dictionary shows syllable breaks (con•duct), phonetic respellings with capital letters or stress marks showing the stressed syllable (/KAHN-duhkt/ for the noun vs. /kuhn-DUHKT/ for the verb), parts of speech, and numbered definitions—and digital dictionaries add a speaker button so you can hear the word aloud. A book's glossary narrows straight to the subject-specific meaning used in that unit, such as 'conductor' in an electricity chapter. A thesaurus groups synonyms so you can pick the exact shade of meaning, though you should always check a dictionary if you are unsure how a new synonym is used.",
    guided: {
      prompt: "Look at the Reference Excerpt for 'con•duct'. In the sentence 'Copper wires conduct electricity to the lamp', which pronunciation and part of speech match how the word is used?",
      choices: [
        "/kuhn-DUHKT/ (verb), meaning to carry heat or electricity",
        "/KAHN-duhkt/ (noun), meaning how a person behaves",
        "conductor (noun), meaning a person standing beside a lamp",
      ],
      correct: 0,
      hint: "Notice that 'conduct' is the action copper wires perform in the sentence, so check entry 2's stress pattern.",
    },
    practice: {
      prompt: "While reading a Grade 4 science chapter on circuits, Diego meets the bolded term 'conductor'. Which reference tool gives him the most focused, topic-exact definition first?",
      choices: [
        "A thesaurus page listing general synonyms for 'guide'",
        "The science textbook's glossary at the back of the unit",
        "An atlas showing rivers and highways across the state",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 4 reading need to the print or digital reference tool built to solve it.",
      pairs: [
        ["Hear or check stressed syllables in 'record' (noun vs. verb)", "Dictionary pronunciation key or audio icon"],
        ["Find the exact meaning of a bolded unit term in a science book", "Textbook glossary"],
        ["Replace an overused adjective like 'calm' with a fresher synonym", "Thesaurus"],
        ["Verify which numbered sense fits a multiple-meaning word", "Dictionary numbered definitions"],
      ],
    },
    check: {
      prompt: "Look at the dictionary respelling /KAHN-duhkt/. What do the capital letters 'KAHN' tell a reader about saying the noun 'conduct'?",
      choices: [
        "Skip the first syllable and say only the ending letters",
        "Spell the word with all capital letters inside a paragraph",
        "Place stronger spoken stress on the first syllable",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-tool rule: Dictionary for sound and exact sense, Glossary for subject-specific terms in your book, and Thesaurus for fresh synonyms. When a word like 'con•duct' or 're•cord' has two entries, check its job in the sentence first—is it naming a thing (noun) or showing an action (verb)? Then read the pronunciation respelling (capital letters mark the stressed beat) or tap the digital audio speaker so you say it accurately and match the right definition.",
    transfer: {
      setting: "Digital research station",
      prompt: "Writing a report about a peaceful forest pond, Maya clicks a digital thesaurus for 'calm' and sees 'steady, composed, tranquil, serene'. She wants a word that describes still water rather than a person's attitude. Which next step ensures she chooses accurately?",
      choices: [
        "Check the dictionary entries for 'tranquil' and 'composed' to verify which fits a pond",
        "Pick the longest word in the list without reading what it means",
        "Replace 'calm' with 'conduct' because both appear on the same screen",
      ],
      correct: 0,
    },
    show: {
      prompt: "A dictionary lists: 'des•ert 1. /DEHZ-uhrt/ (n.) a dry, barren region. 2. /dih-ZURT/ (v.) to leave behind.' In the sentence 'The explorers refused to desert their injured sled dog', which pronunciation and meaning match the sentence?",
      choices: [
        "/DEHZ-uhrt/ (noun), meaning a dry sandy region with little rain",
        "/dih-ZURT/ (verb), meaning to abandon or leave behind",
        "/dih-ZURT/ (noun), meaning a sweet dish served after dinner",
      ],
      correct: 1,
      rubric: {
        what: "consulting print and digital dictionaries, glossaries, and thesauruses to determine exact pronunciation and context-fitting meaning",
        notYet: "Chooses the first listed definition or pronunciation without checking part of speech or reference purpose.",
        partly: "Identifies either the fitting definition or the stressed syllable accurately and needs one cue to verify both.",
        yes: "Uses dictionary pronunciation marks, glossaries, and thesauruses accurately to match both spoken stress and exact meaning to context.",
      },
    },
  },

  "ccss.ela.4.l.5": {
    materials: "three-column word-lens mat (Figure of Speech, Saying, Shade of Meaning), highlighter pens, and passage annotation cards",
    stimulus:
      "Before the Robotics Showcase\nTen minutes before judging began, the gymnasium was a beehive of clicking gears and whispered checklists. When our robot's left wheel wobbled during a test run, Luis sighed, 'Looks like it's back to the drawing board.' 'Wait—don't give up yet,' said Tessa as she knelt to scrutinize the loose axle rather than merely glancing at it. Two turns of a wrench fixed the wobble just as the judges approached.",
    teach:
      "Real Grade 4 stories weave figurative language, familiar sayings, and subtle word shades together inside a single paragraph. Before unpacking a tricky phrase, ask which kind of language craft you are looking at. First, 'the gymnasium was a beehive' is a figure of speech (a metaphor) comparing the busy room to a buzzing hive. Second, 'back to the drawing board' is a common idiom meaning start the plan over from scratch. Third, contrasting 'scrutinize' with 'glancing' highlights a shade of meaning: both mean looking, yet 'scrutinize' shows careful, close inspection needed to spot a tiny mechanical flaw.",
    guided: {
      prompt: "In 'Before the Robotics Showcase', Luis says, 'Looks like it's back to the drawing board.' Which category of language is this phrase, and what does it mean?",
      choices: [
        "A shade-of-meaning synonym pair meaning to draw a picture quickly",
        "A simile comparing two wooden art tables in the hallway",
        "An idiom meaning they may have to start their design plan over again",
      ],
      correct: 2,
      hint: "Does Luis literally carry an art board into the gym, or is he using a well-known saying?",
    },
    practice: {
      prompt: "Why did the author of 'Before the Robotics Showcase' write that Tessa knelt to 'scrutinize' the axle rather than merely 'glancing' at it?",
      choices: [
        "To show she examined the part closely and carefully instead of giving it a brief look",
        "To show she closed her eyes and guessed where the loose screw sat",
        "To show she wanted to repaint the robot's frame a darker shade",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each underlined craft choice from 'Before the Robotics Showcase' into the type of word relationship or figurative language it demonstrates.",
      pairs: [
        ["'the gymnasium was a beehive'", "Metaphor (figure of speech)"],
        ["'back to the drawing board'", "Idiom (common saying)"],
        ["'scrutinize' vs. 'glancing'", "Shade of meaning (word nuance)"],
        ["'loose' vs. 'tight'", "Antonyms (opposite words)"],
      ],
    },
    check: {
      prompt: "What does the metaphor 'the gymnasium was a beehive of clicking gears' convey about the room before judging began?",
      choices: [
        "Wild honeybees had built a real nest inside the basketball hoop",
        "Many teams were moving busily and energetically around the floor at once",
        "The gymnasium stood completely empty and silent until afternoon",
      ],
      correct: 1,
    },
    reteach:
      "When a sentence packs several layers of craft together, pause and put on one lens at a time. Lens 1 (Comparison): Does the writer link two unlike things, like a gym and a beehive? That is a simile or metaphor. Lens 2 (Saying): Does a whole phrase carry a special cultural meaning you cannot take word for word, like 'back to the drawing board'? That is an idiom or proverb. Lens 3 (Shade): Did the author pick one exact word over a close cousin, like 'scrutinize' over 'glance'? That shade sharpens the action.",
    transfer: {
      setting: "Book club discussion circle",
      prompt: "In a mystery novel, a chapter reads: 'The old attic was a silent time capsule. After hearing a faint creak, Malik decided to keep his ears peeled and crept toward the trunk rather than marching over.' Which choice accurately classifies two language features in this excerpt?",
      choices: [
        "'silent time capsule' is an antonym pair, and 'crept' is a proverb",
        "'keep his ears peeled' is a literal science fact, and 'marching' is a metaphor",
        "'attic was a silent time capsule' is a metaphor, and 'crept' vs. 'marching' shows a shade of meaning",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short passage: 'Practice was a mountain we had to climb together, yet Coach reminded us that slow and steady wins the race. Instead of boasting after the concert, our choir felt quietly proud.' Which explanation unpacks BOTH the figurative comparison and the word-shade choice?",
      choices: [
        "Calling practice a mountain shows it took big, steady effort, and 'quietly proud' shows modest satisfaction instead of bragging ('boasting')",
        "Calling practice a mountain proves the choir rehearsed outdoors on a rocky slope, and 'boasting' means whispering softly",
        "Both 'mountain' and 'boasting' are literal opposites that describe the volume of the piano",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing and explaining figurative language, sayings, and subtle shades of meaning together in context",
        notYet: "Interprets figurative phrases literally or treats near-synonyms as identical without explaining the author's nuance.",
        partly: "Unpacks either the figurative expression or the word-shade distinction accurately and needs one cue for the second feature.",
        yes: "Accurately classifies and explains figurative expressions, sayings, and nuanced word choices working together in a passage.",
      },
    },
  },

  "ccss.ela.4.l.5a": {
    materials: "two-circle comparison mats (Thing 1, Thing 2, Shared Quality), simile/metaphor sorting cards, and poetry strips",
    stimulus:
      "Dawn at Alder Harbor\nAt six o'clock, the bay lay as smooth as glass under a pale peach sky. A ribbon of white fog curled across the wooden pilings while the lighthouse stood as a tall silver sentry guarding the channel. When the first ferry horn sounded, gulls lifted off the water like confetti tossed into the breeze.",
    teach:
      "Similes and metaphors both paint vivid pictures by linking two unlike things that share one standout quality. A simile makes the link using 'like' or 'as'—in 'Dawn at Alder Harbor', 'the bay lay as smooth as glass' links the water to glass to transfer the quality of being completely flat, calm, and reflective. A metaphor makes a direct comparison without 'like' or 'as'—calling the fog 'a ribbon' transfers the quality of a long, narrow, curling band. Whenever you explain a simile or metaphor, name the two things being linked AND the exact quality that carries over.",
    guided: {
      prompt: "In 'Dawn at Alder Harbor', what two things does the simile 'gulls lifted off the water like confetti tossed into the breeze' link, and what image does it create?",
      choices: [
        "It links gulls to heavy anchors so the birds look stuck on the dock",
        "It links scattering white gulls to floating bits of paper confetti, showing dozens swirling lightly in the air",
        "It links the ferry horn to a birthday cake sitting on the beach",
      ],
      correct: 1,
      hint: "Picture tossed paper confetti drifting upward in all directions, then connect that motion to the flock of gulls.",
    },
    practice: {
      prompt: "Look at the metaphor 'A ribbon of white fog curled across the wooden pilings.' Which quality of a ribbon does the author transfer to the fog?",
      choices: [
        "Its bright red color tied onto a gift box",
        "Its sharp metal edges along the dock",
        "Its long, narrow, winding shape drifting over the water",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each simile or metaphor to the real-world quality it highlights in context.",
      pairs: [
        ["'as smooth as glass' (simile)", "Completely calm and flat surface"],
        ["'a ribbon of white fog' (metaphor)", "Long, narrow, curling strip"],
        ["'tall silver sentry' (metaphor)", "Watchful, steady guardian standing high"],
        ["'as pretty as a picture' (simile)", "Strikingly pleasant and neat to look at"],
      ],
    },
    check: {
      prompt: "In 'Dawn at Alder Harbor', why does the author describe the lighthouse as 'a tall silver sentry'?",
      choices: [
        "To emphasize that the lighthouse stands upright and steadily watches over ships entering the harbor",
        "To explain that a real soldier is painting the wooden ferry gray",
        "To show that the lighthouse is too short to be seen from the channel",
      ],
      correct: 0,
    },
    reteach:
      "Try a three-box sketch on your mat: Box 1 holds the real subject (the bay, the fog, or the lighthouse), Box 2 holds the comparison image (glass, a ribbon, or a sentry), and the bridge arrow between them holds the shared quality! If the sentence uses 'like' or 'as', label it a simile; if it says one thing IS the other directly, label it a metaphor. Asking 'How is Box 1 like Box 2?' turns every figure of speech into crystal-clear meaning.",
    transfer: {
      setting: "Nature journal writing group",
      prompt: "During a class walk, Keisha writes in her notebook: 'The library on rainy afternoons is a cozy harbor where my mind drops anchor.' What does Keisha's metaphor mean?",
      choices: [
        "The library floor floods with saltwater every time it rains",
        "The library feels like a safe, peaceful shelter where she can settle in and focus",
        "She keeps a small toy boat hidden behind the encyclopedias",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this sentence from a folk tale: 'After the spring rains, the hillside meadow looked as pretty as a picture, and the winding brook was a silver thread stitching the valley together.' What do the simile and metaphor tell the reader?",
      choices: [
        "Someone hung a framed painting beside a sewing machine in the grass",
        "The hillside had dried out completely and needed thick rope along the riverbanks",
        "The meadow appeared remarkably lovely, and the slender, shining stream ran cleanly across the green valley",
      ],
      correct: 2,
      rubric: {
        what: "explaining the contextual meaning of similes and metaphors by naming the linked things and shared quality",
        notYet: "Interprets the comparison literally or repeats the figure of speech without naming the quality it transfers.",
        partly: "Identifies whether a phrase is a simile or metaphor and explains part of the comparison with a guiding prompt.",
        yes: "Clearly explains what two things a simile or metaphor links and accurately names the quality transferred in context.",
      },
    },
  },

  "ccss.ela.4.l.5b": {
    materials: "idiom-and-proverb scenario cards, two-sided literal vs. figurative flip mats, and a saying-bank chart",
    stimulus:
      "Saturday at Sunnyside Garden\nAt 7:15 a.m., Nadia unlocked the community garden gate beside Uncle Mateo and claimed the three sunniest raised beds for their class. 'The early bird catches the worm,' Uncle Mateo chuckled, handing her a trowel. When five neighbors arrived with wheelbarrows to spread mulch, Nadia grinned and said, 'Many hands make light work!' Just before planting, she almost marked off twelve prize baskets on her clipboard, until Uncle Mateo teased, 'Hold on—don't count your chickens before they hatch. Let's get the seeds watered first.'",
    teach:
      "Everyday speech and stories are full of idioms, adages, and proverbs whose real message goes far beyond the literal words. An idiom—such as 'hit the nail on the head' (state the exact truth) or 'get cold feet' (suddenly feel nervous)—is a colorful expression whose meaning comes from the whole phrase together. Adages and proverbs are short traditional sayings that pass along practical wisdom, like 'the early bird catches the worm' (arriving or starting first brings an advantage) or 'many hands make light work' (sharing a job makes it easier for everyone). Always connect the saying to what is actually happening in the scene.",
    guided: {
      prompt: "In 'Saturday at Sunnyside Garden', why does Uncle Mateo say 'The early bird catches the worm' at 7:15 a.m.?",
      choices: [
        "Because arriving ahead of the crowd let them claim the sunniest garden beds first",
        "Because Nadia plans to catch real earthworms to feed to bluebirds",
        "Because the garden gate only stays open for fifteen minutes each week",
      ],
      correct: 0,
      hint: "Look at what Nadia gained by unlocking the gate early in the morning.",
    },
    practice: {
      prompt: "Why does Uncle Mateo warn Nadia, 'Don't count your chickens before they hatch' when she marks off twelve prize baskets on her clipboard?",
      choices: [
        "He wants her to build a wooden chicken coop next to the radish beds",
        "He forgot how to add up numbers larger than ten on paper",
        "He is reminding her not to celebrate a harvest before the crops have actually grown",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each common idiom or proverb to the real-life situation where it fits best.",
      pairs: [
        ["The early bird catches the worm", "Signing up first to get the front-row concert seats"],
        ["Many hands make light work", "Eight classmates cleaning up the art tables together in minutes"],
        ["Hit the nail on the head", "Pinpointing the exact reason a science circuit stopped lighting"],
        ["Actions speak louder than words", "Helping a neighbor shovel snow instead of only promising to help"],
      ],
    },
    check: {
      prompt: "Before her first piano recital, Chloe whispered, 'I think I'm getting cold feet.' What does Chloe mean by this idiom?",
      choices: [
        "Her winter boots have snow melting inside them",
        "She is suddenly feeling nervous and hesitant about going onstage",
        "She wants to take off her shoes to play the pedals better",
      ],
      correct: 1,
    },
    reteach:
      "Use a two-sided flip mat whenever a saying sounds strange on the surface. On Side A (Literal), picture the goofy cartoon version—like someone literally counting eggs or walking around with frozen toes. Flip to Side B (Real Point) and ask: 'What advice or feeling fits what the characters are actually doing?' Putting the saying into plain everyday words proves you own its meaning and can spot where it applies in real life.",
    transfer: {
      setting: "Classroom science-project check-in",
      prompt: "When Omar's group rushes their bridge model and forgets to glue the center brace, they have to rebuild the entire span. Their teacher says gently, 'A stitch in time saves nine.' Which lesson fits this proverb?",
      choices: [
        "Only nine students are allowed to work on a model bridge at once",
        "Fixing a small flaw early prevents a much bigger repair job later",
        "Bridges should always be sewed together with heavy thread",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this situation: 'Even though Marcus disagreed with his partner's idea, he remembered the proverb \"Two heads are better than one\" and listened closely before combining both sketches.' What does this proverb mean, and how did Marcus apply it?",
      choices: [
        "Working together with someone else produces stronger solutions than working alone, so he blended both designs",
        "Every project needs two posters hanging side by side, so he copied his partner's drawing twice",
        "One person should finish the task while the other watches quietly without speaking",
      ],
      correct: 0,
      rubric: {
        what: "recognizing common idioms, adages, and proverbs and explaining their meaning in real situations",
        notYet: "Interprets the saying literally or matches it to an unrelated event.",
        partly: "Explains the general idea of the saying and needs one prompt to tie it cleanly to the given scenario.",
        yes: "Accurately translates idioms, adages, and proverbs into plain words and matches them to fitting situations.",
      },
    },
  },

  "ccss.ela.4.l.5c": {
    materials: "synonym-shade ladder cards, antonym balance mats, and two-color word chips",
    stimulus:
      "Two Shelter Puppies\nWhen volunteers first rescued Clover from an empty barn, she looked scrawny and timid, tucking her tail behind a crate. After six weeks of hearty meals and gentle walks, Clover grew into a slender, sturdy hound who greeted visitors with an eager wag. Her kennel neighbor, Barnaby, was a generous sharer who pushed his rubber ball toward every new dog, never acting stingy with his favorite toys.",
    teach:
      "You can pin down a word's exact meaning from two directions: by checking its opposite (antonym) and by comparing it to close cousins (near synonyms). Antonyms draw a sharp border—pairing 'generous' with 'stingy' or 'sturdy' with 'fragile' immediately shows what each word is NOT. Near synonyms share a core neighborhood, yet they are rarely exact twins: 'scrawny' and 'slender' both describe a thin body, but 'scrawny' suggests underfed and unhealthy while 'slender' suggests healthy and graceful. Paying attention to those small differences helps you read characters accurately and choose the sharpest word.",
    guided: {
      prompt: "In 'Two Shelter Puppies', both 'scrawny' and 'slender' mean thin. Why did the author use 'scrawny' when Clover was first rescued and 'slender' six weeks later?",
      choices: [
        "Because 'scrawny' means tall and fluffy while 'slender' means very heavy",
        "Because both words have identical meanings and the author flipped a coin",
        "Because 'scrawny' signals unhealthy thinness, whereas 'slender' shows a healthy, lean build",
      ],
      correct: 2,
      hint: "Compare how Clover looked right after rescue with how she looked after six weeks of hearty meals.",
    },
    practice: {
      prompt: "In 'Two Shelter Puppies', the author writes that Barnaby was a 'generous' sharer, never acting 'stingy'. How does the word 'stingy' help confirm the meaning of 'generous'?",
      choices: [
        "It gives a synonym showing both words mean hiding toys in a corner",
        "It gives an antonym, showing 'generous' is the opposite of refusing to share",
        "It tells what breed of dog Barnaby belongs to",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each Grade 4 word with the antonym or near-synonym nuance that pins down its exact meaning.",
      pairs: [
        ["scrawny vs. slender", "Near synonyms: unhealthy thin vs. healthy lean"],
        ["generous vs. stingy", "Antonyms: eager to share vs. unwilling to share"],
        ["thrifty vs. cheap", "Near synonyms: smart with money vs. overly unwilling to spend"],
        ["timid vs. bold", "Antonyms: shy and cautious vs. fearless and daring"],
      ],
    },
    check: {
      prompt: "Both 'thrifty' and 'stingy' describe someone who spends very little money. Which sentence uses 'thrifty' accurately based on its positive shade of meaning?",
      choices: [
        "Our thrifty class compared supply prices carefully so we could afford extra library books",
        "The thrifty bully hid all the shared markers so nobody else could draw",
        "She felt thrifty when the roller coaster plunged down the steepest track",
      ],
      correct: 0,
    },
    reteach:
      "Picture a word balance bar with two pans. On the far opposite end sits the Antonym—like 'timid' balancing against 'bold', or 'sturdy' against 'fragile'—telling you the clean opposite boundary. Right beside your target word sits its Near-Synonym Ladder—like 'slender' versus 'scrawny', or 'curious' versus 'nosy'. Ask one quick test question: 'Does this cousin sound positive, neutral, or negative—and how strong is it?' That test keeps synonyms from tricking you into thinking they are identical twins.",
    transfer: {
      setting: "Character trait book review",
      prompt: "Reviewing a mystery novel, Jordan wants to praise the detective for asking smart questions without sounding rude. Which word carries the right shade of meaning compared to its near synonym?",
      choices: [
        "inquisitive, because it suggests thoughtful curiosity rather than being nosy",
        "nosy, because it means politely respecting everyone's private notes",
        "careless, because it is an antonym for paying attention",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which pairing correctly identifies an antonym for 'fragile' AND explains the subtle difference between the near synonyms 'damp' and 'drenched'?",
      choices: [
        "Antonym of fragile: breakable; 'damp' and 'drenched' both mean bone-dry",
        "Antonym of fragile: delicate; 'damp' means soaked completely while 'drenched' means barely moist",
        "Antonym of fragile: sturdy; 'damp' means slightly moist while 'drenched' means soaked all the way through",
      ],
      correct: 2,
      rubric: {
        what: "defining Grade 4 words through antonyms and explaining subtle differences between near synonyms",
        notYet: "Confuses antonyms with synonyms or treats near-synonym pairs as interchangeable without explaining the nuance.",
        partly: "Identifies either an accurate antonym or a shade difference and needs one cue to explain the other.",
        yes: "Accurately pairs words with true antonyms and clearly explains the shade-of-meaning difference between near synonyms.",
      },
    },
  },

  "ccss.ela.4.l.6": {
    materials: "precise-verb upgrade cards (said -> quizzed/stammered/exclaimed), science topic word-wall cards, and a two-column vocabulary notebook",
    stimulus:
      "Night Watch on Turtle Beach\nBefore the coastal wildlife conservation walk began, Ranger Flores quizzed our fourth-grade group on why dark beaches matter. 'Bright porch lights confuse newborn hatchlings crawling toward the ocean,' Nadia exclaimed, proud she remembered the habitat rule. Beside her, Owen stammered slightly when asked how many species of sea turtles are endangered, then felt relieved when the ranger nodded encouragingly. Together, we protected a fenced nesting site so the fragile ecosystem could thrive.",
    teach:
      "Strong Grade 4 readers and writers trade vague all-purpose words for exact action, feeling, and topic words. Notice how 'Night Watch on Turtle Beach' skips the plain verb 'said' and chooses 'quizzed' (asked sharp check-up questions), 'exclaimed' (spoke with sudden excitement), and 'stammered' (spoke haltingly with nervous pauses)—each verb reveals how the speaker felt and acted in one stroke! The passage also relies on essential subject-area terms for animal preservation: 'wildlife', 'conservation', 'habitat', 'endangered', and 'ecosystem'. Knowing both precise human words and core topic vocabulary lets you read and express complex ideas clearly.",
    guided: {
      prompt: "In 'Night Watch on Turtle Beach', why does the author write that Owen 'stammered' instead of simply writing that he 'talked'?",
      choices: [
        "To show Owen shouted across the sand from a loud megaphone",
        "To show Owen spoke hesitantly with nervous pauses before regaining confidence",
        "To show Owen whispered a secret joke during the walk",
      ],
      correct: 1,
      hint: "Look at how Owen felt right afterward—he felt 'relieved' once the ranger nodded.",
    },
    practice: {
      prompt: "Which subject-area word from 'Night Watch on Turtle Beach' specifically names the careful protection and wise management of wild animals and natural spaces?",
      choices: [
        "conservation",
        "hatchlings",
        "porch lights",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each precise Grade 4 action, emotion, or conservation word to its exact meaning.",
      pairs: [
        ["quizzed", "Tested someone with focused questions"],
        ["whined", "Complained in a high, drawn-out tone"],
        ["habitat", "Natural home providing food, water, and shelter"],
        ["endangered", "At serious risk of disappearing completely"],
      ],
    },
    check: {
      prompt: "Read this sentence: 'After waiting three hours for the rain to stop, Leo ____ that the soccer field would stay muddy all weekend.' Which precise verb best fits a complaining tone?",
      choices: [
        "applauded",
        "investigated",
        "whined",
      ],
      correct: 2,
    },
    reteach:
      "Think of Grade 4 vocabulary in two baskets. Basket 1 holds Precision Words for actions and feelings—swap tired verbs like 'said' or 'walked' for sharper choices like 'quizzed', 'stammered', 'whined', 'trudged', or 'dashed', checking what emotion each verb carries. Basket 2 holds Topic Anchors—words that belong together whenever you study a subject, like 'wildlife', 'conservation', 'habitat', and 'endangered' for animal protection. Testing a word in a real sentence confirms you understand both its meaning and its tone.",
    transfer: {
      setting: "Science wildlife-park brochure",
      prompt: "A park brochure reads: 'Restoring native prairie grass expands the ____ for monarch butterflies and supports local wildlife ____.' Which pair of topic words completes the sentence accurately?",
      choices: [
        "stammered and whined",
        "quizzed and relieved",
        "habitat and conservation",
      ],
      correct: 2,
    },
    show: {
      prompt: "During a class debate on protecting river otters, Priya asked two pointed follow-up questions about water pollution, while Devon looked uneasy about speaking before the crowd. Which sentence uses Grade 4 precise and topic vocabulary most accurately?",
      choices: [
        "Priya whined at the river otters while Devon conserved his chair politely",
        "Priya quizzed the panel on otter habitat protection, and Devon felt anxious before sharing his conservation data",
        "Priya stammered the endangered pond while Devon exclaimed his empty backpack",
      ],
      correct: 1,
      rubric: {
        what: "accurately interpreting and using Grade 4 precise action/emotion words and core domain-specific vocabulary in context",
        notYet: "Replaces precise verbs or domain terms with mismatched words that conflict with the sentence's tone or topic.",
        partly: "Uses either the precise action/emotion term or the domain-specific topic term accurately and needs one cue for the other.",
        yes: "Selects and applies both precise action/emotion words and core subject vocabulary accurately in Grade 4 contexts.",
      },
    },
  },

  // =========================================================================
  // PHONICS & WORD RECOGNITION (1 skill)
  // =========================================================================

  "ccss.ela.4.rf.3a": {
    materials: "multisyllabic word-peeling strips, syllable-type reference cards, and color-coded prefix/root/suffix tiles",
    stimulus:
      "Deep-Sea Explorer Bulletin\nEngineers designed a compact submersible to study deep ocean trenches where water pressure is unpredictable. A reinforced hatch protects the cameras while robotic arms reconstruct tiny coral frames for researchers to examine under microscopic lenses. Even when storms disrupt surface transportation, the crew sends clear sonar maps back to shore.",
    teach:
      "When you meet a long, unfamiliar multisyllabic word—even standing alone with no sentence around it—combine all three Grade 4 word tools at once: morphology (prefixes, roots, suffixes), syllable division, and letter-sound patterns. Watch how 'unpredictable' opens up: peel off the prefix 'un-' (not) and the suffix '-able' (able to be), leaving the root 'predict' (pre- + dict, tell ahead of time). Now divide and blend cleanly by syllables—un•pre•dict•a•ble—reading each vowel pattern accurately. Using word parts and syllable boundaries together lets you both pronounce and understand four- and five-syllable words with confidence.",
    guided: {
      prompt: "Look at the word 'reconstruct' in the 'Deep-Sea Explorer Bulletin'. When you peel off its prefix and examine the root 'struct' (build), how does it break apart and what does it mean?",
      choices: [
        "re- (again) + con- (together) + struct (build) = to build something together again",
        "rec- (wreck) + on- (top) + struct (swim) = to sink a boat underwater",
        "re- (never) + con- (against) + struct (paint) = to erase a chalk map",
      ],
      correct: 0,
      hint: "Find the prefix 're-' at the start and the Latin root 'struct' (also in 'structure') at the end.",
    },
    practice: {
      prompt: "Even standing alone outside a sentence, the word 'transportation' breaks into prefix 'trans-' (across), root 'port' (carry), and suffix '-ation' (act or system of). How many syllables does 'trans•por•ta•tion' have, and what does the whole word mean?",
      choices: [
        "Two syllables; a small tool for drawing circles",
        "Four syllables; the system or act of carrying people or goods across distances",
        "Six syllables; a weather forecast for ocean waves",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 4 multisyllabic word to the morphological breakdown and syllable division that unlocks it.",
      pairs: [
        ["unpredictable", "un- + pre + dict + -able (un•pre•dict•a•ble)"],
        ["submersible", "sub- (under) + mers (dip/sink) + -ible (sub•mers•i•ble)"],
        ["microscopic", "micro- (tiny) + scop (look) + -ic (mi•cro•scop•ic)"],
        ["disagreement", "dis- (not) + agree + -ment (dis•a•gree•ment)"],
      ],
    },
    check: {
      prompt: "In 'Deep-Sea Explorer Bulletin', look at the isolated word 'submersible'. How do the prefix 'sub-' (under) and suffix '-ible' (able to be) help you decode and understand it?",
      choices: [
        "They tell you it is a bright light hung above a classroom desk",
        "They show it is a short one-syllable word with a silent 's'",
        "They mark clean syllable chunks (sub•mers•i•ble) and signal a craft able to go underwater",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Peel, Split, Blend' routine on your word-peeling strip whenever a long word looks intimidating. Step 1 (Peel): Box any prefixes at the front ('un-', 're-', 'dis-', 'sub-', 'trans-') and suffixes at the end ('-able', '-ible', '-tion', '-ment'). Step 2 (Split): Mark the vowels left in the middle root and divide between syllables using open, closed, or r-controlled patterns. Step 3 (Blend): Read each syllable smoothly from left to right, then check that the root and affix meanings match what you read.",
    transfer: {
      setting: "Social studies museum word wall",
      prompt: "On a history display card, you see the standalone word 'intercontinental' with no sentence around it. Combining 'inter-' (between), 'continent', and '-al' (relating to), what does this six-syllable word mean?",
      choices: [
        "A wooden sailboat kept inside a quiet harbor",
        "Connecting or extending between different continents",
        "A small island located inside a single lake",
      ],
      correct: 1,
    },
    show: {
      prompt: "Decode the unfamiliar word 'misinterpretation' on its own by combining prefixes, root, suffix, and syllables (mis•in•ter•pre•ta•tion). Which breakdown accurately explains what each part contributes?",
      choices: [
        "mis- (wrongly) + interpret (explain meaning) + -ation (act of) = the act of explaining or understanding something inaccurately",
        "mi- (tiny) + sinter (rock) + -ation (place) = a mountain cave filled with bright crystals",
        "mis- (before) + inter (inside) + pret (carry) = a wagon pulled across a flat prairie",
      ],
      correct: 0,
      rubric: {
        what: "combining letter-sound knowledge, syllabication, and morphology to read and explain unfamiliar multisyllabic words",
        notYet: "Guesses a familiar-looking shorter word from the first few letters without dividing syllables or identifying roots and affixes.",
        partly: "Peels off a prefix or suffix accurately and needs one cue to divide the remaining root syllables and explain the whole word.",
        yes: "Accurately divides syllables, identifies prefixes, roots, and suffixes, and blends both pronunciation and meaning for unfamiliar long words.",
      },
    },
  },

  // =========================================================================
  // FLUENCY (3 skills)
  // =========================================================================

  "ccss.ela.4.rf.4a": {
    materials: "genre-purpose planning cards (Story, Fact Article, How-To Guide), sticky-note checkpoints, and a self-paced reading bookmark",
    stimulus:
      "Excerpt A (Story — 'Lost on Cedar Ridge'): Lin patted her jacket pockets twice, her stomach sinking. The folded trail map was gone, and the afternoon shadows were stretching long across the pine needles. She inhaled steadily, remembered her cousin's rule about following creek water downhill, and scanned the ridge for the blue trail blazes.\nExcerpt B (Informational Guide — 'Trail Safety Basics'): Heading 1 — Trail Markers: Painted rectangles called blazes appear on tree trunks every fifty yards to show the main route. Heading 2 — If You Lose Your Way: Stay calm, remain on a visible path, and listen for running water or road sounds rather than cutting blindly through dense brush.",
    teach:
      "Purposeful Grade 4 readers do not read every genre the exact same way—they adjust their approach to match both the text type and their goal, always at their own comfortable pace whether reading silently, aloud, or with a reading device. When reading Excerpt A (a story) for plot and character choices, you picture the setting, track Lin's feelings, and watch how she responds to a problem. When reading Excerpt B (an informational guide) for facts and safety rules, you preview the headings first, pause on bold key terms like 'blazes', and check off each step carefully. Matching your reading strategy to your goal keeps comprehension sharp across every genre.",
    guided: {
      prompt: "Look at Excerpt A and Excerpt B side by side. If your goal is to find out what painted tree rectangles are called and how often they appear, which excerpt and reading strategy should you use?",
      choices: [
        "Read Excerpt A straight through to memorize Lin's jacket pockets",
        "Skip every heading in Excerpt B and read only the last three words",
        "Scan the headings in Excerpt B to jump straight to 'Trail Markers' and read that section carefully",
      ],
      correct: 2,
      hint: "Notice which excerpt organizes factual information under clear topic headings.",
    },
    practice: {
      prompt: "How does a reader's focus legitimately shift when moving from Excerpt A ('Lost on Cedar Ridge') to Excerpt B ('Trail Safety Basics')?",
      choices: [
        "In Excerpt A, the reader tracks a character's emotions and plot problem; in Excerpt B, the reader uses headings to gather factual safety procedures",
        "In Excerpt A, the reader ignores the main character; in Excerpt B, the reader invents dialogue for the trees",
        "Both excerpts require memorizing rhyming lines in four-beat stanzas",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 4 text and reading purpose to the reading approach that supports comprehension best.",
      pairs: [
        ["Mystery chapter read to follow plot clues", "Track character actions and pause to predict what happens next"],
        ["Science article read to gather facts for a report", "Preview headings and slow down on key terms and diagrams"],
        ["Recipe or lab procedure read to run an experiment", "Read step by step in order and verify each supply"],
        ["Lyric poem read to appreciate imagery", "Read attentively, pausing for punctuation and vivid comparisons"],
      ],
    },
    check: {
      prompt: "Suppose your purpose for reading Excerpt A is to explain how Lin handles an unexpected problem. Which detail across the excerpt meets that purpose?",
      choices: [
        "Tree blazes are painted every fifty yards on public trails",
        "Lin takes a steady breath, recalls her cousin's creek rule, and searches for blue trail blazes",
        "Pine needles turn orange during winter frost",
      ],
      correct: 1,
    },
    reteach:
      "Before you read any Grade 4 page, place one sticky card at the top answering two questions: 'What kind of text is this?' and 'What am I trying to get from it?' If it is a story, bring your Story Lens—characters, problem, and turning point. If it is an article or technical guide, bring your Fact Lens—headings, definitions, and exact steps. Whether you read silently, aloud, or with text-to-speech support, adjusting your pace and pausing at natural checkpoints puts you in complete control of understanding.",
    transfer: {
      setting: "School library project table",
      prompt: "For a state-history project, Devon has two books on his table: a historical novel set on a riverboat and an encyclopedia article about steam engines. He needs exact dates and how boilers worked. Which choice matches his reading purpose?",
      choices: [
        "Read the novel's dialogue chapters first to look for entertaining jokes",
        "Read only the back covers of both books without opening the pages",
        "Use the encyclopedia's headings and diagrams to collect verified dates and boiler mechanics",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare reading a narrative fable about a clever fox with reading an informational pamphlet on local fox habitats. Which explanation best shows how a strong Grade 4 reader adapts their reading approach between the two?",
      choices: [
        "They read both texts with the identical goal of listing three rhyme pairs at the bottom of the page",
        "For the fable, they trace character decisions and the lesson; for the pamphlet, they use headings and facts at their own pace to learn real habitat details",
        "For the fable, they skip the ending; for the pamphlet, they read only the captions and ignore the paragraphs",
      ],
      correct: 1,
      rubric: {
        what: "matching reading approach and self-paced comprehension strategies to genre and stated purpose across Grade 4 texts",
        notYet: "Uses the same surface reading habit for every genre without naming how purpose or text structure guides comprehension.",
        partly: "Identifies an appropriate purpose for one genre and needs one prompt to explain how the reading approach shifts for a second genre.",
        yes: "Clearly explains and demonstrates how reading focus and self-paced strategies shift between narrative, informational, and procedural Grade 4 texts.",
      },
    },
  },

  "ccss.ela.4.rf.4b": {
    materials: "phrasing-slash sentence strips, highlighted-stress cue cards, and prose-and-poetry practice sheets",
    stimulus:
      "Prose Dialogue:\n'Wait—did YOU leave the greenhouse door unlatched?' asked Grandpa, squinting toward the windblown tomato seedlings. 'No, I latched it twice!' Maya replied, pointing to the muddy paw prints beside the sill.\nPoetry Stanza ('Night Train'):\nAcross the trestle high above the bend,\nThe freight cars rumble low and steady on;\nTheir yellow lantern sweeps the sleeping creek\nAnd vanishes before the edge of dawn.",
    teach:
      "Reading Grade 4 prose and poetry with expression—whether aloud or through a speech device—means letting phrasing, punctuation, and word stress carry the exact meaning to a listener at your own steady pace. Notice how punctuation acts like a musical score in the prose dialogue: the dash after 'Wait' calls for a crisp pause, the question mark lifts your intonation, and stressing 'YOU' highlights who Grandpa suspects. In poetry, remember that a line break is not always a full stop: in 'Night Train', line 3 ('Their yellow lantern sweeps the sleeping creek') flows right into line 4 without stopping because there is no punctuation until the period after 'dawn'. Rehearsing a short passage a second or third time makes smooth phrasing and clear stress come naturally.",
    guided: {
      prompt: "Look at Grandpa's line: 'Wait—did YOU leave the greenhouse door unlatched?' Why does emphasizing the word 'YOU' change what a listener hears?",
      choices: [
        "It tells the listener that Grandpa is talking about a wooden fence instead of a door",
        "It signals that Grandpa is checking whether Maya specifically—not someone else—left it open",
        "It asks the listener to pause for five seconds between every single letter",
      ],
      correct: 1,
      hint: "Compare stressing 'YOU' versus stressing 'greenhouse'—which question puts the spotlight on who did it?",
    },
    practice: {
      prompt: "Look at lines 3 and 4 of 'Night Train': 'Their yellow lantern sweeps the sleeping creek / And vanishes before the edge of dawn.' How should a reader phrase the end of line 3?",
      choices: [
        "Stop completely with a falling voice as if a period sits after 'creek'",
        "Shout the word 'creek' loudly and skip line 4 altogether",
        "Carry the phrase smoothly across the line break into 'And vanishes' because the sentence continues without punctuation",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each punctuation or text clue in Grade 4 prose and poetry to the expressive reading move it signals.",
      pairs: [
        ["Dash in dialogue ('Wait—did YOU')", "Take a brief, dramatic pause before the next thought"],
        ["Exclamation mark ('I latched it twice!')", "Use lively, firm emphasis showing strong feeling"],
        ["Semicolon at the end of a poetry line", "Pause clearly while keeping a link to the next thought"],
        ["Unpunctuated line break in poetry", "Flow smoothly into the next line so the idea stays whole"],
      ],
    },
    check: {
      prompt: "Read this sentence aloud or in your head: 'I did not say Sam borrowed my compass.' If a reader places extra stress on the word 'Sam', what meaning do they convey to listeners?",
      choices: [
        "Someone else—not Sam—may have borrowed the compass",
        "The speaker lost a bicycle rather than a compass",
        "Sam definitely bought a brand-new compass at the store",
      ],
      correct: 0,
    },
    reteach:
      "Before reading a prose paragraph or poem for an audience, do a quiet 'mark-up rehearsal' at your own pace. First, pencil light slash marks (/) at natural phrase boundaries—commas, dashes, semicolons, and periods—so you scoop whole groups of words instead of reading word by word. Next, underline the ONE or TWO key words in each sentence that carry its biggest point, like 'YOU' or 'twice' in the greenhouse dialogue. Practicing twice with those visual cues helps both live voices and programmed speech devices deliver clear, meaningful expression.",
    transfer: {
      setting: "Classroom poetry showcase rehearsal",
      prompt: "Before recording an audio poem for the class listening station, Tessa practices her stanza twice and notices she accidentally stopped dead in the middle of a thought at a line break. What adjustment improves her next reading?",
      choices: [
        "Follow the sentence punctuation across the line break so listeners hear the complete image",
        "Read every single word in a flat monotone without reacting to commas or question marks",
        "Drop out the punctuation marks completely and ignore the period at the end of the stanza",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two ways of reading Maya's reply: 'No, I latched it twice!' Which expressive reading plan best communicates Maya's meaning to listeners?",
      choices: [
        "Blend 'No' and 'I' with no pause and drop the voice into a sleepy whisper at the end",
        "Emphasize only the word 'it' while pausing between every single word in the sentence",
        "Pause briefly at the comma after 'No', stress 'twice' clearly to show she double-checked, and use a firm, convinced tone",
      ],
      correct: 2,
      rubric: {
        what: "using phrasing, punctuation cues, and meaningful word stress across practice readings of Grade 4 prose and poetry",
        notYet: "Reads word by word or stops at every line break regardless of punctuation, obscuring the sentence's main point.",
        partly: "Applies end-punctuation cues accurately and needs one reminder to adjust word stress or flow across unpunctuated poetry lines.",
        yes: "Uses phrasing, punctuation, and purposeful stress consistently at their own pace—aloud or via speech device—so listeners grasp the intended meaning.",
      },
    },
  },

  "ccss.ela.4.rf.4c": {
    materials: "passage-check bookmark ('Check the paragraph, trace back, repair'), colored tracking ruler, and homograph context cards",
    stimulus:
      "Rain in the Canyon\nParagraph 1: After three dry months, visitors gathered along the rim to watch storm clouds roll across the desert. A guide warned them to wind their loose jacket drawstrings tightly before the gusts arrived.\nParagraph 2: Minutes later, a minute trickle of rainwater began threading down the sandstone wall. Within a quarter hour, that tiny stream swelled into a roaring waterfall crashing into the canyon floor below.",
    teach:
      "In Grade 4, checking a tricky word sometimes takes more than one sentence—you have to test it against the whole paragraph! Some misreads sound fine for a split second and only break meaning two lines later. Look at 'Rain in the Canyon': in Paragraph 1, 'wind' could sound like moving air (/wihnd/), yet 'their loose jacket drawstrings tightly' proves it must be the verb /wynd/ (wrap or tighten). Even trickier, in Paragraph 2, someone might read 'a minute trickle' as sixty seconds (/MIHN-iht/), until the next sentence says 'that tiny stream', proving the author meant /my-NOOT/ (extremely small). When a later clue clashes with what you read, trace back, repair the word, and reread smoothly.",
    guided: {
      prompt: "In Paragraph 2 of 'Rain in the Canyon', a reader first says 'a MIHN-iht trickle' (meaning 60 seconds). Which clue in the FOLLOWING sentence signals that they need to trace back and repair the word?",
      choices: [
        "The phrase 'that tiny stream', which confirms 'minute' means extremely small (/my-NOOT/)",
        "The word 'canyon', which means a clock hanging on a wall",
        "The phrase 'three dry months' from the start of Paragraph 1",
      ],
      correct: 0,
      hint: "Read the very next sentence to see what phrase refers back to 'trickle'.",
    },
    practice: {
      prompt: "Suppose a student reads Sentence 1 of Paragraph 1 as: 'visitors gathered along the rim to watch storm clouds roll across the dessert.' Which whole-passage clues prove 'dessert' was a misread?",
      choices: [
        "The guide was handing out plates of warm apple pie along the trail",
        "The passage never uses the word 'sandstone' or 'rainwater' anywhere",
        "Clues across both paragraphs—'three dry months', 'sandstone wall', and 'canyon floor'—confirm the setting is a dry 'desert'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each passage-level misread to the paragraph clue that catches and repairs it.",
      pairs: [
        ["Read 'wind drawstrings' as /wihnd/ (breeze)", "'tightly' shows it is the action /wynd/ (wrap)"],
        ["Read 'a minute trickle' as /MIHN-iht/ (60 seconds)", "'that tiny stream' confirms /my-NOOT/ (very small)"],
        ["Read 'coarse sand' as 'course sand'", "'rough, gritty grains' confirms 'coarse' (rough)"],
        ["Read 'lead pipes' as /leed/ (guide)", "'heavy gray metal' confirms /lehd/ (metal)"],
      ],
    },
    check: {
      prompt: "While reading a two-paragraph history passage, Liam reads: 'The pioneer family chose to live near the bass of the mountain.' Two sentences later, he reads: 'From the bottom slope, they looked up at the snowy peak.' What should Liam do?",
      choices: [
        "Keep 'bass' because fish often swim near mountain snow",
        "Trace back to 'bass', repair it to 'base' (bottom), and reread the sentence so the paragraph fits together",
        "Skip the rest of the chapter because the two sentences do not match",
      ],
      correct: 1,
    },
    reteach:
      "Imagine your comprehension is a puzzle where every sentence clicks into the next. If Sentence 3 suddenly feels strange or fuzzy, don't assume Sentence 3 is broken—look back one or two sentences for a word that quietly went off track! Use the three-step Trace-Back Check: (1) Pause at the clash, (2) Scan backward for a homograph or look-alike word ('desert/dessert', 'minute', 'wind', 'base/bass'), and (3) Reread both sentences together to verify that the whole paragraph clicks into place.",
    transfer: {
      setting: "Science lab reading partner check",
      prompt: "Reading an article on magnets, Elena reads: 'When two north poles face each other, they close apart.' Seeing the next sentence say 'This pushing force is called repulsion', how should Elena self-correct?",
      choices: [
        "Look back at the letters of 'close', recheck the word 'push' or 'move' in the text, and reread both sentences so repulsion makes sense",
        "Change 'repulsion' to 'magnetism' without looking back at the first sentence",
        "Decide that north poles must stick together tightly even though the text says pushing force",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this two-sentence excerpt: 'Before the concert, Priya took a low bow toward the front row. Her silk ribbon bow stayed tucked neatly behind her ear.' Suppose a reader reads BOTH instances of 'bow' as /boh/ (ribbon knot). Which explanation shows accurate whole-passage self-checking?",
      choices: [
        "Both words should be read /boh/ because they are spelled with the same three letters",
        "Context in Sentence 1 ('low ... toward the front row') requires /bou/ (bending forward), while Sentence 2 ('silk ribbon ... behind her ear') confirms /boh/",
        "Sentence 1 requires /boh/ (violin stick) and Sentence 2 requires /bou/ (front of a ship)",
      ],
      correct: 1,
      rubric: {
        what: "confirming or correcting word recognition using context across sentences and whole paragraphs, then rereading to repair meaning",
        notYet: "Continues reading past a meaning clash without noticing that a misread word contradicts later sentences in the passage.",
        partly: "Notices that something sounds off in a later sentence and traces back to fix the earlier word with one prompting cue.",
        yes: "Independently uses clues across the whole paragraph to catch a misread or homograph error, traces back to repair it, and rereads smoothly.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (10 skills — first 6 here)
  // =========================================================================

  "ccss.ela.4.ri.1": {
    materials: "two-column Evidence T-chart (Explicit Text Detail vs. Supported Inference), colored highlighters, and fact-citation frames",
    stimulus:
      "How Honeybees Cool a Crowded Hive\nOn a 95-degree afternoon, the inside of a wooden beehive can overheat quickly, putting developing bee larvae in danger. To keep the nursery close to 93 degrees, worker bees switch jobs. One team flies to nearby ponds and collects tiny droplets of water, spreading a thin film across the wax cells. Another team lines up at the hive entrance and beats its wings steadily, pulling outside air across the wet wax like a living evaporative cooler. Meanwhile, fewer bees gather nectar until evening temperatures fall.",
    teach:
      "When you read Grade 4 informational texts, you act like an evidence detective separating two closely linked skills: stating what the text says explicitly and drawing a well-backed inference. An explicit detail is stated right on the page—for example, the text directly says worker bees spread water droplets across the wax cells and beat their wings at the entrance. An inference is a logical conclusion the author does NOT spell out directly, built by combining explicit text clues with background sense—for example, because fewer bees gather nectar during extreme afternoon heat, you can infer that keeping larvae alive takes higher priority than honey collection during a heatwave. Always point to the exact text detail that backs up your answer.",
    guided: {
      prompt: "According to 'How Honeybees Cool a Crowded Hive', which statement is explicitly stated right in the passage?",
      choices: [
        "Honeybees prefer swimming in cool ponds during July afternoons",
        "One team of worker bees spreads thin water droplets across the wax cells while another fans its wings at the entrance",
        "Beekeepers install tiny electric fans inside every wooden hive",
      ],
      correct: 1,
      hint: "Look back at sentences three and four to find what the author states word for word.",
    },
    practice: {
      prompt: "Which inference is best supported by details in 'How Honeybees Cool a Crowded Hive'?",
      choices: [
        "During dangerous heat, the colony temporarily shifts workers away from nectar gathering to protect its young",
        "Worker bees permanently stop making honey whenever summer arrives",
        "Honeybee larvae grow best in freezing temperatures below 32 degrees",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each statement about 'How Honeybees Cool a Crowded Hive' as either an Explicit Fact, a Text-Backed Inference, or an Unsupported Guess.",
      pairs: [
        ["Worker bees beat their wings at the hive entrance", "Explicit fact from text"],
        ["Hive cooling requires teamwork across multiple bee roles", "Text-backed inference"],
        ["Fewer bees gather nectar until evening temperatures fall", "Explicit fact from text"],
        ["Bees build glass windows to block afternoon sunlight", "Unsupported guess"],
      ],
    },
    check: {
      prompt: "Which exact detail from 'How Honeybees Cool a Crowded Hive' best supports the inference that living near a water source helps a honeybee colony survive summer heat?",
      choices: [
        "Wooden beehives can grow crowded during warm spring weeks",
        "Evening temperatures usually drop after sunset",
        "A team of worker bees flies to nearby ponds to collect water droplets used to cool the wax cells",
      ],
      correct: 2,
    },
    reteach:
      "Split your note card into two columns labeled 'Right on the Page' and 'Clue + Brain = Inference'. For any direct question, underline the exact words in the text and place them in Column 1. For an inference question, pick two solid clues from Column 1, add one sensible connection from what you know about the world, and verify: 'Do my underlined words truly prove this idea without stretching?' If a claim contradicts the passage or invents facts not hinted at anywhere, cross it out.",
    transfer: {
      setting: "Science fair research board",
      prompt: "A poster about Arctic foxes reads: 'In winter, the Arctic fox grows thick white fur over its body and even across the soles of its paws. Its short, rounded ears lose far less body heat than long ears would.' Which inference is directly backed by those details?",
      choices: [
        "Arctic foxes migrate south to warm deserts every November",
        "Arctic foxes rely on bright colors to attract insects in winter",
        "The fox's furry paws and compact ears are adaptations that help it walk on snow and conserve warmth",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this brief science note: 'Sea otters lack the thick blubber layer found in seals. Instead, they possess the densest fur in the animal kingdom and spend hours grooming it so tiny trapped air bubbles keep icy Pacific water off their skin.' Which choice pairs an explicit fact with a valid text-backed inference?",
      choices: [
        "Explicit: Otters trap air bubbles by grooming dense fur; Inference: An oil spill that mats an otter's fur would threaten its ability to stay warm",
        "Explicit: Otters rely on thick seal blubber; Inference: Otters live exclusively in warm freshwater lakes",
        "Explicit: Otters never groom their coats; Inference: Seals have denser fur than sea otters",
      ],
      correct: 0,
      rubric: {
        what: "citing specific details from an informational text to explain explicit facts and justify reasonable inferences",
        notYet: "Offers an opinion or unsupported guess without pointing to specific facts or examples stated in the informational text.",
        partly: "Identifies an explicit detail accurately and needs one prompt to link specific text clues to a reasonable inference.",
        yes: "Distinguishes explicit statements from inferences accurately and cites specific details from the text to prove both.",
      },
    },
  },

  "ccss.ela.4.ri.10": {
    materials: "discipline-conventions reference mat (History Timeline, Science Data Table, Technical Steps), highlighter strips, and self-paced reading checklist",
    stimulus:
      "Three Grades 4–5 Informational Snapshots\n[History] 1869 — Linking East and West: On May 10, 1869, crews from the Union Pacific and Central Pacific railroads joined tracks at Promontory Summit, Utah, trimming coast-to-coast travel from months by wagon to roughly one week by rail.\n[Science Data] Solar Oven Test (30 Minutes in Direct Sun): Plain Cardboard Box -> 94°F | Black-Paper + Foil-Flap Box -> 148°F.\n[Technical Procedure] Calibrating a Rain Gauge: Step 1: Set the clear cylinder on level open ground away from eaves. Step 2: Check that the zero-inch mark aligns with the flat inner base. Step 3: Read rainfall at eye level from the bottom of the curved water line.",
    teach:
      "By the end of Grade 4, you are stepping confidently into Grades 4–5 history, science, and technical texts—and each discipline speaks with its own helpful conventions! History texts anchor events with dates, headings, and cause-to-effect shifts like how the 1869 railroad cut travel time from months to one week. Science texts pair concise observations with data displays so you can compare controlled measurements—here, the foil-and-black-paper oven reached 148°F, 54 degrees warmer than the plain box. Technical texts lay out numbered, sequential steps with exact placement rules so a reader can perform a procedure accurately. Taking your time to read each discipline's visual cues lets you tackle complex nonfiction independently.",
    guided: {
      prompt: "Look at the [Science Data] snapshot in 'Three Grades 4–5 Informational Snapshots'. How many degrees warmer was the black-paper and foil-flap solar oven than the plain cardboard box after 30 minutes?",
      choices: [
        "30 degrees warmer",
        "94 degrees warmer",
        "54 degrees warmer (148°F minus 94°F)",
      ],
      correct: 2,
      hint: "Subtract the plain box temperature (94°F) from the black-paper and foil-flap temperature (148°F).",
    },
    practice: {
      prompt: "Look at the [Technical Procedure] for calibrating a rain gauge. Why does Step 1 instruct you to set the cylinder on 'level open ground away from eaves'?",
      choices: [
        "So the rain gauge stays completely dry under a porch roof",
        "So roof runoff or tilting does not throw off the rainfall measurement",
        "So wind can knock the cylinder over before the storm starts",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grades 4–5 nonfiction convention to the discipline text where it does its primary work.",
      pairs: [
        ["Dated event heading ('1869 — Linking East and West')", "History text"],
        ["Controlled trial comparison table (94°F vs. 148°F)", "Science text"],
        ["Numbered setup steps (Step 1, Step 2, Step 3)", "Technical procedure"],
        ["Geographic landmark ('Promontory Summit, Utah')", "History text"],
      ],
    },
    check: {
      prompt: "In the [History] snapshot, what major change followed the joining of railroad tracks on May 10, 1869?",
      choices: [
        "Cross-country travel dropped from months by wagon to roughly one week by train",
        "Wagons carried double the cargo of steam locomotives across Utah",
        "Railroad crews stopped laying tracks anywhere west of the Mississippi",
      ],
      correct: 0,
    },
    reteach:
      "When a challenging Grades 4–5 fact page lands on your desk, do not dive straight into sentence one without scouting the terrain. Spend twenty calm seconds spotting the discipline signals: dates and locations tell you to read like a historian tracking change over time; measurement tables and labels tell you to read like a scientist comparing variables; numbered steps and warnings tell you to read like an engineer checking order and precision. Chunking the page one convention at a time turns dense nonfiction into manageable steps.",
    transfer: {
      setting: "Classroom STEM & history folder",
      prompt: "Opening a Grades 4–5 book about the Panama Canal, Kai sees a dated heading ('1904–1914: Engineering the Locks'), a labeled water-level diagram, and a three-step lock sequence. How should Kai use these conventions while reading?",
      choices: [
        "Ignore the diagram and read only the years in the heading",
        "Combine the dates for historical timeline context, study the diagram to picture water levels, and follow the numbered steps in order",
        "Rearrange the numbered steps alphabetically before reading them",
      ],
      correct: 1,
    },
    show: {
      prompt: "Across all three snapshots in 'Three Grades 4–5 Informational Snapshots', which reading habit best demonstrates independent Grades 4–5 informational comprehension?",
      choices: [
        "Skipping numbers and dates so you only look at descriptive adjectives",
        "Reading technical steps in reverse order and guessing science temperatures",
        "Using dates to trace historical impact, comparing exact numbers in science data, and following technical steps in precise sequence",
      ],
      correct: 2,
      rubric: {
        what: "comprehending Grades 4–5 history, science, and technical texts by applying discipline-specific conventions at a self-paced rhythm",
        notYet: "Overlooks headings, dates, data tables, or numbered sequence cues, leading to incomplete understanding of discipline texts.",
        partly: "Interprets one discipline convention accurately (such as a date or table value) and needs light scaffolding on complex technical or multi-part pages.",
        yes: "Independently navigates history dates, science data comparisons, and numbered technical steps to comprehend Grades 4–5 informational texts.",
      },
    },
  },

  "ccss.ela.4.ri.2": {
    materials: "main-idea roof-and-pillars organizer, paragraph-gist sticky strips, and summary checklist cards",
    stimulus:
      "Nature's Wetland Engineers\nParagraph 1: Using chisel-like front teeth, North American beavers fell saplings and weave mud, stones, and branches into sturdy dams across narrow streams. Within weeks, backed-up water spreads across the valley floor to form a deep, still pond.\nParagraph 2: That new pond quickly transforms the local food web. Juvenile salmon hide from predators among submerged branches, frogs lay eggs in sunlit shallows, and herons hunt along the quiet shoreline.\nParagraph 3: Beaver ponds also protect downstream towns and farms. During heavy spring storms, the spongy wetlands slow rushing floodwater and filter out muddy sediment; during dry summers, water stored behind the dam seeps steadily back into parched creeks.",
    teach:
      "In Grade 4 informational texts, an author does not always hand you one neat sentence announcing the main idea—you often have to infer it by synthesizing every paragraph together. Look at 'Nature's Wetland Engineers': Paragraph 1 describes how beavers build dams that create ponds; Paragraph 2 explains how those ponds create rich wildlife habitats; Paragraph 3 explains how those same ponds reduce floods, filter water, and ease droughts. Pulling all three pillars under one roof yields the overarching main idea: Beavers reshape streams into wetland ponds that support diverse wildlife and stabilize water supplies for surrounding communities. A strong summary then states that main idea plus one concise key point from each section—no personal opinions and no copied sentences.",
    guided: {
      prompt: "Read all three paragraphs of 'Nature's Wetland Engineers'. Which statement captures the overarching main idea of the ENTIRE passage rather than just one paragraph?",
      choices: [
        "By building stream dams that create wetland ponds, beavers enrich wildlife habitats and protect surrounding areas from floods and droughts",
        "North American beavers have sharp front teeth that can chew through saplings",
        "Juvenile salmon are the smartest fish living in sunlit shallow water",
      ],
      correct: 0,
      hint: "Test each choice against Paragraphs 1, 2, AND 3—the true main idea covers all three sections.",
    },
    practice: {
      prompt: "How does Paragraph 3 specifically strengthen the main idea of 'Nature's Wetland Engineers'?",
      choices: [
        "It shifts the topic away from beavers to explain how farmers plant corn",
        "It adds evidence that beaver ponds benefit human communities and landscapes by slowing floods, filtering mud, and storing water for dry months",
        "It repeats the exact description of how beavers cut saplings with their teeth",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each section of 'Nature's Wetland Engineers' to the specific contribution it makes to the overall main idea.",
      pairs: [
        ["Paragraph 1 (Dams and ponds)", "Explains how beavers engineer ponds out of narrow streams"],
        ["Paragraph 2 (Salmon, frogs, herons)", "Shows how beaver ponds create thriving habitats for wildlife"],
        ["Paragraph 3 (Floods and droughts)", "Demonstrates how beaver wetlands filter runoff and buffer weather extremes"],
        ["Whole-text summary rule", "State the main idea and key details in order without personal opinion"],
      ],
    },
    check: {
      prompt: "Which option is the strongest objective summary of 'Nature's Wetland Engineers'?",
      choices: [
        "Beavers are my favorite forest animals because their teeth are awesome and herons look cool hunting by ponds.",
        "Beavers weave sticks and mud into dams across narrow streams using sharp teeth.",
        "Beavers build stream dams that form wetland ponds, creating shelter and hunting grounds for wildlife while helping control floods, filter water, and supply streams during droughts.",
      ],
      correct: 2,
    },
    reteach:
      "Picture a building with a roof and three sturdy pillars. First, write a six-word gist on a sticky strip for each paragraph—those are your three pillars (P1: Beavers build dams forming ponds; P2: Ponds shelter and feed wildlife; P3: Ponds reduce floods and store water). Next, lay a roof across ALL three strips by asking: 'What one big truth holds all three pillars together?' Finally, turn the roof plus the three pillars into two or three clear sentences in your own words, checking that no opinions like 'amazing' or 'my favorite' slipped in.",
    transfer: {
      setting: "Science magazine summary card",
      prompt: "A three-paragraph article on kelp forests covers: (1) giant kelp growing up to two feet per day in cold coastal waters, (2) sea otters, rockfish, and crabs sheltering among its blades, and (3) thick kelp fronds softening pounding ocean waves before they erode beaches. What is the inferred main idea?",
      choices: [
        "Cold coastal water is uncomfortable for human swimmers in winter",
        "Sea otters eat crabs only during afternoon low tides",
        "Fast-growing kelp forests shelter rich marine life and shield coastlines from wave erosion",
      ],
      correct: 2,
    },
    show: {
      prompt: "Why is 'Beavers have sharp chisel-like front teeth' NOT the main idea of 'Nature's Wetland Engineers'?",
      choices: [
        "Because the passage never mentions beavers' teeth at all",
        "Because it is only one narrow supporting detail from Paragraph 1 and leaves out the wildlife habitat and water-protection roles in Paragraphs 2 and 3",
        "Because main ideas can never mention an animal's name",
      ],
      correct: 1,
      rubric: {
        what: "inferring an informational text's main idea across multiple sections, explaining how key details support it, and summarizing objectively",
        notYet: "Picks one narrow detail from a single sentence or inserts personal opinions instead of synthesizing the whole passage.",
        partly: "States a broad topic or links details from two paragraphs and needs one prompt to pull all sections into an objective summary.",
        yes: "Infers an accurate whole-text main idea, explains what details from different sections contribute, and writes a brief, opinion-free summary.",
      },
    },
  },

  "ccss.ela.4.ri.3": {
    materials: "What-and-Why cause-link cards, bridge-mechanics diagram strip, and text-evidence highlighter",
    stimulus:
      "Why Suspension Bridges Stand Strong in High Winds\nSuspension bridges span wide bays where building stone piers in deep water is nearly impossible. Engineers first erect two towering steel or concrete pylons and drape massive braided steel cables over their tops, anchoring both ends deep inside heavy concrete blocks on shore. Vertical suspender ropes hang from those main cables to carry the weight of the roadway deck below, transferring traffic loads upward to the towers and safely into bedrock. Because strong gusts can twist a solid road deck, modern engineers also build open steel trusses beneath the lanes so wind passes straight through instead of pushing the deck sideways.",
    teach:
      "Reading science, history, and technical texts closely means explaining BOTH what happens and WHY it happens, anchored strictly in what the text states. Look at 'Why Suspension Bridges Stand Strong in High Winds': if someone asks what carries the roadway's weight, the passage explains the exact chain—vertical suspender ropes lift the load to the main braided cables, which pass over the towers and pull against deep concrete anchor blocks on shore. If someone asks why engineers add open steel trusses underneath, the text states the exact cause: wind flows straight through the open gaps instead of twisting a solid deck. Never invent a guess when the text already hands you the real mechanism.",
    guided: {
      prompt: "According to 'Why Suspension Bridges Stand Strong in High Winds', WHY do engineers build open steel trusses beneath the roadway lanes?",
      choices: [
        "To hang colorful holiday banners over the bay",
        "To make the bridge deck twice as heavy so it sinks into the mud",
        "To let strong wind pass through the openings instead of twisting the deck",
      ],
      correct: 2,
      hint: "Look closely at the final sentence starting with 'Because strong gusts...'.",
    },
    practice: {
      prompt: "Based strictly on the passage, why do engineers choose a suspension bridge design across wide, deep bays in the first place?",
      choices: [
        "Because building rows of stone piers directly in deep bay water is nearly impossible",
        "Because braided steel cables cost less than wooden footbridges in parks",
        "Because boats are forbidden to pass beneath stone arches",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural feature in 'Why Suspension Bridges Stand Strong in High Winds' to the exact job the text says it performs.",
      pairs: [
        ["Vertical suspender ropes", "Carry the roadway deck's weight up to the main cables"],
        ["Deep concrete anchor blocks on shore", "Hold the ends of the braided main cables firmly in place"],
        ["Towering steel or concrete pylons", "Support the main cables and transfer loads down to bedrock"],
        ["Open steel trusses beneath the lanes", "Allow gusts to pass through so wind does not twist the deck"],
      ],
    },
    check: {
      prompt: "A student claims, 'Engineers use suspension bridges mostly because drivers enjoy looking at tall towers.' How should you evaluate that explanation using the text?",
      choices: [
        "Accept it because the passage praises the towers' painted color",
        "Reject it as an unsupported guess; the passage explains the design solves deep-water spans and carries heavy loads safely",
        "Accept it because the final sentence mentions tourist photographs",
      ],
      correct: 1,
    },
    reteach:
      "Draw a simple two-box chain on your desk: Box 1 is 'WHAT Happened / What Is Done', and Box 2 is 'WHY (Text Mechanism)'. Connect them with an arrow labeled 'because / so that'. Scan the text for cause words—'because', 'so', 'where', 'transferring'—and copy only the real facts the author gives. Then run the Guess Check: ask, 'Can I point my finger at the exact sentence proving this why?' If not, it is a guess rather than a text-based explanation.",
    transfer: {
      setting: "History reading seminar",
      prompt: "A history text explains: 'In 1860, Pony Express riders switched to fresh horses at relay stations spaced ten miles apart. Changing mounts kept horses from exhausting themselves and cut mail delivery between Missouri and California to ten days.' Which explanation accurately states WHAT happened and WHY from the text?",
      choices: [
        "Riders swapped horses every ten miles so fresh mounts avoided exhaustion and delivered mail across the route in ten days",
        "Riders stopped every ten miles solely because they wanted to draw maps of Missouri rivers",
        "Riders rode one horse the entire journey because relay stations lacked hay",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using 'Why Suspension Bridges Stand Strong in High Winds', trace what happens to the weight of trucks crossing the bridge deck and why the bridge stays standing.",
      choices: [
        "The deck floats on wooden barges until wind pushes the trucks across the bay",
        "Open steel trusses catch wind gusts and lift the trucks off the cables automatically",
        "Vertical suspender ropes transfer the deck's load to the braided main cables, which route force over the towers and into bedrock and shore anchors",
      ],
      correct: 2,
      rubric: {
        what: "explaining what happened and why in science, history, or technical texts using explicit textual evidence while rejecting unsupported guesses",
        notYet: "Gives a personal guess or names only what happened without connecting it to the text's stated reason or mechanism.",
        partly: "Explains either what happened or why from the text and needs one prompt to trace the full causal chain accurately.",
        yes: "Accurately explains both what occurred and why using specific stated details and distinguishes supported explanations from guesses.",
      },
    },
  },

  "ccss.ela.4.ri.4": {
    materials: "two-pocket vocabulary sort (General Academic vs. Domain-Specific), plain-language restatement strips, and earth-science passage cards",
    stimulus:
      "How a River Builds a Delta\nAs a fast mountain river rushes downhill, it scrapes loose sand, clay, and tiny pebbles—called sediment—from its rocky bed. When that river reaches a flat coastline and meets a calm sea, its flow abruptly slows down. Without strong energy to carry the load, the water drops its heavy particles in a process called deposition. Over centuries, these layers gradually accumulate into a fan-shaped landform known as a delta, steadily altering the shape of the shoreline.",
    teach:
      "Informational Grade 4 articles blend two essential kinds of vocabulary. Domain-specific words belong to a particular field of study—in earth science, 'sediment', 'deposition', and 'delta' name exact geologic materials and processes. General academic words—like 'abruptly', 'gradually', 'accumulate', and 'alter'—appear across science, history, and math whenever authors describe change. To prove you truly understand both kinds of words, work out each meaning from context and then restate the whole sentence in crisp, plain everyday English.",
    guided: {
      prompt: "In 'How a River Builds a Delta', what does the general academic word 'accumulate' mean in 'these layers gradually accumulate into a fan-shaped landform'?",
      choices: [
        "Wash away overnight during a single tide",
        "Build up or pile together slowly over time",
        "Freeze into solid glass sheets along the beach",
      ],
      correct: 1,
      hint: "Look at the words right around it: 'Over centuries, these layers gradually ... into a fan-shaped landform.'",
    },
    practice: {
      prompt: "In 'How a River Builds a Delta', what does the domain-specific earth-science term 'deposition' refer to?",
      choices: [
        "A mountain glacier melting into underground caves",
        "A storm wind blowing sea spray over cliffs",
        "A slowing river dropping the sand, clay, and pebbles it had been carrying",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each academic or earth-science term from 'How a River Builds a Delta' to its plain-language meaning.",
      pairs: [
        ["sediment (domain-specific)", "Loose sand, clay, and pebbles carried by water"],
        ["delta (domain-specific)", "Fan-shaped land built where a river meets calm water"],
        ["abruptly (general academic)", "Suddenly, with a sharp change"],
        ["altering (general academic)", "Changing the form or shape of something"],
      ],
    },
    check: {
      prompt: "Which plain-language sentence accurately restates: 'Over centuries, these layers gradually accumulate into a fan-shaped landform known as a delta, steadily altering the shape of the shoreline'?",
      choices: [
        "Over hundreds of years, dropped soil slowly piles up into a fan-shaped piece of land that keeps reshaping the coast",
        "In one afternoon, ocean waves carve deep tunnels beneath mountain rocks",
        "Fish dig narrow caves in dry clay whenever a river freezes over",
      ],
      correct: 0,
    },
    reteach:
      "When a science or social studies sentence feels dense, swap out the heavy words one at a time like replacing gears so you can see the plain-language machine underneath. Circle domain words ('sediment', 'deposition', 'delta') in green—their clues usually sit right beside dashes or phrases like 'called' or 'known as'. Underline general academic words ('abruptly', 'gradually', 'accumulate', 'alter') in blue and test a simpler substitute inside the sentence. If your plain-English rewrite keeps the exact science truth intact, you have mastered the vocabulary.",
    transfer: {
      setting: "Earth-science museum wall panel",
      prompt: "A geology display says: 'Repeated freeze-thaw cycles fracture granite boulders, steadily eroding steep cliff faces.' Which plain-language restatement accurately reflects the academic and science terms 'fracture' and 'eroding'?",
      choices: [
        "Freezing and thawing polish granite boulders into smooth mirrors without changing the cliff",
        "Freezing and thawing crack granite boulders apart and slowly wear away steep cliffs",
        "Freezing and thawing glue loose boulders together to build taller towers",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this Grade 4 science sentence: 'When a river's speed diminishes near the coast, sediment settles to the bottom, altering habitats for coastal marsh birds.' Using context, what do 'diminishes' and 'altering' mean, and what is the plain-English message?",
      choices: [
        "'Diminishes' means slows down or decreases, and 'altering' means changing—so slower water drops soil that reshapes marsh-bird homes",
        "'Diminishes' means speeds up wildly, and 'altering' means freezing—so rushing rivers turn marsh nests into ice",
        "'Diminishes' means disappears underground, and 'altering' means counting—so biologists count birds near dry caves",
      ],
      correct: 0,
      rubric: {
        what: "determining the contextual meaning of Grade 4 general academic and domain-specific words and restating ideas in plain language",
        notYet: "Leaves academic or domain terms unexplained or chooses a plain-language rewrite that reverses the text's factual meaning.",
        partly: "Defines either the domain-specific term or the general academic term accurately and needs one cue to restate the whole sentence clearly.",
        yes: "Accurately defines both domain-specific and general academic vocabulary from context and restates the sentence accurately in plain words.",
      },
    },
  },

  "ccss.ela.4.ri.5": {
    materials: "four text-structure blueprint mats (Chronology, Comparison, Cause-Effect, Problem-Solution), signal-word chips, and graphic frames",
    stimulus:
      "Cooling Hot City Streets\nSection 1 — Why Cities Run Hotter: Dark asphalt roads and tar rooftops absorb sunlight all afternoon. As a result, trapped heat radiates back into the air long after sunset, causing downtown neighborhoods to stay up to seven degrees warmer than nearby wooded suburbs.\nSection 2 — Smart Ways to Cool Down: To combat this dangerous urban heat problem, city planners are testing practical fixes. One effective solution is planting shade-tree corridors along sidewalks, while another answer is coating flat roofs with bright white paint that reflects sunlight away.",
    teach:
      "Informational authors build sections from four classic blueprints, and spotting the blueprint lets you map the ideas cleanly. Chronology orders events by time using dates and words like 'first', 'next', and 'finally'. Comparison highlights likenesses and differences with signals like 'similarly', 'however', and 'unlike'. Cause-Effect traces why something happens using 'as a result', 'because', and 'causing'—look at Section 1 of 'Cooling Hot City Streets', where dark asphalt absorbs sunlight and consequently raises city temperatures. Problem-Solution states a dilemma and then presents fixes using 'combat', 'problem', 'solution', and 'answer'—just like Section 2's shade trees and reflective roofs!",
    guided: {
      prompt: "Look closely at Section 1 ('Why Cities Run Hotter') of 'Cooling Hot City Streets'. Which overall text structure organizes Section 1, and which signal words prove it?",
      choices: [
        "Cause and effect, signaled by 'As a result' and 'causing'",
        "Chronology, signaled by a list of five historical centuries",
        "Problem and solution, signaled by shade trees and white roof paint",
      ],
      correct: 0,
      hint: "Notice how Section 1 explains WHY downtown air stays hotter rather than listing steps to fix it.",
    },
    practice: {
      prompt: "How does the text structure shift when the reader moves from Section 1 to Section 2 of 'Cooling Hot City Streets'?",
      choices: [
        "It shifts from a historical timeline to a side-by-side comparison of two trees",
        "It stays strictly in chronological order from morning to midnight",
        "It shifts from Cause-Effect (explaining why cities overheat) to Problem-Solution (offering shade trees and white roofs as fixes)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each informational snippet and signal clue to the text-structure blueprint it uses.",
      pairs: [
        ["'First in 1903..., next in 1927..., finally in 1969...'", "Chronology (time order)"],
        ["'Unlike deciduous oaks, evergreen pines keep needles all winter'", "Comparison (compare/contrast)"],
        ["'Because dark asphalt traps heat, as a result sidewalks stay hot'", "Cause and effect"],
        ["'To solve street overheating, planners added shade-tree corridors'", "Problem and solution"],
      ],
    },
    check: {
      prompt: "Which graphic organizer frame best maps the ideas inside Section 2 ('Smart Ways to Cool Down') of 'Cooling Hot City Streets'?",
      choices: [
        "A dated timeline running from 1800 to 2025",
        "A Problem box ('Urban heat') with arrows pointing to two Solution boxes ('Plant shade-tree corridors' and 'Paint flat roofs white')",
        "A Venn diagram comparing asphalt color to ocean depth",
      ],
      correct: 1,
    },
    reteach:
      "Lay out your four Blueprint Mats on the desk before reading a nonfiction section. Ask one quick diagnostic question: Does the author walk step by step through TIME? (Chronology -> Timeline frame.) Does the author put TWO subjects side by side to show alike/different? (Comparison -> Venn or T-chart frame.) Does the author explain WHY an event triggers an outcome? (Cause-Effect -> Arrow chain.) Or does the author name a TROUBLE and propose FIXES? (Problem-Solution -> Dilemma-to-Fix frame.) Circling two signal words confirms your blueprint every time.",
    transfer: {
      setting: "Social studies article analysis",
      prompt: "A paragraph in a geography magazine reads: 'Both the Nile and the Amazon carry vast volumes of freshwater across continents. However, the Nile flows northward through arid desert lands, whereas the Amazon winds eastward through dense tropical rainforest.' Which text structure and frame fit this paragraph?",
      choices: [
        "Problem-Solution mapped onto a dilemma-and-fix box",
        "Comparison mapped onto a two-column compare-and-contrast chart, signaled by 'Both', 'However', and 'whereas'",
        "Chronology mapped onto a sequence of numbered years",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this short history excerpt: 'In 1918, severe drought dried up prairie pastures across the valley. Soon afterward, winds lifted exposed topsoil into blinding dust clouds. By 1935, farmers began planting windbreak rows of trees to anchor the fields.' Which analysis accurately identifies its blueprint and explains why?",
      choices: [
        "Chronology woven with Cause-Effect/Solution: dates ('1918', 'Soon afterward', 'By 1935') track the sequence in time while showing how drought triggered dust clouds and tree windbreaks responded",
        "Pure Comparison: it puts two different tree species side by side without mentioning time or outcomes",
        "Pure Description: it lists only the colors of prairie barns without any events or order",
      ],
      correct: 0,
      rubric: {
        what: "identifying informational text structures (chronology, comparison, cause-effect, problem-solution), citing signal words, and matching an appropriate graphic frame",
        notYet: "Names a text structure that mismatches the passage's organization or overlooks clear signal words.",
        partly: "Identifies the text structure accurately and needs one cue to cite specific signal words or choose a fitting graphic frame.",
        yes: "Accurately names the text structure, cites explicit signal words, and maps the passage's ideas onto a matching graphic organizer frame.",
      },
    },
  },

  "ccss.ela.4.ri.6": {
    materials: "two-column Firsthand vs. Secondhand comparison chart, pronoun-and-source highlighter strips, and paired historical excerpt cards",
    stimulus:
      "Account A — Diary Entry, June 12, 1849 (Near Chimney Rock, Nebraska Territory):\n'My boots are stiff with alkali dust, and my shoulders ache from guiding the oxen past deep ruts. Just before dusk, we finally spotted the narrow clay spire of Chimney Rock glowing orange against the storm clouds. Everyone around our campfire cheered because it proved we had covered nearly five hundred miles from Missouri.'\nAccount B — History Textbook Excerpt ('Landmarks of the Oregon Trail'):\n'During the mid-1800s, hundreds of thousands of emigrants traveling west along the Oregon Trail used Chimney Rock as a key geographic milestone. Rising roughly 300 feet above the North Platte River valley, the erosion-carved spire signaled the transition from flat plains to steeper Rocky Mountain terrain.'",
    teach:
      "When two texts cover the same historical event or landmark, always ask: 'Was the author actually there, or did the author research it afterward?' Account A is a firsthand account—a diary written by someone living the journey, marked by first-person pronouns ('my', 'we', 'our') and vivid personal sensations like dusty boots, aching shoulders, and campfire cheers. Account B is a secondhand account—a history textbook written later by a researcher using third-person language ('emigrants'), broad statistics ('hundreds of thousands', 'roughly 300 feet'), and wide geographic context. Comparing both shows why historians need eyewitness voices for human experience AND secondhand overviews for big-picture facts.",
    guided: {
      prompt: "Look at Account A and Account B about Chimney Rock. Which clues prove that Account A is a firsthand account while Account B is a secondhand account?",
      choices: [
        "Account A is printed in a taller font while Account B uses shorter sentences",
        "Account A mentions Nebraska while Account B talks only about modern highways",
        "Account A uses 'my/we' and sensory eyewitness details from June 12, 1849, while Account B uses third-person research facts about hundreds of thousands of travelers",
      ],
      correct: 2,
      hint: "Check the pronouns, dates, and whether the author describes personal feelings or broad historical totals.",
    },
    practice: {
      prompt: "How does the FOCUS of Account A differ most sharply from the FOCUS of Account B?",
      choices: [
        "Account A focuses on mountain geology, while Account B focuses on a single camper's shoes",
        "Account A focuses on personal physical effort and emotional relief along the trail, while Account B focuses on the landmark's height, scale of migration, and changing terrain",
        "Both accounts focus exclusively on how to repair wooden wagon axles during snowstorms",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail or text feature into whether it belongs to a Firsthand Account or a Secondhand Account.",
      pairs: [
        ["'My shoulders ache from guiding the oxen past deep ruts'", "Firsthand account"],
        ["'Hundreds of thousands of emigrants traveled west in the mid-1800s'", "Secondhand account"],
        ["An astronaut's live audio journal recorded on the Moon", "Firsthand account"],
        ["An encyclopedia biography summarizing the 1969 Moon landing", "Secondhand account"],
      ],
    },
    check: {
      prompt: "Which piece of information can a reader learn ONLY from Account B (the secondhand textbook excerpt) and NOT from Account A (the diary)?",
      choices: [
        "That Chimney Rock rose roughly 300 feet above the North Platte River valley and marked the shift toward mountain terrain",
        "That the traveler's boots were stiff with alkali dust",
        "That the spire glowed orange before dusk near their campfire",
      ],
      correct: 0,
    },
    reteach:
      "Hold up two fingers to compare accounts on your desk. Finger 1 is FIRSTHAND (Eye-Witness): ask 'Did the writer see, hear, or live this moment directly?' Look for diaries, letters, interviews, speeches, and 'I/we' feelings. Finger 2 is SECONDHAND (Researcher): ask 'Did the writer study many sources afterward to give the big picture?' Look for textbooks, encyclopedias, timelines, and broad numbers. Putting both accounts side by side in a T-chart makes their differences in focus and facts impossible to miss.",
    transfer: {
      setting: "Local history museum archive",
      prompt: "A museum exhibit pairs a 1928 letter written by a young girl watching her town's first suspension bridge open with a 2024 plaque listing the bridge's steel weight and total construction cost. What distinct value does the 1928 letter add?",
      choices: [
        "It provides verified engineering blueprints from the year 2024",
        "It replaces the need to check any dates or bridge measurements",
        "It gives an eyewitness sense of the crowd's excitement and personal reactions on opening day",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare a firsthand letter from a 1906 earthquake survivor describing shaking dishes and helpful neighbors with a secondhand science article explaining tectonic fault lines and total city damage. Which statement compares BOTH their classification and their focus accurately?",
      choices: [
        "Both are firsthand accounts because both mention the year 1906 and buildings",
        "The survivor's letter is firsthand (focusing on immediate personal sights and community reactions), whereas the science article is secondhand (focusing on geologic causes and citywide measurements)",
        "The science article is firsthand because it uses exact numbers, whereas the survivor's letter is secondhand because it tells a story",
      ],
      correct: 1,
      rubric: {
        what: "classifying firsthand and secondhand accounts of the same event and comparing their differences in focus and information",
        notYet: "Mixes up firsthand and secondhand sources or claims both accounts provide the exact same facts and perspective.",
        partly: "Correctly classifies firsthand versus secondhand accounts and needs one prompt to cite concrete differences in focus or information.",
        yes: "Accurately classifies firsthand and secondhand accounts, justifies with source clues, and compares specific differences in focus and information.",
      },
    },
  },

  "ccss.ela.4.ri.7": {
    materials: "chart-and-text connector cards, transparent ruler for reading table rows, and migration map/timeline graphic",
    stimulus:
      "The Monarch Butterfly's Autumn Journey\nEvery fall, eastern North American monarch butterflies leave cooling northern meadows to fly southward toward high mountain fir forests in central Mexico, where cool winter temperatures help them conserve energy until spring. Along the route, monarchs pause on goldenrod and asters to sip nectar that fuels their long glide.\nMigration Checkpoint Table:\nMonth     | Checkpoint Region | Cumulative Distance | Avg. High Temp\nSeptember | Southern Ontario  | 0 miles             | 68°F\nOctober   | Central Texas     | 1,400 miles         | 78°F\nNovember  | Central Mexico    | 2,500 miles         | 62°F",
    teach:
      "In Grade 4 nonfiction, charts, tables, diagrams, and timelines are never mere decoration—they deliver exact quantitative or visual evidence that deepens the written words! Read the prose of 'The Monarch Butterfly's Autumn Journey' first: it explains WHY monarchs fly south and what flowers fuel them, yet it never prints a single mile count or month name. Now scan the Migration Checkpoint Table row by row: you immediately learn the journey runs from September to November, spans 2,500 total miles, covers 1,400 miles by October in Texas, and covers the remaining 1,100 miles from Texas to Mexico (2,500 minus 1,400 = 1,100). Combining text + chart gives you the full scientific story.",
    guided: {
      prompt: "Use the Migration Checkpoint Table to calculate how many miles monarch butterflies travel between the October checkpoint in Central Texas (1,400 miles) and the November destination in Central Mexico (2,500 miles).",
      choices: [
        "1,400 miles",
        "1,100 miles",
        "3,900 miles",
      ],
      correct: 1,
      hint: "Subtract the October cumulative distance (1,400 miles) from the November total (2,500 miles).",
    },
    practice: {
      prompt: "How does the Migration Checkpoint Table deepen a reader's understanding of the written paragraph in 'The Monarch Butterfly's Autumn Journey'?",
      choices: [
        "It adds exact months, checkpoint regions, mile distances, and temperatures that clarify the scale and timing of the 'long glide'",
        "It replaces the paragraph by explaining which species of spiders hunt monarchs",
        "It contradicts the paragraph by claiming monarchs stay in Ontario through November",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each visual or quantitative text feature to the exact type of understanding it adds to a written Grade 4 article.",
      pairs: [
        ["Migration Checkpoint Table", "Shows exact miles, months, and temperatures side by side"],
        ["Labeled wing-scale diagram", "Shows where physical parts sit and how they connect"],
        ["Historical timeline strip", "Shows the exact spacing and order of events across years"],
        ["Spoken audio weather briefing", "Highlights changing storm patterns and spoken emphasis"],
      ],
    },
    check: {
      prompt: "Look at the 'Avg. High Temp' column for November in Central Mexico (62°F) and connect it back to the written text. Which detail in the prose does that 62°F figure help confirm?",
      choices: [
        "That monarchs sip nectar exclusively from oak trees in Mexico",
        "That Ontario is warmer than Central Texas during October",
        "That cool mountain temperatures in central Mexico help monarchs conserve energy through winter",
      ],
      correct: 2,
    },
    reteach:
      "Treat every chart, diagram, or timeline like a partner sitting beside the paragraphs. Follow three calm steps: (1) Read the title and column headers first so you know what each row measures; (2) Trace across one row at a time with your ruler to pull exact facts or compare two numbers; (3) Bounce back to the written text and finish this sentence: 'This visual helps me understand the text better because it shows ____.' Linking the visual directly to the prose unlocks every quantitative question.",
    transfer: {
      setting: "Weather station data board",
      prompt: "A science article states that mountain snowpack melts into valley reservoirs each spring. Beside the article sits a bar graph showing reservoir storage jumping from 40% full in March to 85% full in June. What does the bar graph add to the written statement?",
      choices: [
        "Exact percentage numbers proving a 45-percentage-point rise in stored water between March and June",
        "A fictional diary describing a family fishing trip on the lake",
        "Proof that no snow falls anywhere in the mountains during winter",
      ],
      correct: 0,
    },
    show: {
      prompt: "Suppose an article explains that solar panels generate more electricity in sunny summer months than in cloudy winter months, and an accompanying chart shows 210 kilowatt-hours in July versus 80 kilowatt-hours in December. Which interpretation ties BOTH the chart and the text together accurately?",
      choices: [
        "The chart disagrees with the text because December produces more power than July",
        "The chart backs up the text with exact numbers showing July output is 130 kilowatt-hours higher than December output",
        "The chart proves solar panels stop working altogether once summer ends",
      ],
      correct: 1,
      rubric: {
        what: "interpreting information from charts, tables, diagrams, or timelines and explaining how it supports or extends the written text",
        notYet: "Reads the written text in isolation or misreads table rows/headers without connecting the visual data to the passage.",
        partly: "Extracts an accurate number or visual detail from the graphic and needs one cue to explain how it enriches the written text.",
        yes: "Accurately interprets visual or quantitative displays and clearly explains how that evidence strengthens or clarifies the accompanying text.",
      },
    },
  },

  "ccss.ela.4.ri.8": {
    materials: "Point-Reason-Evidence three-step cards, color-coded argument highlighters (Blue = Point, Yellow = Reason, Green = Evidence), and analysis strip",
    stimulus:
      "Plant Native Wildflowers on School Grounds\nEvery elementary school with open lawn space should replace at least one strip of mowed grass with a native wildflower garden. First, native flowers give struggling bees and butterflies dependable food and shelter. In a 2023 county park survey, plots planted with native milkweed and coneflowers attracted three times as many native pollinators as neighboring patches of mowed turf. Second, native prairie plants cut water waste and maintenance work. Because their roots reach four to six feet underground, established native beds survive dry weeks without daily sprinklers, reducing school summer watering use by nearly half.",
    teach:
      "When an author makes an argument in an informational text, they stack three distinct layers—and strong Grade 4 readers never confuse a reason with the evidence proving it! The Point (claim) is what the author wants readers to accept: schools should replace a strip of lawn with native wildflowers. A Reason explains WHY that point makes sense ('native flowers give struggling bees and butterflies dependable food and shelter'). Evidence supplies the concrete proof—a survey count, study, measurement, or verified example ('the 2023 county park survey found three times as many native pollinators on native plots as on mowed turf'). Explaining HOW each piece of evidence backs its specific reason lets you evaluate any argument sharply.",
    guided: {
      prompt: "In 'Plant Native Wildflowers on School Grounds', the author gives the reason that native plants 'cut water waste and maintenance work.' Which specific piece of EVIDENCE backs up that exact reason?",
      choices: [
        "Deep roots four to six feet underground survive dry weeks without daily sprinklers, cutting school summer watering by nearly half",
        "Every elementary school in the county has an indoor gymnasium",
        "The 2023 park survey counted three times as many butterflies on milkweed",
      ],
      correct: 0,
      hint: "Look at the sentence immediately following 'cut water waste and maintenance work' for measurements about water.",
    },
    practice: {
      prompt: "In the passage, what is the exact difference between 'native flowers give struggling bees and butterflies dependable food' and 'a 2023 county park survey counted three times as many native pollinators on milkweed plots'?",
      choices: [
        "Both sentences are unrelated background stories about mowing machines",
        "The survey count is the main point, and feeding bees is an irrelevant opinion",
        "The first statement is the author's REASON explaining why, and the 2023 survey count is the concrete EVIDENCE proving that reason",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each line from 'Plant Native Wildflowers on School Grounds' as the Author's Point, a Supporting Reason, or Concrete Evidence.",
      pairs: [
        ["Schools should replace a strip of mowed lawn with native wildflowers", "Author's point (claim)"],
        ["Native flowers give struggling pollinators dependable food and shelter", "Supporting reason"],
        ["2023 survey counted 3x as many pollinators on native milkweed as turf", "Concrete evidence"],
        ["Deep 4–6 ft roots cut school summer watering use by nearly half", "Concrete evidence"],
      ],
    },
    check: {
      prompt: "How does citing the 2023 county park survey strengthen the author's first point?",
      choices: [
        "It shows the author personally dislikes green grass in city parks",
        "It supplies a real measured comparison showing native wildflowers genuinely draw far more pollinators than plain grass",
        "It proves wildflowers grow only inside glass greenhouses",
      ],
      correct: 1,
    },
    reteach:
      "Color-code any persuasive or explanatory text with three highlighters before answering. Blue marks the POINT—the big claim the writer is defending. Yellow marks each REASON—the general 'because' statement explaining why. Green marks the EVIDENCE—hard numbers, dates, surveys, or real examples that PROVE the yellow reason is true! If someone hands you a yellow reason with zero green proof beside it, you can immediately tell where the argument still needs solid evidence.",
    transfer: {
      setting: "School council proposal review",
      prompt: "A student writes: 'Our school should add a covered bike rack near the side entrance. A covered rack protects students' bikes from rain and rust. Last October, fourteen students had to ride home with soaked seats and squeaky rusted chains after an afternoon downpour.' How does the final sentence function in the argument?",
      choices: [
        "It introduces a brand-new point arguing against riding bicycles to school",
        "It repeats the word 'entrance' without offering any factual support",
        "It serves as specific evidence backing up the reason that a covered rack protects bikes from rain and rust",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short editorial: 'Public libraries should stay open on Sunday afternoons. Working families often have free time together only on weekends. According to neighboring Oakview Library, Sunday visits grew by 40 percent during its first six months of weekend hours.' Which analysis accurately explains how the author supports their point?",
      choices: [
        "The author backs the point (open Sundays) with a reason (families have weekend time together) and proves it with concrete evidence (Oakview Library's 40 percent jump in Sunday visits)",
        "The author provides two opinions with zero measured evidence anywhere in the paragraph",
        "Oakview Library's 40 percent figure is the author's main point, and weekend family time is an unrelated story",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing an author's point, reasons, and evidence and explaining how specific evidence supports particular points",
        notYet: "Treats a point, a reason, and factual evidence as interchangeable or cites an unrelated detail to back a claim.",
        partly: "Identifies the author's point and a piece of evidence accurately and needs one prompt to separate the reason from the evidence.",
        yes: "Clearly distinguishes point, reason, and evidence in the same passage and explains how specific evidence strengthens a particular point.",
      },
    },
  },

  "ccss.ela.4.ri.9": {
    materials: "two-source synthesis matrix (Text A Only, Text B Only, Shared/Reconciled), color-coded sticky notes, and presentation planning card",
    stimulus:
      "Text A — 'Masters of Disguise': The Giant Pacific Octopus lives in chilly North Pacific tidepools and reefs. Special pigment cells called chromatophores let it shift color and skin texture in seconds to blend into kelp or barnacle-covered rock. Its boneless body squeezes through narrow crevices, and a typical adult reaches an arm span of about 14 feet.\nText B — 'Clever Den Builders': Marine biologists rank the Giant Pacific Octopus among the smartest invertebrates. In wild reefs, it collects clam shells and flat stones to stack protective walls across the mouth of its den; in aquarium observations, octopuses have unscrewed jar lids to reach crabs inside. While average adults measure around 14 feet across, particularly large adults can stretch up to 16 feet from arm tip to arm tip.",
    teach:
      "One article rarely tells you everything worth knowing about a topic—so Grade 4 researchers merge information from two texts into one unified, knowledgeable account! Look at Text A and Text B on the Giant Pacific Octopus: Text A contributes physical survival adaptations (chromatophores for camouflage, boneless squeezing through rock crevices), while Text B contributes intelligence and behavior (building shell den walls, unscrewing aquarium jar lids). Notice also how to reconcile a small difference: Text A mentions a typical 14-foot arm span, whereas Text B adds that especially large adults can reach 16 feet—they do NOT actually contradict each other once you notice 'typical' versus 'particularly large'!",
    guided: {
      prompt: "Suppose you are preparing a short class presentation on how Giant Pacific Octopuses stay safe and solve problems. Which combined statement accurately merges key facts from BOTH Text A and Text B?",
      choices: [
        "Giant Pacific Octopuses live in tropical deserts and weave silk nests in tall pine trees",
        "Giant Pacific Octopuses protect themselves using color-shifting chromatophores and narrow rock crevices (Text A), while showing intelligence by stacking shell den walls and unscrewing jar lids (Text B)",
        "Giant Pacific Octopuses only live inside glass aquariums and never camouflage in wild kelp",
      ],
      correct: 1,
      hint: "Look for a choice that pulls one solid contribution from Text A AND one solid contribution from Text B.",
    },
    practice: {
      prompt: "Text A says a typical Giant Pacific Octopus has an arm span of about 14 feet, while Text B mentions arm spans stretching up to 16 feet. How should a researcher reconcile those two numbers accurately?",
      choices: [
        "Decide Text A must be completely untrue and erase all facts from it",
        "Add 14 and 16 together to claim every octopus measures 30 feet wide",
        "Explain that typical adults span about 14 feet, while unusually large individuals can reach up to 16 feet",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Track which source contributed each piece of knowledge about the Giant Pacific Octopus.",
      pairs: [
        ["Pigment cells called chromatophores shift skin color", "Text A only"],
        ["Unscrewing aquarium jar lids to reach crabs inside", "Text B only"],
        ["Stacking clam shells and flat stones across a den opening", "Text B only"],
        ["Typical adult arm span measures about 14 feet", "Both Text A and Text B"],
      ],
    },
    check: {
      prompt: "Why is merging facts from BOTH Text A and Text B better for a Grade 4 report than relying solely on Text A?",
      choices: [
        "Because Text A explains camouflage and flexibility, while Text B adds problem-solving intelligence and den building for a fuller picture",
        "Because Text A has zero facts about the Giant Pacific Octopus's body",
        "Because copying one sentence twice makes a report longer without adding new knowledge",
      ],
      correct: 0,
    },
    reteach:
      "Set up a three-column Synthesis Matrix before writing or speaking from two texts. Column 1 holds unique facts from Text A (marked with green dots); Column 2 holds unique facts from Text B (marked with blue dots); Column 3 holds shared facts and any detail that needs reconciling—like 'typical 14 ft' vs. 'large adult up to 16 ft'. When you combine columns into your own paragraph, weave green and blue ideas smoothly by subtopic instead of listing two separate summaries back to back.",
    transfer: {
      setting: "Science wildlife poster team",
      prompt: "Article 1 reports that barn owls hunt silently thanks to fringed wing feathers that muffle air sound. Article 2 explains that barn owls locate mice in pitch darkness using asymmetrical ear openings and eat up to 1,000 rodents a year. Which sentence best integrates BOTH articles?",
      choices: [
        "Barn owls have loud feathers that scare away mice during bright noon daylight",
        "Barn owls pair silent fringed wing feathers with asymmetrical night hearing to hunt up to 1,000 rodents annually",
        "Article 1 talks about owls, while Article 2 talks only about how farmers build red wooden barns",
      ],
      correct: 1,
    },
    show: {
      prompt: "You read two short texts on honeybees: Source 1 describes how scout bees perform a figure-eight waggle dance indicating flower direction and notes most foraging flights stay within 2 miles of the hive; Source 2 describes how bees pack pollen into leg baskets to feed larvae and notes bees may fly up to 5 miles when nearby flowers are scarce. Which merged account integrates both sources AND reconciles the distance detail?",
      choices: [
        "Honeybees dance inside flowers and never travel farther than 2 miles under any condition",
        "Source 1 and Source 2 contradict each other completely, so neither text can be used in a report",
        "Honeybees share flower locations through waggle dances and carry pollen in leg baskets for larvae, usually foraging within 2 miles but stretching up to 5 miles if local blooms are scarce",
      ],
      correct: 2,
      rubric: {
        what: "integrating information from two texts on the same topic into one cohesive account while tracking contributions and reconciling differing details",
        notYet: "Draws facts from only one text or leaves a differing detail unexplained as a contradiction.",
        partly: "Combines details from both texts accurately and needs one cue to reconcile a slightly differing measurement or nuance.",
        yes: "Smoothly integrates key facts from both sources into one knowledgeable account, tracks each text's contribution, and reconciles differing details accurately.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (8 skills)
  // =========================================================================

  "ccss.ela.4.rl.1": {
    materials: "two-column Story Evidence bookmark (Explicit Story Line vs. Between-the-Lines Inference), sticky flags, and character-clue cards",
    stimulus:
      "The Missing Blueprint\nJonah arrived in the school gymnasium twenty minutes before the science fair opened. While taping his volcano chart to Table 4, he noticed a crumpled corner of green graph paper peeking from under the folded bleachers. Nearby at Table 7, Priya paced back and forth with empty hands, checking her wristwatch and rubbing her flushed cheeks as she peered down the empty hallway. Jonah crouched, pulled a rolled cardboard poster tube from beneath the bench, checked the neatly printed name on the label, and walked straight toward Table 7 with a relieved smile.",
    teach:
      "Authors of Grade 4 stories rarely announce every feeling or plot link out loud—they plant vivid actions and objects so readers can read both ON the lines and BETWEEN the lines! What the story states explicitly is printed directly: Jonah arrived twenty minutes early, spotted green graph paper under the bleachers, and pulled out a labeled cardboard poster tube. What you infer—reading between the lines—connects those clues: Priya's pacing, empty hands, flushed cheeks, and hallway glances show she is anxiously searching for her missing science-fair display, and Jonah's smile after reading the label proves the tube belongs to Priya! Always point to the exact textual details that make your inference solid.",
    guided: {
      prompt: "In 'The Missing Blueprint', the narrator never says 'Priya lost her science-fair poster.' Which set of explicit story details best supports that inference?",
      choices: [
        "Jonah brought tape for his volcano chart twenty minutes early",
        "The folded bleachers were painted dark green along the gymnasium wall",
        "Priya stood at Table 7 with empty hands, pacing nervously with flushed cheeks while peering down the hallway, and Jonah smiled after reading the lost tube's label and headed straight to her",
      ],
      correct: 2,
      hint: "Look closely at Priya's actions at Table 7 and what Jonah did right after reading the label.",
    },
    practice: {
      prompt: "Which statement about 'The Missing Blueprint' is explicitly stated in the story rather than inferred?",
      choices: [
        "Jonah arrived in the school gymnasium twenty minutes before the science fair opened",
        "Priya accidentally dropped her poster tube while talking to her sister on the bus",
        "Jonah won the first-place blue ribbon for his volcano display",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each statement about 'The Missing Blueprint' into Explicit Story Detail, Text-Supported Inference, or Unsupported Guess.",
      pairs: [
        ["Jonah taped his volcano chart to Table 4", "Explicit story detail"],
        ["Priya feels anxious because her display is missing", "Text-supported inference"],
        ["The poster tube under the bleachers belongs to Priya", "Text-supported inference"],
        ["Jonah hid Priya's tube under the bench on purpose", "Unsupported guess"],
      ],
    },
    check: {
      prompt: "Why can a reader reasonably infer that Jonah is a considerate classmate in 'The Missing Blueprint'?",
      choices: [
        "Because he ignores Table 7 and refuses to bend down near the bleachers",
        "Because he notices Priya's distress, checks the lost tube's label, and walks directly over to return it with a relieved smile",
        "Because he arrived at school late after judging had already ended",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Camera vs. Detective' test whenever you read literature. Ask first: 'What did the camera directly record?' Those are explicit details—Priya's empty hands, pacing steps, and Jonah pulling out a labeled tube. Ask second: 'What does the detective figure out from those clues?' Combine two camera clues with real-life understanding of people to draw an inference—like Priya worrying over a missing project. If you cannot point to real camera clues in the text, set that guess aside.",
    transfer: {
      setting: "Evening novel-reading club",
      prompt: "In a chapter book, Leo stares at the untouched violin case beside his closet, sighs when his mom asks about Thursday's audition, and quietly pushes the sheet music under his pillow. Which inference is backed by those details?",
      choices: [
        "Leo feels reluctant or nervous about preparing for Thursday's violin audition",
        "Leo broke every string on his violin while playing soccer outdoors",
        "Leo cannot wait to volunteer to perform first at Thursday's audition",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this short scene: 'When the rain lashed the cabin windows, Aunt Clara set three extra mugs of cocoa on the hearth, laid dry wool blankets across the chairs, and switched on the porch lantern as headlights bumped up the gravel lane.' Which choice pairs an explicit detail with a strongly supported inference?",
      choices: [
        "Explicit: The cabin sits in a dry desert; Inference: Aunt Clara dislikes visitors",
        "Explicit: Aunt Clara prepared three mugs of cocoa, dry wool blankets, and switched on the porch lantern; Inference: She is warmly welcoming guests arriving out of the storm",
        "Explicit: The guests arrived on bicycles; Inference: Aunt Clara forgot to brew cocoa",
      ],
      correct: 1,
      rubric: {
        what: "citing specific story details to explain explicit statements and justify text-based inferences in Grade 4 literature",
        notYet: "Invents character motives or events not hinted at in the story without citing explicit clues.",
        partly: "Draws a plausible inference or cites one detail accurately and needs a cue to link the inference directly to specific story evidence.",
        yes: "Distinguishes explicit story facts from inferences and cites concrete textual details and examples to justify both.",
      },
    },
  },

  "ccss.ela.4.rl.10": {
    materials: "character-and-subplot map (Main Plot Track + Subplot Track), chapter sticky tabs, and self-paced reading bookmark",
    stimulus:
      "Chapter 4: The Ferry Wharf\nGray squall clouds piled above the harbor as Captain Sal shouted orders from the pilothouse of the ferry 'Sea Wren'. 'Elena, double-check the bow latches before the wind shifts!' he called. Elena sprinted along the wet deck securing every iron pin, glad her grandfather trusted her with real crew work. Meanwhile, at the stern rail, deckhand Toby looped the heavy hemp dock lines while quietly scanning every coil of rope—for twenty minutes he had been hunting for the brass pocket compass Elena had dropped during morning loading, hoping to slip it back into her locker before she ever noticed it was gone.",
    teach:
      "Grades 4–5 literature asks you to read longer, richer stories, plays, and poems at your own pace while keeping track of multiple characters and woven plotlines. Look at 'Chapter 4: The Ferry Wharf': three characters share one busy scene—Captain Sal directing safety from the pilothouse, Elena proving her reliability on the bow latches, and deckhand Toby handling the stern ropes. Notice how TWO threads run at the exact same time: the Main Plot (securing the ferry 'Sea Wren' ahead of an incoming harbor squall) and a quiet Subplot (Toby discreetly searching for Elena's lost brass compass). Mapping both tracks keeps longer chapters clear even when characters have separate goals.",
    guided: {
      prompt: "In 'Chapter 4: The Ferry Wharf', what are the two parallel plot threads happening aboard the 'Sea Wren' at the same time?",
      choices: [
        "Main plot: Securing the ferry before a coastal squall hits; Subplot: Toby quietly searching for Elena's dropped brass compass",
        "Main plot: Painting the ferry yellow for a parade; Subplot: Captain Sal baking bread in the kitchen",
        "Main plot: Elena learning to swim across the bay; Subplot: Toby leaving the harbor on a train",
      ],
      correct: 0,
      hint: "Watch what Captain Sal and Elena are urgently doing for the ship, then look at what Toby is quietly hunting for at the stern.",
    },
    practice: {
      prompt: "Based on 'Chapter 4: The Ferry Wharf', how do Elena's motivation and Toby's motivation differ during this scene?",
      choices: [
        "Elena wants to hide the dock ropes, while Toby wants to steer the boat out into the storm",
        "Elena wants to prove she deserves her grandfather's trust as crew, while Toby wants to rescue her lost compass kindly before she worries",
        "Both Elena and Toby are trying to leave the ferry before Captain Sal notices",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Map each character and story thread from 'Chapter 4: The Ferry Wharf' onto its role in the chapter.",
      pairs: [
        ["Captain Sal", "Directs storm safety from the pilothouse"],
        ["Elena", "Secures bow latches to earn her grandfather's trust"],
        ["Toby", "Ties stern lines while searching quietly for a lost compass"],
        ["Incoming gray harbor squall", "Drives the main plot's urgent preparation"],
      ],
    },
    check: {
      prompt: "Why is keeping a simple character-and-subplot map especially useful when reading a full Grades 4–5 chapter book independently?",
      choices: [
        "It lets you skip every chapter where more than one character speaks",
        "It replaces reading the actual sentences of the novel",
        "It helps you track multiple characters' separate goals and see where a subplot later reconnects to the main plot",
      ],
      correct: 2,
    },
    reteach:
      "When a longer Grade 4–5 story juggles three or more characters, lay a two-track train map beside your book. On the Top Track, jot one line for the Main Problem everyone faces (here: securing the ferry before the squall). On the Bottom Track, jot any side mystery or personal goal (here: Toby secretly hunting for Elena's compass). Checking both tracks at the end of each chapter—at your own comfortable pace—helps you enjoy complex books without losing a single detail.",
    transfer: {
      setting: "Independent chapter-book club",
      prompt: "Midway through a Grades 4–5 adventure novel, the main plot follows three siblings crossing a snowy mountain pass to deliver medicine, while a subplot follows the youngest sibling secretly nursing an injured owl tucked inside her satchel. When the owl's sudden hoot warns the siblings of thin ice ahead, what has happened structurally?",
      choices: [
        "The author accidentally forgot the main mountain-pass storyline",
        "The owl subplot became completely unrelated to the rest of the novel",
        "The subplot intersected with the main plot, helping resolve a key danger in the main journey",
      ],
      correct: 2,
    },
    show: {
      prompt: "Imagine Chapter 5 of 'The Ferry Wharf' begins with the squall tearing loose a canvas tarp and revealing Elena's shiny brass compass wedged near the rail while Toby shouts over the wind. Which retelling accurately synthesizes BOTH the main plot and subplot from Chapter 4 into Chapter 5?",
      choices: [
        "While the crew handles the harbor squall aboard Captain Sal's ferry (main plot), Toby's quiet hunt for Elena's dropped compass finally pays off when the wind uncovers it near the rail (subplot)",
        "Captain Sal sells the ferry to Toby so Elena can move away from the harbor permanently",
        "The squall disappears immediately because Elena checked the bow latches twice",
      ],
      correct: 0,
      rubric: {
        what: "comprehending Grades 4–5 literature at a self-paced rhythm while tracking multiple characters and connecting a main plot with a subplot",
        notYet: "Recalls only one isolated character action and loses track of other characters or the parallel subplot.",
        partly: "Tracks the main plot accurately and needs one visual map prompt to trace how a second character's subplot develops alongside it.",
        yes: "Independently tracks multiple characters, distinguishes main plot from subplot, and synthesizes both clearly in a retelling or story map.",
      },
    },
  },

  "ccss.ela.4.rl.2": {
    materials: "Theme-Tree graphic organizer (Roots = Key Story Details, Trunk = Character Change, Canopy = Universal Theme) and objective summary checklist",
    stimulus:
      "The Spare Violin\nFor three weeks before the autumn orchestra concert, Marcus practiced alone behind closed doors, refusing to share his tempo notes because he wanted to outshine every other fourth-grade violinist. On the evening of the performance, he tightened his tuning peg too aggressively and snapped the wooden bridge right off his instrument. Seated frozen on the backstage bench with nothing to play, Marcus looked up to see quiet classmate Sofia holding out her spare practice violin and a fresh rosin block. 'We sound stronger when the whole section plays together,' she said, helping him tune quickly before the curtain rose. After their rich duet drew warm applause, Marcus invited Sofia to rehearse beside him every Tuesday.",
    teach:
      "Two cornerstone Grade 4 literature skills travel side by side: lifting a universal theme out of story details and writing a crisp, objective summary. Remember that a TOPIC is just one word—like 'music' or 'teamwork'—whereas a THEME is the full life message the story shows through its events and character change: here, generosity and cooperation achieve far more than selfish rivalry. Notice the roots of that theme: Marcus isolates himself to outshine peers, suffers a setback when his bridge snaps, receives Sofia's generous help, and changes by choosing to rehearse together afterward. A strong summary then recounts beginning, turning point, and ending briefly in order—with NO opinions ('best story ever') and NO copied lines.",
    guided: {
      prompt: "Look at how Marcus changes from the start to the end of 'The Spare Violin'. Which statement best expresses a universal THEME of the story?",
      choices: [
        "Violins have wooden bridges and tuning pegs",
        "Generosity and teamwork create stronger results than trying to outshine others alone",
        "Marcus forgot to bring extra rosin to the autumn concert",
      ],
      correct: 1,
      hint: "Remember a theme is a complete lesson about life that applies beyond just this one concert.",
    },
    practice: {
      prompt: "Which summary of 'The Spare Violin' is brief, accurate, in chronological order, and completely free of personal opinions?",
      choices: [
        "Wanting to outshine his classmates, Marcus practiced alone until he broke his violin right before the concert; classmate Sofia kindly lent him her spare instrument and helped him tune, and after a successful duet Marcus began rehearsing with her regularly.",
        "I loved how super nice Sofia was in this awesome story about an orchestra concert where Marcus made a silly mistake with his peg.",
        "Sofia gave Marcus a spare violin on Tuesday afternoon, and then three weeks earlier Marcus played a solo song without any mistakes.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each story element from 'The Spare Violin' to its exact role in building the theme and summary.",
      pairs: [
        ["Marcus refuses to share notes so he can outshine others", "Beginning conflict (selfish rivalry)"],
        ["Marcus snaps his violin bridge before the concert", "Turning point (crisis)"],
        ["Sofia lends her spare violin and helps him tune", "Key detail growing the theme of generosity"],
        ["Marcus invites Sofia to rehearse together every Tuesday", "Resolution proving character growth"],
      ],
    },
    check: {
      prompt: "Why is 'Teamwork' by itself NOT a complete Grade 4 theme statement for 'The Spare Violin'?",
      choices: [
        "Because 'teamwork' is a spell-check error that is not in the dictionary",
        "Because the orchestra in the story has only one player",
        "Because 'teamwork' is only a one-word topic; a theme states the full message the story teaches about teamwork",
      ],
      correct: 2,
    },
    reteach:
      "Grow a Theme Tree on your mat so you never mix up topic, detail, and theme. In the Roots, write three concrete events in order (1. Marcus isolates himself; 2. His bridge snaps and Sofia shares her spare violin; 3. They play a strong duet and practice together). In the Trunk, ask: 'What lesson did the character learn?' In the Canopy, peel off the character names to make a universal life sentence—'Cooperation and kindness accomplish more than selfish competition.' Then retell just your three Root boxes in your own neutral words for a spotless summary!",
    transfer: {
      setting: "Drama script reading circle",
      prompt: "In a short play, two rival gardeners guard their secret watering tricks during a dry summer until blight strikes both plots; only by pooling their knowledge of shade cloth and compost do both gardens recover. Which theme grows directly from those play details?",
      choices: [
        "Tomatoes require shade cloth every August",
        "Sharing knowledge during hard times helps everyone succeed together",
        "Gardeners should never speak to their neighbors about weather",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this short poem: 'The oak stood stiff against the gale / And snapped its proudest limb in two; / The willow bowed beneath the storm / And rose unbroken toward the blue.' Which choice states BOTH a text-rooted theme AND a clean objective summary?",
      choices: [
        "Theme: Trees grow near blue rivers; Summary: The poem is really pretty because I like willow trees better than oaks",
        "Theme: Storms never harm oak trees; Summary: Both trees refused to bend and broke during the windstorm",
        "Theme: Flexibility helps you endure hardship better than rigid pride; Summary: During a strong windstorm, a stiff oak breaks a branch while a bending willow survives intact",
      ],
      correct: 2,
      rubric: {
        what: "determining a text-supported theme from story, drama, or poem details and writing a concise, ordered, opinion-free summary",
        notYet: "Gives a one-word topic or a retelling packed with personal opinions or out-of-order events.",
        partly: "Identifies a fitting theme or a chronological summary accurately and needs one prompt to cite the specific details that grow the theme.",
        yes: "States a universal theme anchored in concrete textual details and delivers a brief, sequential, opinion-free summary in their own words.",
      },
    },
  },

  "ccss.ela.4.rl.4": {
    materials: "mythological-allusion clue cards (Hercules, Achilles, King Midas, Pandora, Odysseus), context highlighter, and meaning-bridge mat",
    stimulus:
      "Clearing Maple Lane\nAfter a three-foot blizzard buried Maple Lane overnight, digging out elderly Mr. Okafor's long driveway looked like a Herculean task. Even so, four neighbors showed up at dawn with steel shovels. Tessa seemed to have the Midas touch with our finicky old snowblower—one turn of her wrench brought the engine roaring back to life. Our only Achilles' heel was the narrow ice-slick gate latch, which kept jamming until Mr. Okafor poured warm saltwater along the hinges.",
    teach:
      "Grade 4 stories and articles often weave in vivid words and phrases that echo famous Greek myths—called mythological allusions! Instead of writing a long explanation, an author borrows a whole story in one or two words. Calling the buried driveway a 'Herculean task' nods to Hercules, the mythical hero famous for twelve impossibly difficult labors—so you immediately know the shoveling demanded tremendous strength and effort. Saying Tessa has 'the Midas touch' echoes King Midas turning everything he touched to gold—showing she succeeds effortlessly at fixing things. Calling the frozen latch their 'Achilles' heel' points to the hero Achilles' single vulnerable spot—signaling their one weak point.",
    guided: {
      prompt: "In 'Clearing Maple Lane', why does the narrator call clearing the three-foot snowdrift a 'Herculean task'?",
      choices: [
        "Because clearing such deep snow demanded massive strength and effort, echoing the legendary twelve labors of Hercules",
        "Because Mr. Okafor moved to Maple Lane from ancient Greece last winter",
        "Because shoveling took less than thirty seconds with a plastic spoon",
      ],
      correct: 0,
      hint: "Think about what Hercules is famous for in Greek mythology and compare that to a three-foot blizzard.",
    },
    practice: {
      prompt: "In 'Clearing Maple Lane', what does the allusion 'Our only Achilles' heel was the narrow ice-slick gate latch' communicate to the reader?",
      choices: [
        "The gate latch was shaped like a bronze sandal",
        "Everyone hurt their ankles stepping over the mailbox",
        "The jamming gate latch was the one vulnerable weak spot in an otherwise smooth cleanup",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mythological word or allusion to the myth echo and contextual meaning it adds to a Grade 4 text.",
      pairs: [
        ["Herculean (Hercules' twelve labors)", "Requiring extraordinary strength or huge effort"],
        ["Achilles' heel (Achilles' lone weak spot)", "A single vulnerability despite overall strength"],
        ["Midas touch (King Midas's golden touch)", "A knack for making every effort succeed smoothly"],
        ["An odyssey (Odysseus's ten-year voyage)", "A long, eventful journey full of obstacles"],
      ],
    },
    check: {
      prompt: "When a character warns, 'Opening that unmarked closet could turn into Pandora's box', what meaning does the myth of Pandora add to the scene?",
      choices: [
        "The closet contains a shiny jewelry box filled with birthday ribbons",
        "Opening it may unleash a chain of unexpected problems that are hard to put back",
        "The closet stays permanently locked until someone sings a lullaby",
      ],
      correct: 1,
    },
    reteach:
      "Every mythological allusion works like a shortcut bridge with two sides. On Side 1, recall the 5-word kernel of the myth: Hercules = giant tough labor; Achilles = one weak spot; Midas = turns everything to success; Pandora = unleashes unexpected trouble; Odyssey = long adventurous journey. On Side 2, check the surrounding sentence clues in the story—like 'three-foot blizzard' or 'jamming gate latch'. Snapping the myth kernel onto the story clues reveals both what the phrase means and why the author picked it over a plain adjective.",
    transfer: {
      setting: "School sports newsletter",
      prompt: "A fourth-grade soccer recap reads: 'Our defense played like a stone wall all afternoon, yet corner kicks remained our Achilles' heel until Maya practiced clearing the high balls.' What does the allusion tell readers about the soccer team?",
      choices: [
        "Defending corner kicks was the team's lone weak spot in an otherwise strong defense",
        "Every defender had to wear special winged cleats on the grass",
        "The team refused to play defense during the entire second half",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this excerpt from an adventure chapter: 'Getting the broken sailboat back across three stormy bays turned into a true odyssey, requiring a Herculean pull on the oars whenever the breeze died.' How do BOTH mythological allusions enrich the sentence?",
      choices: [
        "They reveal the sailors were reading ancient poetry instead of steering the boat",
        "'Odyssey' conveys a long, challenge-filled voyage echoing Odysseus's travels, and 'Herculean' emphasizes the immense physical effort required to row",
        "'Odyssey' means a short five-minute stroll, and 'Herculean' means an effortless nap in the sun",
      ],
      correct: 1,
      rubric: {
        what: "determining the meaning of words and mythological allusions in Grade 4 literature and explaining what the referenced myth contributes",
        notYet: "Guesses a literal or unrelated meaning without connecting the phrase to either its context clues or the underlying myth.",
        partly: "Explains the general contextual meaning of a mythological word and needs one prompt to tie it back to the referenced myth.",
        yes: "Accurately determines the meaning of words and mythological allusions in context and explains what the myth echo adds to the text.",
      },
    },
  },

  "ccss.ela.4.rl.5": {
    materials: "three-column Genre Blueprint chart (Poem, Drama, Prose), structural-term cards (verse, rhythm, meter, cast, dialogue, stage directions), and highlighter pens",
    stimulus:
      "Three Forms, One Storm\n[POEM — 'Summer Squall']\nDark clouds tumble past the hill,\nThunder shakes the windowsill,\nSilver raindrops drum the tin,\nCall the playful puppy in!\n[DRAMA — 'Porch Shelter']\nCast: JADA (10), SAM (9)\n[Scene opens on a wooden porch as thunder rumbles. JADA slides a towel toward the door.]\nJADA: Grab the lantern, Sam—the wind just snapped the clothesline!\nSAM: [Pointing toward the oak tree] Look! Our puppy's already hiding under the bench!\n[PROSE — 'Before the Downpour']\nHeavy gray clouds rolled over Maple Hill as the first rumble of thunder rattled the kitchen window. 'Grab the lantern, Sam!' Jada called while sliding a dry towel beside the porch door. Outside, their puppy ducked neatly beneath the wooden bench just as silver raindrops began drumming on the roof.",
    teach:
      "Poems, dramas, and prose can tell the very same moment—yet each literary form uses a totally distinct architectural blueprint and its own exact structural vocabulary! Look at 'Three Forms, One Storm' side by side. The Poem arranges words into lines of verse grouped in a stanza, propelled by a steady beat called meter and rhythm (plus end rhymes hill/windowsill). The Drama is written to be performed: it opens with a cast of characters, puts bracketed stage directions ('[Pointing toward the oak tree]') to guide actors' movements and sound effects, and tells the entire scene through spoken dialogue without a paragraph narrator. Prose flows in continuous sentences and paragraphs, blending narration with quoted speech.",
    guided: {
      prompt: "Look at the [DRAMA — 'Porch Shelter'] excerpt in 'Three Forms, One Storm'. Which two structural elements appear ONLY in the drama version and show it is written for performance?",
      choices: [
        "Rhyming couplets and four-beat meter at the end of each line",
        "Continuous narrative paragraphs explaining the characters' private thoughts",
        "A cast list at the top and bracketed stage directions paired with character-labeled dialogue",
      ],
      correct: 2,
      hint: "Scan the top line ('Cast:') and the bracketed instructions telling actors what to do on the porch.",
    },
    practice: {
      prompt: "Compare the [POEM] and the [PROSE] versions of 'Three Forms, One Storm'. Which structural difference accurately separates them?",
      choices: [
        "The poem uses a cast list and stage directions, while the prose uses rhyming stanzas",
        "The poem organizes ideas into metered lines of verse with deliberate rhythm and rhyme, while the prose uses continuous sentences in a narrative paragraph",
        "The poem leaves out the thunderstorm completely, while the prose mentions two puppies",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 4 literary structural term to the form it primarily characterizes.",
      pairs: [
        ["Verse, stanza, rhythm, and meter", "Poem"],
        ["Cast of characters and stage directions", "Drama (play)"],
        ["Character-name tags followed by spoken dialogue", "Drama (play)"],
        ["Continuous sentences, paragraphs, and narrative description", "Prose"],
      ],
    },
    check: {
      prompt: "In '[DRAMA — Porch Shelter]', what job do the bracketed words '[Pointing toward the oak tree]' perform?",
      choices: [
        "They are stage directions instructing the actor playing Sam how to move—not spoken aloud to the audience",
        "They are a stanza of rhyming verse that Sam must sing loudly",
        "They are the title of a prose chapter printed at the top of the book",
      ],
      correct: 0,
    },
    reteach:
      "Do a five-second 'Squint Test' before you even read a word of a literary page! If you see short, stacked lines with wide white margins and a beat you can tap out, you are holding a POEM—reach for terms like verse, stanza, rhythm, and meter. If you see a Cast list, ALL-CAPS speaker names with colons, and italicized or bracketed [stage directions], you are holding a DRAMA—built for actors on a stage. If sentences run smoothly from margin to margin in indented paragraphs, you are holding PROSE. Naming the exact structural terms proves you know how each form works.",
    transfer: {
      setting: "School arts-night program prep",
      prompt: "Your class wants to turn a short prose mystery story into a five-minute classroom play for Arts Night. Which structural changes must your team make?",
      choices: [
        "Keep every paragraph indented and add rhyming meter to every sentence",
        "Remove all dialogue so one narrator reads quietly from a dictionary",
        "Create a cast list, convert descriptive actions into bracketed stage directions, and format every spoken line with character-name dialogue tags",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at all three versions in 'Three Forms, One Storm'. Which explanation uses Grade 4 structural terms accurately to contrast poem, drama, and prose?",
      choices: [
        "Poem relies on verse, rhythm, and meter; drama relies on cast, dialogue, and stage directions to guide performance; prose relies on sentences, paragraphs, and narration",
        "Poem relies on stage directions; drama relies on indented paragraphs without speaker labels; prose relies strictly on rhyming meter",
        "All three literary forms share the exact same structure except for how many exclamation marks they print",
      ],
      correct: 0,
      rubric: {
        what: "explaining major structural differences among poems, drama, and prose using accurate terms (verse, rhythm, meter, cast, dialogue, stage directions)",
        notYet: "Identifies a form by topic alone or mixes up structural terms across poetry, drama, and prose.",
        partly: "Distinguishes two of the three literary forms accurately and uses structural vocabulary with one prompting cue.",
        yes: "Accurately contrasts poem, drama, and prose set side by side using precise structural terms such as verse, meter, cast, dialogue, and stage directions.",
      },
    },
  },

  "ccss.ela.4.rl.6": {
    materials: "Point-of-View Window cards (First-Person Inside Lens vs. Third-Person Outside Lens), pronoun highlighters, and narrator-knowledge T-chart",
    stimulus:
      "Two Tellings of the Final Spelling Round\nStory A (Maya's Telling): 'I stepped up to the brass microphone, my palms icy as the judge pronounced the word \"labyrinth.\" My heart thumped against my ribs. Across the stage, Leo sat stone-still in his folding chair, and I had no idea whether he felt calm or just as nervous as I did.'\nStory B (Outside Narrator's Telling): 'Maya stepped up to the brass microphone with icy palms as the judge pronounced \"labyrinth.\" Across the stage, Leo sat stone-still, secretly hoping nobody noticed how worried he was about mixing up the \"y\" and the \"i\" if his turn came next.'",
    teach:
      "Who tells a story controls every window a reader can look through! In Story A, a character INSIDE the story (Maya) tells the scene in first-person point of view, signaled by pronouns like 'I', 'my', and 'me'. First-person narration lets you feel Maya's thumping heart intimately, yet it locks you inside her mind—she honestly admits she cannot know what Leo is thinking. In Story B, an outside narrator tells the scene in third-person point of view, using 'Maya', 'Leo', 'he', and 'his'. Notice the huge shift in what the reader can know: this third-person narrator can peek inside BOTH Maya's icy palms AND Leo's secret worry about spelling 'labyrinth'!",
    guided: {
      prompt: "Compare Story A and Story B of 'Two Tellings of the Final Spelling Round'. Which clues classify Story A as first-person and Story B as third-person?",
      choices: [
        "Story A mentions a spelling word while Story B takes place outdoors",
        "Story A is told by Maya inside the scene using 'I' and 'my', whereas Story B is told by an outside narrator referring to 'Maya', 'Leo', and 'he'",
        "Story A is written in rhyme while Story B uses stage directions",
      ],
      correct: 1,
      hint: "Underline the narrator's pronouns in both excerpts and notice whether the storyteller is participating on the stage.",
    },
    practice: {
      prompt: "What important piece of information can Story B's third-person narrator reveal that Story A's first-person narrator CANNOT directly know?",
      choices: [
        "That the stage has a brass microphone near the front",
        "That Maya's palms feel icy when the judge speaks",
        "That Leo is secretly worrying about mixing up the 'y' and the 'i' if his turn comes next",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative clue or capability to First-Person Narration or Third-Person Narration.",
      pairs: [
        ["Uses narrator pronouns 'I', 'me', 'my', and 'we' outside dialogue", "First-person narration"],
        ["Narrator stands outside the story using 'he', 'she', 'they'", "Third-person narration"],
        ["Shares one character's private feelings directly while guessing about others", "First-person narration"],
        ["Can reveal multiple characters' secret thoughts in the same scene", "Third-person omniscient narration"],
      ],
    },
    check: {
      prompt: "Caution: Suppose a story says, '\"I will check the map,\" Sam said as he zipped his pack.' Why is that sentence STILL third-person narration rather than first-person?",
      choices: [
        "Because the pronoun 'I' sits only inside spoken quotation marks; the narrator outside the quotes refers to 'Sam' and 'he'",
        "Because any sentence that mentions a map must always be third-person",
        "Because Sam is speaking to himself inside a quiet tent",
      ],
      correct: 0,
    },
    reteach:
      "Always run the 'Outside-the-Quotes Pronoun Check' first! Put your fingers over anything inside quotation marks—dialogue uses 'I' in almost every book. Look strictly at the narrator's own words: if the narrator says 'I/my/we', the storyteller is a character standing inside the action (First-Person), giving deep access to their own mind but hiding other characters' secret thoughts. If the narrator says 'he/she/they', the storyteller looks in from outside (Third-Person), able to show a wider view across characters. Charting 'Can Reveal' vs. 'Cannot Reveal' makes comparing two stories effortless.",
    transfer: {
      setting: "Paired novel comparison table",
      prompt: "In Novel 1, a stray dog narrates: 'I sniffed the bakery vent and hoped the baker in the tall white hat wasn't angry.' In Novel 2, an outside narrator writes: 'The stray dog sniffed the vent while inside the kitchen, Baker Chen smiled warmly and set aside a spare roll for his furry visitor.' How does switching from Novel 1's point of view to Novel 2's change the reader's experience?",
      choices: [
        "Novel 1 limits readers to the dog's uncertain guess, whereas Novel 2's third-person narrator reveals Baker Chen's kind intention indoors",
        "Novel 2 hides everything happening inside the bakery kitchen from the reader",
        "Both novels use identical first-person narration from Baker Chen's perspective",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare Story A and Story B in 'Two Tellings of the Final Spelling Round'. Which statement accurately contrasts BOTH the point-of-view classification and what each narrator lets the reader know?",
      choices: [
        "Story A is third-person because it names Leo, and Story B is first-person because it shares Leo's secret thoughts",
        "Both stories reveal the exact same inner thoughts of both Maya and Leo, differing only in length",
        "Story A is first-person (giving immediate closeness to Maya's pounding heart while leaving Leo's feelings a mystery), whereas Story B is third-person (stepping outside to reveal both Maya's nerves and Leo's hidden spelling worry)",
      ],
      correct: 2,
      rubric: {
        what: "classifying first-person versus third-person narration using outside-dialogue pronouns and comparing what each point of view can and cannot reveal",
        notYet: "Confuses dialogue pronouns with narrator point of view or assumes first-person and third-person narrators share identical access to thoughts.",
        partly: "Classifies first-person and third-person narrations accurately and needs one prompt to compare what each narrator can and cannot reveal.",
        yes: "Accurately classifies first-person and third-person narration by narrator pronouns and clearly compares how point of view shapes what readers learn.",
      },
    },
  },

  "ccss.ela.4.rl.7": {
    materials: "Page-to-Stage alignment chart (Written Text Detail | Visual/Audio Version | Match or Change?), script excerpt, and production-notes card",
    stimulus:
      "Written Drama Excerpt — 'The Lantern on Pine Pier':\n[Twilight fog drifts across Pine Pier. Old wooden planks creak loudly underfoot. NORA holds up a flickering brass oil lantern and speaks in an urgent whisper.]\nNORA: Did you hear that splash behind the pilings? Keep the lantern low so whoever is out there won't spot us!\nStage & Audio Production Clip Notes:\n- Sound effects: Slow creaking wood planks followed by a distinct water splash.\n- Voice acting: The actor playing Nora speaks in a tense, quiet whisper.\n- Lighting & Props: Bright noon-sun stage lights illuminate the entire pier, and Nora shines a modern red plastic flashlight straight up into the sky.",
    teach:
      "When a story or play moves from the printed page to a live stage, film, or audio recording, directors translate written descriptions and stage directions into sights and sounds. A sharp Grade 4 reader checks BOTH sides: where the visual or spoken version faithfully brings a specific text detail to life, AND where it departs from the page! Look at 'The Lantern on Pine Pier': the production faithfully renders the creaking planks, water splash, and Nora's urgent whisper straight from the text. Yet it noticeably departs in two ways—swapping foggy twilight for bright noon lighting and changing a low-held flickering brass oil lantern to a modern plastic flashlight pointed upward, which even clashes with Nora's line 'Keep the lantern low!'",
    guided: {
      prompt: "Compare the written excerpt of 'The Lantern on Pine Pier' with the Stage & Audio Production Clip Notes. Which pair of production choices faithfully reflects the text's specific stage directions?",
      choices: [
        "The creaking-plank sound effects paired with Nora's actor speaking in a tense, quiet whisper",
        "The bright noon-sun lighting paired with the red plastic flashlight",
        "Shining the flashlight straight upward into a cloudless sky",
      ],
      correct: 0,
      hint: "Look for production choices that match the exact sound and voice instructions printed in the written script.",
    },
    practice: {
      prompt: "Why does the production's choice to use bright noon lighting and shine a flashlight straight up create an important departure from 'The Lantern on Pine Pier'?",
      choices: [
        "Because the script never mentions Pine Pier or wooden planks",
        "Because the script specifies foggy twilight and a low-held flickering brass oil lantern to stay hidden, so noon lights and an upward beam alter both the mood and Nora's line",
        "Because brass lanterns cannot appear on a live theater stage",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Check each element of the 'Pine Pier' production against the written script and classify whether it Faithfully Reflects the Text or Departs from the Text.",
      pairs: [
        ["Sound effect of old wooden planks creaking", "Faithfully reflects the text"],
        ["Actor delivering Nora's warning in a quiet whisper", "Faithfully reflects the text"],
        ["Bright noon-sun stage lights instead of twilight fog", "Departs from the text"],
        ["Modern plastic flashlight aimed up instead of low brass lantern", "Departs from the text"],
      ],
    },
    check: {
      prompt: "Suppose an audio-drama director wants to make a spoken recording of a mystery story's paragraph: 'Rain hammered the tin roof while Marcus hesitated, tapping his pencil twice before answering.' Which audio choice reflects the text most closely?",
      choices: [
        "Playing cheerful birdsong while Marcus answers immediately in a booming shout",
        "Removing all background sound and adding a loud brass marching band",
        "Layering steady rain-on-tin audio with a brief pause and two crisp pencil taps before Marcus speaks",
      ],
      correct: 2,
    },
    reteach:
      "Lay a three-column Page-to-Stage chart on your desk. In Column 1, list the concrete sensory details from the written text—setting light, sound words, props, and character tone ('twilight fog', 'creaking planks', 'flickering brass lantern', 'urgent whisper'). In Column 2, note what the illustration, audio track, or stage clip actually shows or plays. In Column 3, stamp MATCH or CHANGE—and whenever you stamp CHANGE, ask how that change shifts the mood or plot! That keeps your comparison anchored firmly in textual evidence.",
    transfer: {
      setting: "Illustrated storybook review",
      prompt: "A novel describes a secret attic workshop as 'cramped beneath low sloped rafters, lit only by one dusty skylight beam falling across cluttered wooden gears.' In the illustrated edition, the artist draws a spotless, spacious white hall with tall glass windows on every wall. How does the illustration depart from the text?",
      choices: [
        "It follows every written detail identically, including the cluttered gears",
        "It replaces the cramped, shadowy rafters and single skylight with an airy, spotless white hall, changing the cozy secret atmosphere",
        "It proves the author wrote the story as a rhyming poem instead of prose",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look back at 'The Lantern on Pine Pier'. If you were advising the stage director to align the production faithfully with the written descriptions and stage directions, which pair of revisions is grounded directly in the text?",
      choices: [
        "Keep the creaking planks and whispered voice, but dim the lights to foggy twilight and replace the upward flashlight with a flickering brass lantern held low",
        "Turn off the creaking sound effects and ask Nora to shout her lines under bright noon spotlights",
        "Cut Nora's character completely and add a daytime parade marching across Pine Pier",
      ],
      correct: 0,
      rubric: {
        what: "connecting written story or drama descriptions and stage directions to visual or oral adaptations, noting both faithful matches and specific departures",
        notYet: "Describes the written text or adaptation separately without connecting specific textual details to what matches or changes.",
        partly: "Identifies either one faithful match or one departure accurately and needs one cue to cite the exact written description.",
        yes: "Accurately connects specific written descriptions and stage directions to visual or spoken versions and clearly pinpoints where a presentation matches or departs.",
      },
    },
  },

  "ccss.ela.4.rl.9": {
    materials: "Cross-Cultural Quest comparison mat (Shared Pattern, Shared Theme, Cultural Differences), traditional-tale summary cards, and Venn chart",
    stimulus:
      "Two Traditional Tales of Bringing Daylight\nTale 1 — 'Maui Snares the Sun' (Hawaiian Tradition): Long ago, the sun raced across the sky so rapidly that Maui's mother, Hina, could never dry her bark cloth before darkness fell. Determined to help his family and island, Maui journeyed to the high crater of Haleakala carrying strong braided coconut-fiber ropes. When the sun rose, Maui lassoed its golden rays with raw courage and strength until the sun promised to travel steadily across the sky each day.\nTale 2 — 'Raven Brings the Light' (Pacific Northwest Haida & Tlingit Tradition): In the earliest days, the whole world sat in gloom because a greedy chief hid the sun, moon, and stars inside nested cedar boxes. Rather than battling the chief directly, clever Raven transformed himself into a tiny pine needle, slipped into the household, and waited patiently until he was handed the glowing sun box. Turning back into a great black bird, Raven flew through the smoke hole and released bright daylight across the sky for all people.",
    teach:
      "Storytellers across distant cultures often explore the same timeless human themes and follow recognizable event patterns—like the classic QUEST! Put 'Maui Snares the Sun' and 'Raven Brings the Light' side by side. Both traditional tales begin with a world suffering from a lack of daylight, launch a hero on a daring quest to help the community, confront a powerful force, and end with daylight restored for everyone—treating the shared theme that bold, selfless effort can bring lasting gifts to a community. Yet look at where their paths diverge: Maui succeeds through preparation, braided ropes, and direct heroic strength on a mountain crater, whereas Raven succeeds through patience, disguise, and quick-witted trickery inside a cedar house!",
    guided: {
      prompt: "Compare 'Maui Snares the Sun' and 'Raven Brings the Light'. What shared theme and quest pattern connect BOTH traditional tales across cultures?",
      choices: [
        "Both tales take place inside a snowy palace where two sisters learn to sew silk robes",
        "Both tales warn travelers never to look up at the morning sky",
        "Both follow a hero undertaking a daring quest to win lasting daylight for the community, showing that determined service helps everyone",
      ],
      correct: 2,
      hint: "Look at the initial problem both communities face and the shared outcome each hero delivers at the end.",
    },
    practice: {
      prompt: "How do the two heroes' strategies sharply DIVERGE when reaching the climax of their quests?",
      choices: [
        "Maui confronts the sun openly using braided ropes and heroic physical strength, whereas Raven uses disguise, patience, and clever trickery to free the hidden sun",
        "Maui transforms into a tiny pine needle, whereas Raven lassos a cedar box with hemp cord",
        "Neither hero faces any obstacle because the sun agrees to slow down immediately",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Map each quest detail onto whether it belongs to Tale 1 (Maui), Tale 2 (Raven), or Both Traditional Tales.",
      pairs: [
        ["Hero undertakes a quest to give people steady daylight", "Both traditional tales"],
        ["Braids coconut-fiber ropes and confronts the sun at Haleakala", "Tale 1: Maui (Hawaiian tradition)"],
        ["Uses disguise as a pine needle and trickery to open cedar boxes", "Tale 2: Raven (Pacific Northwest tradition)"],
        ["Cultural setting shapes tools used (coconut rope vs. cedar box)", "Both traditional tales"],
      ],
    },
    check: {
      prompt: "How does each tale's cultural setting shape concrete details inside the same quest pattern?",
      choices: [
        "Both tales avoid mentioning any plants, landmarks, or natural materials from their regions",
        "The Hawaiian tale features Haleakala crater, bark cloth, and coconut-fiber ropes, while the Pacific Northwest tale features pine needles, cedar boxes, and a smoke hole",
        "The Hawaiian tale uses cedar snowshoes while the Pacific Northwest tale uses volcanic lava",
      ],
      correct: 1,
    },
    reteach:
      "Think of a traditional quest like a shared recipe cooked in two different kitchens around the world. Step 1 (Shared Skeleton): Write down the four shared quest beats—Community Need -> Hero Sets Out -> Big Test -> Gift Brought Home. Step 2 (Compare the Spices): In Column A and Column B, circle how each culture's values and environment transform the quest—strength vs. cleverness, volcanic mountain vs. cedar longhouse, coconut fiber vs. pine needle. Naming BOTH the shared thread and the exact fork where the two tales diverge masters cross-cultural comparison.",
    transfer: {
      setting: "Folklore comparison showcase",
      prompt: "You read a West African Anansi tale where a small spider outsmarts a boastful python to win the Sky God's stories, alongside a Japanese Momotaro tale where a brave boy shares millet dumplings with a dog, monkey, and pheasant so they can defeat island ogres together. Which comparison accurately links AND contrasts their treatment of overcoming powerful foes?",
      choices: [
        "Both tales prove that only giant warriors carrying heavy iron clubs can win a challenge",
        "Neither tale involves any obstacle, journey, or triumph over a stronger opponent",
        "Both tales share the theme of smaller heroes overcoming mighty opponents, yet Anansi triumphs through solo cleverness while Momotaro triumphs through generosity and teamwork",
      ],
      correct: 2,
    },
    show: {
      prompt: "Trace the quest pattern across 'Maui Snares the Sun' and 'Raven Brings the Light'. Which statement accurately identifies BOTH where the two tales align and where they diverge?",
      choices: [
        "They align only in using birds as heroes, and they diverge because Maui fails to slow the sun",
        "They align in launching a hero on a quest to secure daylight for the community, and they diverge in obstacle and method—Maui confronts nature directly with braided ropes and strength, while Raven outwits a greedy chief with disguise and cleverness",
        "They diverge completely in theme because Raven keeps the sun hidden inside his own tree forever",
      ],
      correct: 1,
      rubric: {
        what: "comparing how traditional tales and myths from different cultures treat similar themes and quest patterns while identifying where they diverge",
        notYet: "Retells one tale alone or states only surface topics without comparing shared themes, quest steps, or cultural divergences.",
        partly: "Identifies a shared theme or event pattern across two tales and needs one prompt to pinpoint how the two cultures' treatments diverge.",
        yes: "Clearly compares shared themes and quest patterns across culturally distinct tales and accurately traces specific points where methods, obstacles, and settings diverge.",
      },
    },
  },
};
