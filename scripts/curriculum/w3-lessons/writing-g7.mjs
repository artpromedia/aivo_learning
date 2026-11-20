/**
 * Wave 3 Grade 7 Writing skill lessons (`writing-g7`).
 *
 * Covers all 36 Grade 7 writing skills across sentence construction and
 * standard English conventions, argument writing, informative/explanatory
 * writing, narrative craft, revision/digital publishing/routine writing,
 * and multi-source research and text-based analysis. Every lesson delivers
 * a full 7-phase instructional arc grounded in authentic Grade 7 student
 * drafts or source excerpts (`stimulus`), self-paced access, honest digital
 * recognition checks (R12), and observable writing rubrics.
 */

export const lessons = {
  // =========================================================================
  // SENTENCE CONSTRUCTION & CONVENTIONS (9 skills)
  // =========================================================================

  "ccss.writing.7.l.1": {
    materials: "Clause Blueprint card (Independent Clause | Dependent Clause | Anchored Modifier) and a creek-monitoring field journal draft",
    stimulus:
      "Grade 7 Creek-Monitoring Field Journal — Cedar Run Survey\nDraft Excerpt: \"Testing the water sample near the culvert, the pH strip turned pale teal within a minute. Because runoff from the hillside carries dissolved limestone, which raises alkalinity during spring thaw. Our team logged each reading on the waterproof clipboard, we also sketched the eroded bank beside the willow roots. Covered in fresh silt, Maya photographed the overturned sandstone slab for the watershed map.\"",
    teach:
      "Engineering sentences at the clause level means checking three structural joints together: every sentence needs a complete independent clause, paired independent clauses require valid punctuation or a conjunction, and every descriptive phrase must sit directly beside the noun it modifies. Inspect the creek-monitoring draft to spot all three structural leaks. Sentence 1 opens with a participial phrase ('Testing the water sample near the culvert') followed by 'the pH strip', which leaves the modifier dangling because a paper strip cannot test water. Sentence 2 strings two dependent clauses together without an independent main clause, creating a fragment. Sentence 3 joins two independent clauses with only a comma (a comma splice), and Sentence 4 places 'Covered in fresh silt' next to Maya instead of the sandstone slab.",
    guided: {
      prompt: "Examine Sentence 1 and Sentence 2 of the Cedar Run field journal. Which combined revision anchors the opening modifier and resolves the dependent-clause fragment cleanly?",
      choices: [
        "While testing the water sample near the culvert, our crew watched the pH strip turn pale teal because hillside runoff carries dissolved limestone that raises alkalinity.",
        "Testing the water sample near the culvert, the pH strip turned pale teal, because runoff from the hillside carries dissolved limestone during spring thaw.",
        "After testing the water sample near the culvert, our crew watching the pH strip turn pale teal since hillside runoff carries dissolved limestone.",
      ],
      correct: 0,
      hint: "Make sure the person doing the testing comes immediately after the opening phrase, and verify that the main clause has a complete subject and finite verb.",
    },
    practice: {
      prompt: "Look closely at Sentence 3 of the field journal: 'Our team logged each reading on the waterproof clipboard, we also sketched the eroded bank beside the willow roots.' Which edit repairs the clause boundary accurately?",
      choices: [
        "Our team logged each reading on the waterproof clipboard, while we also sketched the eroded bank, beside the willow roots.",
        "Our team logged each reading on the waterproof clipboard, and we also sketched the eroded bank beside the willow roots.",
        "Logging each reading on the waterproof clipboard, our team sketching the eroded bank beside the willow roots.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each drafted sentence from a seventh-grade watershed report to the exact clause-level or modifier adjustment it needs.",
      pairs: [
        ["Although the rain gauge overflowed overnight near the south footbridge.", "Add a main independent clause to fix a fragment"],
        ["The probe recorded cooler temperatures, the shaded cove stayed below twelve degrees.", "Repair a comma splice with a semicolon or coordinating conjunction"],
        ["Measuring the stream depth with a meter stick, the current soaked our canvas boots.", "Name the person measuring right after the opening phrase"],
        ["Darius labeled the gravel bar in the notebook that curved around the bend.", "Move the relative clause beside the noun 'gravel bar'"],
      ],
    },
    check: {
      prompt: "Read Sentence 4 of the field journal again: 'Covered in fresh silt, Maya photographed the overturned sandstone slab for the watershed map.' Which revision places the descriptive phrase next to its true target?",
      choices: [
        "Covered in fresh silt for the watershed map, Maya photographed the overturned sandstone slab carefully.",
        "Maya photographed the overturned sandstone slab for the watershed map, covered in fresh silt after rain.",
        "For the watershed map, Maya photographed the overturned sandstone slab, which was covered in fresh silt.",
      ],
      correct: 2,
    },
    reteach:
      "When you inspect a middle-school draft at the clause level, run a three-step structural weld check instead of editing by guesswork. First, bracket every subject-verb pair and ask whether each clause can stand on its own; if a sentence starts with 'because', 'although', or 'which', confirm that a complete independent clause anchors it. Second, inspect every comma sitting between two full sentences—either add a coordinating conjunction ('and', 'but', 'so'), upgrade the comma to a semicolon, or start a new sentence. Third, draw an arrow from every introductory modifier straight to the first noun after the comma to confirm that noun actually performs or wears the description.",
    transfer: {
      setting: "Urban beekeeping club proposal",
      prompt: "A club secretary drafts this proposal line: 'Checking the rooftop hive frames each Friday, the bees stay calmer, the mentors record honey stores.' Which revision resolves both the dangling modifier and the comma splice?",
      choices: [
        "When mentors check the rooftop hive frames each Friday, the bees stay calmer, and the club records honey stores.",
        "Checking the rooftop hive frames each Friday, the bees stay calmer, while the mentors recording honey stores.",
        "Because mentors check the rooftop hive frames each Friday, which keeps the bees calmer and records honey stores.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three paragraphs drafted for a school greenhouse monitoring log. Which paragraph maintains complete clauses, valid clause boundaries, and properly anchored modifiers throughout?",
      choices: [
        "Opening the roof vents before noon, the thermometer dropped four degrees. Although the basil seedlings leaned toward the south glass, which needed rotating by Friday.",
        "Before noon, Priya opened the roof vents, the thermometer dropped four degrees inside the bay. Dripping from the mist nozzle, she adjusted the cedar tray beneath the basil.",
        "After Priya opened the roof vents before noon, the thermometer dropped four degrees. She rotated the cedar trays toward the south glass, and she inspected the basil seedlings coated in fine mist.",
      ],
      correct: 2,
      rubric: {
        what: "constructing multi-sentence drafts with complete clauses, sound clause punctuation, and anchored modifiers",
        notYet: "Leaves fragments, comma splices, or misplaced modifiers unedited across a short paragraph draft.",
        partly: "Repairs clause boundaries or fragments in most sentences, yet leaves a dangling or misplaced modifier unanchored.",
        yes: "Builds and revises complete multi-clause sentences with standard punctuation and modifiers positioned directly beside their targets.",
      },
    },
  },

  "ccss.writing.7.l.1a": {
    materials: "Phrase vs. Clause Function Matrix (No Subject-Verb Pair vs. Subject + Verb Pair) and a transit-brochure draft",
    stimulus:
      "City Youth Transit Brochure — Riverfront Bus Line\nDraft Excerpt: \"1) Passengers waiting beside the covered shelter board through the front doors. 2) Because the electric bus runs on a twelve-minute loop, riders reach the central library on schedule. 3) The new map, a color-coded folding guide, highlights every step-free platform along the avenue. 4) Cyclists who lock bikes at the north depot can transfer directly to the express route.\"",
    teach:
      "To control sentence architecture, you must distinguish a phrase from a clause and name the exact job each group of words performs. A phrase is a word cluster that works as a single unit without its own subject-verb pair: in Sentence 1, 'beside the covered shelter' is a prepositional phrase showing location, and in Sentence 3, 'a color-coded folding guide' is an appositive phrase renaming 'the new map'. A clause, by contrast, always contains both a subject and a predicate verb. In Sentence 2, 'Because the electric bus runs on a twelve-minute loop' is a dependent adverbial clause explaining why riders reach the library on schedule, while in Sentence 4, 'who lock bikes at the north depot' is a dependent adjectival clause narrowing which cyclists qualify.",
    guided: {
      prompt: "Inspect Sentence 2 of the transit brochure: 'Because the electric bus runs on a twelve-minute loop, riders reach the central library on schedule.' What grammatical unit is the underlined opening part, and what specific job does it do?",
      choices: [
        "A prepositional phrase that identifies where the electric bus parks between scheduled trips",
        "A dependent adverbial clause with a subject and verb that explains the cause of riders arriving on schedule",
        "An appositive phrase that renames the noun 'riders' before the main action begins",
      ],
      correct: 1,
      hint: "Check whether 'the electric bus runs' contains both a subject and a verb, then ask whether it answers 'why' for the verb 'reach' or renames a noun.",
    },
    practice: {
      prompt: "Read Sentence 3 of the brochure again: 'The new map, a color-coded folding guide, highlights every step-free platform along the avenue.' How does the word group 'a color-coded folding guide' function in this sentence?",
      choices: [
        "It acts as an independent clause that introduces a second main action for the reader.",
        "It acts as a dependent adverbial clause that states when the folding map gets printed.",
        "It acts as an appositive phrase that renames and defines 'the new map' without a verb.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each highlighted segment from the Riverfront Bus Line draft by both its structure (phrase or clause) and its exact job.",
      pairs: [
        ["along the avenue", "Prepositional phrase (locates the platforms)"],
        ["who lock bikes at the north depot", "Adjectival clause (specifies which cyclists)"],
        ["waiting beside the covered shelter", "Participial phrase (describes the passengers)"],
        ["riders reach the central library on schedule", "Independent clause (delivers the main complete thought)"],
      ],
    },
    check: {
      prompt: "A classmate claims that 'waiting beside the covered shelter' in Sentence 1 is a complete clause because 'waiting' comes from a verb. Which explanation accurately clarifies why it is a phrase instead?",
      choices: [
        "It lacks its own grammatical subject and finite main verb; 'waiting' acts as a participle modifying 'Passengers' while 'board' is the clause's verb.",
        "It appears before the main verb 'board', and any group of words placed before the main verb automatically counts as a phrase.",
        "It contains the preposition 'beside', which cancels out every subject and verb anywhere else in the sentence.",
      ],
      correct: 0,
    },
    reteach:
      "Use the Engine Test whenever you hesitate between a phrase and a clause. Look inside the word group and search for a working engine: a clear subject paired with a tensed verb that changes with time (for example, 'runs' / 'ran', 'lock' / 'locked'). If the group has that subject-verb engine, it is a clause—then ask whether it stands alone (independent) or leans on another clause to explain why, when, or which one (dependent). If the group has no subject-verb engine—like 'along the avenue' or 'a color-coded folding guide'—it is a phrase that modifies, locates, or renames a word in the main clause.",
    transfer: {
      setting: "Middle-school podcast script",
      prompt: "Read this podcast intro: 'When the recording light blinks red, our co-host, a seventh-grade sound editor, adjusts the level behind the mixing board.' Which statement correctly pairs one phrase and one clause from this script?",
      choices: [
        "'behind the mixing board' is a dependent adverbial clause locating the equipment, and 'When the recording light blinks red' is a prepositional phrase showing time.",
        "'a seventh-grade sound editor' is an appositive phrase renaming 'co-host', and 'When the recording light blinks red' is a dependent adverbial clause signaling time.",
        "'adjusts the level behind the mixing board' is a participial phrase describing the studio, and 'our co-host' is an independent clause naming the speaker.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review these three analyses of the sentence: 'Students who joined the robotics lab inspected the bronze gear with digital calipers.' Which analysis identifies both the dependent clause and the prepositional phrase accurately?",
      choices: [
        "'who joined the robotics lab' is an adjectival clause narrowing which students acted, and 'with digital calipers' is a prepositional phrase telling how they inspected the gear.",
        "'Students who joined' is a prepositional phrase naming the group, and 'inspected the bronze gear' is an appositive phrase describing the metal.",
        "'who joined the robotics lab' is an independent clause standing on its own, and 'with digital calipers' is a dependent adverbial clause.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing phrases from clauses and explaining the grammatical function each serves in context",
        notYet: "Confuses phrases with clauses or labels a word group without connecting it to the word or idea it modifies.",
        partly: "Separates phrases from clauses accurately in straightforward spots, yet misidentifies the modifying role of a participial or relative clause.",
        yes: "Accurately distinguishes phrases from clauses using the subject-verb test and explains each unit's exact adjectival, adverbial, or appositive function.",
      },
    },
  },

  "ccss.writing.7.l.1b": {
    materials: "Sentence-Architecture Dial (Simple | Compound | Complex | Compound-Complex) and a skatepark-design memo",
    stimulus:
      "Youth Recreation Board Memo — Oak Street Skatepark Plan\nDraft Excerpt: \"1) Safety matters. 2) The concrete bowl drains rainwater well, and the welded rails hold up under heavy daily use. 3) Although the perimeter fence raises startup costs, it protects younger skaters near the crosswalk. 4) When neighbors raised concerns about evening noise, the designers added rubberized coping, and volunteers mapped a line of cedar hedges.\"",
    teach:
      "Writers do not pick simple, compound, complex, and compound-complex sentences at random; each shape signals a specific logical relationship between ideas. Sentence 1 ('Safety matters.') is a simple sentence—one independent clause—used for punchy emphasis. Sentence 2 is a compound sentence joining two equal independent clauses with ', and' to give drainage and durability balanced weight. Sentence 3 is a complex sentence pairing one dependent clause ('Although the perimeter fence raises startup costs') with one independent clause to subordinate an objection beneath a stronger benefit. Sentence 4 is compound-complex: one dependent clause ('When neighbors raised concerns...') triggers two linked independent actions.",
    guided: {
      prompt: "Look at Sentence 3 of the Oak Street Skatepark memo. Why does a complex sentence fit the logic of those two ideas better than a compound sentence joined by 'and'?",
      choices: [
        "A complex sentence removes the need for a grammatical subject in the opening clause so the memo reads shorter for busy councilors.",
        "A complex sentence treats higher startup costs and crosswalk skater safety as two equally weighted items in a parallel park budget.",
        "A complex sentence uses 'Although' to subordinate cost as a concession while spotlighting crosswalk safety in the main clause.",
      ],
      correct: 2,
      hint: "Notice which idea sits inside the dependent 'Although' clause and which idea gets the main-clause spotlight.",
    },
    practice: {
      prompt: "A writer wants to revise two choppy lines—'The bike lane ends before the bridge. Commuters merge into busy traffic.'—to highlight a clear cause-and-effect relationship. Which complex sentence captures that logic?",
      choices: [
        "Because the bike lane ends before the bridge, commuters must merge into busy traffic.",
        "The bike lane ends before the bridge, and commuters merge into busy traffic.",
        "Ending before the bridge, the bike lane affects commuters and busy traffic.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each sentence from the recreation board's notes with the exact sentence structure it exemplifies.",
      pairs: [
        ["The council approved both ramps and lighting after the public hearing.", "Simple sentence (one independent clause with compound object)"],
        ["The east plaza needs shade trees, yet the west path stays cool all afternoon.", "Compound sentence (two independent clauses showing equal contrast)"],
        ["If winter ice cracks the asphalt, maintenance crews patch the seam in April.", "Complex sentence (one dependent condition + one main clause)"],
        ["Once the survey closed, planners tallied every vote, and students drafted the sign layout.", "Compound-complex sentence (one dependent + two independent clauses)"],
      ],
    },
    check: {
      prompt: "A seventh grader labels the sentence 'The steel benches and solar lanterns arrived on Tuesday and passed inspection' as a compound sentence. Which critique is grammatically sound?",
      choices: [
        "It is indeed a compound sentence because the coordinating word 'and' appears twice to link both subjects and verbs together.",
        "It is a simple sentence with a compound subject and a compound predicate inside one independent clause.",
        "It is a complex sentence because 'on Tuesday' acts as a dependent adverbial clause marking when inspection happened.",
      ],
      correct: 1,
    },
    reteach:
      "Think of sentence shapes as camera framing for your ideas. A simple sentence zooms tightly onto one decisive point—even if it names two subjects or two verbs inside one clause ('benches and lanterns arrived and passed'). A compound sentence splits the screen 50/50 between two complete independent clauses joined by a semicolon or comma plus FANBOYS ('for, and, nor, but, or, yet, so'). A complex sentence puts one dependent cause, condition, or concession in the background ('Although...', 'Because...', 'If...') so the main clause commands the foreground. A compound-complex sentence links a shared background condition to two full foreground results.",
    transfer: {
      setting: "School bike-lane safety proposal",
      prompt: "You want one sentence showing that a single condition (morning fog along River Road) led to two separate safety upgrades (reflective bollards and a flashing crosswalk beacon). Which sentence structure and wording fits that logic?",
      choices: [
        "Morning fog along River Road prompted maintenance crews and city engineers to install reflective bollards and a flashing crosswalk beacon.",
        "Morning fog frequently settles along River Road during autumn commute hours, so crews installed reflective bollards and crosswalk beacons.",
        "Because morning fog cuts visibility along River Road, crews installed reflective bollards, and engineers wired a flashing crosswalk beacon.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three revisions of a short paragraph about a neighborhood mural grant. Which revision deliberately varies simple, complex, and compound-complex shapes to clarify emphasis, concession, and linked outcomes?",
      choices: [
        "The mural brightens the alley wall for commuters. The acrylic paint resists winter rain, and the masonry primer blocks flaking, and the red bricks stay completely dry, and local neighbors admire the bright colors every afternoon.",
        "The mural transforms the alley. Although exterior primer raises material costs, it protects the brick for a decade. When volunteers finished the outline, seventh graders mixed sky tones, and elders sketched historic riverboats.",
        "Because the mural transforms the brick alley and exterior primer raises material costs and volunteers finished the chalk outline on Saturday, seventh graders mixed the sky tones while elders sketched historic riverboats.",
      ],
      correct: 1,
      rubric: {
        what: "selecting simple, compound, complex, and compound-complex sentences to match logical relationships",
        notYet: "Repeats one sentence pattern throughout a draft or links unequal ideas with strings of 'and' clauses.",
        partly: "Combines clauses into compound or complex sentences, yet chooses connectors that blur cause, contrast, or emphasis.",
        yes: "Deliberately selects simple, compound, complex, and compound-complex structures so punctuation and connectors mirror exact idea relationships.",
      },
    },
  },

  "ccss.writing.7.l.1c": {
    materials: "Modifier-Anchor Arrow strip (Modifier -> Immediate Target Noun) and an astronomy-club newsletter draft",
    stimulus:
      "Orion Middle Astronomy Newsletter — Autumn Star Party\nDraft Excerpt: \"1) Adjusting the brass eyepiece on the rooftop deck, the craters of the waxing moon snapped into crisp focus. 2) Devon spotted a faint meteor streak walking back toward the warm cocoa table. 3) Packed tightly inside padded foam cases, our club wheeled the three refractor telescopes onto the soccer field. 4) Ms. Patel shared an old star atlas with the sixth graders that had yellowed hand-drawn constellations.\"",
    teach:
      "A modifier—whether a single word, a participial phrase, or a relative clause—attaches itself in the reader's mind to the nearest noun it touches. When that intended noun sits too far away, you get a misplaced modifier: in Sentence 2, 'walking back toward the warm cocoa table' sits beside 'meteor streak', making the meteor appear to stroll for cocoa; in Sentence 4, 'that had yellowed hand-drawn constellations' sits beside 'sixth graders' instead of 'star atlas'. Even trickier is a dangling modifier, where the true doer never appears as the subject at all: in Sentence 1, 'Adjusting the brass eyepiece' dangles over 'the craters', as though moon craters adjusted a telescope. Fix misplaced modifiers by relocating them beside their target, and fix dangling modifiers by naming the true actor right after the comma or turning the phrase into a full adverbial clause.",
    guided: {
      prompt: "Inspect Sentence 1 of the astronomy newsletter: 'Adjusting the brass eyepiece on the rooftop deck, the craters of the waxing moon snapped into crisp focus.' Which revision eliminates the dangling modifier cleanly?",
      choices: [
        "Adjusting the brass eyepiece on the rooftop deck, Jordan brought the craters of the waxing moon into crisp focus.",
        "Adjusting the brass eyepiece on the rooftop deck, the waxing moon's craters suddenly snapped into crisp focus.",
        "The craters of the waxing moon snapped into crisp focus, adjusting the brass eyepiece on the rooftop deck.",
      ],
      correct: 0,
      hint: "Ask who actually turned the brass eyepiece, and place that person's name immediately after the introductory comma.",
    },
    practice: {
      prompt: "Read Sentence 3 of the newsletter: 'Packed tightly inside padded foam cases, our club wheeled the three refractor telescopes onto the soccer field.' Which revision repairs the misplaced modifier so the telescopes—not the club members—are packed in foam?",
      choices: [
        "Packed tightly inside padded foam cases onto the soccer field, our club wheeled the three refractor telescopes.",
        "Our club wheeled the three refractor telescopes onto the soccer field, packed tightly inside padded foam cases by volunteers.",
        "Our club wheeled the three refractor telescopes, which were packed tightly inside padded foam cases, onto the soccer field.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each flawed draft sentence from the star party recap as either a dangling modifier (actor missing) or a misplaced modifier (phrase sits beside the wrong noun).",
      pairs: [
        ["Scanning the northern horizon with binoculars, the Andromeda Galaxy glowed faintly.", "Dangling modifier (the galaxy cannot scan with binoculars)"],
        ["Tessa handed a red flashlight to her partner with a fresh lithium battery.", "Misplaced modifier (sounds as if the partner has a battery)"],
        ["Having logged fifteen constellations, the chilly field finally cleared out.", "Dangling modifier (the field did not log constellations)"],
        ["We only invited parents who signed the evening waiver to stay on the balcony.", "Misplaced modifier ('only' restricts 'invited' instead of 'parents')"],
      ],
    },
    check: {
      prompt: "Look at Sentence 4 of the astronomy newsletter: 'Ms. Patel shared an old star atlas with the sixth graders that had yellowed hand-drawn constellations.' Which revision anchors the relative clause directly to the noun it describes?",
      choices: [
        "Ms. Patel shared an old star atlas with the sixth graders, who had yellowed hand-drawn constellations.",
        "Ms. Patel shared an old star atlas that had yellowed hand-drawn constellations with the sixth graders.",
        "Having yellowed hand-drawn constellations, Ms. Patel shared an old star atlas with the sixth graders.",
      ],
      correct: 1,
    },
    reteach:
      "Picture every modifier as a sticky note that automatically clings to whatever noun sits closest to it. If a sentence opens with an '-ing' or '-ed' phrase followed by a comma ('Adjusting the eyepiece, ___' or 'Packed in foam cases, ___'), stop at the comma and ask: 'Who or what is doing or wearing this phrase?' Whatever answers that question MUST be the very next subject. If the phrase appears in the middle or end of a sentence ('shared an atlas with the sixth graders that had yellowed pages'), slide the sticky note right next to the noun it actually describes ('an old star atlas that had yellowed pages') so no comic unintended picture slips into your draft.",
    transfer: {
      setting: "Robotics tournament recap",
      prompt: "A reporter writes: 'Sprinting between the pit table and the arena, the aluminum claw rattled loose from our rover.' Which edit fixes the dangling modifier without changing the intended event?",
      choices: [
        "As our pit crew carried the rover between the table and the arena, its aluminum claw rattled loose.",
        "Sprinting between the pit table and the arena, our rover's aluminum claw rattled loose.",
        "The aluminum claw rattled loose from our rover, sprinting between the pit table and the arena.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three short recaps of an outdoor robotics trial. Which passage keeps every participial, prepositional, and relative modifier anchored cleanly to its true noun?",
      choices: [
        "Checking the compass sensor twice, the autonomous cart veered left near the gravel path. Marco grabbed the controller from his teammate with a cracked antenna.",
        "After checking the compass sensor twice, Marco guided the autonomous cart away from the gravel path. He then borrowed a backup controller that had an intact antenna from his teammate.",
        "Packed with spare lithium cells, the judges inspected our waterproof toolbox beside the tent. Reviewing the final telemetry graph, the score climbed twelve points.",
      ],
      correct: 1,
      rubric: {
        what: "identifying and revising misplaced and dangling modifiers so phrases and clauses sit next to their target nouns",
        notYet: "Leaves introductory participial phrases dangling or places descriptive clauses beside unintended nouns.",
        partly: "Relocates obvious end-of-sentence misplaced phrases, yet overlooks dangling opening modifiers whose actor is absent.",
        yes: "Consistently anchors phrases and clauses beside the exact nouns they modify and supplies missing subjects to repair dangling modifiers.",
      },
    },
  },

  "ccss.writing.7.l.2": {
    materials: "Grade 7 Mechanics Proofing Checklist (Coordinate Adjective Commas | Proper Capitalization | Affixed Academic Spelling) and a science-fair abstract",
    stimulus:
      "Grade 7 Science-Fair Abstract — Acoustic Foam Trials\nDraft Excerpt: \"1) Last autumn, our team tested three recycled denim panels inside the auditorium at Lincoln middle school. 2) A quiet, echo-free room helps speakers deliver clear reliable explanations during the regional symposium. 3) Although we observed a noticable drop in high-frequency bounce, our first glue formula proved unecessary once wooden clips held each panel tight. 4) Before submitting our poster to the Midwest STEM fair, we double-checked every decibel chart.\"",
    teach:
      "Handing in polished seventh-grade writing means checking capitalization, coordinate adjective punctuation, and academic spelling together as one unified proofing pass. Look closely at the science-fair abstract. In Sentence 1 and Sentence 4, proper names of specific institutions and formal event titles take capital letters ('Lincoln Middle School' and 'Midwest STEM Fair'), whereas general seasons like 'autumn' stay lowercase. In Sentence 2, 'clear' and 'reliable' are coordinate adjectives—you can reverse them or join them with 'and'—so they require a comma ('clear, reliable explanations'), while 'three recycled denim panels' in Sentence 1 are cumulative adjectives that take no commas. Finally, Sentence 3 slips on two Grade 7 affixed words: 'noticeable' keeps the silent 'e' before '-able' to preserve the soft 'c', and 'unnecessary' retains both 'n's from 'un-' + 'necessary'.",
    guided: {
      prompt: "Examine Sentence 2 and Sentence 3 of the science-fair abstract. Which combined revision corrects the punctuation slip and both spelling errors without disturbing accurate conventions?",
      choices: [
        "Change 'quiet, echo-free' to 'quiet echo-free', keep 'clear reliable', and spell the affixed words 'noticable' and 'unecessary'.",
        "Add a comma in 'clear, reliable explanations', and correct the two spellings to 'noticeable' and 'unnecessary'.",
        "Add commas to 'three, recycled, denim panels', and change the spellings to 'noticible' and 'unneccessary'.",
      ],
      correct: 1,
      hint: "Test whether 'clear' and 'reliable' can swap order with 'and', keep the 'e' after soft 'c' in 'noticeable', and combine the prefix 'un-' with 'necessary'.",
    },
    practice: {
      prompt: "Look at the capitalization in Sentences 1 and 4 of the abstract. Which edit follows standard English capitalization rules accurately?",
      choices: [
        "Capitalize 'Lincoln Middle School' and 'Midwest STEM Fair', while keeping 'autumn' and 'auditorium' lowercase.",
        "Capitalize 'Autumn', 'Auditorium', and 'Lincoln Middle School', while keeping 'Midwest STEM fair' lowercase.",
        "Keep 'middle school' lowercase in Sentence 1, and capitalize 'Decibel Chart' and 'Symposium' everywhere.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each mechanical edit from a seventh-grade literary magazine proof to the exact standard English convention it applies.",
      pairs: [
        ["Change 'a tense unpredictable scene' to 'a tense, unpredictable scene'", "Comma between coordinate adjectives"],
        ["Change 'the ancient bronze sundial' (no commas kept)", "Cumulative adjectives stay unseparated"],
        ["Change 'occured' and 'irrelavant' to 'occurred' and 'irrelevant'", "Standard spelling of affixed academic words"],
        ["Change 'the civil war museum in Richmond' to 'the Civil War Museum in Richmond'", "Capitalization of official proper names and historical eras"],
      ],
    },
    check: {
      prompt: "A proofreader reviews this sentence: 'During winter, our Robotics Club built a sturdy, weatherproof housing for the Pacific Northwest sensor network.' Which evaluation of its mechanics is accurate?",
      choices: [
        "The sentence needs a comma between 'Pacific' and 'Northwest' and must capitalize 'Winter' because the seasonal noun appears inside the opening phrase.",
        "The sentence should delete the comma between 'sturdy' and 'weatherproof' because those two words form a cumulative chain that cannot swap order.",
        "The sentence follows standard mechanics: 'winter' stays lowercase, proper names are capitalized, and 'sturdy, weatherproof' takes a coordinate comma.",
      ],
      correct: 2,
    },
    reteach:
      "Editors catch far more mechanical slips when they run three crisp micro-scans instead of skimming once from start to finish. Scan 1 checks Proper Names: capitalize exact titles of schools, events, regions, and eras ('Midwest STEM Fair'), but leave general nouns and seasons lowercase ('autumn', 'auditorium'). Scan 2 tests Adjective Pairs: if you can flip two adjectives and insert 'and' smoothly ('reliable and clear'), add a comma; if flipping them breaks the phrasing ('denim recycled three'), leave commas out. Scan 3 inspects Affixed Words: break long words into prefix + root + suffix ('un' + 'necessary', 'notice' + 'able') so double letters and kept 'e's never vanish.",
    transfer: {
      setting: "School literary magazine editorial",
      prompt: "Which proofread line for the magazine's opening note contains zero capitalization, adjective-comma, or spelling errors?",
      choices: [
        "This Spring, the Cedar Grove middle school editors selected sharp original essays that show genuine comitment to craft.",
        "This spring, the Cedar Grove Middle School editors selected sharp, original essays that show genuine commitment to craft.",
        "This spring, the Cedar Grove Middle School editors selected sharp, original, essays that show genuine committment to craft.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three proofread announcements for a seventh-grade history exhibit. Which version meets Grade 7 standards for capitalization, adjective commas, and academic spelling?",
      choices: [
        "Opening in october at Oakridge middle school, the Maritime Trade exhibit features a delicate, carved ivory compass and a thorough persistant research guide.",
        "Opening in October at Oakridge Middle School, the Maritime Trade Exhibit features a delicate carved, ivory compass and a thorough, persistent, research guide.",
        "Opening in October at Oakridge Middle School, the Maritime Trade Exhibit features a carved ivory compass alongside an insightful, accessible research guide.",
      ],
      correct: 2,
      rubric: {
        what: "applying Grade 7 capitalization, coordinate adjective comma, and academic spelling conventions consistently",
        notYet: "Leaves multiple proper-noun capitalization slips, missing coordinate commas, or misspelled affixed words in final copy.",
        partly: "Applies most capitalization and spelling rules accurately, yet adds an extra comma inside cumulative adjectives or misses one affixed spelling.",
        yes: "Produces clean final copy whose proper-noun capitalization, coordinate-vs-cumulative adjective commas, and affixed academic spelling are consistently accurate.",
      },
    },
  },

  "ccss.writing.7.l.2a": {
    materials: "Two-Test Adjective Card (Swap Test + 'And' Test) and a student film-festival review draft",
    stimulus:
      "Student Film-Festival Review — 'Bridge Across the Marsh'\nDraft Excerpt: \"1) Director Lin Morales opens the documentary with a slow haunting violin theme. 2) Three weathered cedar footbridges link the research cabins shown in the opening aerial shot. 3) Throughout the middle act, an earnest observant narrator interviews local oyster farmers. 4) In the finale, a worn blue canvas satchel holds the surveyor's original 1954 field maps.\"",
    teach:
      "When two or more adjectives appear before a noun, a comma belongs between them ONLY if they are coordinate adjectives—adjectives that modify the noun equally and independently. Apply two quick diagnostics to every pair: the Swap Test (reverse the adjectives) and the 'And' Test (place 'and' between them). Look at Sentence 1 ('a slow haunting violin theme'): 'haunting, slow violin theme' and 'slow and haunting violin theme' both sound completely natural, so 'slow, haunting' needs a comma! Now test Sentence 2 ('Three weathered cedar footbridges'): 'cedar weathered three footbridges' and 'three and weathered and cedar footbridges' sound mangled because those adjectives are cumulative—they build in a fixed order of quantity, age, and material—so they must never be separated by commas.",
    guided: {
      prompt: "Apply the Swap Test and the 'And' Test to Sentence 3 and Sentence 4 of the film review. Which punctuation decision is accurate for both sentences?",
      choices: [
        "Insert coordinate commas in both sentences so they read 'an earnest, observant narrator' and 'a worn, blue, canvas satchel'.",
        "Omit commas in both sentences because neither adjective chain passes the order-swap test or welcomes 'and' smoothly.",
        "Add a comma in 'an earnest, observant narrator' (coordinate) and keep 'a worn blue canvas satchel' unpunctuated (cumulative).",
      ],
      correct: 2,
      hint: "Try saying 'observant and earnest narrator' versus 'canvas and blue and worn satchel' aloud to hear which pair works equally.",
    },
    practice: {
      prompt: "Examine this drafted sentence from an architecture tour flyer: 'Visitors step beneath five soaring stone arches into a bright spacious atrium.' Where does a single coordinate-adjective comma belong?",
      choices: [
        "Between 'five' and 'soaring' ('five, soaring stone arches')",
        "Between 'bright' and 'spacious' ('a bright, spacious atrium')",
        "Between 'soaring' and 'stone' ('five soaring, stone arches')",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each adjective phrase from a middle-school art critique into Coordinate Adjectives (comma needed) or Cumulative Adjectives (no comma).",
      pairs: [
        ["a bold, angular silhouette", "Coordinate adjectives (pass Swap Test and 'And' Test)"],
        ["an antique brass astrolabe", "Cumulative adjectives (fixed age + material order; no comma)"],
        ["two narrow gravel footpaths", "Cumulative adjectives (fixed number + size + material; no comma)"],
        ["a crisp, resonant cello passage", "Coordinate adjectives (equal sound qualities; take a comma)"],
      ],
    },
    check: {
      prompt: "A writer edits Sentence 1 of the film review to read: 'a slow, haunting, violin theme.' Why is the second comma (after 'haunting') an error?",
      choices: [
        "'violin' forms a tight noun unit with 'theme', so you cannot swap 'violin' ahead of 'haunting' or separate an adjective directly from its noun.",
        "Standard English punctuation rules forbid placing more than a single comma anywhere inside a descriptive noun phrase in formal reviews.",
        "'slow' and 'haunting' function as cumulative adjectives expressing fixed category order, so neither word should ever accept a comma before 'theme'.",
      ],
      correct: 0,
    },
    reteach:
      "Think of cumulative adjectives as nested Russian dolls: quantity sits outside size, size outside age, age outside color, and material sits tightest against the noun ('two small old green glass jars'). You cannot shuffle those dolls without breaking the stack, so no comma ever steps between them. Coordinate adjectives, by contrast, stand side by side like equal teammates—usually two opinion, mood, or sensory traits ('generous, patient mentor'; 'damp, foggy morning'). Whenever two adjectives can swap seats cleanly AND welcome the word 'and' between them, place a comma between them—and never place a stray comma right before the noun itself.",
    transfer: {
      setting: "Historic bridge walking-tour flyer",
      prompt: "Which flyer caption punctuates both its coordinate and cumulative adjectives accurately?",
      choices: [
        "Cross the curved, iron pedestrian span to enjoy a quiet, breezy, river overlook.",
        "Cross the curved iron, pedestrian span to enjoy a quiet breezy river overlook.",
        "Cross the curved iron pedestrian span to enjoy a quiet, breezy river overlook.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read these three exhibition labels for a school photography showcase. Which label places commas between coordinate adjectives and omits them between cumulative adjectives throughout?",
      choices: [
        "Captured on a stark, wintry morning, this monochrome portrait frames three weathered brick chimneys behind a delicate, shimmering frost line.",
        "Captured on a stark wintry morning, this monochrome portrait frames three, weathered, brick chimneys behind a delicate shimmering frost line.",
        "Captured on a stark, wintry, morning, this monochrome portrait frames three weathered, brick chimneys behind a delicate, shimmering, frost line.",
      ],
      correct: 0,
      rubric: {
        what: "punctuating coordinate adjectives with commas while leaving cumulative adjectives unseparated",
        notYet: "Inserts commas between every adjacent adjective regardless of order or omits commas between coordinate pairs.",
        partly: "Punctuates clear two-word coordinate pairs accurately, yet places a stray comma before the noun or inside a material modifier.",
        yes: "Consistently applies the swap and 'and' tests to punctuate coordinate adjectives accurately and keep cumulative chains comma-free.",
      },
    },
  },

  "ccss.writing.7.l.2b": {
    materials: "Affix & Root Spelling Decoder (Prefix + Root | Silent-E Rules | Doubling | -ance/-ence) and an environmental policy brief",
    stimulus:
      "Grade 7 Policy Brief — Municipal Composting Pilot\nDraft Excerpt: \"1) Several neighborhood councils were disatisfied with the limited drop-off hours near the library. 2) To accomodate families who commute by bus, our committee reccomends adding evening bins at two transit plazas. 3) The initial maintanance budget looks manageable once volunteers share weekly inspections. 4) Excluding apartment buildings from the trial would create an irrelavent data set that misses half the district.\"",
    teach:
      "Most seventh-grade spelling errors happen at word seams—the exact spots where prefixes meet roots or suffixes attach to bases—rather than inside simple short words. Inspect the composting policy brief seam by seam. In Sentence 1, 'dis-' attaches to 'satisfied' without dropping either 's', giving 'dissatisfied'. In Sentence 2, 'accommodate' carries a double 'c' and a double 'm', while 'recommend' pairs prefix 're-' with 'commend' (one 'c', two 'm's). In Sentence 3, 'maintenance' shifts the vowel from 'maintain' to '-tenance', whereas 'manageable' keeps the silent 'e' after 'g' so the 'g' stays soft. In Sentence 4, prefix 'ir-' + 'relevant' produces 'irrelevant' with an 'e' in the middle syllable, not an 'a'.",
    guided: {
      prompt: "Look at the word seams in Sentence 1 and Sentence 2 of the policy brief. Which set of corrections repairs all three misspelled academic words accurately?",
      choices: [
        "dissatisfied, accommodate, recommends",
        "disatisfied, acommodate, reccommends",
        "dissatisfyed, accomodate, recomends",
      ],
      correct: 0,
      hint: "Keep both letters at the prefix-root seam ('dis' + 'satisfied', 're' + 'commend'), and remember that 'accommodate' has both double 'c' and double 'm'.",
    },
    practice: {
      prompt: "Inspect Sentence 3 and Sentence 4 of the brief: 'maintanance', 'manageable', and 'irrelavent'. Which proofing note corrects the two misspelled words while preserving the word that is already spelled accurately?",
      choices: [
        "Change 'manageable' to 'managable' and 'irrelavent' to 'irelevant', and leave 'maintanance' unchanged.",
        "Change 'maintanance' to 'maintenance' and 'irrelavent' to 'irrelevant', and keep 'manageable' with its silent 'e'.",
        "Change 'maintanance' to 'maintainance', 'manageable' to 'managible', and 'irrelavent' to 'irrelivent'.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 7 academic word to the specific spelling rule that explains its exact letter pattern.",
      pairs: [
        ["misspell (mis- + spell)", "Keep both identical consonants where prefix meets root"],
        ["noticeable (notice + -able)", "Retain silent 'e' after soft 'c' or 'g' before '-able'"],
        ["occurred (occur + -ed)", "Double final consonant after a single stressed vowel"],
        ["commitment (commit + -ment)", "Do not double final consonant before a consonant-initial suffix"],
      ],
    },
    check: {
      prompt: "Why does 'preferred' double the 'r' before '-ed', whereas 'preference' keeps a single 'r' before '-ence'?",
      choices: [
        "Because '-ence' suffixes always drop doubled root consonants regardless of syllable stress across English spelling.",
        "Because the root 'prefer' always takes double 'r' in nouns and adjectives while keeping a single 'r' in past-tense verbs.",
        "Because stress stays on '-fer-' in 'pre-FERRED' (doubling the 'r'), whereas stress shifts to the first syllable in 'PREF-er-ence'.",
      ],
      correct: 2,
    },
    reteach:
      "When spelling longer middle-school words, stop trying to memorize random letter strings and slice the word into morphemes: prefix + root + suffix. Whenever a prefix ends with the same letter that starts the root—like 'un-' + 'necessary', 'dis-' + 'appear' (only one 's' because 'appear' starts with 'a'), 'dis-' + 'satisfied' (two 's's), or 'il-' + 'logical'—the seam tells you the exact consonant count automatically. Before adding '-able' or '-ous', check whether dropping silent 'e' would harden a soft 'c' or 'g' ('noticeable', 'courageous' keep the 'e'; 'arguable' drops it). Finally, tap out syllable stress before doubling a final consonant ('oc-CURRED' doubles; 'BEN-e-fit-ed' stays single).",
    transfer: {
      setting: "History museum exhibit placard",
      prompt: "Which revised exhibit placard spells every Grade 7 academic word without error?",
      choices: [
        "Although early canals required persistent maintenance, their economic benefits proved undeniable across three independent counties.",
        "Although early canals required persistant maintanance, their economic benefits proved undeniabel across three independant counties.",
        "Although early canals required persistent maintainance, their economic benefits proved undenyable across three independent counties.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Proofread these three short summaries drafted for a student civics report. Which summary spells every affixed academic term according to standard English conventions?",
      choices: [
        "The council acknowleged that the parking ban was unecessary once residents showed consistent attendence at monthly hearings.",
        "The council acknowledged that the parking ban was unneccessary once residents showed consistant attendance at monthly hearings.",
        "The council acknowledged that the parking ban was unnecessary once residents showed consistent attendance at monthly hearings.",
      ],
      correct: 2,
      rubric: {
        what: "spelling Grade 7 multi-syllabic and affixed academic words accurately in drafted and edited prose",
        notYet: "Misspells recurring affixed academic words at prefix-root seams, silent-e boundaries, or common '-ance/-ence' endings.",
        partly: "Spells familiar base words accurately, yet drops doubled prefix-root letters or misapplies silent-e rules on academic terms.",
        yes: "Consistently applies morphological seams, stress-based doubling, and affix patterns to spell Grade 7 academic vocabulary accurately.",
      },
    },
  },

  "ccss.writing.7.l.3": {
    materials: "Whole-Piece Economy Audit (Cut Throat-Clearing | Merge Repeated Claims | Keep Exact Meaning) and a community-theater newsletter",
    stimulus:
      "Maple Street Youth Theater — Costume Loft Renovation Brief\nDraft Excerpt: \"1) It is important to note at this point in time that our backstage costume loft has been experiencing a shortage of organized storage racks. 2) The main reason why this storage shortage matters is because stagehands spend fifteen minutes before every rehearsal searching for missing hats and coats. 3) Furthermore, in addition to losing rehearsal time, delicate wool capes get wrinkled on the floor, which causes them to become damaged and creased. 4) In order to solve this problem in an effective manner, our stage crew proposes installing three rolling cedar wardrobes.\"",
    teach:
      "Editing for economy of language across an entire piece goes beyond trimming one phrase at a time; it asks how every sentence earns its space in the whole paragraph without sacrificing specificity or formal tone. Look at the theater renovation brief as a complete text. Sentence 1 opens with a nine-word throat-clearing clause ('It is important to note at this point in time that') and turns a simple verb into a sluggish phrase ('has been experiencing a shortage of'). Sentence 2 repeats 'storage shortage' and doubles up 'reason why... is because'. Sentence 3 stacks twin transitions ('Furthermore, in addition to') and repeats 'wrinkled' as 'damaged and creased'. Sentence 4 pads 'To solve this problem effectively' into eleven words. Trimming all four sentences cuts nearly half the word count while keeping every concrete fact—fifteen minutes, hats, coats, wool capes, and three rolling cedar wardrobes—crystal clear.",
    guided: {
      prompt: "Look at Sentences 1 and 2 of the costume loft brief together. Which consolidated edit achieves economy of language across both sentences without losing any factual detail?",
      choices: [
        "It is important to note at this point in time that our backstage costume loft lacks storage racks, which is why stagehands lose rehearsal minutes.",
        "Because our backstage loft lacks organized racks, stagehands spend fifteen minutes before each rehearsal hunting for hats and coats.",
        "Our backstage costume loft has been experiencing a serious lack of organized racks, so stagehands search endlessly for misplaced props.",
      ],
      correct: 1,
      hint: "Cut the empty opener and 'reason why... is because' padding, while keeping the specific fifteen-minute cost and the exact wardrobe items.",
    },
    practice: {
      prompt: "Read Sentence 3 of the brief: 'Furthermore, in addition to losing rehearsal time, delicate wool capes get wrinkled on the floor, which causes them to become damaged and creased.' Which concise revision preserves the exact meaning and formal register?",
      choices: [
        "Furthermore, in addition to that, delicate wool capes get ruined on the floor.",
        "Also, the floor wrecks the capes when nobody hangs them up in the loft.",
        "Worse, floor piles crease and damage delicate wool capes.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each whole-piece editing move from a school library renovation brief to the exact economy principle it demonstrates.",
      pairs: [
        ["Deleting 'It is worth noting for readers that' before the opening claim", "Eliminate empty throat-clearing openers"],
        ["Combining two back-to-back sentences that both state the skylight leaks", "Merge overlapping sentences to remove cross-sentence repetition"],
        ["Replacing 'conduct an investigation into' with 'investigate'", "Restore strong active verbs hidden inside nouns"],
        ["Keeping exact measurements ('42 linear feet of oak shelving') while trimming filler", "Preserve concrete evidence while cutting dead weight"],
      ],
    },
    check: {
      prompt: "A peer reviewer proposes tightening Sentence 4 of the theater brief to read: 'We need wardrobes.' Why does that edit miss the standard for economy of language?",
      choices: [
        "Concision trims filler without sacrificing concrete precision—cutting 'stage crew', 'three', 'rolling', and 'cedar' erases the proposal's plan.",
        "A three-word sentence is grammatically incomplete in formal briefs because it lacks both a grammatical subject and a finite predicate verb.",
        "Formal school renovation proposals must retain polite phrases like 'in order to' and 'in an effective manner' to keep an objective tone.",
      ],
      correct: 0,
    },
    reteach:
      "Concise writing is not tiny writing; it is high-density writing where every word pays rent. When revising a full paragraph for economy, do three quick sweeps across the whole piece rather than polishing one sentence in isolation. Sweep 1 deletes empty runway phrases ('It is important to note that', 'In my personal opinion I believe that') so each sentence launches straight into its subject. Sweep 2 checks adjacent sentences for echoes—if Sentence 2 restates half of Sentence 1, subordinate one into a dependent clause or cut the echo. Sweep 3 protects precision: never delete exact numbers, materials, or causal links just to lower a word count.",
    transfer: {
      setting: "School library renovation proposal",
      prompt: "Which revised two-sentence excerpt from a library proposal maintains every factual detail while eliminating cross-sentence wordiness?",
      choices: [
        "At the present moment in time, the quiet study alcove lacks adequate wall outlets, and this ongoing shortage of wall outlets causes students to stretch cords across walkways.",
        "Because the quiet study alcove has only two outlets, students stretch cords across the walkway; installing a six-port floor strip removes that hazard.",
        "The quiet study alcove really needs way more electrical power strips soon because tangled charger cords are everywhere and students could trip while walking past tables.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three edited versions of the entire Maple Street Youth Theater costume brief. Which version exemplifies Grade 7 economy of language across the whole piece?",
      choices: [
        "Our backstage costume loft lacks organized racks, forcing stagehands to spend fifteen minutes before every rehearsal searching for hats and coats while floor piles crease delicate wool capes. To solve both issues, our stage crew proposes installing three rolling cedar wardrobes.",
        "At this point in time, our backstage costume loft has a shortage of storage racks. Because of this storage shortage, stagehands spend fifteen minutes before rehearsals searching, and in addition delicate wool capes get wrinkled and creased. In order to solve this problem in an effective manner, we propose three wardrobes.",
        "The theater loft has no racks, so rehearsal starts late and costumes get ruined. Our crew wants new wardrobes soon.",
      ],
      correct: 0,
      rubric: {
        what: "editing multi-sentence passages for economy of language while preserving precision, logic, and tone",
        notYet: "Leaves throat-clearing openers and cross-sentence repetition intact, or deletes key factual evidence to shorten text.",
        partly: "Trims obvious filler phrases inside single sentences, yet retains overlapping ideas across adjacent sentences.",
        yes: "Streamlines entire paragraphs by cutting filler, merging echoed claims, and restoring active verbs while preserving every precise fact.",
      },
    },
  },

  "ccss.writing.7.l.3a": {
    materials: "Redundancy & Wordiness Scalpel Card (Redundant Pairs | Padded Phrases -> Lean Equivalents) and a youth-council memo",
    stimulus:
      "City Youth Council Memo — Park Trail Signage\nDraft Excerpt: \"1) Due to the fact that hikers frequently miss the creek overlook, our committee reviewed the past history of trail complaints. 2) Each and every wooden sign along the south loop has faded to the point where it is completely illegible and impossible to read. 3) In the event that the parks department installs aluminum mile markers, visitors will receive advance warning before the steep switchback. 4) The final outcome will be a safer trail for the purpose of welcoming new hikers.\"",
    teach:
      "Precise, concise sentences eliminate two distinct kinds of verbal clutter: wordy prepositional clusters that can be swapped for a single word, and redundancies that say the same meaning twice. Inspect the trail-signage memo for both culprits. In Sentence 1, 'Due to the fact that' is a five-word detour for 'Because', and 'past history' is redundant since history is already in the past. In Sentence 2, 'Each and every' repeats itself, and 'completely illegible and impossible to read' says the same thing twice. In Sentence 3, 'In the event that' simply means 'If', and 'advance warning' repeats the built-in meaning of 'warning'. In Sentence 4, 'final outcome' is redundant ('outcome' is already final) and 'for the purpose of welcoming' tightens cleanly to 'that welcomes'.",
    guided: {
      prompt: "Examine Sentence 1 of the youth council memo: 'Due to the fact that hikers frequently miss the creek overlook, our committee reviewed the past history of trail complaints.' Which revision removes both the wordy phrase and the redundancy cleanly?",
      choices: [
        "Due to the fact that hikers miss the creek overlook, our committee reviewed previous past trail complaints.",
        "Because hikers frequently miss the creek overlook, our committee reviewed the past history of complaints.",
        "Because hikers frequently miss the creek overlook, our committee reviewed the history of trail complaints.",
      ],
      correct: 2,
      hint: "Replace the five-word cause phrase with one crisp subordinating conjunction, and drop the modifier that repeats the meaning of 'history'.",
    },
    practice: {
      prompt: "Look closely at Sentence 2: 'Each and every wooden sign along the south loop has faded to the point where it is completely illegible and impossible to read.' Which edit cuts every redundancy while keeping exact detail?",
      choices: [
        "Every wooden sign along the south loop has faded until it is illegible.",
        "Each and every wooden sign along the south loop has faded and cannot be read.",
        "All of the wooden signs along the south loop are completely faded and unreadable.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each wordy or redundant phrase from a seventh-grade nutrition lab summary with its crisp, precise replacement.",
      pairs: [
        ["at this point in time", "now"],
        ["an unexpected surprise in the data", "a surprise in the data"],
        ["revert back to the original baseline", "revert to the baseline"],
        ["has the ability to absorb moisture", "can absorb moisture"],
      ],
    },
    check: {
      prompt: "Read Sentence 3 of the memo again: 'In the event that the parks department installs aluminum mile markers, visitors will receive advance warning before the steep switchback.' Which revision removes both wordiness and redundancy without distorting meaning?",
      choices: [
        "In the event that the parks department installs aluminum mile markers, visitors will get warning beforehand.",
        "If the parks department installs aluminum mile markers, visitors will receive warning before the steep switchback.",
        "When the parks department installs markers, visitors will get an early advance notice.",
      ],
      correct: 1,
    },
    reteach:
      "Train your eye to hunt two specific clutter shapes during line editing. First, spot 'stuffed connectors'—multi-word phrases pretending to be one connector: swap 'due to the fact that' for 'because', 'in the event that' for 'if', 'at this point in time' for 'now', and 'for the purpose of' for 'to'. Second, run the Echo Test on noun and verb pairs: ask whether one word already hides inside the other. Because 'revert' already means 'go back', 'history' already means 'past', 'unanimous' already means 'complete agreement', and 'free' already defines a 'gift', cutting the echo sharpens your sentence instantly.",
    transfer: {
      setting: "School nutrition lab summary",
      prompt: "A lab partner writes: 'For the purpose of checking the basic fundamentals of yeast growth, we measured each and every sugar trial, and the end result was a completely unanimous conclusion.' Which revision eliminates all four redundancies/wordy phrases?",
      choices: [
        "For the purpose of checking yeast growth fundamentals, we measured every sugar trial and reached a completely unanimous conclusion.",
        "To check the basic fundamentals of yeast growth, we measured each and every sugar trial to find the final end result.",
        "To check the fundamentals of yeast growth, we measured every sugar trial and reached a unanimous conclusion.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Select the revised trail-signage announcement that eliminates every wordy phrase and redundancy while keeping all concrete park details intact.",
      choices: [
        "Due to the fact that south-loop trail signs are completely illegible, our committee proposes new aluminum markers for the purpose of giving advance warning before the steep switchback.",
        "Because south-loop wooden signs have faded until they are illegible, our committee proposes installing aluminum mile markers to warn hikers before the steep switchback.",
        "Because the old signs are faded and impossible to read, our committee reviewed past history and hopes the final outcome helps hikers.",
      ],
      correct: 1,
      rubric: {
        what: "identifying and revising wordiness and redundancy to achieve precise, concise expression",
        notYet: "Retains padded phrases ('due to the fact that') and redundant pairs ('past history', 'end result') during editing.",
        partly: "Replaces obvious wordy connectors with single words, yet leaves subtle redundancies like 'advance warning' or 'revert back' unedited.",
        yes: "Systematically replaces bloated phrases with precise single words and cuts redundant echoes without sacrificing specific meaning.",
      },
    },
  },

  // =========================================================================
  // ARGUMENT WRITING (6 skills)
  // =========================================================================

  "ccss.writing.7.w.1": {
    materials: "Claim & Counterclaim Architecture Map (Central Claim | Fair Opposing Claim | Ordered Reasons) and a school-board argument draft",
    stimulus:
      "Grade 7 School-Board Proposal — Shifting Middle-School Start Times to 8:30 a.m.\nDraft Excerpt: \"Starting middle school at 7:40 a.m. forces adolescents to wake during their deepest sleep cycle, which undermines morning focus and attendance. Moving the first bell to 8:30 a.m. would improve seventh- and eighth-grade academic readiness across the district. Some transportation planners and working families worry that a later bell would delay afternoon bus runs and complicate sibling pickup schedules. Even with that real scheduling challenge, tiered bus routing used in neighboring districts protects family routines while giving teens forty-five extra minutes of rest. First, sleep studies link later bells to higher first-period alertness; second, districts that adjusted schedules reported fewer morning tardies.\"",
    teach:
      "In Grade 7 argument writing, staking a position is only half the opening job—you must also acknowledge an alternate or opposing claim fairly and lay out your reasons in a logical order. Notice how the start-time proposal builds credibility in five deliberate moves. It frames a specific, arguable claim ('Moving the first bell to 8:30 a.m. would improve... academic readiness'), rather than a vague preference. Next, it names a genuine opposing concern held by transportation planners and families without mocking or distorting it. Immediately afterward, it shows why the main claim still holds through tiered bus routing, and then organizes its supporting reasons clearly so the reader can follow the line of logic before the evidence paragraphs even begin.",
    guided: {
      prompt: "Examine how the start-time draft handles the opposing viewpoint. Which statement accurately describes why acknowledging transportation and sibling-pickup concerns strengthens the writer's opening?",
      choices: [
        "It demonstrates that the writer understands real objections and can address them with a feasible solution rather than pretending no trade-offs exist.",
        "It weakens the central claim by proving that a 7:40 a.m. start time is the only workable schedule for working families.",
        "It replaces the need to organize supporting reasons because naming two sides automatically settles the debate.",
      ],
      correct: 0,
      hint: "Think about what happens to a school-board reader's trust when a writer openly faces a realistic objection and offers a practical response.",
    },
    practice: {
      prompt: "A classmate drafts this opposing-claim line for an argument favoring quiet study rooms during lunch: 'Only people who hate having fun think the library should stay open for loud group games.' Which revision acknowledges the alternate view fairly while staying aligned to the writer's claim?",
      choices: [
        "Nobody really needs loud group games at lunch anyway, so the library staff should definitely enforce complete silence across every table all week long.",
        "Group board games at lunch are actually far more enjoyable than silent studying, so students should spend every lunch period playing together in the library.",
        "While many students value lunchtime board games for friendship, reserving one silent wing keeps social play in the commons and protects quiet study.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each drafted sentence from a student argument about school phone pouches to its exact structural role in the opening.",
      pairs: [
        ["Oakview Middle should pilot locked classroom phone pouches during instructional blocks to raise sustained attention.", "Central arguable claim"],
        ["Some parents reasonably prefer direct text access in case after-school pickup plans shift unexpectedly.", "Fair acknowledgment of an opposing claim"],
        ["Keeping a dedicated front-office relay line preserves parent contact while removing mid-lesson screen alerts.", "Reasoned response bridging back to the claim"],
        ["First, notification pauses cut task-switching; second, classrooms with device storage show stronger group discussion.", "Logical preview of supporting reasons"],
      ],
    },
    check: {
      prompt: "Look at the order of ideas in an argument outline about adding a weekend makerspace hour: (A) Explain why volunteer supervision resolves staffing worries; (B) Introduce the main claim; (C) Acknowledge the principal's concern about Saturday custodian costs; (D) Present student survey data showing demand. Which sequence creates the clearest logical flow?",
      choices: [
        "D -> A -> C -> B",
        "B -> C -> A -> D",
        "C -> D -> B -> A",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Grade 7 argument opening as a balanced bridge with three load-bearing piers. Pier 1 sets your exact claim—debatable, specific, and grounded in a real issue. Pier 2 invites the smartest opposing claim onto the bridge on fair terms ('While critics note that...'), avoiding strawman exaggerations like 'Only lazy people think...'. Pier 3 lays down your organized roadmap of reasons so your reader sees both how you answer the objection and what logical sequence your body paragraphs will follow.",
    transfer: {
      setting: "City library teen advisory letter",
      prompt: "You are arguing that the public library should stay open until 8:00 p.m. on weeknights for middle-school study groups. Which opening pair best introduces the claim and acknowledges an opposing concern logically?",
      choices: [
        "Extending weekday library hours to 8:00 p.m. expands safe teen study space; while officials weigh utility costs, shifting one quiet morning hour keeps expenses flat.",
        "The public library closes way too early for busy middle schoolers, and anyone who opposes staying open until 8:00 p.m. simply refuses to support student homework habits.",
        "Public libraries provide quiet study tables, color printers, and research databases, and some families visit after dinner while other residents prefer reading on Saturday mornings.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three argument introductions written for a district committee considering year-round school gardens. Which introduction presents a clear claim, fairly acknowledges an opposing claim, and organizes its logical reasons?",
      choices: [
        "School gardens brighten campus grounds and grow fresh tomatoes for salads. People who dislike outdoor projects always complain about summer weeds and mud, which is completely silly because pulling weeds takes barely ten minutes after class. Everyone loves fresh produce.",
        "District middle schools should convert unused lawn strips into year-round teaching gardens. Although staff rightly weigh summer watering costs, drip timers and rotating family shifts solve upkeep. First, these plots supply biology labs; second, they cut cafeteria produce costs.",
        "Year-round school gardens involve numerous advantages and disadvantages for middle schools, including seasonal watering schedules, soil composition testing, vegetable harvests, volunteer coordination, and seventh-grade science standards, so district committees should think carefully.",
      ],
      correct: 1,
      rubric: {
        what: "introducing a defensible claim, acknowledging an opposing claim fairly, and organizing reasons logically",
        notYet: "States a broad preference without acknowledging alternate perspectives or lists reasons in an unstructured sequence.",
        partly: "Introduces a clear claim and mentions an opposing view, yet caricatures the objection or leaves reasons loosely ordered.",
        yes: "Frames a precise arguable claim, acknowledges a realistic opposing claim respectfully, and arranges reasons in a clear logical sequence.",
      },
    },
  },

  "ccss.writing.7.w.1.whole-piece": {
    materials: "Full-Argument Blueprint Rubric (Claim + Counterclaim | Sourced Evidence | Cohesion | Formal Tone | Supporting Close) and a stormwater-courtyard argument",
    stimulus:
      "Complete Grade 7 Argument Excerpt — Replacing the South Asphalt Lot with a Native Stormwater Courtyard\n\"[1] Converting the unused south asphalt lot into a permeable native-plant courtyard would reduce campus flooding while expanding outdoor science instruction. [2] Although facility managers reasonably caution that excavating old pavement costs more upfront than repaving, a 2025 county watershed grant covers 70 percent of green-infrastructure demolition for public schools. [3] Moreover, impermeable blacktop sends an estimated 18,000 gallons of untreated runoff into storm drains during a single one-inch rainstorm, according to the Metro Water Authority's campus audit. [4] Replacing that slab with crushed-gravel paths and deep-rooted prairie sedges traps rainwater on site and creates a living ecology plot steps from seventh-grade science rooms. [5] Because grant funding neutralizes the initial cost barrier while drainage and instructional gains compound every year, adopting the courtyard design is the most fiscally and environmentally responsible choice for our school.\"",
    teach:
      "Carrying an entire argument from claim to close requires every paragraph and sentence to reinforce the same case seamlessly. Trace how the five-part courtyard argument fits together as one disciplined whole. Part 1 establishes a sharp, two-benefit claim. Part 2 addresses a realistic opposing concern (excavation cost) with a verifiable counter-fact (the 2025 county watershed grant). Part 3 links forward with 'Moreover' and backs the drainage claim with concrete figures from a credible municipal audit. Part 4 connects that physical mechanism directly back to both halves of the opening claim (flood control plus science instruction), while holding a calm, formal register throughout. Finally, Part 5 delivers a conclusion that synthesizes cost, drainage, and learning rather than tacking on an unrelated plea.",
    guided: {
      prompt: "Read the full five-part stormwater courtyard argument carefully. Which evaluation explains how Parts 2, 3, and 4 work together to sustain the central claim?",
      choices: [
        "They repeat the opening claim three separate ways in slightly different phrasing so board readers memorize the core topic before the closing line.",
        "They counter the cost objection with grant data, prove runoff volume with an audit, and tie the courtyard back to drainage and science.",
        "They gradually shift the proposal away from campus flooding so the argument focuses exclusively on lowering annual asphalt repair bills.",
      ],
      correct: 1,
      hint: "Track what each middle section proves and notice how Part 4 reconnects to BOTH promises made in Part 1.",
    },
    practice: {
      prompt: "Suppose a writer replaces Part 5 of the stormwater argument with: 'In conclusion, asphalt is ugly and students also deserve newer basketball hoops near the gym.' Which core whole-argument flaw does that replacement introduce?",
      choices: [
        "It breaks formal tone with casual judgment and introduces an unsupported new demand unrelated to the body evidence.",
        "It relies on too many numerical figures from the Metro Water Authority instead of inviting readers to draw their own conclusions.",
        "It repeats the exact 70 percent county watershed grant statistic from Part 2 without placing a formal transition phrase first.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each component of the stormwater courtyard argument to the exact whole-piece writing standard it fulfills.",
      pairs: [
        ["Citing the Metro Water Authority's 18,000-gallon campus runoff audit", "Supports claims with relevant evidence from a credible source"],
        ["Opening Part 3 with 'Moreover' and Part 5 with 'Because grant funding neutralizes...'", "Creates cohesion showing how reasons and evidence connect"],
        ["Using objective phrases like 'fiscally and environmentally responsible choice'", "Maintains a steady formal style across the whole piece"],
        ["Balancing upfront demolition cost against multi-year grant and learning returns in Part 5", "Closes with a conclusion that follows from and supports the argument"],
      ],
    },
    check: {
      prompt: "An editor reviews a peer's whole argument advocating a school bike-repair station. The draft has a clear claim, a fair counterclaim, and a formal closing, yet every body paragraph relies solely on 'my cousin told me' anecdotes. Which missing pillar weakens the entire piece most severely?",
      choices: [
        "The draft lacks varied paragraph lengths and subheadings to look visually balanced across the printed page.",
        "The draft lacks a brand-new unrelated campus proposal introduced inside the concluding paragraph for extra weight.",
        "The draft lacks credible source evidence and logical reasoning connecting verifiable data to its central claim.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a complete Grade 7 argument as a five-link chain: Claim + Counterclaim -> Credible Evidence + Reasoning -> Cohesive Bridges -> Formal Voice -> Supporting Close. If even one link snaps—say, strong statistics paired with sarcastic insults, or formal tone paired with an ending that wanders onto a different topic—the whole chain loses persuasive tension. Before finalizing an argument essay, read it once exclusively to verify that your body evidence proves every word promised in your claim, and that your conclusion harvests only the proof you actually built.",
    transfer: {
      setting: "School facilities committee proposal",
      prompt: "You are checking a complete mini-argument proposing refillable water-bottle stations in the gym hallway. Which draft integrates claim, counterclaim, credible evidence, cohesion, formal style, and a supporting close without breaking any link?",
      choices: [
        "Refillable bottle stations are way better than gross, lukewarm old fountains that nobody wants to touch after gym class. Everybody knows disposable plastic bottles pollute oceans and ruin landfills everywhere. Sure, some people complain about plumbing money, whatever, yet kids stay thirsty all afternoon. Buy them right now so our gym hallway stops looking totally outdated and boring.",
        "Installing two bottle-fill stations outside the gym cuts plastic waste and encourages hydration. While plumbing retrofits cost money upfront, district facilities data show payback within three years, and a nearby middle school saw discarded bottles drop 62 percent. Because verified waste savings outweigh a modest retrofit, funding both stations is a sound investment.",
        "Clean drinking water is essential for adolescent physical health, and middle-school gymnasiums have hosted intramural basketball and volleyball leagues for decades. Filtered bottle stations use infrared sensors to dispense chilled tap water, and custodians replace internal carbon cartridges quarterly. In conclusion, seventh graders should also be allowed to redesign gym uniforms next autumn.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three complete mini-arguments written for a municipal youth council on restoring a neighborhood footbridge. Which draft successfully unites every Grade 7 argument component from claim to close?",
      choices: [
        "The city obviously needs to fix the creek footbridge right away before another wet winter hits. My friends and I completely hate walking a mile around the noisy highway overpass, and anyone on the council who votes no clearly never walks anywhere near our neighborhood. Also, while crews are out there with tools, the city should build a brand-new covered skate rink next door.",
        "The Elm Creek footbridge was originally constructed in 1968 using treated timber trusses, steel bolts, and reinforced concrete abutments along the northern bank. Many local residents cross the creek daily on their way to grocery shops, whereas morning commuters typically drive across Maple Avenue two blocks south. In summary, pedestrian bridges serve as useful crossings over waterways.",
        "Rebuilding the Elm Creek footbridge with steel decking restores a safe walking corridor for three hundred student commuters. Although critics cite higher upfront steel prices than timber, city engineering logs confirm galvanized spans last twice as long with half the annual upkeep. Consequently, lower lifecycle cost and safer car-free access make steel restoration the wisest choice.",
      ],
      correct: 2,
      rubric: {
        what: "uniting claim, fair counterclaim, sourced reasoning, cohesion, formal tone, and supporting close in a whole argument",
        notYet: "Presents an unsupported opinion, drops formal register, or ends with an unrelated claim disconnected from body paragraphs.",
        partly: "Combines a clear claim and relevant evidence, yet leaves either the opposing view unaddressed or transitions and conclusion loosely tied.",
        yes: "Integrates a precise claim, fair counterclaim response, credible evidence, cohesive bridges, steady formal tone, and a grounded closing into one coherent argument.",
      },
    },
  },

  "ccss.writing.7.w.1b": {
    materials: "Source Credibility & Logic Filter (Authority | Verifiability | Relevance | Logical Warrant) and a cafeteria-waste argument notes sheet",
    stimulus:
      "Student Evidence Notes — Replacing Polystyrene Cafeteria Trays with Washable Trays\nClaim: Switching from single-use foam trays to reusable polypropylene trays reduces school landfill volume and long-term supply costs.\nCandidate Evidence:\n• Source A (2025 District Facilities Waste Audit): \"Westside Middle discarded 112,000 foam trays last year, spending $6,400 annually on restocking and dumpster hauling.\"\n• Source B (Anonymous Lunchroom Poll on a Social Video App): \"99% of kids think foam trays squeak horribly and are basically poison!\"\n• Source C (Regional Municipal Compost & Recycling Office, 2024): \"Expanded polystyrene food trays are not accepted in curbside or commercial recycling streams due to food contamination.\"\n• Source D (Foam Tray Distributor Sales Flyer): \"Single-use foam trays are the cleanest, most modern dining experience available.\"",
    teach:
      "Backing up an argument in Grade 7 demands two paired standards: evidence must come from accurate, credible sources, AND your reasoning must show logically how that evidence proves your claim. Inspect the four candidate sources for the cafeteria-tray argument. Source A is a primary district facilities audit with concrete, verifiable numbers showing both landfill volume (112,000 trays) and recurring cost ($6,400/year). Source C comes from the municipal recycling authority and explains why foam trays inevitably head to landfills rather than recycling. By contrast, Source B is an anonymous, unverified social-media claim packed with exaggeration, and Source D is promotional advertising with an obvious financial bias and zero verifiable data. Even with strong sources like A and C, you still must add explicit reasoning explaining how the multi-year cost of washable trays compares against $6,400 spent every single year.",
    guided: {
      prompt: "Looking at the four candidate sources in the cafeteria-tray notes, which pairing provides accurate, credible evidence that directly backs both halves of the writer's claim?",
      choices: [
        "Source B and Source D, because both reflect strong opinions from students and manufacturers involved in school lunches",
        "Source A and Source B, because the anonymous poll confirms students dislike foam trays while the audit provides volume numbers",
        "Source A and Source C, because the district audit quantifies waste and yearly cost while the municipal agency confirms foam trays cannot be recycled",
      ],
      correct: 2,
      hint: "Check who published each source, whether it relies on verifiable data rather than sales claims or anonymous rumors, and whether it proves landfill volume and cost.",
    },
    practice: {
      prompt: "A student quotes Source A ('Westside Middle discarded 112,000 foam trays last year, spending $6,400 annually') and stops without adding commentary. Which reasoning sentence best explains how this evidence proves the long-term cost claim?",
      choices: [
        "This figure proves that 112,000 foam trays is an astonishingly large lunchroom quantity that immediately surprises almost every student and parent who hears it.",
        "Because durable washable trays cost less upfront than one year of foam restocking, the school breaks even quickly and cuts recurring supply bills.",
        "Therefore, every middle-school student should also pack reusable cloth napkins from home and ask the cafeteria to stop serving boxed milk cartons.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Evaluate each piece of candidate evidence for a seventh-grade argument about adding shaded benches to bus stops by matching it to the right credibility verdict.",
      pairs: [
        ["County Public Health Heat-Index Report measuring 104°F afternoon pavement temperatures at unshaded stops", "Credible, relevant primary data directly supporting heat-safety claim"],
        ["A bench-manufacturing company's slogan claiming 'Our steel benches make every town twice as happy!'", "Biased promotional claim lacking verifiable evidence"],
        ["A 2009 travel blog recalling one hot summer afternoon in another state", "Outdated, anecdotal, and geographically off-target"],
        ["City Transit Authority ridership log showing 420 middle-school boardings daily on Routes 4 and 9", "Credible institutional evidence establishing scope of student need"],
      ],
    },
    check: {
      prompt: "Why is Source D (the foam-tray distributor flyer) unsuitable as primary proof in a Grade 7 argument essay even though it comes from a real printed brochure?",
      choices: [
        "It carries a commercial conflict of interest and offers subjective sales praise rather than independent, verifiable evidence.",
        "Printed promotional brochures can never be cited in middle-school essays because academic rubrics accept only online articles.",
        "It comments on dining cleanliness, and formal essays about cafeteria budgets are not allowed to mention student hygiene habits.",
      ],
      correct: 0,
    },
    reteach:
      "Before letting any fact enter your argument paragraph, run it through a two-gate checkpoint: Credibility First, Reasoning Second. At Gate 1, ask who produced the information, what evidence backs it, and whether the publisher has a motive to sell something or exaggerate; peer-reviewed studies, government or district audits, and nonpartisan reference agencies clear the gate while anonymous posts and sales flyers stay outside. At Gate 2, never drop a quotation naked onto the page—write one clear reasoning sentence right after it that explicitly bridges the numbers to your claim ('This finding matters because...').",
    transfer: {
      setting: "Debate on school recess and brain breaks",
      prompt: "You are arguing that a 15-minute midday outdoor movement break boosts afternoon math concentration in Grade 7. Which evidence-and-reasoning pair is both credible and logically sound?",
      choices: [
        "My older brother's personal gaming blog insists that sitting inside classrooms all afternoon feels exhausting, which proves outdoor breaks raise seventh-grade math scores.",
        "An athletic-shoe company's bright spring advertisement claims active teens thrive outdoors, proving middle schools should double gym equipment budgets starting this semester.",
        "A 2024 university study of 1,400 middle schoolers recorded a 14 percent jump in post-lunch focus accuracy after brief outdoor walks, indicating midday breaks aid afternoon math.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three body paragraphs arguing for native drought-tolerant landscaping around a middle-school track. Which paragraph supports its claim with accurate, credible source evidence and clear logical reasoning?",
      choices: [
        "Per the Municipal Water District's 2025 turf audit, Kentucky bluegrass needs 28 inches of summer irrigation versus 8 inches for native buffalo grass. Replanting the track border with buffalo grass therefore cuts water demand by over two-thirds while keeping turf green.",
        "Almost everyone on my block agrees that conventional grass drinks far too much tap water and looks crisp and brown by mid-August. One commercial lawn-care brochure I skimmed promised native flowers make schools look awesome, so the district must tear up the entire football field tomorrow.",
        "According to a 1998 botanical magazine archived from another continent, tropical rainforest ferns prefer damp canopy shade and acidic compost soil. This fascinating plant detail clearly demonstrates why our athletics committee should install native drought-tolerant grasses beside the asphalt track.",
      ],
      correct: 0,
      rubric: {
        what: "supporting argument claims with logical reasoning and relevant evidence from accurate, credible sources",
        notYet: "Relies on unverified anecdotes, biased ads, or off-topic quotes without explaining how evidence backs the claim.",
        partly: "Selects a credible, relevant fact or statistic, yet leaves the logical bridge connecting that data to the claim implicit.",
        yes: "Selects accurate, verifiable evidence from credible sources and supplies explicit logical reasoning proving how the evidence supports the claim.",
      },
    },
  },

  "ccss.writing.7.w.1c": {
    materials: "Argument Cohesion Bridge Deck (Concession | Addition | Evidence Link | Consequence) and a student-transit-pass argument draft",
    stimulus:
      "Grade 7 Civic Essay Draft — Free Year-Round Transit Passes for Middle Schoolers\n\"1) Offering free year-round city bus passes to Grades 6–8 students increases attendance at after-school tutoring and library programs. 2) [GAP A] some city councilors worry about lost fare revenue, youth riders account for less than 3 percent of annual bus ticket sales. 3) [GAP B] a 2024 pilot in neighboring Tacoma showed youth evening library visits climbed 29 percent once passes went free. 4) [GAP C], expanding student passes delivers major educational returns at minimal cost to the transit budget.\"",
    teach:
      "A sharp argument can still feel disconnected if sentences sit side by side like loose bricks without mortar. Cohesion comes from choosing exact words, phrases, and clauses that tell the reader HOW each claim, counterclaim, reason, and piece of evidence connects to the one before it. Look at the three gaps in the student transit draft. Gap A introduces a concession ('some city councilors worry...') that is immediately answered inside the same sentence, calling for a subordinating clause marker like 'Although' or 'Even though'. Gap B bridges from countering the cost objection to adding concrete proof of the educational benefit, fitting a reinforcing phrase like 'In fact, evidence from...' or 'Moreover,'. Gap C draws a reasoned conclusion from the combined financial and attendance data, matching a consequence transition such as 'Consequently,' or 'As a result,'.",
    guided: {
      prompt: "Inspect Gaps A, B, and C in the transit-pass draft. Which trio of connecting words and phrases accurately clarifies the logical relationship at every joint?",
      choices: [
        "Gap A: 'Although' | Gap B: 'Moreover,' | Gap C: 'Consequently'",
        "Gap A: 'Therefore' | Gap B: 'For instance, however,' | Gap C: 'Meanwhile'",
        "Gap A: 'Because' | Gap B: 'In contrast,' | Gap C: 'Similarly'",
      ],
      correct: 0,
      hint: "Identify the logical job at each gap in order: concession to a worry, adding strong new proof, and drawing a final consequence.",
    },
    practice: {
      prompt: "Read these two adjacent sentences from a body paragraph: 'In Portland's youth-pass study, families saved an average of $340 per school year. Parents reported fewer missed appointments and higher club participation.' Which linking clause best clarifies how the second sentence flows from the first?",
      choices: [
        "Despite those significant annual household savings, parents reported fewer missed appointments and higher club participation.",
        "Because those fare savings eased a weekly budget strain, parents reported fewer missed appointments and higher club participation.",
        "Next in strict chronological order afterward, parents reported fewer missed appointments and higher club participation.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each argument transition phrase or clause to the exact logical relationship it signals between claims, counterclaims, and evidence.",
      pairs: [
        ["Although budget analysts note short-term fare reductions,", "Concession acknowledging an opposing claim before answering it"],
        ["This 29 percent jump in library attendance directly backs the educational claim.", "Evidence-to-claim link tying data back to a core reason"],
        ["Furthermore, lower morning drop-off traffic eases congestion near campus gates.", "Addition introducing a second supporting reason"],
        ["Consequently, the modest transit subsidy pays back across the district.", "Result drawing a logical conclusion from combined evidence"],
      ],
    },
    check: {
      prompt: "A writer uses 'On the other hand,' to connect a paragraph's supporting statistic directly to the claim it proves: 'Youth passes cut car drop-offs by 18 percent. On the other hand, this proves passes reduce neighborhood traffic.' Why does that transition disrupt cohesion?",
      choices: [
        "Because 'On the other hand,' is reserved exclusively for the opening thesis sentence of a comparative essay.",
        "Because formal style rules prohibit placing any multi-word transition phrase immediately after a numerical statistic.",
        "Because 'On the other hand,' signals contrast, whereas the second sentence confirms the statistic's conclusion (fitting 'Clearly,' or 'This drop shows').",
      ],
      correct: 2,
    },
    reteach:
      "Never treat transitions as decorative stickers you sprinkle anywhere a sentence begins. Before picking a connector, whisper the hidden relationship between Sentence A and Sentence B in plain English: 'Am I conceding an objection?' -> use 'Although...' or 'While critics note...'. 'Am I proving the claim with data?' -> use 'For example,' or 'This survey confirms that...'. 'Am I stacking another reason?' -> use 'In addition,' or 'Moreover,'. 'Am I pulling out the logical takeaway?' -> use 'Therefore,' or 'Consequently,'. Upgrading from single words ('Also') to full cohesive clauses ('Because this data confirms...') weaves claims, reasons, and evidence into one tight fabric.",
    transfer: {
      setting: "School newspaper editorial on open-campus band practice",
      prompt: "Choose the revision that weaves the claim, opposing concern, and evidence together using accurate clause-level cohesion.",
      choices: [
        "While neighboring classes require quiet during testing, shifting brass rehearsals to the annex prevents disruption; moreover, meter logs stay below 42 decibels, proving both groups coexist.",
        "Because neighboring classrooms understandably require quiet during testing weeks, moving brass rehearsals to the acoustic annex prevents disruption; on the other hand, meter logs stay below 42 decibels.",
        "First, neighboring classrooms require quiet during testing weeks. Second, moving brass rehearsals to the annex prevents disruption. Next, sound-meter logs stay below 42 decibels. Also, both groups share space.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read these three revisions of a paragraph arguing for earlier access to the school computer lab. Which version uses varied words, phrases, and clauses to clarify every logical link without a single mismatched transition?",
      choices: [
        "Opening the computer lab at 7:30 a.m. helps middle schoolers without home printers. However, a recent district parent survey showed 38 percent of households share one laptop. Meanwhile, opening early costs nothing extra because the media specialist already arrives at 7:20 a.m.",
        "Opening the computer lab at 7:30 a.m. helps middle schoolers without home printers. For example, a recent district parent survey showed 38 percent of households share one laptop. Instead, the media specialist already unlocks the wing at 7:20 a.m., so opening early adds zero staffing cost.",
        "Opening the computer lab at 7:30 a.m. closes a real hardware gap. Specifically, a district survey found 38 percent of households share one laptop. Although critics expect added supervision costs, the librarian already arrives at 7:20 a.m.; consequently, early access boosts equity without new payroll.",
      ],
      correct: 2,
      rubric: {
        what: "using cohesive words, phrases, and clauses to clarify relationships among claims, counterclaims, reasons, and evidence",
        notYet: "Leaves claims, counterclaims, and evidence disconnected or inserts transitions that contradict the actual logic.",
        partly: "Uses basic single-word transitions ('First', 'Also') between points, yet relies on repetitive bridges rather than clause-level cohesion.",
        yes: "Weaves claims, counterclaims, reasons, and evidence together with exact phrasal and clausal connectors that clarify every logical turn.",
      },
    },
  },

  "ccss.writing.7.w.1d": {
    materials: "Formal Register & Respectful Rebuttal Gauge (Objective Academic Tone vs. Informal/Dismissive Drift) and a library-plaza argument draft",
    stimulus:
      "Grade 7 Civic Letter Draft — Keeping Skateboards Permitted on the Library Plaza Perimeter Path\n\"1) The city's proposed total ban on skateboards near Central Library overlooks a practical middle ground. 2) Look, I get that some grumpy people freak out whenever a board rolls past, and honestly banning everything is just a super lazy fix. 3) Designated low-speed perimeter racks would keep pedestrian entryways completely clear while preserving safe commuting for middle schoolers. 4) Anyone who still insists on a total ban clearly doesn't care if teens show up at the library at all.\"",
    teach:
      "Holding a formal style is easy when you are listing neutral facts; the real Grade 7 test arrives when you disagree with an opposing view. Look at how the library-plaza letter slips out of formal register right where disagreement heats up. Sentences 1 and 3 maintain crisp, respectful academic style—third-person framing, precise nouns ('practical middle ground', 'pedestrian entryways'), and zero slang. By contrast, Sentence 2 drops into conversational filler ('Look, I get that', 'honestly'), colloquial exaggeration ('freak out', 'super lazy'), and name-calling ('grumpy people'). Sentence 4 escalates into an ad hominem accusation ('clearly doesn't care') that alienates decision-makers. Replacing personal digs with calm, evidence-oriented language actually makes your disagreement far more persuasive.",
    guided: {
      prompt: "Inspect Sentence 2 of the library-plaza draft: 'Look, I get that some grumpy people freak out whenever a board rolls past, and honestly banning everything is just a super lazy fix.' Which revision preserves the writer's exact disagreement while restoring a formal, respectful style?",
      choices: [
        "Honestly, library patrons who get annoyed by rolling boards just need to chill out because banning everything is totally unfair to teens.",
        "Although patrons rightly expect clear, safe walkways, a blanket ban overlooks simpler design fixes that serve pedestrians and commuters alike.",
        "The city council should probably ban skateboards across the plaza after all so nobody ever feels uncomfortable near the front library steps.",
      ],
      correct: 1,
      hint: "Strip out slang ('freak out', 'super lazy'), name-calling ('grumpy people'), and conversational openers ('Look, I get that') while keeping the firm critique of a blanket ban.",
    },
    practice: {
      prompt: "Examine Sentence 4 of the draft: 'Anyone who still insists on a total ban clearly doesn't care if teens show up at the library at all.' Which formal revision addresses the same policy consequence without attacking opponents' motives?",
      choices: [
        "Supporters of a total plaza ban are being thoroughly selfish and ignoring how hard local teens work on their weekly research projects.",
        "You should never tell seventh graders to leave their boards at home unless you want the library's study wing sitting completely empty.",
        "Enacting a complete ban without perimeter racks risks discouraging student commuters who rely on boards to reach afternoon study sessions.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each rebuttal line from a middle-school debate on grading homework for completion vs. accuracy as Formal Respectful Disagreement or Informal/Dismissive Drift.",
      pairs: [
        ["While advocates of accuracy-only grading aim to uphold high standards, penalizing early practice errors can deter risk-taking.", "Formal respectful disagreement (objective, third-person, precise)"],
        ["Seriously, giving zeros on rough-draft practice is the worst idea ever invented by adults.", "Informal/dismissive drift (slang, hyperbole, hostile tone)"],
        ["Contrary to the claim that completion credit lowers rigor, pairing effort feedback with mastery quizzes preserves accountability.", "Formal respectful disagreement (measured rebuttal anchored in policy)"],
        ["If you disagree with this plan, you probably forgot what seventh-grade algebra even feels like.", "Informal/dismissive drift (second-person dig targeting the opponent)"],
      ],
    },
    check: {
      prompt: "Why does maintaining a formal, respectful tone during a rebuttal strengthen a seventh-grade argument more effectively than sarcasm or emphatic slang?",
      choices: [
        "An objective register keeps readers focused on reasoning and evidence instead of putting them on edge with personal jabs.",
        "Formal style prohibits disagreeing directly with adults or public officials, keeping every seventh-grade essay neutral.",
        "Using formal vocabulary disguises thin evidence so committee readers stop verifying whether cited statistics hold up.",
      ],
      correct: 0,
    },
    reteach:
      "When editing an argument for formal style, run the 'Mayor's Desk' filter on every sentence where you push back against an opponent. Highlight and replace four specific tone breakers: (1) conversational openers ('Look,', 'Honestly,', 'Like,'), (2) contractions or slang intensifiers ('super lazy', 'freak out', 'totally'), (3) accusing second-person 'you' ('You clearly don't care'), and (4) motive attacks ('grumpy people'). Critique the POLICY and its measurable effects—never the character of the person who proposed it. Firm, courteous precision reads as mature authority.",
    transfer: {
      setting: "District dress-code committee statement",
      prompt: "A seventh grader is countering the claim that hooded sweatshirts interfere with hallway identification. Which rebuttal maintains a respectful, formal style?",
      choices: [
        "Banning hooded sweatshirts indoors is totally ridiculous because classrooms are freezing all winter and nobody actually hides their face all day anyway.",
        "Although staff rightly prioritize clear hallway visibility, requiring hoods to stay lowered indoors preserves safety without banning warm layered clothing.",
        "If dress-code committee members sat in a chilly north-wing science room for five minutes, you would immediately throw out this silly rule for good.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Select the paragraph disagreeing with a proposed reduction in middle-school art electives that sustains a formal, respectful style from start to finish.",
      choices: [
        "Although tight budgets force hard trade-offs, trimming visual-arts electives to nine weeks undercuts spatial reasoning that aids geometry and design. Funding semester-long studio classes through shared grants balances fiscal discipline with student growth.",
        "Cutting middle-school art class down to nine short weeks is honestly a terrible move that shows zero respect for creative kids. Sure, district budgets are tight, whatever, yet ditching studio electives just makes school super dull for almost everyone.",
        "You can't just erase half of our middle-school art classes and expect seventh graders to feel excited about school anymore! People who only stare at budget spreadsheets all day clearly don't get that hands-on drawing helps in math and engineering too.",
      ],
      correct: 0,
      rubric: {
        what: "establishing and maintaining a respectful, objective formal style even when countering opposing views",
        notYet: "Uses slang, contractions, second-person scolding, or dismissive labels when addressing opposing viewpoints.",
        partly: "Maintains formal diction while stating own reasons, yet slips into casual or sarcastic phrasing when rebutting counterclaims.",
        yes: "Consistently sustains objective third-person diction, precise vocabulary, and respectful policy-focused rebuttals throughout the argument.",
      },
    },
  },

  "ccss.writing.7.w.1e": {
    materials: "Concluding-Impact Checklist (Follows From Evidence | Synthesizes Main Claim | Projects Stakes Without Adding Unargued Claims) and a peer-tutoring argument draft",
    stimulus:
      "Grade 7 Argument Essay Excerpt — Creating a Peer-Tutoring Lab During Weekly Advisory\nBody Summary:\n• Claim: Launching a trained eighth-and-seventh-grade peer-tutoring lab during Wednesday advisory would raise math and writing mastery across the school.\n• Reason 1 & Evidence: A 2024 middle-school literacy review found that structured peer tutoring improved tutee quiz scores by an average of 11 percent while deepening tutors' own conceptual grasp.\n• Reason 2 & Evidence: Hosting the lab inside the existing 35-minute advisory period requires zero extra bus transportation or after-school staffing pay.\n• Counterclaim Answered: Short two-hour tutor workshops using clear step-by-step checklists prevent peers from simply handing out answers.",
    teach:
      "A strong concluding section does far more than paste the opening sentence back in different words or wave goodbye with 'That is why I am right.' In Grade 7 argument writing, your conclusion must both FOLLOW FROM the evidence you actually presented and SUPPORT the argument so its full force lands with the audience. Look at the peer-tutoring summary: the writer proved academic gains for both partners, zero added bus or payroll cost, and built-in quality training. An effective conclusion weaves those three threads together into one forward-looking synthesis—showing why adopting the Wednesday lab is practical right now—without smuggling in a brand-new, unargued topic (like changing grading scales or buying new laptops).",
    guided: {
      prompt: "Based strictly on the peer-tutoring body summary, which concluding paragraph best follows from AND strengthens the writer's argument?",
      choices: [
        "In conclusion, my essay argued for a peer-tutoring lab during Wednesday advisory. Peer tutoring raises quiz scores, uses zero extra buses, and uses checklists. Thank you very much for reading my entire essay today.",
        "Besides launching Wednesday tutoring right away, our school board should also cut daily homework packets in half and serve free hot breakfast in advisory so seventh graders feel completely energized every morning.",
        "When a zero-cost schedule shift raises quiz mastery, deepens mentors' grasp, and maintains quality via checklists, delaying wastes proven growth. Piloting Wednesday tutoring this spring builds an enduring bridge inside the school day.",
      ],
      correct: 2,
      hint: "Reject the ending that merely repeats a flat checklist and the ending that introduces brand-new unargued proposals; look for synthesis plus purposeful impact.",
    },
    practice: {
      prompt: "A writer drafts this conclusion for the peer-tutoring essay: 'Because peer tutoring helps students succeed, the district should also hire three new reading specialists and build a larger media center.' Why does this conclusion weaken the argument?",
      choices: [
        "It introduces costly new demands that contradict the essay's zero-added-cost evidence and were never argued in the body.",
        "It forgets to open with the phrase 'In conclusion,' so readers cannot tell the essay has reached its final paragraph.",
        "It mentions students succeeding, which repeats an idea that already appeared earlier in the thesis statement.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Diagnose each drafted closing sentence from a student argument about installing solar panels on the school gym roof.",
      pairs: [
        ["So those are the three reasons why solar panels on the gym roof are good.", "Flat mechanical restatement adding zero closing force"],
        ["With utility savings covering upkeep and live watt-meters fueling science labs, roofing the gym with solar arrays turns everyday sunlight into lasting fiscal and academic value.", "Strong synthesis following from and reinforcing the argument"],
        ["Furthermore, the district should replace all school buses with electric shuttles by next month.", "Unargued new claim introduced too late to prove"],
        ["Although solar panels might actually fail in winter clouds, maybe we could try them anyway.", "Self-undermining close contradicting the essay's central stance"],
      ],
    },
    check: {
      prompt: "Which strategy helps an argument's conclusion land harder without introducing brand-new, unproven evidence?",
      choices: [
        "Adding three dramatic statistics from a brand-new topic that never appeared anywhere inside the essay's body paragraphs.",
        "Synthesizing how the body's proven reasons interlock and framing the practical stakes of acting on the proposal.",
        "Copying the opening thesis statement verbatim and adding double exclamation points to create stronger final energy.",
      ],
      correct: 1,
    },
    reteach:
      "Compare your argument essay to a courtroom closing statement. A lawyer in closing arguments is NOT allowed to introduce surprise new witnesses (brand-new unargued claims), nor would a skilled lawyer simply read their opening script word for word. Instead, they step back so the jury sees how every proven piece of evidence locks together, remind them why the opposing concern has already been resolved, and state clearly what action follows logically from the record. Apply that exact three-beat pattern—Synthesize the proven links, Reaffirm the resolved objection, Frame the practical stakes—and your conclusion will land with real authority.",
    transfer: {
      setting: "Proposal for bilingual school-entrance signage",
      prompt: "Body paragraphs proved that multilingual campus signs cut family check-in confusion, cost under $450 using student-designed templates, and require no ongoing upkeep. Which closing section follows from and strengthens this argument?",
      choices: [
        "To sum up my three body paragraphs, multilingual entrance signs are cheap to print, very helpful for parents, and require no maintenance, so I sincerely hope our principal approves my proposal.",
        "Beyond installing welcome signs by the front doors, the district should also fund free evening language courses for adults and completely rewrite the student handbook before autumn registration begins.",
        "For under $450 and zero upkeep, student-designed multilingual signs remove a daily barrier for visiting families. Installing them before fall open house turns campus inclusion into visible practice at every door.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review these three conclusions for an essay arguing that seventh graders should complete one local civic-service reflection per semester (body evidence: boosts community awareness, aligns with social-studies standards, and offers flexible home/school options). Which ending best satisfies Grade 7 argument standards?",
      choices: [
        "In conclusion, civic-service reflections are genuinely great for every student, and our district should also let seventh graders vote on weekly cafeteria menus and extend summer vacation by one full week next June.",
        "Embedding flexible, standards-aligned civic reflections each semester links classroom social studies to real neighborhood needs without straining families—equipping seventh graders to practice citizenship thoughtfully.",
        "In summary, my five-paragraph essay clearly proved that civic-service reflections build awareness, align with seventh-grade social-studies standards, and offer flexible options, which proves my opening claim is right.",
      ],
      correct: 1,
      rubric: {
        what: "writing a concluding section that follows logically from body evidence and amplifies the argument's force",
        notYet: "Ends abruptly, copies the thesis verbatim, or introduces unrelated new claims absent from the essay's body.",
        partly: "Summarizes the body's main reasons accurately, yet reads like a mechanical list without synthesizing stakes or significance.",
        yes: "Synthesizes proven reasons and resolved objections into a cohesive, forward-looking conclusion that follows directly from and strengthens the argument.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE / EXPLANATORY WRITING (7 skills — first 3 in Part 2)
  // =========================================================================

  "ccss.writing.7.w.2": {
    materials: "Whole-Piece Explanatory Blueprint (Topic Selection | Logical Organization | Analytical Depth | Objective Synthesis) and a marine-biology article draft",
    stimulus:
      "Grade 7 Explanatory Article Excerpt — How Deep-Sea Organisms Use Bioluminescence\n\"[1] Below 200 meters, sunlight fades into permanent twilight, yet more than 75 percent of open-ocean creatures manufacture their own light through a chemical reaction called bioluminescence. [2] Inside specialized organs called photophores, an enzyme named luciferase reacts with a light-emitting molecule called luciferin, releasing cold blue-green light that wastes almost no energy as heat. [3] Rather than serving a single display purpose, marine biologists classify this living light into three survival roles: hunting prey, deterring predators, and signaling mates. [4] Anglerfish dangle bacteria-filled lures to draw curious fish within striking range, whereas the hatchetfish dims its belly photophores to match faint overhead light—a camouflage method known as counterillumination. [5] Because blue wavelengths travel farthest through seawater, this biological chemistry lets deep-sea species communicate and survive where solar light never reaches.\"",
    teach:
      "Writing a complete Grade 7 informative piece means going beyond listing miscellaneous facts—you must select relevant content, organize it around a purposeful analytical frame, and explain how the pieces work together. Look at the bioluminescence excerpt as a cohesive whole. Part 1 hooks readers with a clear geographic context (below 200 meters) and defines the central phenomenon. Part 2 explains the underlying mechanism with precise vocabulary ('photophores', 'luciferase', 'luciferin', 'cold blue-green light'). Part 3 establishes a clean classification frame (three survival roles) that prepares readers for Part 4's concrete paired examples (anglerfish hunting vs. hatchetfish counterillumination). Part 5 closes by connecting the physics of blue wavelengths directly back to the opening setting—turning separate marine facts into unified scientific explanation.",
    guided: {
      prompt: "Examine how the five parts of the bioluminescence article work together. Which statement best explains why this excerpt qualifies as a well-analyzed informative piece rather than a loose collection of ocean trivia?",
      choices: [
        "It selects linked details—chemical reaction, classified roles, contrasting species, and wavelength physics—to explain deep-sea survival.",
        "It layers dramatic personal opinions throughout all five sentences urging readers to fund deep-sea submarines instead of space telescopes.",
        "It arranges assorted marine trivia in neat alphabetical order from anglerfish to hatchetfish without defining any biological terms.",
      ],
      correct: 0,
      hint: "Notice how each part builds logically on the one before it—context -> chemical mechanism -> classification -> examples -> physics synthesis.",
    },
    practice: {
      prompt: "Suppose a student wants to add one more detail into Part 4 of the bioluminescence article. Which candidate fact belongs inside this analytical explanation rather than distracting from it?",
      choices: [
        "Many coastal science aquariums sell glow-in-the-dark plush anglerfish keychains and laminated ocean posters in their museum gift shops.",
        "Deep-sea research submersibles such as Alvin were first engineered in the 1960s and painted bright white and orange for deck visibility.",
        "Vampire squids eject clouds of luminous mucus when threatened, momentarily blinding pursuing predators while retreating into darkness.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each section of the bioluminescence article to the exact informative-writing job it executes.",
      pairs: [
        ["Explaining how luciferase reacts with luciferin inside photophores", "Analyzes the core mechanism using precise domain vocabulary"],
        ["Grouping uses into hunting prey, deterring predators, and signaling mates", "Organizes complex information through clear classification"],
        ["Contrasting anglerfish lures with hatchetfish counterillumination", "Develops categories with concrete, relevant examples"],
        ["Connecting blue-wavelength travel back to survival below 200 meters", "Concludes by reinforcing how mechanism and environment interlock"],
      ],
    },
    check: {
      prompt: "A seventh grader drafts a three-paragraph informative piece on solar eclipses. Paragraph 1 explains moon phases, Paragraph 2 gives a recipe for pinhole projectors, and Paragraph 3 lists famous eclipses from ancient Babylon—yet none of the paragraphs connect to one another or explain how alignment causes totality. What whole-piece revision does this draft need first?",
      choices: [
        "Add livelier exclamation points and witty conversational jokes at the end of every paragraph so readers stay thoroughly entertained.",
        "Set one unifying explanatory focus and reorder sections logically (alignment -> totality phases -> safe viewing) while cutting stray trivia.",
        "Remove technical astronomy terms like 'umbra' and 'alignment' everywhere so the essay reads like casual everyday conversation.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a strong informative essay as a well-curated museum gallery rather than a cluttered storage attic. Every item in the attic might be a true fact, yet an attic dumps facts randomly; a curated gallery picks one clear guiding question ('How does living light enable survival below 200 meters?'), sorts exhibits into logical rooms (Mechanism -> Survival Functions -> Environmental Fit), labels each display with exact vocabulary, and uses a closing wall panel to tie the entire tour back to the entrance question.",
    transfer: {
      setting: "Middle-school earth-science magazine feature",
      prompt: "Which condensed informative passage demonstrates strong selection, logical organization, and analysis of how sinkholes form in karst landscapes?",
      choices: [
        "Karst sinkholes form as mildly acidic rain dissolves underground limestone, widening fractures into caverns until overlying soil loses support. Depending on roof thickness, subsidence happens gradually or abruptly—letting planners map high-risk zones before paving roads.",
        "Sinkholes are super scary holes in the earth that occasionally swallow whole cars on evening television broadcasts. Limestone is a common pale gray sedimentary rock found worldwide, and Florida also attracts millions of tourists to sunny beaches and theme parks every winter.",
        "Everyone should loudly insist that construction companies avoid building near karst landscapes completely, because sinkholes cause terrible neighborhood disasters. First, underground caves feel dark. Second, storm clouds drop heavy rain. Third, color maps are helpful tools for engineers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three complete mini-explanations on how honeybees regulate hive temperature. Which piece best selects, organizes, and analyzes relevant content cohesively from opening to close?",
      choices: [
        "Honeybees live inside stacked wooden hive boxes or hollow oak trees and manufacture golden amber honey for hot breakfast tea. Experienced beekeepers wear crisp white mesh veils and thick leather gloves so they avoid stings during autumn harvests. Honeybees possess six jointed legs, compound eyes, and wings that buzz loudly near garden clover.",
        "To hold brood near 35°C, honeybee colonies rely on coordinated behaviors. In winter freezes, workers pack tightly and vibrate flight muscles to warm the cluster core; on hot afternoons, foragers spread water droplets while fanners drive evaporative airflow. Together, these opposing tactics turn the colony into a living thermostat.",
        "Urban beekeeping is definitely the most rewarding hobby for creative middle schoolers because honeybees operate like amazing living thermostats! Even though some nervous people still fear occasional stings, honeybees fan their delicate wings in July, and you should immediately petition your school board to install a rooftop hive next spring.",
      ],
      correct: 1,
      rubric: {
        what: "selecting, organizing, and analyzing relevant content across a complete, coherent informative piece",
        notYet: "Lists loosely related facts or drifts into opinion without an organizing framework or explanatory analysis.",
        partly: "Presents accurate, relevant facts under a clear topic, yet leaves connections between sections thin or omits analytical explanation.",
        yes: "Selects tightly relevant facts, organizes them strategically, analyzes mechanisms with precise vocabulary, and synthesizes ideas cleanly at the close.",
      },
    },
  },

  "ccss.writing.7.w.2a": {
    materials: "Explanatory Opening & Structure Planner (Topic Hook + Preview | Definition / Classification / Comparison / Cause-Effect | Purposeful Headings) and a vertical-farming draft",
    stimulus:
      "Grade 7 Science Report Draft — Urban Vertical Farming\nOpening Draft: \"Vertical farming stacks crops indoors inside climate-controlled warehouses instead of stretching rows across open acres. Because growing food vertically changes how water, light, and space work, this report first classifies the two dominant soil-free systems—hydroponics and aeroponics—and then compares their water efficiency and energy demands against conventional field agriculture.\"\nPlanned Headings:\n• Section 1: Soil-Free Systems: Hydroponics vs. Aeroponics\n• Section 2: Water Savings and Energy Trade-Offs\n• Section 3: Where Vertical Farms Fit in City Food Networks",
    teach:
      "A Grade 7 informative opening does two distinct jobs at once: it introduces the topic clearly AND previews what is coming so readers immediately see the roadmap of the piece. Look at the vertical-farming introduction. Sentence 1 defines vertical farming crisply in plain terms. Sentence 2 acts as a structural preview: it signals BOTH classification ('two dominant soil-free systems—hydroponics and aeroponics') and comparison ('water efficiency and energy demands against conventional field agriculture'). Notice how the three headings mirror that exact preview in order, guiding readers through every shift instead of forcing them to guess why a new paragraph began.",
    guided: {
      prompt: "Examine the vertical-farming opening and its planned headings. Which statement explains how the writer's preview and headings work together effectively?",
      choices: [
        "The opening hides the subtopics to build mystery, while the headings switch randomly to unrelated farming history.",
        "The opening previews the exact organizing strategies—classification followed by comparison—and each heading tracks those promised sections in sequence.",
        "The opening lists a personal argument against open-field farmers, while the headings organize events in strict chronological dates.",
      ],
      correct: 1,
      hint: "Match the two phrases in Sentence 2 ('classifies...' and 'compares...') directly against Section 1 and Section 2 of the headings.",
    },
    practice: {
      prompt: "A classmate is opening an informative article explaining why 19th-century telegraph lines sped up news reporting and reshaped railroad safety. Which organizing strategy and preview sentence best fits that topic?",
      choices: [
        "Cause-and-effect: 'By sending coded pulses over copper wire, the telegraph sparked instant national news and safer single-track rail dispatch.'",
        "Definition-only: 'A telegraph is a nineteenth-century brass tapping instrument that station operators once bolted onto wooden depot desks.'",
        "Chronological biography: 'Samuel Morse was born in Massachusetts in 1791 and painted portraits for decades before studying electrical circuits.'",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each informative writing task to the organizing strategy that fits its core explanatory goal best.",
      pairs: [
        ["Explaining how three layers of a wetland filter sediment, bacteria, and heavy metals step by step", "Cause-and-effect / process organization"],
        ["Sorting renewable energy sources into solar, wind, hydro, and geothermal categories by mechanism", "Classification organization"],
        ["Weighing paper-based lithium batteries against solid-state batteries on lifespan, weight, and safety", "Comparison-and-contrast organization"],
        ["Clarifying what 'urban heat island' means, its measurable traits, and what distinguishes it from general summer weather", "Definition organization"],
      ],
    },
    check: {
      prompt: "Look at these three headings proposed for a comparison essay contrasting acoustic guitars and electric guitars: (1) 'Music Stuff', (2) 'Cool Facts About Strings', (3) 'More Things to Know'. Why should the writer revise these headings before drafting?",
      choices: [
        "Section headings in middle-school essays are strictly required to be complete interrogative sentences ending with question marks.",
        "Formal informative reports should eliminate all subheadings completely because dividing text interrupts smooth paragraph transitions.",
        "Vague labels hide each section's comparative focus; specific headings like 'How Each Body Amplifies Vibration' guide readers clearly.",
      ],
      correct: 2,
    },
    reteach:
      "Before drafting body paragraphs for an informative piece, picture yourself handing a trail map to a hiker at the trailhead. A strong opening paragraph names the destination (your clearly introduced topic) and traces the exact trail markers ahead (your preview of subtopics). Choose ONE primary organizing frame—definition, classification, comparison-contrast, or cause-effect—that matches what the topic actually demands, then turn each trail marker in your preview into a clean, specific section heading so readers never lose their bearings.",
    transfer: {
      setting: "Health-class brochure on sleep stages",
      prompt: "You are writing an informative guide explaining non-REM deep sleep and REM dreaming sleep and how both restore teen memory. Which introduction previews the topic and its organizing strategy most clearly?",
      choices: [
        "Getting plenty of sleep every single night feels wonderfully refreshing, and medical researchers have studied soft mattresses, vivid dreams, and loud alarm clocks across many decades around the world.",
        "Human sleep cycles nightly between two distinct stages: deep non-REM and rapid-eye-movement (REM). This guide classifies each stage's traits and compares how both repair energy and consolidate learning.",
        "Middle schoolers really need to switch off bright phone screens before nine o'clock every evening because losing precious sleep triggers irritable moods and lowers morning test scores across classes.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three opening-and-heading plans for an informative report on how mangrove forests shield coastlines. Which plan previews its coverage cleanly and aligns every heading to a logical organizing strategy?",
      choices: [
        "Introduction: Mangroves are unusual leafy trees that grow along warm salty ocean edges across tropical regions. Lots of colorful fiddler crabs, herons, and tiny coastal fish also hide around their wet branches during high tide.\nHeadings: 1. Trees Standing in Ocean Water | 2. Interesting Crabs and Birds | 3. Summary of Tropical Facts",
        "Introduction: Coastal residents everywhere must immediately donate money and sign petitions to protect mangrove swamps before severe hurricanes destroy popular tourist beaches and waterfront hotels next autumn.\nHeadings: 1. Why Tropical Storms Are So Terrifying | 2. Stop Cutting Coastal Forests Today | 3. How to Email Your Mayor",
        "Introduction: Salt-tolerant mangrove forests act as living coastal seawalls. This report first defines tidal prop-root structures, then traces how those roots break wave energy and trap stabilizing sediment.\nHeadings: 1. Anatomy of Tidal Prop Roots | 2. How Roots Break Wave Energy | 3. Sediment Trapping and Shoreline Stability",
      ],
      correct: 2,
      rubric: {
        what: "introducing an informative topic with a clear preview, purposeful organizing strategy, and aligned headings",
        notYet: "Opens with a broad remark without previewing subtopics or uses generic headings disconnected from structure.",
        partly: "Introduces the topic clearly and adds headings, yet leaves the organizing strategy (classification, comparison, cause-effect) vague in the preview.",
        yes: "Opens by defining the topic, previewing key subtopics in sequence, committing to a clear organizing strategy, and pairing purposeful headings.",
      },
    },
  },

  "ccss.writing.7.w.2b": {
    materials: "Explanatory Development Toolkit (Verifiable Facts | Exact Definitions | Concrete Measurements | Expert Quotations) and a suspension-bridge report draft",
    stimulus:
      "Grade 7 Engineering Report — How Suspension Bridges Balance Tension and Compression\nSection Draft (Needs Development): \"Suspension bridges cross wide bays by spreading immense weight across tall towers and main cables. The cables handle pulling forces while the towers handle pushing forces. Engineers design every strand carefully so heavy trucks and gusts of wind do not damage the deck.\"\nVerified Research Notes:\n• Note 1 (Definition): Tension is a stretching or pulling force; compression is a squeezing or pushing force.\n• Note 2 (Concrete Fact): Each main cable on San Francisco's Golden Gate Bridge measures 36.4 inches thick and bundles 27,572 parallel steel wires.\n• Note 3 (Expert Quotation, Structural Engineer Dr. Hannah Sato): \"Hanging suspender ropes transfer the roadway's load upward into the arched main cables, which funnel that force straight down through the towers into solid bedrock anchorages.\"\n• Note 4 (Tangential Fact): The bridge's International Orange paint was selected in part to stand out in coastal fog.",
    teach:
      "An informative section that makes only broad claims ('spreading immense weight', 'cables handle pulling forces') leaves middle-school readers with a vague sketch instead of real understanding. Developing each section means choosing the exact mix of facts, definitions, concrete details, examples, and quotations that make the abstract idea visible. Look at the suspension-bridge notes: Note 1 supplies crisp technical definitions of tension and compression; Note 2 turns 'every strand' into concrete engineering scale (36.4 inches thick, 27,572 steel wires); Note 3 brings in an expert quotation explaining the exact load path from deck to bedrock. Meanwhile, Note 4 about orange paint is true, yet belongs in a visibility or aesthetics section—not inside a paragraph explaining load-bearing forces.",
    guided: {
      prompt: "Which set of research notes should the writer weave into the 'Tension and Compression' section to develop its explanation most effectively?",
      choices: [
        "Note 4 alone, because readers enjoy memorable visual trivia about bridge paint colors more than steel wire measurements.",
        "Note 1 and Note 4 together, because defining tension while explaining fog visibility covers both safety and appearance.",
        "Notes 1, 2, and 3 together, because they define both opposing forces, illustrate cable scale with exact numbers, and quote an engineer tracing the load path.",
      ],
      correct: 2,
      hint: "Check which notes directly explain HOW cables and towers handle pulling and pushing forces, and leave out any fact about an unrelated feature.",
    },
    practice: {
      prompt: "Read this thin sentence from a geography section on river deltas: 'Deltas form where rivers slow down and drop dirt to build fertile land.' Which developed revision uses a relevant definition, concrete detail, and example to illuminate the concept?",
      choices: [
        "Deltas appear wherever muddy rivers slow down beside coastlines and drop heaps of dark soil over countless centuries across famous countries.",
        "As a swift river meets calmer seas, it deposits alluvium—fine silt and clay; over millennia, the Nile built a 150-mile-wide fertile delta.",
        "River deltas borrow their triangular name from the capital Greek letter delta, and ancient Greece also developed marble theaters and astronomy.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each developmental detail from a middle-school report on Braille literacy to the exact type of informative evidence it provides.",
      pairs: [
        ["A Braille cell consists of a two-by-three grid of six raised dots arranged in up to 63 distinct combinations.", "Precise definition and structural specification"],
        ["At age fifteen in 1824, Louis Braille adapted a twelve-dot military night-writing code into his streamlined six-dot system.", "Concrete historical fact and example"],
        ["As tactile-literacy researcher Dr. Elena Vance notes, 'Six dots fit beneath a single fingertip, letting readers scan patterns without vertical hand drift.'", "Authoritative quotation clarifying function"],
        ["Modern refreshable Braille displays raise tiny piezoelectric pins line by line as screen-reader software parses digital text.", "Relevant modern illustration extending the concept"],
      ],
    },
    check: {
      prompt: "Why should a writer omit Note 4 (about the Golden Gate Bridge's International Orange paint) from the section titled 'Balancing Tension and Compression' even though the fact is completely accurate?",
      choices: [
        "Focused development keeps only details directly tied to the section's heading; paint visibility does not explain structural forces.",
        "References to exterior paint colors count as casual opinion and never belong anywhere inside a formal middle-school engineering report.",
        "Informational writing rubrics limit every body paragraph strictly to three factual notes regardless of how complex the topic is.",
      ],
      correct: 0,
    },
    reteach:
      "When an informative paragraph looks skinny or repetitive, ask yourself the 'Four-Tool Check': Did I DEFINE any key term a classmate might picture fuzzily? Did I give a CONCRETE NUMBER or measurement so the scale feels real? Did I include a SPECIFIC EXAMPLE showing the principle in action? Could one brief EXPERT QUOTATION explain the mechanism more crisply than my paraphrase? Just as important, run the Relevance Gate: if an interesting fact does not illuminate THIS section's exact heading, save it for another section or cut it cleanly.",
    transfer: {
      setting: "Earth-science exhibit panel on seismographs",
      prompt: "You need to expand this thin exhibit draft: 'Seismographs measure shaking from earthquakes and draw wavy lines for scientists.' Which revision develops the explanation with an accurate definition, concrete detail, and relevant example?",
      choices: [
        "Seismographs monitor powerful earthquakes across active regions and trace dramatic jagged zigzags across wide paper rolls so university geologists can track dangerous natural disasters throughout the year.",
        "Major earthquakes strike along tectonic boundaries like California's San Andreas Fault, where household emergency kits should always pack extra flashlights, sturdy boots, canned soup, and bottled drinking water.",
        "A seismograph tracks seismic waves—energy pulses moving through rock—via a suspended mass kept still by inertia while the frame shakes; in a magnitude 6.0 quake, sensors detect sub-millimeter shifts miles away.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate these three developed sections explaining how suspension bridges handle tension and compression. Which version integrates definition, concrete measurements, and expert quotation smoothly and relevantly?",
      choices: [
        "Suspension bridges balance two opposing forces: tension (pulling) and compression (pushing). Each 36.4-inch Golden Gate cable bundles 27,572 steel wires to hold tension. As engineer Dr. Hannah Sato notes, 'Suspender ropes transfer the deck's load into main cables, funneling force down the towers into bedrock' under steady compression.",
        "Suspension bridges are towering architectural landmarks that stretch gracefully across wide shipping harbors using giant curved steel ropes and tall painted towers. The Golden Gate Bridge uses iconic International Orange primer so cargo captains spot it in coastal fog, and millions of travelers stroll along its pedestrian walkways every summer.",
        "Suspension bridges rely constantly on tension and compression every single day as heavy commuters cross bays. Tension pulls hard on steel parts while compression pushes firmly downward. Structural engineers frequently interview specialists and bundle massive steel wires together so heavy freight trucks and brisk ocean gusts cross safely.",
      ],
      correct: 0,
      rubric: {
        what: "developing informative sections with relevant facts, definitions, concrete details, quotations, and examples",
        notYet: "Relies on general summaries without specific facts, definitions, concrete measurements, or relevant examples.",
        partly: "Adds one or two concrete facts or definitions, yet includes tangential details or drops quotations in without context.",
        yes: "Systematically builds out each section with tightly relevant definitions, concrete measurements, examples, and smoothly integrated quotations.",
      },
    },
  },

  "ccss.writing.7.w.2c": {
    materials: "Explanatory Transition Map (Contrast | Mechanism & Cause | Specification | Sequence) and an audio-engineering article draft",
    stimulus:
      "Grade 7 Technology Explainer — Analog Vinyl Records vs. Lossless Digital Audio\nDraft Excerpt: \"1) When a vinyl record spins under a diamond stylus, microscopic ridges inside the groove vibrate the needle to reproduce sound waves continuously. 2) [LINK A] lossless digital audio translates sound into binary measurements captured 44,100 times per second. 3) [LINK B] physical contact wears down vinyl grooves over hundreds of plays, subtle surface crackle gradually enters the recording. 4) [LINK C], digital audio files copy identically without mechanical wear, allowing archivists to preserve historic concerts indefinitely.\"",
    teach:
      "Transitions inside an informative piece act like connective tissue: they both bind separate sentences into one continuous explanation and spell out the exact logical relationship between concepts. Examine the three transition joints in the audio-engineering explainer. Link A pivots from how analog vinyl works to how lossless digital audio works differently, requiring a contrast bridge such as 'By contrast,' or 'Unlike analog grooves,'. Link B introduces a physical cause-and-effect chain (groove friction produces surface crackle), calling for a causal subordinator like 'Because'. Link C steps from analog wear to the contrasting archival advantage of digital files, fitting a comparative consequence bridge such as 'Conversely,' or 'On the other hand,'. Matching every connector to the real concept relationship prevents readers from stumbling across paragraph boundaries.",
    guided: {
      prompt: "Look at Links A, B, and C in the audio-engineering explainer. Which set of transitions clarifies all three conceptual relationships accurately?",
      choices: [
        "Link A: 'By contrast,' | Link B: 'Because' | Link C: 'Conversely'",
        "Link A: 'Therefore,' | Link B: 'Similarly,' | Link C: 'For instance'",
        "Link A: 'Finally,' | Link B: 'Although' | Link C: 'Meanwhile'",
      ],
      correct: 0,
      hint: "Name the conceptual shift at each joint: contrast vinyl against digital (A), show why friction causes crackle (B), and contrast digital permanence against physical wear (C).",
    },
    practice: {
      prompt: "Read these two informative sentences about fiber-optic cables: 'Copper wires transmit electrical signals that weaken over long distances. Fiber-optic strands carry pulses of light through ultra-pure glass, keeping data crisp across ocean floors.' Which transition phrase best links Sentence 2 to Sentence 1?",
      choices: [
        "For this exact reason,",
        "Unlike traditional copper cables,",
        "In addition to weakening quickly,",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each informative transition from a seventh-grade weather-radar report with the precise relationship it signals between ideas.",
      pairs: [
        ["Specifically, Doppler radar measures frequency shifts in returning radio pulses.", "Clarification narrowing a general concept into exact detail"],
        ["As moisture rises into subfreezing upper air, ice crystals collide and separate electrical charge.", "Causal process linking one physical step to the next"],
        ["Similarly, dual-polarization sensors scan both horizontal and vertical reflections.", "Comparison highlighting a parallel capability"],
        ["Consequently, meteorologists distinguish hailstones from heavy rain minutes earlier.", "Result showing the practical effect of a mechanism"],
      ],
    },
    check: {
      prompt: "A writer bridges two sections of an article on printing presses with: 'Gutenberg cast durable metal type in the 1450s. On the other hand, literacy rates rose sharply across European towns over the next century.' Why does 'On the other hand,' break the explanation's cohesion?",
      choices: [
        "Because the transition 'On the other hand,' belongs strictly inside fictional character dialogue rather than historical reports.",
        "Because every formal historical transition must explicitly name an exact calendar decade immediately before the comma.",
        "Because the second sentence states a historical effect rather than an opposing contrast, calling for 'As a result,' or 'Consequently,'.",
      ],
      correct: 2,
    },
    reteach:
      "Avoid reaching for generic transitions like 'Also' or 'Next' when explaining complex concepts. Instead, pause between any two informative sentences and label the conceptual arrow connecting them: Is the second idea zooming in with an example ('Specifically,', 'For instance,')? Contrasting two mechanisms ('By contrast,', 'Whereas...')? Tracing a cause into an effect ('Because...', 'Consequently,')? Or linking parallel categories ('Similarly,', 'Likewise,')? Choosing phrase- and clause-level bridges ('Unlike physical vinyl grooves,') binds paragraphs far more tightly than single generic words.",
    transfer: {
      setting: "Biology explainer on desert plant adaptations",
      prompt: "Which two-sentence bridge clearly links succulent water storage to deep-rooted mesquite trees using exact comparative transitions?",
      choices: [
        "Saguaro cacti survive arid seasons by storing rainwater inside pleated, expandable stems. By contrast, velvet mesquite trees tap permanent groundwater through taproots stretching more than forty feet underground.",
        "Saguaro cacti survive arid seasons by storing rainwater inside pleated, expandable stems. Therefore, velvet mesquite trees tap permanent groundwater through taproots stretching more than forty feet underground.",
        "Saguaro cacti survive arid seasons by storing rainwater inside pleated, expandable stems. Finally, velvet mesquite trees tap permanent groundwater through taproots stretching more than forty feet underground.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three drafts explaining how e-ink screens differ from backlit LCD tablets. Which paragraph uses fitting transitions to bind ideas and clarify every concept relationship?",
      choices: [
        "LCD tablets shine bright LED light directly toward a viewer's eyes indoors. Also, e-ink displays arrange microscopic black-and-white pigment capsules that reflect room light like printed paper. However, reading e-ink outdoors in noon sun stays crisp without glare and draws almost zero power.",
        "LCD tablets shine bright LED light directly toward a viewer's eyes indoors. First, e-ink displays arrange microscopic black-and-white pigment capsules that reflect room light like printed paper. Next, e-ink draws power only when a page refreshes. Last, reader batteries operate smoothly for weeks.",
        "Whereas backlit LCD screens project light at the eye, e-ink displays arrange pigment capsules that reflect ambient light like paper ink. Because e-ink particles hold position without continuous current, the screen draws power only on page turns; consequently, one battery charge lasts weeks.",
      ],
      correct: 2,
      rubric: {
        what: "selecting varied, accurate transitions that unify informative prose and clarify conceptual relationships",
        notYet: "Omits bridges between explanatory shifts or inserts transitions that conflict with actual cause, contrast, or sequence logic.",
        partly: "Uses accurate basic transitions ('First', 'However') yet repeats simple single-word links instead of clarifying exact conceptual relationships.",
        yes: "Consistently deploys precise phrasal and clausal transitions that bind paragraphs together and spell out contrast, cause-effect, specification, and consequence.",
      },
    },
  },

  "ccss.writing.7.w.2d": {
    materials: "Domain-Vocabulary Precision Ladder (Everyday Vague Term -> Exact Subject-Area Term) and a geothermal-energy explainer draft",
    stimulus:
      "Grade 7 Earth-Science Explainer — Binary Geothermal Power Plants\nDraft Excerpt: \"1) Deep underground, super-hot rock pockets hold pressurized water inside a permeable subsurface reservoir. 2) Engineers drill a production pipe to bring that really hot water stuff up to a metal box where the warmth jumps into another special liquid. 3) Because this secondary fluid boils at a lower temperature than water, its pressurized vapor spins a turbine wired to an electrical generator. 4) After a condenser cools the vapor back into liquid form, a second pipe pushes the original underground water stuff safely back down so the heat pocket doesn't dry out.\"",
    teach:
      "Explaining technical topics clearly requires sustaining precise language and domain-specific vocabulary all the way through—not starting strong in Sentence 1 and sliding into vague filler ('stuff', 'metal box', 'special liquid') when the mechanism gets dense. Notice that split in the geothermal draft. Sentences 1 and 3 use exact earth-science and engineering terms ('permeable subsurface reservoir', 'secondary fluid', 'pressurized vapor', 'turbine', 'electrical generator'). Sentences 2 and 4 slip under pressure into fuzzy placeholders ('really hot water stuff', 'metal box', 'pushes... back down', 'heat pocket'). Upgrading those vague spots to exact terms ('geothermal brine', 'heat exchanger', 'working fluid', 'reinjection well', 'reservoir pressure') makes the explanation both clearer and more trustworthy.",
    guided: {
      prompt: "Inspect Sentence 2 of the geothermal draft: 'Engineers drill a production pipe to bring that really hot water stuff up to a metal box where the warmth jumps into another special liquid.' Which revision restores exact domain vocabulary while keeping the sentence readable for Grade 7 readers?",
      choices: [
        "Engineers drill a big pipe to haul boiling water stuff up to a steel tank where the heat goes into a chemical.",
        "Engineers drill a production well to pump hot geothermal brine into a heat exchanger, which transfers thermal energy to a secondary working fluid.",
        "Engineers install plumbing apparatus to elevate heated H2O molecules into a metallic containment structure for thermal transference.",
      ],
      correct: 1,
      hint: "Replace 'really hot water stuff', 'metal box', and 'special liquid' with crisp, authentic engineering terms—without turning the sentence into bloated jargon.",
    },
    practice: {
      prompt: "Look at Sentence 4 of the draft: 'After a condenser cools the vapor back into liquid form, a second pipe pushes the original underground water stuff safely back down so the heat pocket doesn't dry out.' Which edit replaces the fuzzy wording with accurate domain terms?",
      choices: [
        "After a condenser cools the vapor back into liquid form, another tube sends all the leftover hot water stuff down into the rocks again.",
        "After a condenser cools the vapor back into liquid form, workers recycle the wet steam stuff back underground so it stays full.",
        "After a condenser cools the vapor back into liquid form, a reinjection well returns the cooled brine to the subsurface reservoir to sustain underground pressure.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Replace each vague student phrase from a seventh-grade civics and ecology notebook with its exact subject-area term.",
      pairs: [
        ["the invisible wall separating rainwater that flows toward different rivers", "watershed divide"],
        ["the money left over after a city subtracts yearly spending from tax income", "municipal budget surplus"],
        ["slowly eating away rock and soil along a curved streambank", "bank erosion"],
        ["making sure one branch of government can limit another branch's actions", "constitutional checks and balances"],
      ],
    },
    check: {
      prompt: "Why is 'transfers thermal energy to a secondary working fluid' stronger in a Grade 7 science explainer than BOTH 'the warmth jumps into another special liquid' AND 'induces thermodynamic enthalpic transduction across an intermediary medium'?",
      choices: [
        "Exact domain terms name the real physical process accurately while staying clear for seventh graders—neither vague nor artificially bloated.",
        "Middle-school science guidelines require every explanatory sentence to pair two descriptive adjectives directly before each technical noun.",
        "Academic words exceeding four syllables are automatically rejected as nonstandard phrasing inside formal Grade 7 informational essays.",
      ],
      correct: 0,
    },
    reteach:
      "Under the pressure of explaining a multi-step mechanism, writers often start with sharp technical terms and then accidentally fall back on 'thing', 'stuff', 'goes', or 'part' mid-paragraph. Run a Vague-Word Highlight Sweep right before revising: circle every instance of 'thing', 'stuff', 'gets', 'goes', 'good/bad', or 'a lot' inside your draft. Ask what exact noun or verb an expert in that field uses—'turbine' instead of 'spinny wheel', 'condenser' instead of 'cooling box', 'legislature' instead of 'lawmaking group'—and pair any newly introduced term with a quick context clue so every reader follows effortlessly.",
    transfer: {
      setting: "Music-history note on pipe organs",
      prompt: "A student drafts: 'When the player presses a key, air goes out of a big wind box into tall metal tubes that make different sounds.' Which revision uses precise domain vocabulary accurately?",
      choices: [
        "When the music player presses down a white key button, lots of blown air rushes from the giant wooden wind box into shiny pipes that make loud and soft musical noises.",
        "When the organist presses a key, pressurized wind flows from the windchest into tuned ranks of flue and reed pipes, producing distinct timbres and pitches.",
        "When the keyboard player hits a single note, heavy streams of pushed air zoom out through big and little metal tube things that vibrate musically across the whole hall.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three drafts explaining how vaccine mRNA triggers immunity for a seventh-grade health magazine. Which passage sustains exact domain language clearly throughout?",
      choices: [
        "An mRNA vaccine delivers temporary genetic instructions inside lipid nanoparticles so cells assemble a harmless viral surface protein. Spotting that antigen, the immune system builds targeted antibodies and memory cells to block future infection.",
        "An mRNA vaccine slips tiny instructions inside little fat bubbles so human body stuff builds a safe outside piece of a germ. Once the body's defense parts notice that weird piece, they make fighter things that remember how to block sickness later on.",
        "An mRNA vaccine works remarkably well because medical researchers mix helpful protective ingredients into routine shots that teach healthy people's bodies to fight off dangerous seasonal viruses automatically without getting sick first.",
      ],
      correct: 0,
      rubric: {
        what: "sustaining precise language and accurate subject-area vocabulary throughout an informative explanation",
        notYet: "Relies on vague placeholders ('thing', 'stuff', 'goes') instead of accurate discipline-specific nouns and verbs.",
        partly: "Introduces key domain terms in the opening sentence, yet slips back into generic phrasing when describing complex steps.",
        yes: "Consistently integrates accurate subject-area terms and precise active verbs across every step of the explanation while keeping concepts clear.",
      },
    },
  },

  "ccss.writing.7.w.2e": {
    materials: "Whole-Layout Formality Audit (Body Prose | Headings | Photo Captions | Callout Asides) and an Aztec-aqueduct exhibit booklet draft",
    stimulus:
      "Grade 7 History Museum Booklet — The Twin-Channel Aqueduct of Tenochtitlan\n• Heading 1: Engineering Freshwater Across Lake Texcoco\n• Body Excerpt: \"Because Lake Texcoco contained brackish water unsuitable for drinking, Mexica engineers constructed the three-mile Chapultepec Aqueduct in the fifteenth century using compacted earthen dikes and stone-lined masonry channels.\"\n• Heading 2: Wait—Why Build TWO Pipes Right Next to Each Other?!\n• Photo Caption: \"Check out this super cool stone trough! When crews cleaned one channel, folks just used the other one so nobody got stuck thirsty.\"\n• Sidebar Aside: \"Fun Fact!! Seriously, this ancient plumbing setup totally beat most European city water systems back then, no joke.\"",
    teach:
      "Holding a formal informative style does not stop at the body paragraphs; every element on the page—headings, photo captions, diagram labels, and sidebar callouts—signals your credibility as an author. Look at the Tenochtitlan exhibit booklet. Heading 1 and the body paragraph establish crisp, objective academic tone: precise vocabulary ('brackish water', 'compacted earthen dikes'), steady third-person voice, and zero slang. Then Heading 2, the photo caption, and the sidebar aside abruptly drop into chatty exclamation marks ('?!', '!!'), slang ('super cool', 'folks', 'no joke'), and casual commands ('Check out'). Carrying a unified formal register across every page element makes the entire publication read like an authoritative museum exhibit.",
    guided: {
      prompt: "Inspect Heading 2 of the exhibit booklet: 'Wait—Why Build TWO Pipes Right Next to Each Other?!' Which revised heading carries the same formal informative style as Heading 1?",
      choices: [
        "Whoa, Double Channels? Let's See How That Smart Trick Worked!",
        "Two Pipes Are Way Better Than One in Ancient Mexico",
        "Continuous Supply: The Function of Dual Parallel Channels",
      ],
      correct: 2,
      hint: "Look for a concise, third-person informative heading with exact terminology and zero conversational fillers or stacked punctuation.",
    },
    practice: {
      prompt: "Read the drafted photo caption: 'Check out this super cool stone trough! When crews cleaned one channel, folks just used the other one so nobody got stuck thirsty.' Which revision aligns the caption with the booklet's formal style while preserving every historical fact?",
      choices: [
        "Twin masonry troughs ensured continuous freshwater supply: while crews cleared silt from one channel, water flowed through the parallel conduit.",
        "Look closely at this awesome ancient stone channel! Whenever workers scrubbed one muddy lane clean, folks simply drank out of the spare lane instead.",
        "This historic carved stone trough was constructed centuries ago across the lakebed and still looks remarkably impressive beside modern concrete pipes.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each drafted text element from a middle-school astronomy exhibit guide into Consistent Formal Style or Informal Register Slip.",
      pairs: [
        ["Diagram Label: 'Primary mirror curvature focuses incoming starlight onto the secondary reflector.'", "Consistent formal style (objective, precise, third-person)"],
        ["Sidebar Note: 'Heads up, space fans—mirrors beat giant glass lenses any day of the week!'", "Informal register slip (slang greeting, colloquial idiom, exclamation)"],
        ["Section Heading: 'Atmospheric Distortion and High-Altitude Observatory Sites'", "Consistent formal style (concise, academic noun phrase)"],
        ["Table Footnote: 'Pretty wild how chilly mountaintops stay even in July, right?'", "Informal register slip (conversational tag question and slang)"],
      ],
    },
    check: {
      prompt: "Look at the sidebar aside in the Tenochtitlan booklet: 'Fun Fact!! Seriously, this ancient plumbing setup totally beat most European city water systems back then, no joke.' Which edit keeps the historical comparison accurate while matching formal exhibit style?",
      choices: [
        "Fun Fact: Believe it or not, this amazing stone aqueduct totally outclassed almost every European city's water pipes during that era, hands down!",
        "Comparative Note: Delivering pressurized freshwater via dual channels, Tenochtitlan's water system rivaled or exceeded major fifteenth-century European networks.",
        "Historical Note: Ancient engineering across Mexico was genuinely impressive and completely awesome compared to every other city anywhere in the ancient world.",
      ],
      correct: 1,
    },
    reteach:
      "Writers frequently switch into 'text-message voice' the moment they leave a body paragraph to type a heading, photo caption, or 'Fun Fact' box—assuming shorter pieces do not need formal style. Do a Perimeter Style Audit before publishing any report, slideshow, or booklet: read ONLY your titles, headings, captions, chart labels, and callouts out loud one after another. Delete exclamation chains ('?!', '!!'), conversational openers ('Wait—', 'Check out', 'Seriously'), second-person banter ('right?'), and slang ('super cool', 'no joke'). Replace them with crisp, informative noun phrases and third-person verbs so every inch of the page shares one authoritative voice.",
    transfer: {
      setting: "Science-museum poster on coral bleaching",
      prompt: "Which set of poster elements (heading + caption + sidebar) maintains a consistent formal style throughout?",
      choices: [
        "Heading: 'Why Corals Turn Ghostly White?!' | Caption: 'Yikes, warm ocean water makes tiny algae pack their bags right away!' | Sidebar: 'Check out how reefs bounce back fast if seas cool down.'",
        "Heading: 'Thermal Stress and Coral Bleaching' | Caption: 'Wow, look at this totally bleached staghorn colony after a marine heatwave!' | Sidebar: 'Elevated sea temperatures disrupt reef symbiosis across shallow lagoons.'",
        "Heading: 'Thermal Stress and Symbiotic Loss' | Caption: 'Bleached staghorn colonies photographed after a four-week heatwave.' | Sidebar: 'Recovery Note: When water cools promptly, surviving polyps reabsorb symbiotic algae.'",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three complete revisions of the Tenochtitlan booklet's supporting elements (Heading 2, Caption, and Sidebar). Which set carries formal style cleanly through every single element?",
      choices: [
        "Heading 2: Why Two Channels Mattered So Much! | Caption: Twin stone troughs kept water flowing cleanly while maintenance workers scrubbed one muddy side. | Sidebar: Pretty amazing how super advanced this whole plumbing setup was compared to Europe back then!",
        "Heading 2: Dual-Channel Maintenance Design | Caption: Parallel masonry troughs let crews divert freshwater into one conduit while desilting the other. | Sidebar: Historical Context: Tenochtitlan's gravity-fed aqueduct supplied urban basins at a scale rivaling major fifteenth-century European cities.",
        "Heading 2: Dual-Channel Aqueduct Maintenance | Caption: Check out these awesome twin stone channels that kept folks from ever running out of drinking water! | Sidebar: Historical Context: Dual conduits prevented supply interruptions during routine seasonal maintenance across the capital.",
      ],
      correct: 1,
      rubric: {
        what: "maintaining an objective, formal informative style consistently across body prose, headings, captions, and sidebars",
        notYet: "Switches into casual slang, chatty openers, or exclamation marks inside headings, captions, or callout boxes.",
        partly: "Maintains formal style in body paragraphs and headings, yet slips into informal phrasing inside photo captions or sidebars.",
        yes: "Carries consistent academic diction, objective third-person voice, and clean punctuation through every heading, caption, callout, and body paragraph.",
      },
    },
  },

  "ccss.writing.7.w.2f": {
    materials: "Explanatory Conclusion Checklist (Follows From Explained Content | Reinforces Central Idea | Zero Unsupported Opinion Drift) and an urban-forestry report draft",
    stimulus:
      "Grade 7 Environmental Science Report — How Urban Tree Canopies Cool City Heat Islands\nBody Overview:\n• Section 1 (The Heat-Island Mechanism): Dark asphalt streets and tar roofs absorb solar radiation all afternoon and reradiate trapped heat well into the night, raising city air temperatures 4°F to 7°F above surrounding countryside.\n• Section 2 (Direct Shade): Mature broadleaf canopies intercept up to 80 percent of incoming sunlight before it strikes pavement, keeping shaded sidewalk surfaces as much as 25°F cooler.\n• Section 3 (Evapotranspiration): Through microscopic leaf pores, urban trees release water vapor that absorbs ambient heat as it evaporates, cooling surrounding neighborhood air like natural evaporative units.",
    teach:
      "A strong informative conclusion does real supporting work: it follows directly from the facts you explained and reinforces the central concept by showing how the parts operate together. Look at the urban-canopy overview: Section 1 diagnosed why dark pavement traps heat, Section 2 explained direct surface shading, and Section 3 explained evaporative cooling through leaves. A weak ending either stops dead ('That is how trees work'), repeats Section 1 word for word, or veers into an unsubstantiated lecture ('Everyone who cuts down a tree is terrible'). A Grade 7 supporting conclusion synthesizes shade plus evapotranspiration together so the reader leaves with a unified grasp of why urban forestry counteracts heat islands.",
    guided: {
      prompt: "Based on the three sections of the urban-canopy report, which concluding paragraph follows from the explanation and reinforces its central idea most effectively?",
      choices: [
        "By pairing pavement-shielding shade with evaporative cooling through leaves, urban tree canopies counteract heat islands via two complementary mechanisms—explaining why canopy cover measurably moderates summer city temperatures.",
        "In conclusion, neighborhood trees are truly awesome living plants that drop bright autumn leaves every October, and city councils should immediately pass tough laws fining anyone who refuses to plant three oak saplings this year.",
        "That concludes my seventh-grade science report covering urban heat islands, dark asphalt streets, broadleaf canopy shade, and leaf pores. Thank you for reading, and I hope you picked up several cool facts about neighborhood trees.",
      ],
      correct: 0,
      hint: "Look for a conclusion that weaves BOTH cooling mechanisms (shade + evapotranspiration) back to the heat-island problem while preserving objective informative tone.",
    },
    practice: {
      prompt: "A writer drafts this ending for an informative essay on how vaccines eradicated smallpox worldwide: 'Smallpox used to be awful, and honestly modern doctors should also cure the common cold by next year.' Which flaw keeps this ending from supporting the explanation?",
      choices: [
        "It overloads readers with too many historical vaccination terms from twentieth-century global health campaigns.",
        "It summarizes the essay's main explanation too concisely inside a single objective, formal concluding sentence.",
        "It drops objective informative synthesis to make a casual, unsupported wish about an unrelated medical issue.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Evaluate each drafted concluding sentence for an informative piece on how medieval paper mills lowered the cost of books.",
      pairs: [
        ["So that is everything I found out about linen rags and waterwheels.", "Abrupt sign-off that adds zero explanatory reinforcement"],
        ["By replacing costly animal parchment with water-powered rag paper, medieval mills made affordable pages plentiful enough for printing presses to scale across Europe.", "Strong supporting conclusion synthesizing mechanism and broader significance"],
        ["Everyone today should quit using digital tablets and buy heavy hardcover novels instead.", "Opinion drift introducing an unargued personal demand"],
        ["Incidentally, ancient Egypt also invented papyrus reed scrolls along the Nile River.", "Tangential new fact dropped at the end instead of closing the topic"],
      ],
    },
    check: {
      prompt: "How does a strong informative conclusion differ from an argument essay's conclusion?",
      choices: [
        "An informative conclusion carefully avoids referencing any mechanisms or facts discussed earlier in the body paragraphs.",
        "An informative conclusion synthesizes how explained concepts connect and reinforces significance without pushing a partisan side.",
        "An informative conclusion must stay under twelve total words so the closing never echoes concepts from earlier sections.",
      ],
      correct: 1,
    },
    reteach:
      "When you reach the last paragraph of an informative piece, ask the 'Zoom-Out Question': Now that my reader understands each individual piece (Mechanism A + Mechanism B), what bigger picture emerges when they step back and view them working together? Answer that zoom-out question in two or three crisp, objective sentences—connecting straight back to the opening concept. Check that you have NOT drifted into 'you should...' lecturing, NOT dropped a brand-new random fact at the buzzer, and NOT signed off with 'Thank you for reading my report.'",
    transfer: {
      setting: "Earth-science article on glacier albedo",
      prompt: "Body sections explained that bright glacial ice reflects most solar energy back to space (high albedo), while melting exposes dark rock and ocean water that absorb far more heat. Which closing section best reinforces this explanation?",
      choices: [
        "Because bright ice reflects sunlight while exposed dark surfaces absorb it, glacial melt fuels a self-reinforcing warming loop—making surface reflectivity a key marker of polar change.",
        "In conclusion, glaciers consist of compressed mountain snow, polar bears roam across Arctic sea ice, and researching northern icebergs turned out to be my favorite science topic all semester.",
        "Every student and commuter needs to start riding bicycles to school starting tomorrow morning so mountain glaciers never melt another single inch anywhere across Earth's polar regions.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three conclusions for an informative essay explaining how beaver dams slow creek runoff, trap sediment, and create wetland habitats for amphibians. Which ending performs genuine supporting work?",
      choices: [
        "To wrap up my report, North American beavers possess sharp orange incisors, broad scaly tails, and webbed hind feet built for diving, which makes them easily my favorite woodland mammal.",
        "By slowing creek runoff, trapping silt, and pooling calm backwaters, beaver dams turn narrow channels into resilient wetlands—showing why ecologists call beavers keystone ecosystem engineers.",
        "In summary, my informative essay presented three distinct facts in order: beaver dams slow creek runoff, trap floating dirt, and shelter local frogs, which wraps up my science report.",
      ],
      correct: 1,
      rubric: {
        what: "writing an informative conclusion that follows from explained body content and reinforces the central concept",
        notYet: "Ends abruptly with a conversational sign-off, introduces an unrelated late fact, or drifts into unsupported personal opinion.",
        partly: "Recaps body subtopics accurately, yet lists them mechanically without synthesizing how they reinforce the central idea.",
        yes: "Synthesizes the explained mechanisms into a cohesive closing takeaway that follows directly from body sections and clarifies broader significance.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.writing.7.w.3": {
    materials: "Whole-Narrative Craft Radar (Steady POV | Strategic Technique | Layered Timeline | Sensory Action | Reflective Close) and a bicycle-restoration narrative excerpt",
    stimulus:
      "Grade 7 Narrative Excerpt — 'Two Chains, One Cadence'\n\"[1] Grease darkened my knuckles as I held the rusted 1978 tandem bicycle upright against Grandpa's workbench, wondering whether a bike older than my mother could survive Saturday's ten-mile riverfront ride. [2] 'Don't force the rear derailleur,' Grandpa murmured, tapping the seized gear cage with an oil can. 'Rust hates patience more than muscle.' [3] Three summers earlier, when I had snapped the chain on my first ten-speed halfway up Pine Hill, I had hurled the bike into the clover and walked home fuming. [4] Now, watching the solvent dissolve decades of grit link by link, I slowed my grip and matched his steady quarter-turns until the rear cog clicked cleanly into place. [5] When we finally coasted onto the sunlit towpath on Saturday—our two pedals turning in a single shared rhythm—I realized the hardest repair had never been the steel frame; it had been learning to trust slow work.\"",
    teach:
      "Commanding a whole narrative in Grade 7 means making every craft choice serve one unified arc rather than piling up disconnected story tricks. Trace how 'Two Chains, One Cadence' holds together across all five segments. Segment 1 locks in first-person point of view and establishes immediate physical context and stakes (restoring a 1978 tandem before Saturday's ride). Segment 2 uses terse, character-revealing dialogue instead of long explanation to voice Grandpa's philosophy. Segment 3 steps smoothly back into a brief, purposeful flashback ('Three summers earlier...') that explains WHY patience is a real conflict for the narrator. Segment 4 brings the reader right back into present-tense sensory action ('solvent dissolve', 'quarter-turns', 'clicked cleanly'), and Segment 5 delivers a reflective close linking the synchronized pedals directly to internal growth.",
    guided: {
      prompt: "Look closely at Segment 3 of 'Two Chains, One Cadence' (the flashback to Pine Hill). How does that layered timeline choice strengthen the whole narrative?",
      choices: [
        "It distracts from the garage setting by introducing an unrelated summer bicycle trip for extra length.",
        "It reveals the narrator's past impatience so the careful, patient repair in Segment 4 and the reflective closing carry earned emotional weight.",
        "It shifts the story from first-person narration into third-person omniscient narration so readers see Grandpa's private memories.",
      ],
      correct: 1,
      hint: "Compare how the narrator reacted on Pine Hill three summers ago with how the narrator handles the seized derailleur in Segment 4.",
    },
    practice: {
      prompt: "Suppose the author replaced Segment 5 with: 'Then we rode ten miles along the river, ate sandwiches at the park, put the bicycle back in the van, and went home to sleep.' What vital Grade 7 narrative element would vanish?",
      choices: [
        "A reflective conclusion connecting the outward bike ride to what the narrator learned from the experience.",
        "The chronological order showing that Saturday happened after the garage repair session.",
        "First-person pronouns identifying who participated in the riverfront ride.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each craft move inside 'Two Chains, One Cadence' to the core Grade 7 narrative standard it fulfills.",
      pairs: [
        ["Filtering every sight, thought, and doubt consistently through the narrator's 'I' perspective", "Maintains a steady point of view and clear context"],
        ["Grandpa's brief line: 'Rust hates patience more than muscle.'", "Develops character and theme economically through dialogue"],
        ["Bridging back with 'Three summers earlier...' and returning with 'Now, watching...'", "Signals time-frame shifts cleanly across a layered timeline"],
        ["'slowed my grip and matched his steady quarter-turns until the rear cog clicked cleanly'", "Captures felt physical action through precise verbs and sensory detail"],
      ],
    },
    check: {
      prompt: "A peer reviewer reads a classmate's whole narrative about learning to bake sourdough bread. The opening sets a vivid kitchen scene, yet halfway through the narrator abruptly narrates the baker-aunt's secret childhood thoughts, skips two weeks with zero time cue, and ends with 'And that is my story.' Which diagnosis best captures the whole-piece revisions needed?",
      choices: [
        "The story simply needs ten livelier descriptive adjectives per paragraph and an emphatic exclamation point at the end.",
        "The story should strip out concrete sensory details about bread baking so the opening sequence moves more briefly.",
        "The draft breaks point-of-view consistency, leaves a time jump unanchored, and omits an earned reflective close.",
      ],
      correct: 2,
    },
    reteach:
      "Before revising a whole narrative, check its five structural load-bearers in sequence: (1) Lens—does the same narrator hold the camera from first line to last without random head-hopping? (2) Engine—do dialogue, pacing, and description show the turning point rather than rushing past it? (3) Compass—do clear transition phrases guide readers into and out of any time jump or flashback? (4) Texture—do exact verbs and concrete sensory cues make action physical? (5) Echo—does the final image reflect back on what the journey changed inside the character?",
    transfer: {
      setting: "Literary magazine short personal narrative",
      prompt: "Which condensed narrative arc integrates steady point of view, purposeful dialogue, a clear flashback bridge, vivid action, and a reflective close?",
      choices: [
        "I walked into the ceramics studio after lunch and sat on the wooden wheel stool. My art teacher secretly worried I would ruin another bowl, while Marcus across the wet aisle silently daydreamed about varsity soccer tryouts. Then suddenly it was Friday afternoon and my speckled bowl came out of the warm kiln. I wrapped it in newspaper, carried it home, and set it on a shelf. The end.",
        "Cold clay wobbled under my palms as the wheel hummed. 'Anchor your elbows first,' Ms. Cho said quietly. Last autumn, I had crushed three crooked cups and quit for a month. Now, locking my wrists steady, I drew the spinning rim thin and level. Setting the glazed cylinder on my desk weeks later, I saw proof that steadiness starts before movement.",
        "Ceramics is an ancient studio craft requiring stoneware clay, sponge water, a motorized wheel, metal ribs, and an electric kiln heated above two thousand degrees. First potters wedge air bubbles from wet clay, next they center the mound and pull walls upward, then they trim foot rings and dip dried pieces into mineral glaze before final firing.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Evaluate these three short narratives about navigating a sudden power outage during a community orchestra rehearsal. Which narrative sustains viewpoint, craft technique, clear sequence, sensory action, and reflection as one coherent piece?",
      choices: [
        "The auditorium power went completely dark during our Tuesday string rehearsal, and several players panicked right away when the overhead lights died. Then Mr. Delgado stood up on the podium and told the orchestra to keep playing the final movement from memory, so we played on until the hallway lights flickered back on ten minutes later, packed our cases, and headed home.",
        "I tuned my viola on stage while Sam across the cello aisle secretly wished he had stayed home to play online racing games, and the conductor privately worried the breaker box would fail. Suddenly pitch darkness hit! Earlier I had eaten garlic pasta with my brother for dinner. We played nicely through the dark anyway and learned that making music is really fun.",
        "When the breakers snapped off mid-measure, our sheet music vanished into dark. 'Keep tempo—listen across aisles,' Mr. Delgado called. Weeks earlier, I had clung anxiously to every printed dynamic mark. Leaning now into the low cello pulse, I bowed by ear as thirty strings locked together. When emergency lamps returned, I knew ensemble music never lived on paper.",
      ],
      correct: 2,
      rubric: {
        what: "writing a unified narrative whose point of view, craft techniques, timeline transitions, sensory action, and reflection cohere",
        notYet: "Recites events as a flat chronological list, shifts point of view erratically, or ends without reflection.",
        partly: "Establishes a clear narrator and vivid moments, yet leaves a time jump unanchored or rushes past reflection at the close.",
        yes: "Commands a steady point of view, deploys dialogue, pacing, and sensory action purposefully, marks time shifts cleanly, and closes with earned reflection.",
      },
    },
  },

  "ccss.writing.7.w.3a": {
    materials: "Opening Orientation & POV Compass (Context | Fixed Point of View | Natural Event Sequence) and a tide-pool survey story opening",
    stimulus:
      "Grade 7 Narrative Opening — 'Low Tide at Cobble Point'\nDraft A: \"I am going to write a story about my field trip to a tide pool with my partner Jonah. First we got off the bus. Then we walked down rocks. Jonah thought I was clumsy, and I thought the water looked cold. Then we saw a sea star.\"\nDraft B: \"Salt spray misted my clipboard as Jonah and I crouched beside the basalt basin at Cobble Point, ten minutes before the morning tide turned. From the flat glance Jonah shot at my slipping sneaker, I suspected he still regretted being paired with the new transfer student. Before I could steady my footing, a neon-orange ochre star shifted beneath a curtain of wet kelp directly under my knees—and Jonah leaned in, pen poised.\"",
    teach:
      "A Grade 7 narrative opening does three jobs right away: it hooks and orients the reader inside a concrete context, locks in a clear point of view (who sees and interprets events), and launches a natural, logical chain of events. Compare Draft A with Draft B. Draft A announces 'I am going to write a story', lists generic bus steps, and breaks first-person POV by claiming to read Jonah's mind ('Jonah thought I was clumsy'). Draft B drops the reader straight into a real setting and time constraint ('basalt basin at Cobble Point, ten minutes before the morning tide turned'), stays faithfully inside first-person limits ('From the flat glance Jonah shot... I suspected'), and sets an immediate incident in motion that logically pulls both partners together.",
    guided: {
      prompt: "Examine how Draft B establishes point of view compared with Draft A. Which detail shows strict, skilled control of first-person perspective?",
      choices: [
        "Draft B starts by telling the reader directly that this is a story about a school field trip.",
        "Draft B reveals the secret thoughts of every student on the bus as well as the marine biologist's private worries.",
        "Draft B infers Jonah's hesitation from an observable cue ('the flat glance Jonah shot') rather than claiming telepathic access to his mind.",
      ],
      correct: 2,
      hint: "In first-person ('I') narration, the narrator knows their own thoughts directly but must read other characters through faces, tone, and actions.",
    },
    practice: {
      prompt: "Look at this third-person limited opening centered on Maya: 'Maya gripped the brass telescope mount while rain tapped the observatory dome. She hoped the cloud deck would split before midnight. Across the room, Leo silently worried his star chart was outdated.' Which revision fixes the point-of-view slip while keeping the natural event sequence intact?",
      choices: [
        "Maya gripped the brass telescope mount as rain tapped the dome, hoping clouds would split before midnight. Across the room, Leo frowned and creased his star chart.",
        "Maya gripped the brass telescope mount under the rainy dome while Leo and the astronomy teacher both silently wished the stubborn clouds would clear before midnight.",
        "I gripped the brass telescope mount under the rainy dome while Maya watched the wet glass and Leo privately worried that his printed star chart looked outdated.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative-opening element to the specific problem it prevents for middle-school readers.",
      pairs: [
        ["Dropping straight into 'basalt basin at Cobble Point, ten minutes before low tide turns'", "Prevents flat 'I am going to write a story about...' announcement openings"],
        ["Filtering other characters' reactions strictly through observable expressions and dialogue", "Prevents jarring head-hopping outside the chosen point of view"],
        ["Introducing the narrator's transfer-student tension alongside the partner task", "Establishes immediate character stakes that drive events logically"],
        ["Starting right at the turning incident rather than waking up and brushing teeth", "Eliminates irrelevant warm-up steps before real sequence begins"],
      ],
    },
    check: {
      prompt: "Why does ordering the opening events of Draft B around 'ten minutes before the morning tide turned' improve narrative logic over Draft A's 'First we got off the bus. Then we walked down rocks'?",
      choices: [
        "School bus rides are strictly excluded from realistic Grade 7 fiction and personal narrative openings.",
        "Opening at the time-bound moment anchors setting, urgency, and tension right away instead of stalling on routine travel.",
        "Beginning consecutive narrative sentences with 'First' and 'Then' violates standard English clause grammar.",
      ],
      correct: 1,
    },
    reteach:
      "Think of your story's opening paragraph as setting up a film camera on a tripod before pressing record. First, aim the lens at the exact spot and moment where tension begins—skip the morning alarm clock and the bus ride unless something vital happens there. Second, lock the camera onto ONE viewpoint character: if you write in first person ('I') or third-person limited ('Maya'), stay behind that character's eyes and show what other characters feel through glances, posture, and speech rather than jumping into their skulls. Third, let each opening sentence trigger the next logically so events unfold naturally.",
    transfer: {
      setting: "Opening a mystery story set at a county archive",
      prompt: "Which opening hooks and orients the reader with a clear setting, steady third-person limited point of view centered on Tariq, and logical event sequence?",
      choices: [
        "This mystery story takes place inside a dusty county archive building where Tariq searches for an old map. First he rode the slow elevator up to floor three. The quiet archivist secretly knew the map had been altered, and Tariq really wanted to win his civics contest.",
        "The brass elevator doors slid open onto the third floor. Tariq walked slowly to an oak table. He untied a brown storage box. There was a folded old map sitting inside. He wondered who had drawn the faded lines and walked back to ask the head librarian.",
        "Dust hung in afternoon sun as Tariq untied Box 14 in the County Archive. With one hour left to verify the lost ferry landing for his exhibit, he unfolded the brittle 1892 map—only to find the Heron Creek corner sliced cleanly out with a razor.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read these three openings for a realistic narrative about trying out for a youth robotics navigation team. Which opening establishes context, holds a single clear point of view, and orders initial events naturally?",
      choices: [
        "Fluorescent bulbs hummed over the gym tape course as I checked our cardboard prototype's wheels. Two lanes over, the eighth-grade captain raised an eyebrow when our motor whined. Ignoring my warm collar, I toggled power—and watched our rover veer straight for the boundary line.",
        "My narrative essay is about seventh-grade robotics navigation tryouts inside our school gym. First I woke up early, ate peanut-butter toast, and packed our prototype into a bin. Across the floor, the eighth-grade captain secretly felt jealous of our sensor code, while the coach quietly hoped we made finals.",
        "Robotics is a popular after-school engineering club where middle-school teams wire sensors and program autonomous rovers for spring meets. Once navigation tryouts began, I flipped a toggle switch, though earlier I had tightened the wheel bolts, and everyone loved building machines together.",
      ],
      correct: 0,
      rubric: {
        what: "orienting readers with concrete context, a consistent point of view, and a logical initial event sequence",
        notYet: "Announces the topic abstractly, stalls on routine preamble, or shifts erratically between characters' minds.",
        partly: "Establishes a concrete setting and clear opening event, yet slips briefly out of the narrator's point of view.",
        yes: "Hooks readers directly into a grounded setting and stakes, holds a consistent point of view, and launches a natural logical sequence.",
      },
    },
  },

  "ccss.writing.7.w.3b": {
    materials: "Narrative Technique Switchboard (Dialogue | Pacing Control | Focused Description) and a backstage theater crisis draft",
    stimulus:
      "Grade 7 Narrative Scene — 'Cue Fourteen'\nDraft Excerpt: \"1) Backstage in the narrow light booth, heat radiated from the metal dimmer rack while red standby LEDs glowed like tiny embers across the console. 2) Suddenly the main stage wash flickered dead right before Nora's solo monologue. 3) 'Channel four tripped!' Sam hissed, lunging toward the breaker strip. 'Do NOT hit master reset—you'll kill the mic board!' I snapped back, grabbing his sleeve. 'Then route spotlight two!' 4) Reaching past the tangled patch cables, I pressed the backup fader one millimeter at a time—watching the filament warm from dull amber to pale gold—until a soft ring of light settled neatly around Nora's shoulders just as she drew breath to speak.\"",
    teach:
      "Skilled middle-school storytellers do not dump dialogue, pacing changes, and description everywhere at once; they deploy each technique at the exact moment the scene calls for it. Watch how 'Cue Fourteen' rotates all three controls deliberately. Sentence 1 opens with brief, focused description ('heat radiated from the metal dimmer rack', 'red standby LEDs') to anchor mood and physical space before trouble strikes. Sentence 3 switches to brisk, clipped dialogue exchanges to spike urgency and reveal how Sam and the narrator react differently under crisis. Then Sentence 4 shifts pacing dramatically—slowing down from seconds into tiny millimeters ('one millimeter at a time—watching the filament warm from dull amber to pale gold') so the reader feels the razor-thin tension of saving the scene.",
    guided: {
      prompt: "Examine Sentence 3 and Sentence 4 of 'Cue Fourteen'. How does the shift from rapid dialogue in Sentence 3 to stretched-out pacing in Sentence 4 serve the scene?",
      choices: [
        "Quick back-and-forth dialogue accelerates panic when the circuit trips, whereas slowing down to track millimeters and warming light stretches suspense through the delicate rescue.",
        "Rapid dialogue slows the scene down so readers can rest, whereas the long fader sentence skips quickly past the whole play to the curtain call.",
        "Dialogue is used only to explain technical definitions of theater bulbs, whereas Sentence 4 deletes all tension by summarizing the rest of the week.",
      ],
      correct: 0,
      hint: "Compare the brisk tempo of the three clipped spoken lines against the deliberate slow-motion zoom while raising the backup fader.",
    },
    practice: {
      prompt: "A writer wants to revise this flat summary line from a regional chess match: 'I was nervous during the endgame and talked to myself while moving my knight, and my opponent looked surprised.' Which revision strategically combines slowed pacing with focused description?",
      choices: [
        "I leaned forward and said, 'Hello, I feel quite nervous in this endgame,' and my opponent answered, 'Wow, I am genuinely surprised by your sudden knight move!'",
        "With thirty seconds on the clock, my thumb hovered above the wooden knight. Across the board, Devon's tapping pencil froze as I set the piece on f6, forking king and rook in one quiet click.",
        "Regional middle-school chess tournaments feature polished wooden boards, analog clocks, thirty-two carved pieces, hushed hallways, folding cafeteria tables, and determined seventh-grade players.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each storytelling moment to the narrative technique (dialogue, pacing, or description) that will develop it most powerfully.",
      pairs: [
        ["Two lab partners disagree sharply about whether to restart a leaking model submarine", "Crisp back-and-forth dialogue revealing character friction and urgency"],
        ["Three ordinary weeks of daily archery drills pass between tryouts and the final match", "Compressed pacing bridging routine time cleanly without tedious repetition"],
        ["The decisive five seconds as the archer releases the final arrow into a crosswind", "Expanded slow-motion pacing spotlighting every micro-movement"],
        ["Entering an abandoned boathouse for the first time at dusk", "Selective sensory description establishing atmosphere and key props"],
      ],
    },
    check: {
      prompt: "A classmate writes forty lines of small-talk dialogue ('Hi!' 'How was lunch?' 'Pretty good, you?' 'Same!') before the main conflict even starts. Which craft critique helps them deploy dialogue more effectively?",
      choices: [
        "Middle-school narratives should eliminate quotation marks completely and summarize every conversation indirectly in narration.",
        "Every named character in a realistic story must speak at least twenty introductory lines before the central conflict begins.",
        "Reserve dialogue for moments that advance conflict, reveal character, or sharpen tension, and summarize routine greetings briefly.",
      ],
      correct: 2,
    },
    reteach:
      "Think of narrative craft as a three-lever editing console: Dialogue, Pacing, and Description. Pull the Description lever sparingly when readers enter a new space or notice a telling detail ('red standby LEDs'). Pull the Dialogue lever when two characters clash, negotiate, or reveal personality through distinct voices—never for empty small talk. Slide the Pacing lever briskly (summary) across uneventful days ('Three weeks of rain passed before the track dried'), and slide it SLOW (frame-by-frame zoom) right on the decisive turning second where everything hangs in the balance.",
    transfer: {
      setting: "Story scene during a kitchen baking disaster",
      prompt: "You need to develop the exact moment two siblings realize they added salt instead of sugar to the competition pie crust ten minutes before judging. Which revision deploys dialogue and pacing together most effectively?",
      choices: [
        "'Taste that rim,' Eli muttered. My tongue puckered instantly. 'Tell me that's brown sugar.' Eli tilted the jar; taped underneath sat a faded label: KOSHER SALT. Neither of us moved for two heavy beats before I grabbed the spare butter.",
        "We accidentally mixed two tablespoons of salt into our contest pie crust instead of brown sugar, which tasted truly awful. We talked calmly for a full minute about what to do next and finally decided to roll out a backup dough before judging.",
        "The community-center kitchen featured blue ceramic wall tiles, bright stainless counters, four yellow mixing bowls, two wire whisks, a red oven timer, three aluminum cookie sheets, and a wide window overlooking the parking lot.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three drafts of the climax in a story about releasing a rehabilitated barred owl back into the woods. Which version deploys dialogue, pacing, and description strategically where the scene truly needs each?",
      choices: [
        "We drove out to the state woods after lunch and unlatched the carrier door. 'Look, an owl!' I shouted excitedly. 'Yes, it is a healthy barred owl,' Dr. Kim replied politely. 'It is flying away right now!' I said happily. 'Good job today,' Dr. Kim answered. Then the owl flew smoothly into a tall pine tree and vanished.",
        "The autumn forest was dark and quiet with towering pine trees, dry crunchy leaves, damp emerald moss, rough brown bark, brisk chilly air, pale gray clouds, winding dirt trails, wooden park signs, and watchful gray squirrels perched on high limbs while we carried a sturdy plastic pet carrier toward the creek clearing.",
        "At the clearing's edge, frost silvered the ferns as Dr. Kim unlatched the crate. 'Give her space—let her choose,' she whispered, stepping back. For five hushed seconds nothing stirred inside the mesh. Then barred wings spread wider than my arms, lifted silently without a whisper of air, and banked into the pines.",
      ],
      correct: 2,
      rubric: {
        what: "deploying dialogue, pacing shifts, and selective description strategically to develop events and characters",
        notYet: "Summarizes key turning points flatly or pads scenes with aimless small talk and static lists of details.",
        partly: "Includes vivid description or realistic dialogue, yet maintains uniform pacing across both routine transitions and climatic turns.",
        yes: "Purposefully deploys purposeful dialogue, compressed and expanded pacing, and selective description right where tension and character demand each.",
      },
    },
  },

  "ccss.writing.7.w.3c": {
    materials: "Layered-Timeline Signal Strip (Present Anchor | Flashback Entry | Setting Shift | Present Return) and a cello-recital narrative draft",
    stimulus:
      "Grade 7 Narrative Excerpt — 'The Maple Bridge'\n\"1) Stepping under the recital-hall spotlight, I cradled my cello against my collarbone and rested my bow hair on the C-string. 2) [SHIFT A], inside our cramped basement practice room, a sudden dry snap had echoed off the concrete walls as my old maple bridge split clean in two during final rehearsals. 3) Back then, staring at the slack coils of wire across the varnished wood, I had been certain my solo spot was finished. 4) [SHIFT B], after the luthier carved a fresh bridge and we rebuilt every shift across four long evenings, my fingers memorized the slightly taller curve. 5) [SHIFT C], the hall quieted to a single breath, and I drew the opening chord rich and steady from the lower register.\"",
    teach:
      "Middle-school narratives do not have to crawl in a straight line from morning to night—you can weave flashbacks, parallel moments, and setting shifts into a layered timeline IF your transition words, phrases, and clauses keep the reader oriented at every turn. Trace the three transitions in 'The Maple Bridge'. Shift A needs a clear backward time-and-setting cue ('Six weeks earlier,') so readers immediately recognize they have stepped out of the concert hall into the basement flashback. Shift B advances time inside the back-story ('Over the next fortnight,' or 'In the days that followed,') without snapping back to the stage too soon. Shift C cleanly returns readers to the present recital frame ('Now, beneath the warm stage lights again,') so the opening chord lands with zero chronological confusion.",
    guided: {
      prompt: "Inspect Shifts A, B, and C in 'The Maple Bridge'. Which trio of transitions keeps the layered timeline and setting shifts completely readable?",
      choices: [
        "Shift A: 'Meanwhile, upstairs,' | Shift B: 'On the other hand,' | Shift C: 'Later that same afternoon'",
        "Shift A: 'Six weeks earlier,' | Shift B: 'In the days after,' | Shift C: 'Now, back under stage lights'",
        "Shift A: 'Suddenly right then,' | Shift B: 'Next in sequence,' | Shift C: 'Finally at the very end'",
      ],
      correct: 1,
      hint: "Verify that Shift A steps backward in time, Shift B progresses within the memory, and Shift C anchors the return to the present concert hall.",
    },
    practice: {
      prompt: "Read this confusing draft excerpt where time and setting jump without a clear transition: 'Elena stood at the edge of the snowy ridge, checking her compass bearing. The summer camp instructor pointed at a laminated topographic sheet on a sunlit picnic table. Elena folded her map and stepped down the pine trail.' Which revision clarifies the shift into and out of the summer memory?",
      choices: [
        "Elena stood at the edge of the snowy ridge, checking her compass bearing carefully in the cold wind. Suddenly, the summer camp instructor pointed at a laminated sheet on a sunlit picnic table. Then Elena folded her map and stepped down the pine trail.",
        "Elena stood at the edge of the snowy ridge, checking her compass bearing carefully in the cold wind. Furthermore, the summer camp instructor pointed at a laminated sheet on a sunlit picnic table. Therefore, Elena folded her map and stepped down the pine trail.",
        "Elena checked her compass along the snowy ridge. Four months earlier, her camp instructor had tapped a sunlit map, showing how contour lines crowd on steep drops. Looking back at the snowy valley, Elena folded her map and chose the gentler pine trail.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative transition phrase or clause to the exact timeline or setting move it signals for readers.",
      pairs: [
        ["Two winters before our family moved east,", "Flashback entry signaling an earlier time frame"],
        ["While rain drummed on the bus roof outside,", "Simultaneous setting contrast anchoring two concurrent actions"],
        ["By the time the ferry cleared the outer breakwater,", "Compressed sequence bridging forward across elapsed time"],
        ["Back in the quiet greenhouse moments later,", "Setting and time return re-anchoring the present scene"],
      ],
    },
    check: {
      prompt: "Why does the verb tense in 'a sudden dry snap had echoed off the concrete walls' work together with 'Six weeks earlier,' inside Sentence 2 of 'The Maple Bridge'?",
      choices: [
        "Past-perfect tense ('had echoed') marks an earlier time layer than the main past tense, reinforcing the transition cleanly.",
        "Past-perfect tense ('had' + verb) is required in every single sentence of any realistic story written in the past tense.",
        "Inserting 'had' before an action verb converts a narrative flashback into a formal informative historical explanation.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever your story steps out of straight chronological order—jumping backward into a memory, skipping ahead a month, or cutting across town to a new setting—give your reader a two-part boarding pass: a Time-and-Place Transition PLUS a matching Verb-Tense Cue. To enter a flashback from a past-tense scene, pair an exact time bridge ('Three months earlier, in the dusty attic...') with past perfect ('had hidden'). To step back into the main scene, drop a crisp return anchor ('Now, gripping the rusted key again,') and switch back to simple past tense. No reader will ever lose track of when or where they are.",
    transfer: {
      setting: "Story weaving a track relay with a pre-season injury memory",
      prompt: "Which draft cleanly transitions from the starting line of a spring track relay into a winter physical-therapy flashback and smoothly returns to the baton exchange?",
      choices: [
        "I crouched in lane four on the rubber track waiting for the silver relay baton while teammates cheered from the bleachers. The physical therapist counted ankle stretches beside a blue foam mat in the bright clinic. Then Marcus handed me the baton and I sprinted cleanly toward the curve.",
        "I crouched in lane four as Marcus rounded the bend. Back in January, inside a bright physical-therapy clinic, I had stared at my ankle brace and doubted I would run at all. Now, as Marcus's steps pounded closer, I extended my left palm steady and open for the silver baton.",
        "First I crouched down in lane four waiting intently for the aluminum relay baton while spectators clapped. Second I remembered January physical therapy sessions on a blue mat with my ankle brace. Third Marcus reached my exchange zone and fourth I sprinted cleanly through the curve.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three drafts of a story that shifts between a present-day science-fair judging table and an earlier failed trial in the garage. Which version uses varied phrases, clauses, and tense cues to keep the layered timeline effortlessly readable?",
      choices: [
        "As Judge Alvarez inspected our wind turbine, the LED meter hit 4.8 volts. Ten days earlier, on our chilly garage floor, the first balsa rotor had splintered mid-spin. Over that weekend, we had carved and balanced three birch blades. Returning to the gym table now, I pointed at the steady needle and explained our pitch redesign.",
        "Judge Alvarez leaned carefully over our wind-turbine blades at the science fair and watched the digital LED meter climb to 4.8 volts. The first thin balsa rotor splintered across our chilly garage floor and scattered wood chips everywhere. We recarved curved birch blades and weighed them on a kitchen scale. Then I pointed to the needle in the gymnasium.",
        "First, Judge Alvarez leaned over our wind-turbine blades beside the gymnasium scoreboard. Next, on our chilly garage floor, the first balsa rotor broke apart during testing. Also, my lab partner and I balanced three curved birch blades carefully on a small kitchen scale. Finally, I pointed to the steady meter needle and explained the redesigned pitch angle.",
      ],
      correct: 0,
      rubric: {
        what: "using varied transition words, phrases, and clauses to clarify sequence and shifts in time frame or setting",
        notYet: "Jumps between time periods or settings abruptly with no transition cues or relies exclusively on repetitive 'then/next' connectors.",
        partly: "Marks forward chronological steps accurately, yet leaves transitions into or back out of flashbacks slightly blurry.",
        yes: "Uses varied phrasal and clausal transitions paired with accurate verb-tense shifts to keep multi-layered timelines and setting changes effortless to follow.",
      },
    },
  },

  "ccss.writing.7.w.3d": {
    materials: "Kinetic Verb & Sensory Precision Card (Abstract Telling -> Concrete Action & Relevant Sensory Detail) and an estuary-kayaking narrative draft",
    stimulus:
      "Grade 7 Narrative Excerpt — 'Morning Channel'\nDraft A (Telling): \"I was really nervous paddling my kayak in the thick fog early in the morning. The water was cold and moved my boat around a lot. Suddenly I heard a loud sound and saw a big red buoy right near me, so I steered away quickly and felt relieved.\"\nDraft B (Felt Action): \"Gray mist swallowed the shoreline twenty yards off my bow, leaving only the cold slap of tidal chop against the fiberglass hull. Each dip of my paddle dragged thick, brine-cold water past my wrist while unseen current nudged the nose sideways. Then a low iron clang echoed out of the white veil—and a barnacle-crusted channel buoy loomed a paddle-length ahead. Bracing hard on my right blade, I pivoted the kayak's stern clear of the rusted chains and let out a shaky breath into the damp air.\"",
    teach:
      "Writing action a reader can actually feel depends on trading vague labels ('really nervous', 'moved around a lot', 'loud sound') for precise verbs, concrete physical details, and purposeful sensory language. Contrast Draft A with Draft B. Draft A names the emotion ('nervous', 'relieved') and summarizes motion generically ('steered away'). Draft B lets the physical world carry the emotion: 'mist swallowed', 'slap of tidal chop', 'current nudged the nose sideways', 'low iron clang', 'barnacle-crusted channel buoy loomed', and 'bracing hard on my right blade, I pivoted the stern'. Every sensory cue—cold spray on the wrist, muffled iron bell, looming red metal—earns its keep by pulling the reader straight into the cockpit without a single cluttered cliché.",
    guided: {
      prompt: "Compare how Draft A and Draft B render the near-collision with the channel buoy. Which specific craft choice makes Draft B's action physically felt rather than merely summarized?",
      choices: [
        "Draft B adds three technical paragraphs detailing federal navigation statutes for coastal channel markers and harbor shipping lanes.",
        "Draft B repeats emotion words like 'terrified' and 'extremely nervous' four times so the narrator's fear can never be overlooked.",
        "Draft B replaces vague labels ('loud sound', 'steered away') with crisp sensory and kinetic cues ('low iron clang', 'pivoted the stern').",
      ],
      correct: 2,
      hint: "Look at the verbs and concrete sensory nouns in the last two sentences of Draft B compared with 'heard a loud sound' and 'steered away' in Draft A.",
    },
    practice: {
      prompt: "Revise this flat telling sentence from a mountain-biking narrative: 'The steep rocky downhill trail was very scary, and my hands hurt while I tried hard not to crash.' Which version captures the physical action with precise verbs and relevant sensory detail?",
      choices: [
        "Loose shale rattled beneath my knobby tires as the switchback dropped away; my forearms burned from feathering both brake levers while dust stung the back of my throat.",
        "The super scary downhill dirt trail made me feel terribly afraid, so I squeezed the handles really tightly and hoped my bicycle would stay upright.",
        "Mountain bikes have rubber tires, aluminum frames, front suspension forks, disc brakes, padded seats, and narrow handlebars designed for rocky trails.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each vague telling sentence to the precise sensory-and-action revision that makes the moment concrete without overwriting.",
      pairs: [
        ["The old porch door made a noisy sound in the wind.", "Rusty hinges shrieked before the screen door slammed against the cedar clapboard."],
        ["I was super tired after climbing the steep stadium steps.", "My calves knotted on the twentieth concrete tier while cold air rasped in my chest."],
        ["The bakery smelled really nice when we walked inside.", "Warm cardamom and toasted sesame drifted out across the tiled threshold."],
        ["Rain came down hard during the third quarter of the match.", "Fat August raindrops drummed on our jersey shoulders and turned the sideline chalk to milk."],
      ],
    },
    check: {
      prompt: "A writer revises 'She walked across the icy sidewalk' into 'She trekked gingerly across the exceedingly frozen, crystal-clear, frigid, hazardous wintertime walkway.' Why is that revision less effective than 'She tested each heel along the glazed slate, arms out for balance'?",
      choices: [
        "Because concise everyday verbs like 'tested' sound far too casual and plain for Grade 7 personal narratives.",
        "Because stacking four redundant adjectives stalls motion, whereas one sharp verb ('tested') and posture make action visible.",
        "Because precise sensory writing should describe internal feelings rather than naming physical surfaces like slate or ice.",
      ],
      correct: 1,
    },
    reteach:
      "Great sensory action relies on surgical verbs, not adjective pileups. Whenever you spot a flat line like 'I was nervous' or 'The machine broke loudly', apply the Camera-and-Microphone Test: What exact sound would a microphone pick up? What concrete physical movement—knuckles tightening, heel slipping, gears grinding, breath fogging—would a camera record? Replace one weak verb ('went', 'moved', 'made') with an exact kinetic verb ('pivoted', 'rattled', 'braced'), choose ONE or TWO crisp sensory anchors (touch, sound, sight, smell), and cut every adjective that repeats what the verb already shows.",
    transfer: {
      setting: "Scene inside a darkroom photography lab",
      prompt: "Which revised sentence captures developing a black-and-white print through precise verbs and sensory detail without cluttered overwriting?",
      choices: [
        "I stood quietly in the dim red darkroom feeling very excited while the interesting bridge photograph slowly appeared nicely inside the shallow tray of liquid.",
        "Under the exceedingly crimson, glowing, moody amber-red overhead darkroom bulb, I watched the marvelous photographic sheet miraculously materialize before my eyes.",
        "Under the ruby safelight, chemical tang prickled my nose as I rocked the tray—and faint charcoal lines of the bridge cables surfaced across the blank paper.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate these three drafts of a seventh grader releasing a stuck kite string during a gusty autumn afternoon. Which version captures the action with precise words, relevant descriptive details, and felt sensory language?",
      choices: [
        "The cold autumn wind blew super hard across the open soccer field and my kite tugged very strongly on my wrist. I felt totally stressed trying to untangle the messy white string knot while my stiff fingers turned really cold and bright red in the breeze.",
        "A November gust snapped the kite line taut, humming against my numb thumb. Pinching the snarled loop, I teased the damp nylon free just above the oak crown—and felt the spool whirl warm across my palm as the red diamond climbed into clear sky.",
        "The extraordinarily gusty, blustery, freezing autumnal afternoon breeze tugged aggressively upon the wildly dancing crimson kite while my thoroughly chilled, trembling digits worked diligently and tirelessly upon the stubbornly tangled nylon filament.",
      ],
      correct: 1,
      rubric: {
        what: "capturing narrative action and experience with precise verbs, concrete details, and relevant sensory language",
        notYet: "Relies on abstract emotion labels ('nervous', 'excited') and generic verbs ('went', 'moved', 'made') without sensory grounding.",
        partly: "Adds concrete sensory details in isolated spots, yet either slips back into summary or piles on redundant adjectives.",
        yes: "Consistently conveys movement and experience through exact kinetic verbs, concrete physical cues, and restrained, purposeful sensory language.",
      },
    },
  },

  "ccss.writing.7.w.3e": {
    materials: "Reflective-Close Filter (Follows From Plot Events | Surfaces Earned Meaning | Avoids Tacked-On Cliché Morals) and a debate-semifinal narrative draft",
    stimulus:
      "Grade 7 Narrative Summary — 'Margin of Two Points'\nEvents Narrated:\n• For six weeks, Maya prepared her rebuttal cards for the regional debate semifinal, convinced that memorizing every possible statistic would guarantee a trophy.\n• Mid-round, the opposing team asked a simple ethical question about neighborhood fairness that none of her color-coded cards anticipated.\n• Maya froze for three long seconds, set her index cards flat on the lectern, and answered honestly in her own plain words—losing the ballot by two points, yet hearing the head judge commend her genuine thinking afterward.",
    teach:
      "Resolution merely tells the reader what happened last ('We lost by two points and rode the bus home'); a Grade 7 narrative conclusion goes one layer deeper to REFLECT on what the narrated events actually meant. Look at Maya's debate story. A cliché ending ('I learned that trying your best is all that matters!') feels pasted on from a greeting card because it could fit any story. An abrupt ending ('Then we packed our bags and ate pizza') drops the reader before meaning lands. A reflective ending grows directly out of Maya's exact turning point—setting down the color-coded cards—and illuminates how losing by two points changed the way she understands real persuasion.",
    guided: {
      prompt: "Based strictly on Maya's narrated events in 'Margin of Two Points', which concluding paragraph both follows naturally from the plot and delivers genuine reflection?",
      choices: [
        "Sliding my unused color-coded cards back into my bag on the bus, I felt the two-point sting—yet my hands were steadier than all season. Stepping off the script had finally made me listen; next round I would bring research without hiding behind it.",
        "Even though our squad missed finals by two narrow points, the organizers still handed us blue participation ribbons, we boarded the yellow school bus at four o'clock, and my partner and I finished half our algebra homework before reaching home.",
        "In the end, that debate tournament taught me the single greatest life lesson anyone can ever learn: never give up on your biggest dreams, always believe in yourself with all your heart, and remember that winners never quit and quitters never win!",
      ],
      correct: 0,
      hint: "Look for an ending tied specifically to Maya's concrete gesture (setting down her index cards) that reflects honestly on how her perspective shifted—without greeting-card slogans.",
    },
    practice: {
      prompt: "Read this ending drafted for a story about repairing a damaged neighbor's fence after an errant baseball broke two pickets: 'After we hammered the last cedar plank straight, Mr. Alvarez thanked us and handed us cold lemonade. And that is how I learned that baseball is fun and you should always be polite to your neighbors.' Which revision replaces the tacked-on moral with authentic reflection grounded in the story?",
      choices: [
        "After we hammered the last cedar plank straight against the post, Mr. Alvarez drank cold lemonade on his porch while I packed our hammer and went home to scrub my cleats before dinner.",
        "After we hammered the last cedar plank straight against the post, I finally realized that everybody makes honest mistakes in life and telling the truth is always the single best policy forever.",
        "Brushing sawdust off my jeans beside the two pale new pickets, I saw the repair still stood out against gray wood. Owning the break had not erased it—it had turned an awkward fence into a gate we talked across.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each drafted story ending by the exact concluding pattern it exhibits.",
      pairs: [
        ["And so we walked off the stage, put our props in the bin, and went home.", "Resolution-only ending (reports final plot action with zero reflection)"],
        ["I learned that teamwork makes the dream work and friendship conquers every obstacle!", "Tacked-on cliché moral (generic slogan detached from specific events)"],
        ["Tracing the scuffed brass rim of the compass my sister returned, I saw that trusting her with the route had cost us twenty minutes—and earned back a summer of silence.", "Earned reflective close (rooted in a concrete story object and genuine change)"],
        ["Wait—suddenly an alien saucer landed on the roof and beamed the trophy into orbit!", "Unmotivated twist contradicting the story's established logic"],
      ],
    },
    check: {
      prompt: "Why does anchoring a reflective ending in a concrete object or image from the story (such as Maya's stack of color-coded cards or the two pale cedar fence pickets) make reflection feel earned instead of preachy?",
      choices: [
        "Because Grade 7 narrative rubrics forbid narrators from expressing any personal thought or internal reflection in the closing paragraph.",
        "Because returning to a specific story object shows how the character's view shifted, letting insight grow organically from events.",
        "Because repeating the color and material of an earlier object automatically doubles the outward plot suspense at the close.",
      ],
      correct: 1,
    },
    reteach:
      "When closing a narrative, run the 'Two-Step Echo' instead of dropping a generic bumper-sticker lesson ('And I learned to always try my best!'). Step 1: Bring back one small physical image from the story's turning point—the unused note cards, the pale new fence plank, the scratched cello bridge—now seen right after the action ends. Step 2: Contrast what that object or moment meant to the narrator BEFORE the turning point with what it means AFTER. Because that insight could ONLY belong to THIS character and THIS sequence of events, your conclusion reflects honestly without sounding preachy.",
    transfer: {
      setting: "Closing a story about teaching a younger cousin to swim",
      prompt: "After a whole afternoon trying to coach six-year-old Leo with strict kick-board drills that made him tense up, the narrator finally switches to floating quietly beside him until Leo glides across the shallow lane grinning. Which ending delivers authentic reflection following from those events?",
      choices: [
        "Watching the unused foam kickboard bob beside the pool steps while Leo grinned at the ladder, I saw how my strict drill chart had ignored how cold fear feels at chest height. Letting go of my checklist had taught me that real coaching begins by matching the learner's breath.",
        "Leo swam across the shallow end twice in a row while splashing water, then we dried off completely with striped beach towels, packed our blue goggles into my duffel bag, and shared salty pretzels on the bleachers until Aunt Rosa pulled up outside the fence.",
        "That sunny afternoon at the neighborhood pool taught me a timeless universal life lesson that every person should carry forever: patience is always a virtue, dedicated practice makes everything perfect, and loving family always comes first no matter what!",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three endings for a narrative about organizing a neighborhood coat drive where only four coats arrived the first week before the narrator revised the outreach plan by partnering with local barbershops and community centers. Which closing best exemplifies Grade 7 reflective narrative craft?",
      choices: [
        "In conclusion, organizing our neighborhood winter coat drive taught me the most valuable life motto of all: if at first you don't succeed, simply try, try again because positive attitude and hard work always pay off magically in the end!",
        "Taping the fourth full box by the barbershop window, I pictured those four lone hangers clinking in our empty lobby weeks earlier. Posting hallway flyers had felt busy, yet real outreach began only when I asked neighbors where people actually gather.",
        "By Friday afternoon at five o'clock, our student team had gathered eighty-four clean winter coats, sorted them neatly into clear bags by youth and adult sizes, stacked every box into Mr. Chen's van, and driven them to the downtown shelter.",
      ],
      correct: 1,
      rubric: {
        what: "ending a narrative with a conclusion that follows logically from events and reflects authentically on their significance",
        notYet: "Stops abruptly at the final plot action or attaches a generic cliché moral disconnected from specific events.",
        partly: "Connects the ending to the plot and states a lesson, yet phrases the insight broadly rather than anchoring it in the narrator's specific shift.",
        yes: "Closes with a grounded reflective ending tied directly to concrete story details that illuminates what the experience changed or meant.",
      },
    },
  },

  // =========================================================================
  // REVISION, DIGITAL PUBLISHING & ROUTINE WRITING (3 skills)
  // =========================================================================

  "ccss.writing.7.w.5": {
    materials: "Purpose & Audience Revision Compass (Reader Needs | Priority Cuts | Structural Reordering | Tone Fit) and a bike-helmet locker draft",
    stimulus:
      "Grade 7 Draft — Neighborhood Bike-Helmet Lending Locker\nOriginal Draft (Intended for the City Parks Commissioner to Request $1,800 in Grant Funds):\n\"1) Biking is honestly my favorite Saturday hobby, and last July I rode all the way to Pine Lake with my cousin. 2) A lot of kids at Harbor Middle skip riding the park trail because they forget or cannot afford certified helmets. 3) Our student cycling club designed a weatherproof steel locker holding twenty adjustable helmets cleaned after each return. 4) Helmets come in cool matte colors like cobalt blue and lime green, and they use foam liners. 5) The total build and sanitizing-wipe supply costs $1,800, with parent volunteers handling weekly inspections.\"",
    teach:
      "True revision in Grade 7 is not simply making a draft longer or fixing commas—it is testing every paragraph and sentence against two rulers: your PURPOSE and your AUDIENCE. Examine the bike-helmet locker draft written to persuade the City Parks Commissioner to fund a $1,800 grant. Sentences 2, 3, and 5 speak straight to a grant commissioner's priorities: documented student need, durable weatherproof design, sanitation routine, exact budget, and volunteer oversight. By contrast, Sentence 1 wanders into personal vacation storytelling, and Sentence 4 pauses to advertise 'cool matte colors'—details that might excite a flyer for sixth-grade riders, yet distract a municipal grant reviewer. Revising with purpose and audience as the test means cutting or relocating off-purpose lines, elevating budget and safety proof up front, and shaping tone to match the exact reader.",
    guided: {
      prompt: "Testing the bike-helmet draft against its purpose (securing a $1,800 municipal grant) and audience (the Parks Commissioner), which substantive revision improves the piece most?",
      choices: [
        "Expand Sentence 1 into two colorful paragraphs describing the Pine Lake trail scenery and add five extra matte paint colors to Sentence 4.",
        "Cut the personal ride story and paint colors, open with the youth helmet gap, and spotlight the $1,800 budget and weekly sanitation plan.",
        "Replace 'designed' with 'engineered' and 'costs' with 'totals' across the draft while keeping all five original sentences in exact order.",
      ],
      correct: 1,
      hint: "Ask what a municipal Parks Commissioner needs to verify before approving $1,800—and identify which two sentences belong to a completely different audience.",
    },
    practice: {
      prompt: "Now imagine the cycling club adapts the same project into a one-page hallway guide for incoming sixth graders explaining how to borrow a helmet cleanly. Which revision matches that new purpose and audience best?",
      choices: [
        "Lead with clear locker checkout steps, chin-strap fit tips, and return wipe instructions in welcoming language—cutting budget line items.",
        "Open with a thorough municipal procurement spreadsheet, steel fabrication invoices, and formal city liability statutes in legal phrasing.",
        "Keep the original Parks Commissioner grant pitch word for word so incoming sixth graders learn how municipal capital funding works.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each peer-conference suggestion on a seventh-grade draft as Deep Purpose/Audience Revision or Surface-Level Editing.",
      pairs: [
        ["Move the school-board cost comparison from paragraph four to paragraph two because administrators ask about budget first.", "Deep purpose/audience revision (reorders structure for reader priorities)"],
        ["Delete the two-sentence movie plot summary because it distracts from the environmental policy claim.", "Deep purpose/audience revision (cuts off-purpose material)"],
        ["Fix three missing apostrophes and change 'occured' to 'occurred' in paragraph three.", "Surface-level editing (corrects mechanics without altering focus)"],
        ["Rewrite dense lab jargon into plain analogies so fifth-grade science buddies grasp how filtration works.", "Deep purpose/audience revision (recalibrates language for audience knowledge)"],
      ],
    },
    check: {
      prompt: "During a peer conference, a partner notes that your persuasive letter to the school cafeteria director spends half its space defining what vegetables are instead of explaining why salad-bar placement increases student uptake. Why should you accept that cut even though it lowers your total word count by 90 words?",
      choices: [
        "Because formal seventh-grade persuasive letters must always remain below one hundred words regardless of subject depth.",
        "Because writers must adopt every peer suggestion automatically during revision conferences without testing their own goal.",
        "Because cutting basics the director already knows sharpens focus on persuasive proof—revision tests impact, not word count.",
      ],
      correct: 2,
    },
    reteach:
      "Before revising any draft, write a two-line Purpose-and-Audience Sticky Note at the top of the page: 'Audience: ___ (What do they already know? What do they care about first?) | Purpose: ___ (Inform? Persuade? Guide action?).' Then read each sentence and run the Sticky-Note Test: Does this line actively help THIS reader fulfill THIS purpose? If a sentence wastes an expert reader's time explaining basics, confuses a beginner with undefined terms, or drifts into personal chatter inside a grant brief, cut it, move it, or rewrite it—even when cutting shrinks the page count.",
    transfer: {
      setting: "Adapting a science summary for a parent newsletter",
      prompt: "A student wrote a dense classroom lab report packed with titration equations and now needs to revise it into a brief parent newsletter update explaining what seventh graders discovered about local tap-water hardness. Which revision serves that new audience and purpose best?",
      choices: [
        "Keep every raw titration spreadsheet intact and add two technical pages of molarity formulas so families recognize lab rigor.",
        "Swap raw titration tables for a plain-language summary explaining water hardness, fountain tests, and safe mineral readings.",
        "Delete all data on local school tap-water findings and instead draft a lighthearted fictional dialogue starring a raindrop.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three revised versions of the bike-helmet locker grant pitch for the City Parks Commissioner. Which revision passes the purpose-and-audience test most convincingly?",
      choices: [
        "Biking all the way to Pine Lake with my cousin last July proved how unforgettable summer cycling can be! Middle schoolers love matte cobalt blue and bright lime green helmets with soft foam pads, so please send our student cycling club $1,800 as soon as possible for trail fun.",
        "Modern bicycle helmets rely on expanded polystyrene foam shells engineered to absorb linear impact energy during roadway collisions. Recreational cycling has expanded steadily since the late nineteenth century across North America and Europe. Our middle-school club currently stores twenty helmets.",
        "Many Harbor Middle riders skip the park trail because they lack certified helmets. Our cycling club designed a weatherproof twenty-helmet locker stocked with sanitizing wipes and checked weekly by parent volunteers. A one-time $1,800 grant funds fabrication and full-year hygiene supplies.",
      ],
      correct: 2,
      rubric: {
        what: "revising drafts substantively—cutting, reordering, and recalibrating tone—to serve specific purpose and audience",
        notYet: "Limits revision to minor spelling tweaks or lengthens a draft without checking whether details serve purpose and audience.",
        partly: "Cuts obviously off-topic remarks, yet retains uneven tone or leaves high-priority audience information buried late in the piece.",
        yes: "Evaluates every section against purpose and audience, cutting off-target material, prioritizing reader needs, and adjusting register purposefully.",
      },
    },
  },

  "ccss.writing.7.w.6": {
    materials: "Digital Publishing & Attribution Checklist (Descriptive Anchor Links | Verified Source Citations | Constructive Peer Commenting) and a class digital-zine article draft",
    stimulus:
      "Grade 7 Digital Science Zine Draft — 'Night Shift: How Urban Moths Pollinate City Gardens'\nDraft Excerpt:\n\"City gardens depend heavily on nocturnal moths as well as daytime bees. Click here https://example-university.edu/entomology/2024-nocturnal-moth-survey-full-pdf-88321 to see a study showing that streetlamps cut moth pollination visits by 62 percent in urban flowerbeds. Also, a guy on a podcast said bats help too (no link needed).\"\nPeer Collaborator Comment (Samira): \"Great finding on the 62 percent drop! Could we turn that raw web address into clean descriptive anchor text, add the formal source entry at the bottom, and verify the bat claim before we publish live?\"",
    teach:
      "Publishing writing digitally means combining crisp prose with responsible web craft: descriptive hyperlinks, accurate source citations, and thoughtful online collaboration. Look at the class zine draft on nocturnal pollinators. Pasting 'Click here' plus a raw, tangled URL clutters the sentence and gives screen-reader users zero clue where the link leads; instead, weave the hyperlink directly onto descriptive anchor text naming the source ('a 2024 entomology field survey') AND include a full citation in the article's Sources list so readers can still verify it if a link breaks. Likewise, an unverified casual remark ('a guy on a podcast said...') needs a verified source or removal before live publication—and responding constructively to Samira's revision comment models respectful digital teamwork.",
    guided: {
      prompt: "Examine how the draft links to the 2024 moth survey. Which digital-publishing revision applies accessible hyperlink craft AND accurate source attribution?",
      choices: [
        "Paste the complete raw web address inside parentheses in bold capital letters directly inside the opening sentence for visibility.",
        "Keep 'Click here' as the clickable anchor phrase and remove the survey year and university name so the opening stays compact.",
        "Link descriptive anchor words—'a 2024 university entomology survey'—and add the author, title, year, and URL to References.",
      ],
      correct: 2,
      hint: "Think about how sighted readers and screen-reader users scan hyperlinks, and why a formal reference entry still matters alongside a clickable link.",
    },
    practice: {
      prompt: "Look at Samira's peer comment in the shared document. Which collaborative reply best advances the article toward publication?",
      choices: [
        "Click Resolve on her comment silently without editing the raw URL or checking the bat claim so the margin looks uncluttered.",
        "Thank her, turn the raw URL into descriptive anchor text with a full citation, and verify or cut the unsourced bat claim.",
        "Reply that adding formal citations ruins the casual zine style and clear her comment thread from the shared editing history.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each digital publishing practice to the concrete reader or collaboration problem it solves.",
      pairs: [
        ["Using descriptive anchor text ('2025 Municipal Lighting Guidelines') instead of 'click here'", "Clarifies link destination for all readers including screen-reader users"],
        ["Pairing inline hyperlinks with a structured Works Cited / Sources block", "Preserves verifiable attribution even when articles are printed or links move"],
        ["Using Suggesting Mode and specific comment threads during partner edits", "Tracks proposed changes transparently without overwriting a co-author's draft"],
        ["Checking image licenses (Creative Commons / public domain) and adding credit lines", "Respects intellectual property and models ethical online publishing"],
      ],
    },
    check: {
      prompt: "Why is pasting a bare hyperlink alone—without author, publication title, or date in a source entry—insufficient when publishing a Grade 7 digital report?",
      choices: [
        "Links can break or move, and readers need author, title, publisher, and date to weigh credibility right on the page.",
        "Clickable hyperlinks are barred from middle-school digital publications because online audiences prefer plain unlinked URLs.",
        "Public search indexes automatically hide student websites whenever an article includes clickable university references.",
      ],
      correct: 0,
    },
    reteach:
      "Treat every digital publication like a bridge built for three visitors: a curious reader scanning quickly, a reader using assistive screen-reader technology, and a skeptic checking your facts next year. First, turn every link into clear anchor words that make sense out loud ('U.S. Fish & Wildlife Service pollinator guide', never 'here' or a raw 90-character URL). Second, match every linked source to a clean citation at the bottom with author, title, organization, and date. Third, treat shared-doc comments as dialogue—respond specifically to peer suggestions in Suggesting Mode before resolving threads.",
    transfer: {
      setting: "School website civic-action blog post",
      prompt: "A seventh-grade co-author drafts a web post on reducing cafeteria food waste. Which snippet demonstrates clean digital linking, ethical attribution, and collaborative readiness?",
      choices: [
        "Check out http://usda.gov/waste/2024/pdf/report_final_v2_99.html right now for surprising facts about cafeteria apple bins! Header photo downloaded randomly from web search.",
        "According to click here, middle schools throw away heaps of sealed lunch trays weekly, and my neighbor heard a morning podcast claim cafeteria share carts cut waste nicely too.",
        "Per the [USDA 2024 School Food-Waste Assessment], share tables cut unopened food disposal by up to 24 percent (Photo: Maya Lin, CC BY 4.0; full citation in Sources).",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three publication-ready versions of the nocturnal-pollinators zine excerpt. Which version integrates accessible hyperlinks, formal source attribution, and verified content cleanly?",
      choices: [
        "Urban gardens depend on nocturnal moths alongside bees. Per a [2024 University Entomology Survey], overhead streetlamps cut moth visits by 62 percent; shielded fixtures restore foraging. (Source: Chen, R., et al. 'Artificial Light and Nocturnal Pollination.' Midwest Entomology Institute, 2024.)",
        "Urban flowerbeds rely heavily on night-flying moths as well as daytime honeybees across city neighborhoods. Click here https://example-university.edu/entomology/moth-survey-88321 for the 62 percent stats, plus a lively science podcast host mentioned bats pollinate flowers too—no link needed!",
        "Urban flowerbeds rely on night-flying moths as well as daytime bees throughout the spring and summer growing seasons, and bright overhead streetlamps cut nocturnal pollinator visits by 62 percent according to an informative internet webpage I read yesterday evening before homeroom.",
      ],
      correct: 0,
      rubric: {
        what: "using digital tools to publish writing with accessible hyperlinks, accurate source citations, and constructive collaboration",
        notYet: "Pastes raw URLs or 'click here' links without source citations, or ignores peer comments during digital drafting.",
        partly: "Adds clean hyperlinks or responds to peer notes, yet omits complete source citations or leaves unverified claims unedited.",
        yes: "Publishes clean digital prose featuring descriptive anchor links, complete verifiable citations, proper media credits, and responsive peer collaboration.",
      },
    },
  },

  "ccss.writing.7.w.10": {
    materials: "Multi-Task Writing Schedule Board (Long-Range Inquiry Arc | Single-Sitting Response | Audience & Revision Calibration) and a Grade 7 weekly writing tracker",
    stimulus:
      "Grade 7 Two-Week Writing Load — Three Active Assignments\n• Task A (Long-Range — Due in 12 Days): 700-word research profile of a local public-building architect, requiring 3 credible sources, an outline, one peer-review round, and a final revised draft with citations.\n• Task B (Short-Sitting — Due Friday in Science Class, 25 minutes): One-paragraph lab reflection explaining why trial #3 differed from the hypothesis, addressed to the science teacher.\n• Task C (Brief Collaborative Sitting — Due Tomorrow): Focused 4-sentence constructive critique on a classmate's argument introduction in a shared class doc.",
    teach:
      "Routine Grade 7 writing stretches across very different time horizons, purposes, and audiences—and strong writers adapt their process deliberately instead of treating every assignment identically. Inspect the three assignments on the two-week board. Task A (the 12-day architect profile) demands staged milestones: source gathering and note-taking in Days 1–4, outlining and drafting in Days 5–8, peer feedback and substantive revision in Days 9–11, and final proofing on Day 12—waiting until Night 11 collapses research and revision into panic. Task B (the 25-minute science reflection) requires a streamlined short-sitting workflow: five minutes reviewing lab data and picking one exact claim, fifteen minutes drafting focused explanation, and five minutes checking domain terms and clarity. Task C calls for crisp, respectful feedback targeted directly to a peer's opening claim.",
    guided: {
      prompt: "Look at the three active assignments on the two-week tracker. Which planning decision matches the actual time frame, purpose, and audience of Task A and Task B best?",
      choices: [
        "Pace Task A across staged milestones (research -> draft -> peer review -> revision) while using a tight plan-draft-check flow for Task B.",
        "Spend the first ten evenings polishing Task C's four-sentence comment, then research, outline, and draft Task A the night before Day 12.",
        "Skip outlining, source checks, and peer revision on Task A so all three assignments follow one identical single-sitting drafting routine.",
      ],
      correct: 0,
      hint: "Match deep multi-step revision cycles to extended 12-day research projects and focused plan-draft-verify routines to single-period reflections.",
    },
    practice: {
      prompt: "During Friday's 25-minute science sitting for Task B, a student spends twenty-two minutes writing a long creative background story about the history of thermometers and leaves only three minutes to mention Trial #3. Which adjustment reflects stronger short-sitting discipline?",
      choices: [
        "Request permission to turn the single-period lab reflection into a two-week multi-source biography of nineteenth-century thermometer makers.",
        "Outline Trial #3's discrepancy first, draft one concise evidence-backed paragraph, and save the closing minutes to check domain wording.",
        "Skip outlining altogether and copy every raw temperature column into unedited bullet fragments without explaining why Trial #3 diverged.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each routine Grade 7 writing assignment to the workflow strategy that aligns with its timeline, purpose, and audience.",
      pairs: [
        ["Two-week historical investigation comparing two primary-source newspaper accounts", "Staged calendar: source notes, structured outline, full draft, peer critique, and revision"],
        ["Single-period exit analysis explaining how a poem's metaphor shifts tone in stanza three", "Focused sitting: quick text-evidence selection, direct analytical paragraph, brief polish"],
        ["Ongoing weekly reading-response journal tracking character decisions across a novel", "Consistent short routine building evidence notes usable later in an essay"],
        ["Email to a local botanist requesting a ten-minute interview for a class profile", "Concise formal draft checked for clear purpose, respectful tone, and exact questions"],
      ],
    },
    check: {
      prompt: "Why does keeping a steady reading or research log across Weeks 1 and 2 make an extended Grade 7 writing project (like Task A) noticeably stronger than drafting everything in a single late session?",
      choices: [
        "Because extended middle-school essays are evaluated mainly on how many separate calendar dates appear on notebook headers.",
        "Because short single-sitting assignments never demand clear paragraph structure, accurate evidence, or standard conventions.",
        "Because spacing inquiry, drafting, and revision leaves room to cross-check sources, spot gaps cleanly, and act on peer input.",
      ],
      correct: 2,
    },
    reteach:
      "Manage varied writing deadlines like a workshop schedule with two distinct gears: Marathon Gear and Sprint-Focus Gear. Shift into Marathon Gear for multi-week research or essay projects—put intermediate checkpoints on the calendar (Sources Locked -> Rough Draft -> Peer Revision -> Final Proof) so revision gets real space instead of disappearing. Shift into Focused-Sitting Gear for one-period prompts, lab reflections, or peer critiques—trim warm-up detours, answer the exact prompt directly with concrete evidence, and save a few calm minutes at the end to verify clarity and accuracy.",
    transfer: {
      setting: "Balancing a civics brief and a daily journal",
      prompt: "This week you have a 10-day civics brief on local park accessibility due next Friday, plus a 15-minute daily current-events reflection in homeroom. Which routine balances both assignments effectively?",
      choices: [
        "Spend twenty evening minutes advancing one civics milestone (sources -> outline -> draft -> revision) while using homeroom's fifteen minutes for one focused daily paragraph.",
        "Use every morning homeroom period to ignore the daily news prompt and paste unverified internet notes directly into the civics brief draft instead.",
        "Set the civics brief completely aside until next Thursday evening so you concentrate strictly on one writing assignment at a time across the week.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three student work plans for handling Tasks A, B, and C across the two-week board. Which plan demonstrates mature Grade 7 routine-writing management across varied time frames, tasks, and audiences?",
      choices: [
        "Plan 1: Type a quick 'Good job!' on Task C tonight, postpone all research and outlining for Task A until Day 11, and turn Friday's science reflection (Task B) into an informal personal journal entry.",
        "Plan 2: Spend Days 1 through 6 drafting three separate revisions of Task C's four-sentence peer comment, skip Friday's science sitting to preserve focus, and turn in unedited notes for Task A.",
        "Plan 3: Post specific claim feedback on Task C tonight; schedule Task A across Days 1–12 for sources, outlining, peer review, and revision; and run a tight plan-draft-check routine for Task B on Friday.",
      ],
      correct: 2,
      rubric: {
        what: "managing routine writing across both extended multi-stage projects and focused short sittings for varied audiences",
        notYet: "Compresses multi-week projects into last-minute single drafts or loses focus on purpose during short-sitting prompts.",
        partly: "Completes short-sitting tasks steadily, yet leaves insufficient scheduled milestones for research and substantive revision on longer projects.",
        yes: "Matches planning, drafting, and revision stages deliberately to both extended research deadlines and focused single-sitting tasks across audiences.",
      },
    },
  },

  // =========================================================================
  // RESEARCH & EVIDENCE-BASED WRITING (5 skills)
  // =========================================================================

  "ccss.writing.7.w.7": {
    materials: "Inquiry Spiral Card (Initial Question -> Cross-Source Findings -> Sharper Focused Follow-Up Question) and a monarch-migration research log",
    stimulus:
      "Grade 7 Short Research Notes — Initial Question: 'Why have eastern monarch butterfly overwintering numbers changed in recent decades?'\n• Source 1 (U.S. Geological Survey Pollinator Report): \"Row-crop herbicide expansion across the Midwest reduced native milkweed stems—the sole host plant for monarch caterpillars—by an estimated 40 percent between 1999 and 2014.\"\n• Source 2 (Mexican Biosphere Reserve Forestry Bulletin): \"Severe unseasonal winter freezing storms in Michoacán's high-altitude oyamel fir groves can reduce overwintering colonies sharply when canopy thinning exposes roosting clusters to wind.\"\n• Source 3 (State Highway Ecology Pilot, 2025): \"Mowing roadside ditches later in autumn instead of July allowed wild milkweed corridors to rebound along 180 miles of county roads, though researchers are still tracking whether adult egg-laying density rose equally near busy highways.\"",
    teach:
      "In Grade 7 short research projects, answering your first question across several sources is not the finish line—it is the launchpad for sharper, more focused follow-up questions. Notice what happens when we synthesize all three monarch sources together. Instead of pointing to one simple villain, the sources reveal an interacting system: Midwest milkweed loss, winter roost canopy thinning in Mexico, and an emerging roadside-mowing solution whose real-world effectiveness near traffic is still uncertain. A vague follow-up like 'Tell me more about butterflies' stalls inquiry, and a trivial yes/no question ('Do monarchs like milkweed?') wastes research time. By contrast, Source 3 sparks an authentic, focused follow-up question: 'How does delayed roadside mowing affect monarch caterpillar survival near high-traffic corridors compared with rural prairie plots?'",
    guided: {
      prompt: "Examine the findings across all three monarch sources. Which follow-up research question builds most directly and sharply on what the sources revealed—and left unanswered?",
      choices: [
        "What bright wing colors and patterns appear across tropical butterfly species worldwide throughout the year?",
        "How does delayed roadside mowing compare with inland native prairies in supporting monarch egg-laying and survival?",
        "Do eastern monarch butterflies fly south toward mountain forests in Mexico every autumn before winter arrives?",
      ],
      correct: 1,
      hint: "Look at the specific open gap highlighted at the end of Source 3, and pick the question narrow and analytical enough to investigate across new sources.",
    },
    practice: {
      prompt: "A student researching 'How do school rooftop gardens affect urban birds?' reads two local audits showing native flowers attracted hummingbirds while potted herbs stayed mostly untouched. Which follow-up question narrows the inquiry productively?",
      choices: [
        "Are hummingbirds and backyard songbirds enjoyable animals for seventh graders to watch during lunch breaks?",
        "What is the complete evolutionary history of every feathered flying bird species across all seven continents?",
        "Which native flowers thrive in shallow rooftop planters while supplying nectar across three migration seasons?",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each candidate follow-up question from a seventh-grade local-waterways inquiry by its research focus quality.",
      pairs: [
        ["How much salt runoff enters Cedar Creek after winter road treatments compared with sand-brine blends?", "Focused, investigable follow-up question anchored in findings"],
        ["What is everything there is to know about water and snow?", "Too broad to answer rigorously in a short research project"],
        ["Does road salt taste salty?", "Trivial closed question requiring no multi-source investigation"],
        ["Which roadside wetland plants tolerate high winter chloride levels while filtering spring meltwater?", "Focused, investigable follow-up targeting a concrete solution"],
      ],
    },
    check: {
      prompt: "Why does drawing on SEVERAL sources (such as USGS data, Mexican forestry bulletins, and a state highway pilot) produce better research answers and sharper follow-up questions than relying on one single article?",
      choices: [
        "Multiple independent sources reveal interacting causes, trade-offs, and open gaps—preventing oversimplified conclusions.",
        "Gathering several websites lets a writer copy one short paragraph from each source without synthesizing ideas independently.",
        "Middle-school research rules stipulate that a single published government bulletin can never hold verifiable field statistics.",
      ],
      correct: 0,
    },
    reteach:
      "Treat short research like an inquiry spiral rather than a dead-end scavenger hunt. Step 1: Start with a clear guiding question and collect findings from at least three distinct angles (for example, national data + local field pilot + ecological constraint). Step 2: Lay those notes side by side and circle every tension, exception, or 'researchers are still tracking...' gap. Step 3: Turn that circled gap into a focused follow-up question starting with 'How...', 'Why does...', or 'To what extent...' that names a specific variable, setting, or comparison—never a broad encyclopedia dump or a one-word yes/no check.",
    transfer: {
      setting: "Short history inquiry on local streetcar networks",
      prompt: "Three sources show that your town's electric streetcars carried peak riders in 1924, declined sharply after 1948 highway subsidies, yet survived in one neighboring city that kept dedicated rail lanes. Which follow-up question best deepens this inquiry?",
      choices: [
        "Did commuters in the 1920s buy paper tickets to ride downtown electric streetcars to work and school?",
        "How did dedicated rail lanes and city funding keep the neighboring streetcar viable after 1948 while ours closed?",
        "What are all the different kinds of steam locomotives, commuter buses, and automobiles built across world history?",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read these three research synthesis notes on eastern monarch butterflies. Which response synthesizes findings from multiple sources accurately AND generates a sharp, focused follow-up question?",
      choices: [
        "Monarch declines reflect combined pressures: Midwest herbicides cut native milkweed by 40 percent, while thinned fir canopies in Mexico expose winter roosts to freezes. Though late roadside mowing restored 180 miles of corridors, traffic risks stay unclear—raising a focused next question: Do highway milkweed strips expose larvae to higher vehicle mortality than inland prairies?",
        "Monarchs are iconic orange-and-black butterflies that migrate thousands of miles south to central Mexico every autumn and return north every spring. One scientific report discussed herbicide impacts on Midwest weeds, another bulletin described winter mountain storms, and a third looked at roadside mowing schedules. For my follow-up research question, I want to ask: Are monarch butterflies classified as insects?",
        "According to Source 1 from the U.S. Geological Survey, row-crop herbicide use reduced Midwest milkweed stems by roughly 40 percent between 1999 and 2014. Because caterpillars eat milkweed, that single statistic completely explains every population shift across North America, so winter forests and highway mowing do not matter. Next I will research every flying insect species living across the entire continent.",
      ],
      correct: 0,
      rubric: {
        what: "synthesizing multiple sources to answer a research question and generating focused, investigable follow-up questions",
        notYet: "Summarizes only one source in isolation or poses overly broad or trivial yes/no follow-up questions.",
        partly: "Combines facts from multiple sources accurately, yet ends with a vague next question not anchored in a specific gap or tension.",
        yes: "Synthesizes overlapping and contrasting findings across multiple sources and formulates a sharp, bounded follow-up question emerging directly from evidence.",
      },
    },
  },

  "ccss.writing.7.w.8": {
    materials: "Search-Assess-Cite Field Card (Targeted Search Terms | Credibility Check | Clean Paraphrase vs. Patchwriting | Standard Citation) and a freshwater-microplastics source log",
    stimulus:
      "Grade 7 Research Notes — Microplastics in Freshwater Lakes\nOriginal Passage (Dr. Maya Alverez, Great Lakes Freshwater Institute, 2025, p. 14):\n\"Synthetic fleece garments shed thousands of microscopic polyester fibers during a single household wash cycle; because standard municipal screens target larger debris, fine fibers frequently pass through wastewater treatment outflows into tributary streams.\"\nDraft Student Paraphrase A:\n\"Synthetic fleece clothes drop thousands of microscopic polyester fibers during one household wash cycle; since standard city screens catch bigger trash, thin fibers often slip through wastewater treatment outflows into nearby streams.\"\nDraft Student Paraphrase B:\n\"Washing synthetic fleece releases tiny polyester strands too small for conventional wastewater filters to catch, allowing laundry fibers to enter local streams (Alverez, 2025, p. 14).\"",
    teach:
      "Responsible Grade 7 research relies on three chained habits: searching smart with targeted terms, weighing every source's credibility, and quoting or paraphrasing accurately without plagiarism. First, swap conversational search sentences ('why is there tiny plastic in lakes near my town??') for sharp keyword combinations using exact phrases and filters (for example, `\"microplastic fibers\" freshwater \"wastewater treatment\" site:.gov OR site:.edu`). Second, verify authority, evidence, and neutrality before trusting a page. Third, inspect the difference between Paraphrase A and Paraphrase B above: Paraphrase A is patchwriting (plagiarism!) because it merely swaps a handful of synonyms while copying the original sentence skeleton word for word without citation. Paraphrase B genuinely digests the idea into fresh syntax and credits Dr. Alverez cleanly.",
    guided: {
      prompt: "Compare Draft Paraphrase A and Draft Paraphrase B against Dr. Alverez's original passage. Why does Paraphrase B avoid plagiarism while Paraphrase A counts as patchwriting?",
      choices: [
        "Paraphrase B encloses four full clauses from Dr. Alverez verbatim in quotation marks so no separate author citation is needed.",
        "Paraphrase A leaves out too many technical details to explain clearly how household laundry fibers reach tributary streams.",
        "Paraphrase B rebuilds the idea in original syntax with a citation, whereas Paraphrase A swaps synonyms in the same frame uncredited.",
      ],
      correct: 2,
      hint: "Compare the sentence order and shared phrases of Paraphrase A line by line against the original, and check which draft credits Dr. Alverez.",
    },
    practice: {
      prompt: "A seventh grader wants credible scientific sources measuring how washing-machine lint filters trap microfibers. Which search query is most likely to surface accurate, high-credibility studies instead of product ads?",
      choices: [
        "\"washing machine\" microfiber filter efficiency study site:.edu OR site:.gov -buy",
        "best awesome lint catcher gadget to stop tiny plastic stuff in freshwater lakes quickly",
        "microplastics water pollution why is synthetic plastic harmful for lake fish everywhere",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research habit from a middle-school freshwater project to the exact standard of W.7.8 it satisfies.",
      pairs: [
        ["Using exact phrase quotes and '-sponsored' in a database query", "Refining targeted search terms to locate relevant digital sources"],
        ["Checking author credentials, publication date, and cited lab methods before taking notes", "Evaluating source credibility and accuracy"],
        ["Placing exact borrowed phrases in quotation marks with author and page number", "Quoting source language accurately without plagiarism"],
        ["Listing author, article title, institution, year, and URL in a consistent standard format", "Following standard citation format for every source used"],
      ],
    },
    check: {
      prompt: "When taking notes from Dr. Alverez's report, which quoted integration uses exact quotation marks and citation accurately?",
      choices: [
        "Dr. Alverez explains in her report that synthetic fleece drops lots of fibers through 'standard municipal screens' (no date listed).",
        "As researcher Dr. Maya Alverez notes, 'fine fibers frequently pass through wastewater treatment outflows into tributary streams' (2025, p. 14).",
        "Alverez reports that 'synthetic fleece garments shed thousands of fibers because municipal screens are completely broken' (2025, p. 14).",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Close-the-Tab Rule' to beat accidental plagiarism every single time. After reading a credible source paragraph, literally close or cover the tab, jot the key finding from memory in your own plain voice using a fresh sentence structure, and then reopen the source to verify factual accuracy and add your citation immediately. If you want to keep a vivid exact phrase—like 'microscopic polyester fibers'—lock it inside quotation marks and name the author and page right beside it. Never simply swap every third word with a thesaurus; keeping someone else's sentence frame still counts as plagiarism.",
    transfer: {
      setting: "Researching urban pollinator-corridor grants",
      prompt: "Original source (National Park Service, 2024): 'Replacing even twenty percent of manicured turf with native perennial meadows triples solitary-bee foraging richness within two growing seasons.' Which student note paraphrases and cites accurately without patchwriting?",
      choices: [
        "Swapping even twenty percent of manicured turf for native perennial meadows triples solitary-bee foraging richness inside two growing seasons.",
        "Planting native grass yards makes garden insects much healthier and more plentiful across national parks everywhere (National Park Service).",
        "Per the National Park Service (2024), turning one-fifth of mowed turf into native perennials can triple solitary-bee variety within two years.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate these three research-note entries prepared for a seventh-grade lake-ecology brief. Which entry pairs an effective search strategy, credible source evaluation, genuine non-plagiarized paraphrase, and standard citation?",
      choices: [
        "Query: 'plastic in lakes why bad' | Source: Undated online store blog selling $90 magnetic laundry balls (promotional claims, no data) | Note: Magnetic laundry balls eliminate 100 percent of lake microplastic pollution right away according to the internet, so cities never need upgraded filters.",
        "Query: '\"microplastic fibers\" freshwater \"wastewater treatment\" site:.edu' | Source: Great Lakes Freshwater Institute 2025 study (peer-reviewed, noncommercial) | Note: Washing fleece sheds polyester strands too fine for standard treatment screens, sending fibers into streams (Alverez, 2025, p. 14). | Citation: Alverez, M. 'Microfiber Pathways.' GLFI, 2025.",
        "Query: '\"microplastic fibers\" site:.edu' | Source: Great Lakes Freshwater Institute, 2025 (online PDF article found on page one of results) | Note: Synthetic fleece garments shed thousands of microscopic polyester fibers during a single wash cycle and fine fibers frequently pass through wastewater treatment outflows into tributary streams (website cited).",
      ],
      correct: 1,
      rubric: {
        what: "using effective search terms, assessing source credibility, quoting or paraphrasing without plagiarism, and citing accurately",
        notYet: "Uses vague search strings, cites biased promotional sites, or patchwrites source sentences without quotation marks or attribution.",
        partly: "Selects credible sources with focused search terms, yet retains close phrasing from the source or omits standard citation elements.",
        yes: "Crafts targeted search queries, verifies source authority and accuracy, paraphrases or quotes cleanly without plagiarism, and applies consistent standard citations.",
      },
    },
  },

  "ccss.writing.7.w.9": {
    materials: "Textual-Evidence Bridge (Claim -> Tightly Selected Textual Evidence -> Explicit Analytical Explanation) and paired literary/informational navigation excerpts",
    stimulus:
      "Paired Excerpts — Navigating Open Water\n• Literary Excerpt (from 'Bearing East', historical fiction): \"Captain Vance slid the mahogany chronometer box across the chart table without looking up. 'Dead reckoning guesses where the tide pushed us, Thomas,' he said, tapping the brass dial ticking steadily inside its velvet cradle. 'That spring remembers Greenwich noon when the horizon vanishes.'\"\n• Informational Excerpt (from 'Longitude at Sea', Maritime History Archive): \"Before John Harrison perfected the H4 marine chronometer in 1759, sailors could determine latitude from solar altitude yet often misjudged east-west longitude by hundreds of miles, leading to catastrophic reef wrecks during prolonged overcast voyages.\"",
    teach:
      "Making texts testify for your thinking requires more than copying a long block quote and hoping the reader guesses what it proves. Whether you draw from fiction or nonfiction, strong Grade 7 evidence use follows a three-step lock: (1) state a clear analytical claim, (2) lift ONLY the sharpest, most relevant words or details from the text, and (3) explicitly unpack how those words substantiate your claim. Look at the paired navigation excerpts: if your claim argues that the marine chronometer replaced risky guesswork with precision during bad weather, pairing Captain Vance's line ('That spring remembers Greenwich noon when the horizon vanishes') with the Maritime History Archive's data ('misjudged east-west longitude by hundreds of miles... during prolonged overcast voyages') lets both texts lock together directly behind your thinking.",
    guided: {
      prompt: "You are supporting the claim that the marine chronometer gave eighteenth-century crews reliability specifically when storms hid the sky. Which integrated response selects the tightest relevant evidence from BOTH excerpts and explains how it proves the claim?",
      choices: [
        "Both texts show how timekeeping solved overcast navigation: the archive logs longitude errors of 'hundreds of miles' during 'prolonged overcast voyages,' and Vance notes the dial 'remembers Greenwich noon when the horizon vanishes.'",
        "In the historical fiction excerpt 'Bearing East,' the brass chronometer sits inside a polished mahogany box lined with a soft velvet cradle on a chart table. In 'Longitude at Sea,' clockmaker John Harrison finished the H4 in 1759.",
        "Captain Vance speaks calmly to young Thomas across the wooden cabin table about dead reckoning and ocean tides. Also, sailors ran onto hidden reefs before 1759, proving that eighteenth-century ocean voyages remained hazardous.",
      ],
      correct: 0,
      hint: "Look for tightly chosen short phrases from BOTH passages paired with explanation showing HOW they demonstrate reliability when the sky is hidden.",
    },
    practice: {
      prompt: "A seventh grader wants to prove from the literary excerpt that Captain Vance treats the chronometer with deep respect rather than as an ordinary tool. Which piece of textual evidence directly supports that specific claim?",
      choices: [
        "The historical archive records that eighteenth-century crews calculated latitude accurately using midday solar altitude readings.",
        "Captain Vance keeps his eyes fixed on the wooden chart table while briefly explaining tidal drift and dead reckoning to Thomas.",
        "The dial rests in a protective 'mahogany... box' and 'velvet cradle,' and Vance calls its spring one that 'remembers Greenwich noon.'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each evidence-integration error in student analytical writing to the exact fix that makes the text testify effectively.",
      pairs: [
        ["Dropping a four-line quotation into a paragraph with zero introduction or follow-up commentary", "Frame the quote cleanly and add analysis explaining how it proves the claim"],
        ["Quoting 'slid the mahogany box' to prove how accurate longitude calculation prevented reef wrecks", "Replace off-target detail with evidence directly tied to the claim"],
        ["Retelling the entire plot of Chapter 2 instead of analyzing how setting increases tension", "Swap broad plot summary for one or two pinpoint lines unpacked closely"],
        ["Claiming 'the text proves sailors were terrified' when the passage only describes mechanical error", "Align the claim strictly to what the cited text actually supports"],
      ],
    },
    check: {
      prompt: "Why is weaving short, targeted quoted phrases ('remembers Greenwich noon when the horizon vanishes') inside your own analytical sentence usually stronger than pasting an entire unedited paragraph from a source?",
      choices: [
        "Because Grade 7 analytical rubrics prohibit quoting more than five consecutive words anywhere inside a literary essay.",
        "Because concise embedded phrases isolate the exact proof backing your claim while keeping your analytical voice in charge.",
        "Because brief embedded phrases remove the need to cite which literary or informational text supplied the evidence.",
      ],
      correct: 1,
    },
    reteach:
      "Picture textual evidence like Exhibit A in a courtroom—an attorney never dumps an entire filing cabinet onto the table and walks away. Apply the 'Pinpoint + Unpack' rule for both literature and nonfiction: (1) Pinpoint the exact 5-to-12-word phrase or verifiable fact that carries your exact claim—reject anything merely on the same topic. (2) Embed it seamlessly inside your sentence with clear source framing ('As the Maritime History Archive records...'). (3) Unpack it immediately with one analytical sentence ('This contrast shows that...') proving HOW those words confirm your thinking.",
    transfer: {
      setting: "Paired analysis on urban bridges (poem + engineering article)",
      prompt: "A poem describes a suspension bridge as 'steel harp-strings humming through winter sleet,' while an engineering article reports that flexible wire cables sway safely under 60-mph crosswinds. Which sentence makes BOTH texts testify for the claim that suspension bridges combine graceful flexibility with structural endurance?",
      choices: [
        "Where the article notes cables built to 'sway safely under 60-mph crosswinds,' the poem renders that same elasticity as 'steel harp-strings humming through winter sleet,' uniting structural give with poise.",
        "The poem focuses on cold winter sleet and musical harp-strings beside a river, whereas the engineering article reports exact wind speeds in miles per hour, proving poetry and physics have distinct goals.",
        "Modern suspension bridges are built with braided steel wire cables across windy harbors, and American poets have written descriptive verses about landmark city bridges for more than a century.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three analytical paragraphs drawing on the paired navigation excerpts to answer: 'How did the marine chronometer transform both the practical safety and the daily mindset of ocean navigators?' Which paragraph makes both texts testify with tight evidence and clear reasoning?",
      choices: [
        "Ocean navigators endured a difficult, unpredictable life before 1759 because hidden coral reefs and thick overcast clouds threatened every wooden ship. In the story, Captain Vance owns an elegant mahogany box lined with velvet and talks to Thomas about tides on the chart table. Clockmaker John Harrison built the H4 chronometer in 1759, which became very useful for sailing ships.",
        "Together, both excerpts show Harrison's chronometer replaced hazardous guesswork with disciplined confidence. Practically, the archive records prior longitude errors of 'hundreds of miles' causing 'catastrophic reef wrecks' on 'prolonged overcast voyages.' In mindset, Vance's contrast between 'dead reckoning guesses' and a spring that 'remembers Greenwich noon' illustrates crews shifting to reliable precision.",
        "I personally believe the marine chronometer was probably the smartest invention of the 1700s because smashing into an unseen reef in thick fog sounds terrifying. 'Before John Harrison perfected the H4 marine chronometer in 1759, sailors could determine latitude from solar altitude yet often misjudged east-west longitude by hundreds of miles, leading to catastrophic reef wrecks during prolonged overcast voyages.' That quote says everything!",
      ],
      correct: 1,
      rubric: {
        what: "selecting tightly relevant textual evidence from literary and informational texts and unpacking it to substantiate analytical claims",
        notYet: "Summarizes plot or topic broadly, drops unframed block quotes, or cites lines unrelated to the stated claim.",
        partly: "Selects accurate, relevant quotes from the texts, yet leaves the analytical link explaining how those details prove the claim brief.",
        yes: "Integrates pinpoint quotations and concrete details from literary and informational texts and explicitly unpacks how each proves the analytical claim.",
      },
    },
  },

  "ccss.writing.7.w.9a": {
    materials: "Grade 7 Literary-Analysis Lens Card (Setting-Character Interaction | Contrasting Points of View | Fictional vs. Historical Portrayal) and paired 1906 San Francisco excerpts",
    stimulus:
      "Paired 1906 San Francisco Earthquake Texts\n• Historical Account (City Relief Ledger, May 1906): \"When water mains ruptured across South of Market on April 18, fire crews dynamited entire timber blocks along Van Ness Avenue to halt the advancing blaze, displacing roughly 250,000 residents into Golden Gate Park tent camps managed jointly by civic volunteers and army engineers.\"\n• Fictional Portrayal (from 'Ash Over Van Ness', Grade 7 historical novel): \"Twelve-year-old Clara gripped her father's violin case as the blast rattled the shopfront glass three blocks east. 'They're sacrificing the avenue to save the west side,' her older brother shouted above the roar, his voice tight with reluctant awe. Clara stared back toward their quiet cedar awning—unable to see strategy where only home stood.\"",
    teach:
      "Writing literary analysis the Grade 7 way moves past basic plot retelling into three sharp seventh-grade reading lenses: how setting shapes character conflict (RL.7.3), how an author contrasts different characters' points of view on the same event (RL.7.6), and how a fictional portrayal borrows or reshapes a real historical account (RL.7.9). Look closely at the paired 1906 San Francisco texts. The historical ledger records the citywide strategy and scale ('dynamited entire timber blocks along Van Ness Avenue', '250,000 residents'). The novel keeps that real firebreak intact yet zooms into one street corner to contrast two sibling viewpoints: Clara's brother reads the demolition with 'reluctant awe' as civic strategy, whereas Clara—clinging to the violin case and staring at their 'quiet cedar awning'—experiences the exact same event as intimate personal loss.",
    guided: {
      prompt: "Using Grade 7 literary-analysis lenses on the paired 1906 excerpts, which analytical claim accurately compares how the novelist reshapes the historical account AND contrasts character points of view?",
      choices: [
        "The novelist alters the year of the San Francisco earthquake to soften the ending, and both Clara and her brother feel thrilled watching the firebreak.",
        "Keeping the real Van Ness firebreak intact, the novelist narrows civic scale into a sharp contrast between the brother's strategy and Clara's personal grief.",
        "The historical relief ledger and the fictional novel share an identical viewpoint because both report the exact tent count inside Golden Gate Park.",
      ],
      correct: 1,
      hint: "Notice what historical fact the author keeps true (the Van Ness demolition) AND how Clara and her brother interpret that identical blast differently.",
    },
    practice: {
      prompt: "Now apply the setting-and-character interaction lens (RL.7.3) to 'Ash Over Van Ness'. Which analytical sentence best explains how the physical setting drives Clara's internal conflict?",
      choices: [
        "The clash between rattling demolition blasts three blocks east and their 'quiet cedar awning' forces Clara to face civic survival against home loss.",
        "San Francisco sits on a hilly northern California peninsula beside a foggy bay, making it an eventful geographical setting for historical fiction.",
        "Clara clutches her father's wooden violin case tightly because violins are fragile stringed instruments crafted from spruce and curly maple.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 7 literary-analysis thesis statement to the specific RL.7 analytical lens it applies.",
      pairs: [
        ["By pairing a drought-cracked orchard with the narrator's stubborn silence, the author uses setting to mirror and intensify the family rift.", "Analyzing interaction of setting, character, and conflict (RL.7.3)"],
        ["Alternating between the coach's tactical impatience and the goalie's quiet dread exposes how ambition blinds one character to another's fear.", "Analyzing contrasting character points of view (RL.7.6)"],
        ["Although the historical chronicle stresses treaty dates, the play invents a merchant's diary to spotlight ordinary families caught between borders.", "Comparing fictional portrayal with a historical account (RL.7.9)"],
        ["The poem's clipped three-beat refrain mimics a marching cadence, sharpening the speaker's mounting unease across all four stanzas.", "Analyzing how poetic form and rhythm shape meaning (RL.7.5)"],
      ],
    },
    check: {
      prompt: "A classmate writing about 'Ash Over Van Ness' submits: 'In this scene, Clara holds a violin case, her brother yells about Van Ness Avenue, and then she looks at their awning.' Why does this miss Grade 7 literary-analysis expectations?",
      choices: [
        "Because formal literary essays should focus on themes while leaving out physical props like violin cases or cedar awnings.",
        "Because the sentence relies on overly advanced academic terminology that makes the literary interpretation hard to follow.",
        "Because it recites literal plot actions instead of analyzing craft—such as how contrasting viewpoints or setting shape meaning.",
      ],
      correct: 2,
    },
    reteach:
      "When writing about fiction, drama, or poetry in Grade 7, shift out of 'What happened?' mode into 'How did the author engineer meaning?' mode by choosing one explicit seventh-grade lens before drafting your thesis: (1) Interaction Lens—How does the setting pressure a character into a hard choice? (2) Point-of-View Lens—How do two characters view the exact same event differently, and what does that gap reveal? (3) History-vs.-Fiction Lens—Which real historical facts did the author preserve, which human moments did the author invent, and why? Support that lens with pinpoint quoted phrases—not plot recaps.",
    transfer: {
      setting: "Literary essay comparing a historical diary and a play",
      prompt: "A 1912 textile-mill newspaper report lists wage cuts and picket counts objectively, whereas a one-act play set during the same strike contrasts an older weaver urging caution with a teen apprentice demanding a walkout. Which analytical thesis applies Grade 7 literary lenses accurately?",
      choices: [
        "Both the 1912 newspaper article and the modern one-act play focus on industrial textile mills where workers spent long hours spinning wool.",
        "Anchored in the newspaper's documented 1912 wage cuts, the play reveals human stakes by pitting the weaver's caution against the apprentice's demand.",
        "The playwright invented early twentieth-century textile mills strictly from imagination and ignored every documented fact about wage reductions.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three literary-analysis paragraphs on the paired 1906 San Francisco texts. Which paragraph writes literary analysis at the Grade 7 level—uniting historical comparison, contrasting points of view, and pinpoint textual evidence?",
      choices: [
        "In April 1906, a devastating earthquake struck San Francisco, ruptured water mains across South of Market, and pushed 250,000 displaced residents into Golden Gate Park tent camps. In the fictional scene 'Ash Over Van Ness,' twelve-year-old Clara holds her father's violin case and hears loud explosions while her brother shouts about saving the west side. Both excerpts describe a truly dramatic emergency.",
        "The novelist completely disregards historical accuracy in 'Ash Over Van Ness' because she leaves out the exact date April 18, the 250,000 tent-camp residents, and the joint work of civic volunteers and army engineers. Furthermore, Clara really ought to agree with her older brother right away since dynamiting timber blocks along Van Ness Avenue was obviously the smartest firefighting plan for the whole city.",
        "Where the Relief Ledger views the 1906 Van Ness demolitions at civic scale—250,000 displaced residents and dynamited timber blocks—'Ash Over Van Ness' narrows that real firebreak into contrasting viewpoints. While Clara's brother reads the blasts with 'reluctant awe' as strategy 'to save the west side,' Clara lingers on their 'quiet cedar awning,' showing how fiction honors history while exposing the intimate loss statistics omit.",
      ],
      correct: 2,
      rubric: {
        what: "writing literary analysis using Grade 7 lenses (setting-character interaction, contrasting viewpoints, and fictional vs. historical portrayal)",
        notYet: "Retells literal plot events without examining authorial craft, point-of-view contrast, or historical adaptation.",
        partly: "Identifies a Grade 7 literary element (such as contrasting character views), yet relies mostly on broad paraphrase instead of close textual analysis.",
        yes: "Applies Grade 7 literature lenses precisely—analyzing craft, contrasting viewpoints, or historical reshaping—backed by tightly unpacked textual evidence.",
      },
    },
  },

  "ccss.writing.7.w.9b": {
    materials: "Reasoning & Evidence Audit Grid (Core Claim | Soundness of Reasoning | Relevance of Evidence | Sufficiency of Evidence) and a nonfiction civic-essay excerpt",
    stimulus:
      "Literary Nonfiction Excerpt — 'Learning Beyond the Desk' (Opinion Essay by Devon Brooks)\n\"[1] Every middle school should require eighth graders to complete twenty hours of unpaid neighborhood civic service before graduation. [2] Volunteering directly strengthens teens' civic understanding: a 2024 state education study of 3,200 middle schoolers found that students who partnered with local food banks or watershed crews scored 16 percent higher on practical civics problem-solving tasks than peers with lecture-only classes. [3] Furthermore, my cousin volunteered at a senior center last summer and instantly won student-body president, which proves civic service turns every participant into an unstoppable leader. [4] Finally, anyone who worries about family transportation barriers is simply making excuses, since every neighborhood has a nearby volunteer site within easy walking distance.\"",
    teach:
      "Auditing literary nonfiction in Grade 7 (RI.7.8 applied to writing) means tracing an author's argument step by step and testing whether the reasoning is SOUND and whether the evidence is BOTH RELEVANT and SUFFICIENT—not merely saying whether you agree with the topic. Audit Devon Brooks's essay sentence by sentence. Part 2 supplies strong, relevant, sufficient evidence: a large 2024 state study of 3,200 middle schoolers tying service directly to a measurable 16 percent gain in practical civics tasks. By contrast, Part 3 commits a hasty generalization: one cousin winning an election is anecdotal and completely insufficient to prove service makes 'every participant' a leader. Part 4 commits an unsupported sweeping assumption: asserting that 'every neighborhood' has walkable sites ignores rural or transit-limited families without offering a shred of data.",
    guided: {
      prompt: "Audit Devon Brooks's essay using Grade 7 nonfiction-evaluation criteria. Which analytical judgment accurately distinguishes the strong evidence from the flawed reasoning?",
      choices: [
        "Every claim in the essay is equally well reasoned because the author cares deeply about helping middle schoolers serve their towns.",
        "Every claim in the essay is entirely unsupported because the author never quotes an interview with a local food-bank coordinator.",
        "Part 2 backs learning gains with sizable data (3,200 students), whereas Part 3 leaps from one anecdote and Part 4 makes an unproven claim.",
      ],
      correct: 2,
      hint: "Evaluate each body claim separately: weigh the 3,200-student state study in Part 2 against the lone cousin story in Part 3 and the blanket assumption in Part 4.",
    },
    practice: {
      prompt: "Look closely at Part 3 of Brooks's essay: 'my cousin volunteered at a senior center last summer and instantly won student-body president, which proves civic service turns every participant into an unstoppable leader.' Which critique diagnoses this exact reasoning flaw precisely?",
      choices: [
        "The author relies on a biased quotation from an anonymous online forum instead of naming a real community participant.",
        "The author commits a hasty generalization, stretching one family anecdote into a universal proof without sufficient data.",
        "The author skips defining what services a senior center provides before bringing up middle-school student elections.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each evidence flaw discovered during a nonfiction audit to the exact RI.7.8 criterion it fails to meet.",
      pairs: [
        ["Citing one cousin's election victory to prove a universal outcome for all middle schoolers", "Insufficient evidence (hasty generalization from one anecdote)"],
        ["Citing rising national museum ticket prices inside an essay arguing for later school start times", "Irrelevant evidence (off-topic data unrelated to the claim)"],
        ["Claiming 'every neighborhood has walkable sites' with zero transit or geographic data", "Unsound reasoning (unproven sweeping assumption ignoring real limits)"],
        ["Citing a 3,200-student multi-school state study directly measuring civics problem-solving", "Sound, relevant, and sufficient empirical evidence"],
      ],
    },
    check: {
      prompt: "Why can a seventh-grade writer personally support community volunteering AND still write a sharp critique exposing the weak reasoning in Parts 3 and 4 of Brooks's essay?",
      choices: [
        "Because an audit tests logical soundness, relevance, and sufficiency of proof—separate from personal opinion on the topic.",
        "Because Grade 7 nonfiction evaluation rubrics require reviewers to oppose every author's stance regardless of evidence quality.",
        "Because citing a 3,200-student study automatically cancels out any opinion essay that also mentions a personal family story.",
      ],
      correct: 0,
    },
    reteach:
      "When writing an audit of an informational essay or speech, lay down a three-column Evidence Audit Chart before you compose a single sentence: Column 1 lists each sub-claim the author makes; Column 2 lists the exact evidence offered; Column 3 scores that match on Relevance (Does it actually connect to the claim?), Sufficiency (Is one anecdote enough to prove 'every student'?), and Reasoning Soundness (Did the author leap to an unproven assumption?). A mature Grade 7 audit gives fair credit where data truly holds up (like Brooks's 3,200-student study) while pinpointing exactly where logic slips.",
    transfer: {
      setting: "Auditing a local editorial on banning school vending machines",
      prompt: "An editorial argues for removing cafeteria vending machines by citing (1) a county pediatric audit showing sugary-drink intake dropped 31 percent after removal, and (2) the claim that 'any student who buys sparkling water from a machine automatically neglects homework.' Which audit statement evaluates both claims accurately?",
      choices: [
        "The editorial's entire argument holds up soundly from start to finish because cutting sugary beverages clearly improves adolescent health.",
        "The editorial supplies zero credible health statistics of any kind and should be rejected outright without reviewing its county audit data.",
        "While the pediatric audit offers relevant proof that removal cuts sugary-drink intake, linking sparkling water to neglected homework is unsound.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three written audits of Devon Brooks's essay 'Learning Beyond the Desk.' Which response traces the argument accurately and evaluates both sound evidence and reasoning flaws with Grade 7 precision?",
      choices: [
        "Devon Brooks's case for mandatory civic service is mixed. The essay stands on firm ground when citing a 2024 state study of 3,200 students showing a 16 percent civics-task gain—relevant, sufficient empirical evidence. Yet its logic weakens sharply afterward: stretching one cousin's election into universal leadership proof is an insufficient hasty generalization, and calling transit worries 'excuses' assumes walkable sites exist everywhere without geographic evidence.",
        "Devon Brooks wrote an inspiring, completely persuasive essay advocating twenty hours of unpaid neighborhood volunteering for eighth graders before graduation. I wholeheartedly agree with Brooks's main claim because partnering with local food banks, watershed crews, and neighborhood senior centers makes communities far kinder, and his cousin even won student-body president right after serving all summer—which shows how valuable helping others can be!",
        "Devon Brooks's opinion essay on mandatory civic service is thoroughly flawed from the opening claim to the final line because requiring busy eighth graders to donate twenty unpaid hours sounds tiring and unfair after homework and sports. Furthermore, Brooks confuses readers by mentioning food banks, watershed crews, senior centers, and school elections all inside a single short essay, which makes the entire argument completely impossible to follow.",
      ],
      correct: 0,
      rubric: {
        what: "writing an objective audit of a nonfiction author's argument, evaluating soundness of reasoning and relevance and sufficiency of evidence",
        notYet: "Agrees or disagrees with the topic personally without tracing the author's claims or examining evidence quality.",
        partly: "Identifies either a strong statistic or a weak anecdote, yet leaves the underlying reasoning flaw or evidence criterion unanalyzed.",
        yes: "Traces the author's claims systematically, credits relevant sufficient evidence fairly, and diagnoses specific reasoning leaps or insufficient proof objectively.",
      },
    },
  },
};
