/**
 * Wave 4 Grades 9–10 Reading and Language Arts skill lessons (`ela-g9`).
 *
 * Covers all 26 Grades 9–10 reading, vocabulary, informational text,
 * argument evaluation, seminal U.S. document, and literary analysis skills
 * (`L.9-10.4–L.9-10.6`, `RI.9-10.1–RI.9-10.10`, `RL.9-10.2–RL.9-10.10`).
 *
 * Every lesson follows the 7-phase instructional arc with original,
 * age-respectful high-school literary, informational, paired-medium, and
 * historical passages (`stimulus`), self-paced access, balanced choice keys
 * across 0/1/2, balanced option lengths, and observable mastery rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY & LANGUAGE NUANCE (9 skills)
  // =========================================================================

  "ccss.ela.l.9-10.4": {
    materials: "four-route vocabulary strategy cards (Context, Morphology, Multiple-Meaning Filter, Reference Check), margin sticky flags, and a high-school hydrology excerpt",
    stimulus:
      "Glacial Meltwater and High-Altitude Watersheds\nEach June, snowpack along the eastern Sierra feeds dozens of ephemeral creeks that rush through granite canyons for six weeks before vanishing into dry gravel beds. As meltwater slows across alpine meadows, fine silt lets moisture percolate downward into fractured basalt, recharging aquifers that farmers rely on through October. Downstream, engineers monitor river gauges along the western bank to see whether reservoir releases can attenuate sudden surges before floodwaters reach highway bridges.",
    teach:
      "Strong high-school readers choose vocabulary routes flexibly rather than sticking to a single habit when an unfamiliar or multiple-meaning term appears. In 'Glacial Meltwater and High-Altitude Watersheds', contrast and time clues define 'ephemeral': creeks that flow for six weeks and then vanish are short-lived. Morphology unlocks 'percolate'—the Latin prefix 'per-' (through) paired with 'downward into fractured basalt' signals slow filtering through porous ground. For a polysemous word like 'bank', surrounding hydrology details filter out financial institutions in favor of sloped river edges, while a dictionary check confirms that 'attenuate' means weakening the force of a surge rather than blocking water completely.",
    guided: {
      prompt: "In the Sierra watershed passage, which combined route resolves 'percolate' and confirms its precise scientific sense?",
      choices: [
        "Pair 'per-' (through) with downward basalt clues to infer gradual filtering, then verify in a dictionary",
        "Focus exclusively on the nearby noun 'meadows' to conclude that water freezes overnight across valley grass",
        "Link the opening syllable of 'percolate' to 'percent' to measure the exact share of melted snow in October",
      ],
      correct: 0,
      hint: "Combine the Latin prefix 'per-' with the directional context 'downward into fractured basalt', then check a reference entry.",
    },
    practice: {
      prompt: "Look back at the opening sentence of 'Glacial Meltwater and High-Altitude Watersheds'. Which clue pattern allows a reader to infer 'ephemeral' before reaching for a glossary?",
      choices: [
        "The mention of granite canyons shows that high-altitude creeks carve deep rock walls throughout the entire year",
        "The six-week span followed by vanishing into dry gravel shows that the creeks are short-lived",
        "The reference to eastern Sierra snowpack indicates that meltwater stays frozen beneath alpine boulders all June",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each highlighted word from the Sierra meltwater reading with the primary route that determines its exact meaning.",
      pairs: [
        ["ephemeral ('rush for six weeks before vanishing')", "Contrast and duration clues inside the sentence"],
        ["percolate ('per-' + 'downward into fractured basalt')", "Word-part analysis tested against spatial context"],
        ["bank (financial institution vs. sloped channel edge)", "Domain filtering for a multiple-meaning noun"],
        ["attenuate (weakening surges vs. halting flow entirely)", "Initial inference sharpened through dictionary confirmation"],
      ],
    },
    check: {
      prompt: "After reading the last sentence, a ninth grader guesses that 'attenuate' means 'permanently halt.' A collegiate dictionary defines it as 'to reduce the force, effect, or value of.' How should that student revise their understanding of the engineers' goal?",
      choices: [
        "Retain the original guess because reservoir operators routinely shut floodgates until downstream rivers run dry",
        "Disregard the collegiate dictionary because hydrology reports use 'attenuate' only for measuring bridge clearance",
        "Revise the reading so reservoir releases weaken flood surges while water keeps flowing downstream",
      ],
      correct: 2,
    },
    reteach:
      "Treat unfamiliar high-school vocabulary like a branching trail map with four reliable checkpoints. Checkpoint A reads across the whole sentence for cause, contrast, or examples that fence in a plausible sense. Checkpoint B breaks longer academic words into prefixes, roots, and suffixes to test structural clues. Checkpoint C filters multiple-meaning words by asking which definition belongs to the passage's discipline. Checkpoint D verifies subtle distinctions in a dictionary and plugs the confirmed meaning back into the sentence to verify logical coherence.",
    transfer: {
      setting: "Municipal water-policy brief",
      prompt: "A city drought memo reads: 'Reclaimed graywater can irrigate athletic turf without accelerating soil salinity, provided crews flush root zones before summer.' Which sequence best resolves 'salinity'?",
      choices: [
        "Pair 'sal-' (salt) with root-flushing clues and confirm 'salt concentration' in an environmental glossary",
        "Treat 'salinity' as a technical synonym for thick playing turf because it sits right beside 'athletic turf'",
        "Guess that 'salinity' describes clean drinking quality because graywater passes through a treatment facility",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this wildlife corridor report: 'Highway underpasses help migratory elk circumvent six lanes of traffic, reducing winter collisions across the valley.' Which flexible strategy sequence settles 'circumvent' accurately?",
      choices: [
        "Assume 'circumvent' means halting traffic abruptly because winter collisions force crews to close mountain lanes",
        "Combine 'circum-' (around) with the underpass context to infer bypassing traffic, then verify in a dictionary",
        "Rely solely on the ending '-vent' to conclude that elk gather beside warm exhaust vents along the valley floor",
      ],
      correct: 1,
      rubric: {
        what: "choosing flexibly among context clues, morpheme analysis, domain filtering, and reference verification for Grades 9-10 words",
        notYet: "Relies on an unverified surface resemblance or guesses from one unrelated neighbor word without testing sentence logic or a reference.",
        partly: "Applies one helpful strategy such as context or word parts to narrow meaning, needing a reminder to verify exact nuance against the passage.",
        yes: "Selects and combines context, word structure, multiple-meaning filtering, and dictionary verification to confirm exact disciplinary meaning.",
      },
    },
  },

  "ccss.ela.l.9-10.4a": {
    materials: "sentence-role highlighters (Verb Slot, Noun Slot, Contrast Signal), syntax frame cards, and a journalism editorial note",
    stimulus:
      "Editorial Note: The Archive's Redacted Ledger\nWhen historians uncovered the 1924 dockyard ledger, two factions immediately began to cleave over whether the missing payroll pages reflected deliberate erasure or routine clerical oversight. Yet the chief archivist urged staff to temper their public statements until chemical ink tests concluded. Only an impartial committee, she argued, could weather intense municipal scrutiny without compromising the collection's credibility.",
    teach:
      "In complex Grades 9–10 prose, a word's grammatical position and the overall arc of the paragraph work together to lock down its exact sense—especially with words that carry opposite or competing definitions. Take 'cleave': as an intransitive verb paired with 'two factions' and 'over whether', it must mean 'split apart in disagreement' rather than 'cling tightly.' Next, 'oversight' sits parallel to 'deliberate erasure' after the contrast marker 'or,' pointing to 'unintentional omission' instead of 'careful supervision.' Finally, both 'temper' (following 'to' with the object 'their public statements') and 'weather' (following 'could' before 'intense municipal scrutiny') occupy transitive verb slots, shifting them from noun meanings into 'moderate' and 'endure safely.'",
    guided: {
      prompt: "Why does the sentence structure around 'oversight' in the archive note require the meaning 'accidental omission' rather than 'official supervision'?",
      choices: [
        "Because 'oversight' never denotes supervision whenever it appears inside a historical dockyard investigation",
        "Because 'or' pairs 'routine clerical oversight' opposite 'deliberate erasure' as an unintentional mistake",
        "Because the modifier 'clerical' indicates that dockyard accountants worked strictly during late evening shifts",
      ],
      correct: 1,
      hint: "Examine the two possibilities linked by 'whether ... or' in the opening sentence to see what stands opposite 'deliberate erasure'.",
    },
    practice: {
      prompt: "Consider the verb phrase 'to temper their public statements until chemical ink tests concluded.' Which combination of syntactic position and paragraph context pins down 'temper'?",
      choices: [
        "Its proximity to 'chemical ink tests' signals that archivists intend to heat the ledger to harden its paper",
        "Its placement after 'urged staff' indicates that researchers should voice sharper anger at press briefings",
        "Its verb slot before 'public statements' plus waiting for test results indicates moderating claims",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each syntactically flexible word from 'The Archive's Redacted Ledger' to the sentence clue that settles its meaning.",
      pairs: [
        ["cleave ('two factions began to cleave over the pages')", "Intransitive verb with 'two factions' signals splitting apart"],
        ["oversight ('deliberate erasure or routine clerical oversight')", "Alternative paired against intentional removal signals error"],
        ["temper ('urged staff to temper their public statements')", "Infinitive verb before 'statements' signals moderating tone"],
        ["weather ('could weather intense municipal scrutiny')", "Modal verb before 'scrutiny' signals enduring pressure"],
      ],
    },
    check: {
      prompt: "A tenth-grade reader sees 'weather' in the final sentence and paraphrases it as 'predict outdoor storms around the archive building.' Which syntactic check corrects that misreading?",
      choices: [
        "Check its role after 'could' and before 'intense municipal scrutiny,' showing a verb meaning 'withstand'",
        "Check whether the paragraph mentions seasonal rainfall or coastal wind gusts inside the 1924 payroll records",
        "Assume 'weather' is a printing error for 'whether' because the opening sentence already used 'whether'",
      ],
      correct: 0,
    },
    reteach:
      "When context alone feels blurry, inspect the exact grammatical job a word performs before assigning a meaning. Ask three ordered questions: First, what part of speech does this slot demand—action verb, naming noun, or descriptive modifier? Second, what direct object, subject, or paired contrast touches it? Third, what logical relationship ('yet,' 'or,' 'until,' 'without') connects that clause to the rest of the paragraph? Running those three checks turns ambiguous contranyms and shifted verbs into clear, verifiable meanings.",
    transfer: {
      setting: "Appellate court summary",
      prompt: "A legal digest states: 'Because the prosecutor offered no corroborating witness, the panel moved to dismiss the charge and urged counsel to review discovery rules.' What clues define 'counsel' here?",
      choices: [
        "The proximity to 'dismiss' proves 'counsel' functions as a verb meaning to cancel a courtroom hearing",
        "Being urged to 'review discovery rules' makes 'counsel' a noun naming the attorneys advising the case",
        "The mention of a judicial panel proves 'counsel' refers exclusively to a town council drafting tax rules",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this labor history excerpt: 'Though factory owners hoped a brief bonus would quiet union organizers, the gesture only served to bolt the rank and file into a firmer coalition.' How do syntax and contrast clues define 'bolt'?",
      choices: [
        "The opening word 'Though' proves that workers fled the meeting hall immediately after collecting the bonus",
        "Its placement beside 'factory owners' means managers locked the mill warehouse doors with heavy iron bars",
        "Its verb slot before 'the rank and file into a firmer coalition' signals fastening members together",
      ],
      correct: 2,
      rubric: {
        what: "using syntactic position, grammatical function, and overarching paragraph logic to determine precise contextual meaning",
        notYet: "Assigns the most familiar everyday noun or verb sense of a word even when that sense clashes with its slot in the sentence.",
        partly: "Identifies the word's part of speech accurately but overlooks a contrast conjunction or direct object that refines its sense.",
        yes: "Uses part-of-speech slot, direct objects, and paragraph-level logical signals together to resolve polysemous and shifting terms.",
      },
    },
  },

  "ccss.ela.l.9-10.4b": {
    materials: "word-family matrix cards (Noun / Verb / Adjective / Adverb columns), suffix shift strips, and a civil-engineering article",
    stimulus:
      "Designing Low-Carbon Concrete\nEngineers testing volcanic ash mixtures report that early mortar samples gained remarkable durability after twenty-eight days of curing. Still, contractors hesitate to adopt a new binder unless field trials demonstrate both structural feasibility and reliable workability in freezing climates. Adding trace mineral silicates can catalyze faster hardening, turning a once-impractical laboratory simulation into a scalable mix for municipal sidewalks.",
    teach:
      "Academic English relies on regular patterns of derivational word changes that shift both part of speech and meaning across a word family. Notice how 'Designing Low-Carbon Concrete' converts core ideas cleanly into the exact grammatical slots each sentence needs: the adjective 'durable' becomes the abstract noun 'durability' via '-ity' to serve as the object of 'gained'; 'feasible' shifts to 'feasibility' to stand parallel with 'workability'; and the noun 'catalyst' shifts via '-ize' into the action verb 'catalyze' after the modal 'can.' Recognizing these patterns lets you decode unfamiliar derivatives while reading and select precise forms when revising.",
    guided: {
      prompt: "Which pattern of suffix change converts the adjective 'feasible' into the noun form used alongside 'workability' in the concrete passage?",
      choices: [
        "Adding the suffix '-ly' to form an adverb describing how evenly contractors spread wet mortar",
        "Changing '-ize' to '-ation' to name a chemical hardening reaction occurring inside volcanic ash",
        "Replacing '-le' with '-ility' to form the abstract noun 'feasibility' naming practical viability",
      ],
      correct: 2,
      hint: "Look at how adjectives ending in '-ble' (like 'durable' and 'feasible') turn into quality nouns ending in '-bility'.",
    },
    practice: {
      prompt: "Suppose a reporter rewrites the third sentence so the mineral silicates are named as a noun rather than described through an action verb: 'Trace mineral silicates act as a _____ for faster hardening.' Which word-family member fits that noun slot?",
      choices: [
        "catalyst",
        "catalytic",
        "catalyzing",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each derivative from the engineering word families to the grammatical function signaled by its suffix pattern.",
      pairs: [
        ["durability / feasibility (-ity)", "Abstract noun naming a measurable quality or condition"],
        ["catalyze / simulate (-ize / -ate)", "Action verb expressing a process or change"],
        ["catalytic / scalable (-ic / -able)", "Adjective describing a capability or property"],
        ["reliably / structurally (-ly)", "Adverb modifying how an action or trait operates"],
      ],
    },
    check: {
      prompt: "A student drafts this sentence for a science summary: 'The volcanic-ash mixture proved high durable during winter freeze-thaw tests.' Which word-family revision aligns each word with its grammatical role?",
      choices: [
        "Change 'high' to the verb 'heighten' and leave the adjective 'durable' untouched after 'proved'",
        "Change 'high durable' to 'highly durable' so an adverb properly modifies the predicate adjective",
        "Change 'durable' to the noun 'durability' while keeping the bare adjective 'high' right before it",
      ],
      correct: 1,
    },
    reteach:
      "Word families follow dependable blueprints rather than random memorization. Start by identifying the root meaning—such as 'analog' (proportionate relation) or 'verify' (prove true)—then inspect the ending to see what role the word plays in the sentence: '-tion,' '-ity,' and '-cy' construct nouns naming concepts or states; '-ize,' '-ify,' and '-ate' build verbs showing action; '-al,' '-ic,' '-ous,' and '-able' create adjectives that modify nouns; and '-ly' turns adjectives into adverbs. Testing whether the slot asks for a thing, an action, or a quality prevents mismatched forms.",
    transfer: {
      setting: "Student biotech lab abstract",
      prompt: "A lab partner writes: 'Repeating the assay with fresh reagents allowed the team to _____ the initial readings before reporting data _____.' Which word-family pair completes both blanks accurately?",
      choices: [
        "valid / validating",
        "validation / validly",
        "validate / validity",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this architecture review sentence: 'The transit canopy's ribbed glass arch is _____ to a ship's inverted hull, an _____ visitors notice immediately.' Which pair from the 'analog-' word family fits both slots?",
      choices: [
        "analogous / analogy",
        "analogy / analogous",
        "analogously / analog",
      ],
      correct: 0,
      rubric: {
        what: "identifying and applying derivational word-family patterns across noun, verb, adjective, and adverb forms",
        notYet: "Inserts a familiar root form without adjusting its suffix to match the noun, verb, or modifier slot demanded by the sentence.",
        partly: "Chooses the right derivative for one grammatical slot in a sentence but leaves a paired slot in the wrong part of speech.",
        yes: "Consistently recognizes suffix-driven shifts in part of speech and meaning and selects exact word-family forms for every sentence role.",
      },
    },
  },

  "ccss.ela.l.9-10.4c": {
    materials: "sample collegiate dictionary entries, domain glossary excerpt cards (civics vs. physics), and an etymology reference strip",
    stimulus:
      "Reference Desk Sheet — Selected Entries\n• quorum (KWOR-uhm) n. [Latin, 'of whom,' from the wording of judicial commissions] The minimum number of voting members who must be present to make a deliberative body's proceedings valid.\n• censure (SEN-shur) v. / n. [Latin censura, 'judgment, assessment'] 1. (v.) To express formal, official disapproval of a member's conduct. 2. (n.) An official reprimand issued by a legislative assembly. (Compare: censor, 'to suppress published material.')\n• vector (VEK-tur) n. [Latin, 'carrier'] 1. Physics: A quantity having both magnitude and direction. 2. Epidemiology: An organism, such as a mosquito, that transmits a pathogen between hosts.",
    teach:
      "Efficient high-school researchers match their exact word question to the right reference feature rather than skimming only the first line of a search result. A general collegiate dictionary supplies pronunciation guides (such as 'KWOR-uhm' or 'SEN-shur'), part-of-speech shifts ('censure' acting as both verb and noun), usage distinctions ('censure' versus 'censor'), and Latin or Greek etymologies that illuminate a word's core image. When a technical word like 'vector' crosses fields—carrying one definition in physics and another in public health—checking field labels or a specialized subject glossary guarantees you pull the definition that fits your actual course reading.",
    guided: {
      prompt: "A tenth grader reading a biology article sees the sentence 'Blacklegged ticks serve as the primary vector for Lyme bacteria.' Which feature on the Reference Desk Sheet supplies the exact meaning needed?",
      choices: [
        "Sense 2 under 'vector,' labeled Epidemiology, defining an organism transmitting a pathogen",
        "Sense 1 under 'vector,' labeled Physics, defining a quantity possessing both magnitude and direction",
        "The phonetic respelling '(VEK-tur)' combined with the noun abbreviation 'n.' at the start of the entry",
      ],
      correct: 0,
      hint: "Scan the subject-field labels inside the 'vector' entry to find the discipline connected to bacteria and disease transmission.",
    },
    practice: {
      prompt: "During a student-government speech, a speaker wants to avoid mispronouncing 'quorum' and also wants to explain its historical origin in a brief footnote. Which two elements of the entry answer both needs?",
      choices: [
        "The usage comparison to 'censor' together with the legislative reprimand definition inside 'censure'",
        "The part-of-speech abbreviation 'n.' paired with the Physics field label listed inside the 'vector' entry",
        "The respelling '(KWOR-uhm)' for delivery and the Latin etymology from judicial commissions",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific research question to the print or digital reference feature that answers it most directly.",
      pairs: [
        ["How do I say 'quorum' aloud in a debate?", "Phonetic respelling or IPA pronunciation guide"],
        ["Why does 'vector' link arrows in physics and ticks in biology?", "Bracketed etymology note ('Latin, carrier')"],
        ["Does 'censure' fit as a verb or only as a noun?", "Part-of-speech labels and numbered grammatical senses"],
        ["How do I avoid mixing up 'censure' and 'censor'?", "Usage note comparing commonly confused near-homophones"],
      ],
    },
    check: {
      prompt: "A student reading a congressional history essay encounters: 'The Senate voted to censure the representative for undisclosed contracts.' Which detail from the reference sheet prevents the student from confusing 'censure' with removing newspaper articles?",
      choices: [
        "The pronunciation key showing two syllables with primary spoken stress placed on the first syllable",
        "Sense 1 ('formal, official disapproval') plus the usage note separating 'censure' from 'censor'",
        "The etymology under 'quorum' stating that legislative assemblies require minimum attendance to vote",
      ],
      correct: 1,
    },
    reteach:
      "Every reference entry is organized into distinct compartments built for different reading and writing tasks. Pronunciation symbols tell you stress and vowel sounds before speaking aloud; grammatical tags ('v.t.,' 'n.,' 'adj.') verify how a word slots into a sentence; etymology brackets trace root histories that explain surprising links between meanings; and domain labels or specialized glossaries separate how law, biology, economics, and physics use the very same spelling. Naming your exact question first lets you jump straight to the right compartment.",
    transfer: {
      setting: "Model UN committee handbook",
      prompt: "A delegate drafting a treaty amendment wonders whether 'abstain' can take a direct object ('abstain the vote') or requires a preposition ('abstain from voting'). Which reference resource feature settles that grammar question?",
      choices: [
        "A print thesaurus listing close synonyms such as 'refrain,' 'withhold,' and 'decline' without grammar notes",
        "A dictionary's intransitive verb label ('v.i.') and usage example showing 'abstain from'",
        "An etymology handbook explaining that 'abstain' derives from the Latin elements 'ab-' and 'tenere'",
      ],
      correct: 1,
    },
    show: {
      prompt: "While preparing an AP-prep earth science presentation on 'subduction' and 'isotropic' minerals, a student needs accurate spoken pronunciation plus rigorous geological definitions. Which reference plan best fits both tasks?",
      choices: [
        "Use an audio collegiate dictionary for syllable stress and a geology glossary for domain meanings",
        "Consult a pocket synonym finder to replace both technical terms with shorter everyday words across the slides",
        "Scan a Latin root appendix alone and estimate spoken stress patterns from familiar English words",
      ],
      correct: 0,
      rubric: {
        what: "selecting appropriate general and specialized reference tools to verify pronunciation, precise domain meaning, grammar, or etymology",
        notYet: "Consults an unsuitable tool such as a bare synonym list or stops at the first listed meaning without checking field labels or pronunciation.",
        partly: "Locates a general dictionary definition accurately but misses specialized domain labels, transitivity tags, or etymology needed for the task.",
        yes: "Matches each lexical question to the exact general or specialized reference feature—pronunciation, part of speech, etymology, or domain sense.",
      },
    },
  },

  "ccss.ela.l.9-10.4d": {
    materials: "preliminary-guess verification log (Initial Inference / Evidence Test / Reference Check / Revised Sense) and an urban-climate field report",
    stimulus:
      "Field Report: Urban Heat Islands and Albedo\nBy late July, the enervating glare off unshaded asphalt parking lots drains pedestrian energy long before noon. City foresters note that planting high-canopy oaks alongside reflective pale roofs raises neighborhood albedo, bouncing solar radiation back into the sky. These paired upgrades help ameliorate nighttime heat retention and disperse the noisome exhaust haze that stalls over stagnant downtown intersections.",
    teach:
      "An initial context guess is a hypothesis, not a final verdict—especially when English hides deceptive 'false friends' whose spellings mimic unrelated familiar words. In this climate report, a reader might glance at 'enervating' and guess 'energizing,' or spot 'noisome' and guess 'loud.' Verifying each preliminary determination against both sentence logic and a dictionary prevents distortion: 'drains pedestrian energy' flatly contradicts 'energizing' and confirms 'enervating' means weakening or sapping vitality, while 'exhaust haze' plus a dictionary check confirms 'noisome' means foul-smelling and harmful rather than noisy. Verification turns risky first impressions into dependable comprehension.",
    guided: {
      prompt: "A student first guesses that 'enervating' means 'giving extra energy' because it begins with 'ener-.' Which verification step disproves that initial guess?",
      choices: [
        "Keeping the guess because intense July sunlight charges rooftop solar panels throughout the summer months",
        "Checking 'drains pedestrian energy' and confirming in a dictionary that 'enervating' means sapping strength",
        "Assuming 'enervating' is a civil engineering label for asphalt thickness unrelated to physical stamina",
      ],
      correct: 1,
      hint: "Test the guess 'giving extra energy' directly against the verb phrase 'drains pedestrian energy' right after it.",
    },
    practice: {
      prompt: "Another reader initially thinks 'noisome exhaust haze' refers to loud traffic engines rumbling at intersections. How does cross-checking both context and a dictionary revise that first guess?",
      choices: [
        "It reveals 'noisome' means foul-smelling or harmful—matching 'exhaust haze'—rather than loud",
        "It confirms that 'noisome' is an archived spelling of 'noisy' still used in municipal traffic studies",
        "It indicates that 'noisome' means odorless and benign whenever it modifies downtown air pollution",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each preliminary student guess from the urban heat report into whether verification confirms it, refines its scope, or overturns it.",
      pairs: [
        ["Guessing 'albedo' means surface reflectivity ('bouncing solar radiation back')", "Confirmed by both sentence definition and glossary"],
        ["Guessing 'ameliorate' means completely erasing summer heat forever", "Overstated—dictionary narrows sense to 'make a bad condition better'"],
        ["Guessing 'enervating' means boosting stamina because of 'ener-'", "Overturned—context 'drains energy' and dictionary prove 'weakening'"],
        ["Guessing 'noisome' means loud traffic volume because of 'nois-'", "Overturned—dictionary and 'exhaust haze' prove 'foul or harmful'"],
      ],
    },
    check: {
      prompt: "A student infers that 'ameliorate' means 'improve slightly or make less severe' from the phrase 'help ameliorate nighttime heat retention.' What final verification step secures that inference?",
      choices: [
        "Swap 'ameliorate' with 'intensify' inside the sentence to see whether the passage sounds more dramatic",
        "Skip checking any reference source because the student's preliminary inference already feels encouraging",
        "Confirm in a dictionary that 'ameliorate' means making an unsatisfactory condition better",
      ],
      correct: 2,
    },
    reteach:
      "Treat every first vocabulary guess as a draft claim that must pass two tests before you rely on it. Test 1 is the Substitution Check: slide your guessed meaning back into the author's sentence and see if every neighboring verb, contrast, and example still makes literal sense—if 'energizing glare drains energy' clashes with itself, your guess needs revision. Test 2 is the Precision Check: look up the term to catch false-friend traps (like 'noisome' or 'restive') and to verify whether the author claims a modest improvement or a total cure.",
    transfer: {
      setting: "Museum conservation memo",
      prompt: "A curator's note states: 'Visitors grew restive during the forty-minute humidity check outside the tapestry gallery.' A student guesses 'restive' means 'calm and rested.' What happens when they verify this guess?",
      choices: [
        "The forty-minute wait outside a closed exhibit remains consistent with crowds feeling peaceful and relaxed",
        "Only a textile specialist can determine whether 'restive' describes antique tapestries or wooden benches",
        "The long delay plus a dictionary check overturns the guess, showing 'restive' means impatient and uneasy",
      ],
      correct: 2,
    },
    show: {
      prompt: "In an editorial, a writer remarks: 'The committee offered a fulsome apology so dripping with flattery that few residents believed it.' A reader initially guesses 'fulsome' means 'brief and sincere.' Which verification decision is most accurate?",
      choices: [
        "Keep 'brief and sincere' because civic boards generally prefer concise apologies after public hearings",
        "Test 'dripping with flattery' and check a dictionary, revising 'fulsome' to excessively flattering",
        "Conclude that 'fulsome' simply means packed with verified statistics regardless of residents' skepticism",
      ],
      correct: 1,
      rubric: {
        what: "verifying, refining, or revising a preliminary vocabulary inference through sentence substitution and dictionary checks",
        notYet: "Treats a spelling-based first impression as final even when neighboring sentence clues directly contradict that meaning.",
        partly: "Notices when a first guess feels awkward in context but leaves the revised meaning vague without checking a reference.",
        yes: "Systematically tests initial inferences against sentence logic and authoritative references, overturning false friends and sharpening nuance.",
      },
    },
  },

  "ccss.ela.l.9-10.5": {
    materials: "figurative-layer mapping sheet (Literal Image / Implied Comparison / Connotative Shift), synonym swap strips, and a literary nonfiction vignette",
    stimulus:
      "Night Shift at the Grain Elevator\nBeside the rail spur, six concrete silos rise like a windowless cathedral of prairie dust. Inside the headhouse, conveyor belts pulse as iron arteries, carrying amber wheat upward through the damp dark while floodlights carve pale aisles across the yard. Older millwrights joke that midnight inspection is 'a quiet stroll,' even though the bin augers roar loud enough to rattle bolts in a worker's coat pocket.",
    teach:
      "Sophisticated literary nonfiction weaves figurative language, deliberate word relationships, and subtle lexical nuances into a unified atmosphere. In 'Night Shift at the Grain Elevator', the opening simile ('like a windowless cathedral') pairs industrial concrete with sacred architecture—a motif extended when floodlights 'carve pale aisles'—elevating nocturnal agricultural labor into something austere and monumental. Meanwhile, calling conveyor belts 'iron arteries' uses a part-to-whole biological metaphor that casts the elevator as a living body, and the millwrights' dry phrase 'a quiet stroll' uses verbal irony against roaring augers to highlight their seasoned stoicism.",
    guided: {
      prompt: "How does the relationship between 'windowless cathedral' in sentence 1 and 'carve pale aisles' in sentence 2 deepen the passage's figurative meaning?",
      choices: [
        "It implies that local residents literally gather inside the concrete grain silos for Sunday morning services",
        "It suggests that the freight yard has fallen into disrepair and can no longer receive autumn wheat harvests",
        "It extends a sacred architectural motif that gives overnight industrial labor solemn scale",
      ],
      correct: 2,
      hint: "Notice how 'aisles' picks up and extends the sacred-building image introduced by 'cathedral' in the opening line.",
    },
    practice: {
      prompt: "Why would replacing 'iron arteries' with a near-literal phrase like 'metal chutes' noticeably alter the passage's effect?",
      choices: [
        "It would mislead readers into thinking the elevator pumps liquid fuel instead of storing prairie grain",
        "It would erase the living-body metaphor ('pulse as iron arteries') animating the nighttime machinery",
        "It would directly contradict the later detail showing that yard floodlights shine across the rail spur",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each figurative phrase or word pairing from 'Night Shift at the Grain Elevator' to the literary relationship it builds.",
      pairs: [
        ["'silos rise like a windowless cathedral' + 'pale aisles'", "Extended metaphor linking industrial labor to solemn architecture"],
        ["'conveyor belts pulse as iron arteries'", "Biological metaphor framing machinery as a living circulatory system"],
        ["calling a roaring inspection 'a quiet stroll'", "Verbal irony contrasting dry humor with deafening reality"],
        ["'amber wheat' instead of 'yellow grain'", "Connotative word choice evoking warmth and precious value"],
      ],
    },
    check: {
      prompt: "What relationship links the millwrights' joke ('a quiet stroll') to the clause describing augers rattling bolts in a worker's pocket?",
      choices: [
        "Ironic understatement contrasting dry humor with deafening industrial noise",
        "Cause-and-effect evidence that careful footsteps keep loose bolts from hitting the grain floor",
        "Literal restatement emphasizing how silent and restful the rail yard remains after midnight",
      ],
      correct: 0,
    },
    reteach:
      "When unpacking figurative language and word relationships in high-school reading, trace three interlocking clues. First, look across sentences to see if an opening image echoes later—cathedral and aisles form a connected web rather than a one-off decoration. Second, test a flat synonym swap: asking what disappears if 'iron arteries' becomes 'metal chutes' reveals the exact emotional and conceptual work the figure performs. Third, compare what speakers say aloud against physical details in the scene to spot verbal irony and understatement.",
    transfer: {
      setting: "Architecture critique column",
      prompt: "A critic writes of a glass library atrium: 'Steel trusses knit a bright ribcage over the reading tables, turning an otherwise austere concrete hall into a breathing civic lung.' What effect do these linked metaphors achieve?",
      choices: [
        "They sustain an anatomical motif making a stark concrete hall feel alive and sustaining",
        "They caution building inspectors that exposed steel trusses are too fragile to carry roof glass safely",
        "They indicate that the municipal library hosts medical seminars instead of community reading programs",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this travel essay line: 'Across the salt flat, the abandoned railway line stitches a rusted seam along the horizon, a monument to an industry's brief fever.' How do the two metaphors ('stitches a rusted seam' and 'brief fever') work together?",
      choices: [
        "They suggest that railroad laborers stitched wool coats to endure freezing winds across the desert flat",
        "They demonstrate that dry salt-flat minerals corrode iron rails much faster than coastal seawater does",
        "They pair a scarred textile seam with an intense medical 'fever' to portray a short-lived boom",
      ],
      correct: 2,
      rubric: {
        what: "interpreting extended metaphors, verbal irony, and word-choice relationships and explaining how near-synonyms alter textual effect",
        notYet: "Reads figurative expressions literally or labels a figure of speech without explaining what attitude or meaning it adds to the passage.",
        partly: "Explains the meaning of one isolated metaphor or ironic remark, needing guidance to connect recurring images or compare synonym shifts.",
        yes: "Analyzes how connected figurative expressions, ironic contrasts, and precise connotative choices shape a passage's overall meaning and mood.",
      },
    },
  },

  "ccss.ela.l.9-10.5a": {
    materials: "euphemism-decoder chart (Softened Expression / Plain Reality / Speaker Motive), oxymoron tension cards, and a workplace meeting transcript",
    stimulus:
      "Minutes of the Mill Closure Committee\nWhen corporate counsel announced a 'proactive workforce rightsizing,' three hundred machinists knew their plant was closing by autumn. The memo promised 'assisted career transitions' and downplayed slag heaps beside the creek as a 'legacy environmental footprint.' Watching executives nod with deafening courtesy, shop steward Elena Morales noted the calculated generosity of a severance package that expired the day before pension vesting.",
    teach:
      "High-school readers meet two tightly focused figures of speech—euphemism and oxymoron—that do sharply different rhetorical jobs. A euphemism substitutes a mild, abstract, or polite expression for an uncomfortable truth: corporate counsel uses 'workforce rightsizing' instead of layoffs and 'legacy environmental footprint' instead of industrial waste to blunt public backlash. By contrast, an oxymoron jams two contradictory terms side by side—such as 'deafening courtesy' or 'calculated generosity'—to expose hypocrisy or emotional tension in a compressed flash. Analyzing both in context reveals whose interests each phrasing protects or challenges.",
    guided: {
      prompt: "In the committee minutes, why does corporate counsel choose the euphemism 'proactive workforce rightsizing' instead of stating that three hundred jobs will be eliminated?",
      choices: [
        "To mask mass layoffs in neutral corporate language that softens public blame",
        "To celebrate an upcoming hiring surge expected to double the mill's workforce by early autumn",
        "To satisfy a manufacturing safety rule measuring shop floor dimensions in standard metric units",
      ],
      correct: 0,
      hint: "Ask what uncomfortable reality the mild corporate phrase hides and why executives would prefer it in official minutes.",
    },
    practice: {
      prompt: "What tension does the narrator compress into the oxymoron 'calculated generosity' in the final sentence?",
      choices: [
        "It commends corporate executives for using accurate spreadsheets to expand employee retirement accounts",
        "It exposes a seemingly kind severance offer timed to deny workers vested pensions",
        "It suggests that shop steward Elena Morales misread the exact vesting cutoff on the payroll calendar",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each expression from 'Minutes of the Mill Closure Committee' as either a euphemism softening a harsh reality or an oxymoron spotlighting a contradiction.",
      pairs: [
        ["'proactive workforce rightsizing'", "Euphemism masking large-scale layoffs"],
        ["'legacy environmental footprint'", "Euphemism downplaying industrial waste beside the creek"],
        ["'deafening courtesy'", "Oxymoron contrasting polite silence with glaring tension"],
        ["'calculated generosity'", "Oxymoron exposing self-interest disguised as kindness"],
      ],
    },
    check: {
      prompt: "How does the oxymoron 'deafening courtesy' sharpen the narrator's characterization of the executives during the hearing?",
      choices: [
        "It implies that executives spoke through broken microphones that echoed harshly across the meeting room",
        "It reveals that machinists applauded loudly while corporate counsel announced the autumn closure timeline",
        "It conveys how polite silent nodding felt aggressively dismissive amid lost livelihoods",
      ],
      correct: 2,
    },
    reteach:
      "To unpack euphemisms and oxymorons quickly and accurately, run a two-question translation test. When a phrase sounds suspiciously smooth, clinical, or roundabout—like 'assisted career transition'—translate it into plain concrete verbs and ask what pain, blame, or mess the speaker is trying to cushion; that reveals a euphemism's motive. When two neighboring words logically clash—like 'bitter sweetness' or 'deafening courtesy'—ask how both halves can be emotionally true at the same moment; that unlocks the irony or insight driving an oxymoron.",
    transfer: {
      setting: "Public utility rate notice",
      prompt: "A power company letter announces an 'upward tariff recalibration' during a summer heat wave, and a local columnist calls the flyer's tone 'cheerful extortion.' Which analysis correctly distinguishes both figures?",
      choices: [
        "The first is a euphemism softening a rate hike; the second is an oxymoron mocking polite pressure",
        "Both phrases function as polite euphemisms reassuring homeowners that monthly utility bills are falling",
        "The first is an oxymoron contradicting itself; the second is a neutral legal term for billing cycles",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this historical commentary: 'Censors labeled the forced closure of three opposition newspapers a \"civic harmony measure,\" creating an anxious peace across the capital.' How do the two figures function together in the sentence?",
      choices: [
        "Both phrases commend city officials for calming street protests without suspending local journalism",
        "The euphemism masks censorship as harmony, while the oxymoron exposes fear beneath surface calm",
        "The euphemism 'anxious peace' softens inflation, while 'civic harmony measure' contradicts press reports",
      ],
      correct: 1,
      rubric: {
        what: "interpreting euphemisms and oxymorons in context and analyzing how each shapes tone, perspective, and implied critique",
        notYet: "Confuses softened bureaucratic expressions with contradictory pairs or repeats the phrase verbatim without unpacking its underlying message.",
        partly: "Identifies a euphemism or oxymoron accurately but gives only a surface definition without explaining its role in the author's tone or critique.",
        yes: "Accurately distinguishes euphemism and oxymoron, translates implied meanings cleanly, and analyzes how each advances the text's purpose.",
      },
    },
  },

  "ccss.ela.l.9-10.5b": {
    materials: "connotation-gradient ladders (Favorable / Neutral / Critical), paired journalist profile sheets, and tone-shift cards",
    stimulus:
      "Two Profiles of an Investigative Reporter\nProfile A (Press Guild Award Citation): Over six months of auditing city water contracts, Nadia Benali remained tenacious, candidly questioning officials and scrutinizing every invoice with frugal discipline.\nProfile B (Anonymous Lobbyist Memo): Over six months of auditing city water contracts, Nadia Benali remained stubborn, bluntly grilling officials and prying into every invoice with stingy nitpicking.",
    teach:
      "Words that share nearly identical dictionary definitions—their denotations—can steer a reader toward opposite judgments through connotation, the emotional and evaluative associations a word carries. Compare the paired profiles of Nadia Benali: both describe the exact same six-month audit, yet 'tenacious' applauds steady resolve while 'stubborn' implies unreasonable rigidity; 'scrutinizing' signals rigorous professional care while 'prying into' suggests intrusive meddling; and 'frugal' commends responsible stewardship while 'stingy' condemns petty greed. Noticing connotative nuance lets high-school readers detect bias in journalism and choose exact attitudes in their own writing.",
    guided: {
      prompt: "Both profiles report that Nadia Benali examined every water-contract invoice. How does swapping 'scrutinizing' in Profile A for 'prying into' in Profile B shift the reader's impression?",
      choices: [
        "It alters the factual schedule from a six-month contract audit to a brief two-day newsroom inquiry",
        "It reframes rigorous journalistic review as nosy intrusion without changing the action",
        "It implies that Nadia Benali left journalism to join the city water utility's accounting division",
      ],
      correct: 1,
      hint: "Compare the professional association of 'scrutinizing' against the suspicious, intrusive association of 'prying into'.",
    },
    practice: {
      prompt: "Suppose an unbiased newsroom editor wants a strictly neutral replacement for both 'candidly questioning' (Profile A) and 'bluntly grilling' (Profile B). Which wording preserves the denotation while stripping away slant?",
      choices: [
        "relentlessly ambushing startled officials during hallway interviews",
        "courageously confronting evasive officials at public council meetings",
        "directly interviewing officials about the water contract records",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each near-synonym from the two reporter profiles to the evaluative attitude its connotation conveys.",
      pairs: [
        ["tenacious (vs. stubborn)", "Admiring tone emphasizing principled persistence"],
        ["stubborn (vs. tenacious)", "Critical tone suggesting inflexible refusal to listen"],
        ["frugal (vs. stingy)", "Respectful tone praising careful stewardship of resources"],
        ["stingy (vs. frugal)", "Disapproving tone implying petty reluctance to spend"],
      ],
    },
    check: {
      prompt: "Why would a biographer aiming for a balanced, objective portrait of a controversial mayor avoid describing the mayor's budget cuts as 'ruthless' or 'heroic'?",
      choices: [
        "Both adjectives embed moral bias instead of letting documented budget facts stand neutrally",
        "Both 'ruthless' and 'heroic' belong to unrelated parts of speech that cannot modify plural nouns",
        "Balanced historical biographies are barred from discussing municipal budgets or tax policy debates",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you compare words with overlapping denotations, place them on a three-step connotation ladder: approving on top, neutral in the middle, and disapproving on the bottom. For example, 'confident' praises self-assurance, 'self-assured' stays fairly neutral, and 'arrogant' condemns excess pride—even when all three describe someone speaking without hesitation. Checking where an author's adjectives and verbs land on that ladder reveals subtle persuasion faster than scanning for explicit opinion statements.",
    transfer: {
      setting: "Film festival review draft",
      prompt: "A student reviewer wants to praise a low-budget documentary's clean visual restraint without making it sound lifeless. Which choice best replaces the overly negative word 'barren' in 'The director's barren visual style keeps viewers focused on testimony'?",
      choices: [
        "impoverished",
        "minimalist",
        "desolate",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two descriptions of the same robotics prototype: Version 1 calls the design 'unconventional and lean'; Version 2 calls it 'bizarre and flimsy.' What analytical conclusion best accounts for the contrast?",
      choices: [
        "Version 2 must describe an unrelated robot constructed out of thicker aluminum housing plates",
        "Both versions signal identical technical approval because every adjective points to low frame weight",
        "Both note an unusual lightweight build, yet Version 1 praises ingenuity while Version 2 implies weakness",
      ],
      correct: 2,
      rubric: {
        what: "analyzing connotative nuances among words with similar denotations and matching word choice to intended attitude",
        notYet: "Treats near-synonyms as fully interchangeable or assumes a connotation shift changes the literal facts of the event.",
        partly: "Recognizes whether a word sounds positive or negative but struggles to explain the specific shade of judgment separating paired terms.",
        yes: "Pinpoints shared denotations alongside contrasting connotative associations and chooses precise words to calibrate tone.",
      },
    },
  },

  "ccss.ela.l.9-10.6": {
    materials: "personal academic vocabulary record (Term / Tier / Disciplinary Context / Original Sentence) and a cross-disciplinary seminar reading",
    stimulus:
      "Student Reading Log — Coastal Economy Seminar\nExcerpt: 'Town planners sought independent rainfall records to corroborate fishers' accounts of runoff disparity across the harbor. Because fertilizer runoff imposes an unpaid externality on downstream shellfish growers, the county debated whether a targeted cover-crop subsidy would set a practical precedent for protecting the entire watershed.'",
    teach:
      "College- and career-ready readers build vocabulary intentionally across two complementary layers: general academic words (Tier 2) that travel across nearly every subject—such as 'corroborate,' 'disparity,' and 'precedent'—and domain-specific terms (Tier 3) anchored inside specialized fields—such as 'externality' and 'subsidy' in economics or 'watershed' in earth science. Maintaining an active vocabulary record means capturing not only a crisp definition, but also how a word collocates with verbs and prepositions in real sentences ('corroborate an account,' 'set a precedent') so you can deploy it accurately in new essays and discussions.",
    guided: {
      prompt: "In the coastal economy reading log, which pair of words represents general academic vocabulary useful across history, science, and literature essays alike?",
      choices: [
        "watershed and shellfish",
        "cover-crop and fertilizer",
        "corroborate and precedent",
      ],
      correct: 2,
      hint: "Distinguish broadly transferable analytical terms from specialized agricultural or economic nouns tied to one field.",
    },
    practice: {
      prompt: "A tenth grader wants to reuse the domain-specific economics term 'externality' from the seminar reading in a new essay about urban factories. Which sentence deploys the term accurately?",
      choices: [
        "When factory smoke raises nearby asthma costs unpaid by the plant, residents bear a negative externality.",
        "Because the architect painted the factory's brick externality bright white, commuters spotted it easily.",
        "The shipping manager hired a temporary externality crew to sweep the loading dock before inspection.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each vocabulary entry from the seminar excerpt into general academic language or its specialized disciplinary domain.",
      pairs: [
        ["corroborate (confirm with independent evidence)", "General academic verb used across all disciplines"],
        ["disparity (noticeable gap or unequal distribution)", "General academic noun used across analytical fields"],
        ["externality (unpriced cost or benefit affecting third parties)", "Domain-specific economics concept"],
        ["watershed (land area draining into a shared water body)", "Domain-specific environmental science term"],
      ],
    },
    check: {
      prompt: "Which entry format in an independent vocabulary notebook best prepares a high-school student to use 'precedent' accurately in future writing?",
      choices: [
        "Writing only the single synonym 'past' without any partner verbs or authentic sample context",
        "Logging its sense, common collocations ('set a precedent'), and an original sentence",
        "Listing five unrelated words sharing the opening letters 'pre-' such as 'pretzel' and 'predict'",
      ],
      correct: 1,
    },
    reteach:
      "Passive word lists fade quickly because knowing a rough synonym rarely shows how a word behaves inside real prose. Whenever you encounter a high-value academic or technical term in reading, capture three compact details in your vocabulary log: (1) its lane—broad cross-disciplinary tool or specialized field term; (2) its natural partner words—such as 'corroborate a claim' or 'narrow a disparity'; and (3) one original sentence applying it to a different topic you actually study. That habit transfers reading vocabulary directly into speaking and writing fluency.",
    transfer: {
      setting: "History seminar discussion board",
      prompt: "A student writes a forum reply about 1930s labor archives: 'Oral interviews with mill workers _____ the state inspector's report, revealing a sharp wage _____ between northern and southern plants.' Which pair from the reading log completes the reply accurately?",
      choices: [
        "subsidy / watershed",
        "precedent / externality",
        "corroborate / disparity",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which student discussion sentence demonstrates accurate, college-ready command of both a general academic term and a domain-specific term from the seminar reading?",
      choices: [
        "Granting a solar subsidy to small farms could set a durable precedent for cutting energy costs.",
        "The town council voted to corroborate the steel bridge cables before storms flooded a watershed.",
        "Because the gym roof leaked during a disparity, crews installed a fresh externality overhead.",
      ],
      correct: 0,
      rubric: {
        what: "acquiring, classifying, and accurately applying general academic and domain-specific vocabulary in new disciplinary contexts",
        notYet: "Confuses specialized terms with surface look-alikes or inserts academic words into grammatical slots that distort their meaning.",
        partly: "Defines academic and domain words accurately in isolation but relies on awkward phrasing when applying them to a new topic.",
        yes: "Distinguishes general academic from domain-specific vocabulary and deploys both with accurate collocations across fresh academic contexts.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT ANALYSIS (8 skills)
  // =========================================================================

  "ccss.ela.ri.9-10.1": {
    materials: "two-column evidence chart (Explicit Statement / Logical Inference + Exact Citation), annotation pens, and a civic-science feature article",
    stimulus:
      "How Night-Sky Ordinances Reshaped Flagstaff's Economy\nIn 1958, Flagstaff, Arizona, adopted the world's first municipal outdoor lighting ordinance after astronomers at Lowell Observatory warned that bright searchlights threatened planetary research. Several downtown merchants initially protested that shielded fixtures would deter evening shoppers and raise retrofit costs. Over the following decades, however, the city paired amber low-pressure sodium streetlamps with strict downward-facing hoods, keeping skies dark enough for NASA lunar mapping in the 1960s and modern exoplanet surveys today. By 2023, municipal tourism reports linked dark-sky designation to more than 300,000 annual stargazing visits, turning early lighting restrictions into a cornerstone of regional hospitality.",
    teach:
      "Citing strong, thorough textual evidence means anchoring both explicit facts and reasonable inferences in specific details rather than vague impressions. Explicit claims sit directly on the page—Flagstaff enacted its 1958 lighting ordinance after Lowell Observatory astronomers warned about searchlights. Inferences require stitching two or more textual clues together without stretching past what the record supports: combining the merchants' early fear about losing evening shoppers with the 2023 report of 300,000 annual stargazing visits supports the inference that dark-sky rules eventually benefited local businesses despite early skepticism. Stronger citations choose exact dates, figures, and causal links over broad summaries.",
    guided: {
      prompt: "Which piece of evidence from the Flagstaff article most thoroughly supports the inference that early commercial worries about lighting limits did not materialize long term?",
      choices: [
        "Merchants' early fear of losing shoppers paired with 2023 data citing 300,000 annual stargazing visits",
        "The opening report explaining that Lowell Observatory astronomers worried about outdoor searchlights in 1958",
        "The technical detail that downward hoods and amber sodium lamps aided NASA lunar mapping during the 1960s",
      ],
      correct: 0,
      hint: "Look for two details that bridge the merchants' original economic concern and the city's documented hospitality outcome.",
    },
    practice: {
      prompt: "Which claim goes beyond what the Flagstaff passage can justify and therefore lacks sufficient textual support?",
      choices: [
        "Shielded lighting helped keep skies dark enough for both 1960s lunar mapping and recent exoplanet work",
        "Flagstaff was the earliest municipality mentioned in the passage to adopt an outdoor lighting rule in 1958",
        "Every merchant who protested in 1958 later transitioned into operating private telescope tour firms",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Categorize each reader statement about the Flagstaff dark-sky article as an explicit textual fact, a well-supported inference, or an unsupported overreach.",
      pairs: [
        ["Flagstaff passed its municipal outdoor lighting ordinance in 1958.", "Explicitly stated fact"],
        ["Downward hoods and amber lamps preserved scientific observation across six decades.", "Well-supported inference from paired details"],
        ["Early economic opposition faded as dark-sky tourism became a hospitality asset.", "Well-supported inference from paired details"],
        ["Arizona's state legislature now bans all nighttime storefronts outside Flagstaff.", "Unsupported overreach beyond the text"],
      ],
    },
    check: {
      prompt: "A tenth-grade student claims that Flagstaff's lighting policy kept scientific institutions viable well into the twenty-first century. Which citation backs up that claim most directly?",
      choices: [
        "The record that downtown business owners initially objected to fixture retrofit expenses in 1958",
        "The detail that shielded amber lighting enabled 1960s lunar mapping and modern exoplanet surveys",
        "The tourism report counting more than 300,000 annual stargazing visits across the city by 2023",
      ],
      correct: 1,
    },
    reteach:
      "When evaluating or selecting textual evidence in nonfiction, run a two-gate filter. Gate 1 checks Relevance: does the quoted detail actually prove the specific part of the claim—economic, scientific, or historical—rather than just echoing the general topic? Gate 2 checks Scope: does the conclusion stay strictly within the boundaries of the text, or does it smuggle in absolute words like 'every' and 'always' that the author never proved? Pairing relevant details across paragraphs builds thorough support for sound inferences.",
    transfer: {
      setting: "Zoning board testimony",
      prompt: "A transit report states: 'After Oak Street converted one car lane into a protected bike corridor in 2022, cyclist injuries dropped 41 percent while weekday storefront receipts rose 7 percent.' Which conclusion is best supported by this record?",
      choices: [
        "Every commuter in the surrounding county abandoned driving automobiles once the new corridor opened",
        "The protected corridor lowered cyclist injuries while weekday storefront sales increased slightly",
        "Weekday retail sales increased exclusively because cyclists purchased expensive racing bicycles nearby",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this energy brief: 'Three rural cooperatives installed battery arrays beside wind turbines in 2024; winter outages fell from nine hours per household to under two hours, though upfront loan payments raised monthly bills by three dollars.' Which analytical claim is thoroughly grounded in the evidence?",
      choices: [
        "Battery storage sharply reduced winter outages while adding a modest near-term monthly fee",
        "Rural cooperatives eliminated all winter blackouts permanently and cut utility bills by fifty percent",
        "Wind turbines cannot operate during winter cold snaps unless federal agencies forgive cooperative loans",
      ],
      correct: 0,
      rubric: {
        what: "citing strong, thorough textual evidence to support explicit readings and justified inferences in informational text",
        notYet: "Cites a loosely related fact from the topic or endorses an exaggerated claim that stretches well past what the passage states.",
        partly: "Locates a relevant fact for an explicit statement but chooses incomplete evidence when supporting an inference across multiple details.",
        yes: "Selects precise, thorough textual citations that anchor explicit statements and nuanced inferences while rejecting unsupported overreaches.",
      },
    },
  },

  "ccss.ela.ri.9-10.10": {
    materials: "whole-text synthesis organizer (Sensory Opening / Technical Framework / Historical Contrast / Reflective Conclusion) and an extended literary nonfiction essay",
    stimulus:
      "The Cartographer of Sound: Recording Vanishing Acoustic Landscapes\nAt 4:40 a.m., acoustic ecologist Dr. Samira Osei lowers two parabolic microphones into the salt marsh before interstate traffic wakes two miles inland. On her spectrograph, tree frogs occupy a tight band near three kilohertz while marsh wrens trill just above them—an interlocking chorus researchers call biophony, the collective voice of living organisms sharing acoustic space without drowning one another out. When she compares today's dawn file against reel-to-reel tapes recorded in this same estuary in 1968, however, a low rumble of anthropophony—human engine noise—fills the bottom frequencies where bitterns once boomed. Preservation, Osei notes while coiling her cables, is no longer limited to fencing acres of marshland; it requires defending the quiet bandwidth that allows species to locate mates, warn kin, and keep an ecosystem legible to itself.",
    teach:
      "Comprehending extended high-school literary nonfiction requires holding multiple layers in mind at once: narrative scene-setting, specialized disciplinary vocabulary, empirical comparison, and reflective argument. In 'The Cartographer of Sound', Dr. Osei's pre-dawn fieldwork is not decorative color—it physically demonstrates how living species partition sound frequencies ('biophony'). The 1968 archival tape comparison introduces historical change by showing how engine noise ('anthropophony') crowds out lower-frequency birds like bitterns. Only by integrating the field scene, the technical terms, the 1968 baseline, and Osei's closing reflection can a reader grasp her full thesis: habitat conservation must protect acoustic space alongside physical land.",
    guided: {
      prompt: "Across the entire essay 'The Cartographer of Sound', how does the comparison with 1968 reel-to-reel tapes advance Dr. Osei's overarching point?",
      choices: [
        "It demonstrates that older magnetic tape reels captured cleaner marsh audio than digital spectrographs",
        "It provides historical proof that growing engine noise has displaced species from low frequencies",
        "It argues that highway engineers should route interstate traffic through marshes so birds adapt sooner",
      ],
      correct: 1,
      hint: "Connect what filled the bottom frequencies in 1968 with what fills them in Osei's modern recording, then link that shift to her closing claim.",
    },
    practice: {
      prompt: "How does the technical detail about tree frogs at three kilohertz and marsh wrens just above them clarify Osei's closing phrase 'keep an ecosystem legible to itself'?",
      choices: [
        "It shows species rely on clear frequency lanes to communicate without masking one another's calls",
        "It proves that tree frogs and marsh wrens migrate inland whenever biologists deploy field microphones",
        "It implies that wetland songbirds can interpret printed spectrograph readouts on portable lab monitors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural element from 'The Cartographer of Sound' to its contribution to the whole literary nonfiction piece.",
      pairs: [
        ["Pre-dawn arrival at 4:40 a.m. before interstate traffic", "Grounds abstract acoustic concepts in an immediate sensory scene"],
        ["Spectrograph bands of tree frogs and marsh wrens (biophony)", "Explains how living organisms share frequency space cooperatively"],
        ["Contrast between 1968 tapes and current engine rumble (anthropophony)", "Documents measurable ecological loss across half a century"],
        ["Closing reflection on defending quiet bandwidth", "Synthesizes evidence into an expanded vision of conservation"],
      ],
    },
    check: {
      prompt: "Which statement synthesizes the whole essay most accurately using evidence from both the opening field scene and the closing reflection?",
      choices: [
        "Acoustic researchers visit coastal salt marshes before dawn mainly so chilly air cools their microphones",
        "Fencing wetland acres automatically revives marsh bittern colonies regardless of rising interstate traffic",
        "Because wildlife needs open frequency bands to communicate, conservation must guard quiet as well as land",
      ],
      correct: 2,
    },
    reteach:
      "When reading demanding literary nonfiction at the Grades 9–10 level, resist treating narrative scenes and technical explanations as separate tracks. Pause after each paragraph and ask one linking question: 'What job does this scene, term, or historical benchmark perform for the writer's larger insight?' Mapping how an opening anecdote connects to data, specialized terminology, and a closing takeaway ensures your interpretation rests on the entire piece rather than a single isolated sentence.",
    transfer: {
      setting: "Science humanities book club",
      prompt: "In an extended essay on Arctic ice cores, an author opens with the snap of ancient air bubbles melting in a quiet lab, explains isotope ratios, cites 1850 atmospheric baselines, and concludes that 'ice is a library losing its oldest shelves.' What whole-essay reading is strongest?",
      choices: [
        "The essay functions primarily as an equipment review comparing laboratory freezers at polar universities",
        "The author contends that 1850 weather stations collected purer snow samples than contemporary ice drills",
        "The author pairs lab detail, chemistry, and historical baselines to show melting ice erases climate archives",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student claims that Dr. Osei's essay is mainly an argument against building any paved roads near coastal towns. Which whole-text response refines that reading using details from the entire passage?",
      choices: [
        "The essay actually welcomes highway noise as a helpful reference signal for calibrating 1968 tape archives",
        "Using spectrographs and 1968 tapes, the essay urges managing noise intrusion into vital wildlife frequencies",
        "The essay establishes that marsh wrens vanished entirely from North American coastal estuaries after 1968",
      ],
      correct: 1,
      rubric: {
        what: "comprehending extended Grades 9-10 literary nonfiction by integrating narrative, technical, and reflective details across the whole text",
        notYet: "Summarizes only an isolated opening detail or misstates the essay's scope without connecting technical terms and closing reflections.",
        partly: "Accurately recalls key scientific terms and the 1968 comparison but stops short of explaining how they unify the author's overarching claim.",
        yes: "Synthesizes narrative context, specialized concepts, historical benchmarks, and closing analysis to defend a thorough whole-text reading.",
      },
    },
  },

  "ccss.ela.ri.9-10.2": {
    materials: "central-idea evolution tracker (Opening Angle / Turning Detail / Refined Central Idea / Objective Summary Checklist) and an agriculture essay",
    stimulus:
      "Why Seed Vaults Alone Cannot Safeguard Agricultural Diversity\nCarved deep inside Arctic permafrost, the Svalbard Global Seed Vault stores over a million crop samples as an insurance policy against war or blight. Because its frozen chambers protect rare barley, wheat, and lentil varieties at minus eighteen degrees Celsius, early media coverage often portrayed the vault as a permanent cure-all for global food security.\nYet botanists point out a quiet limitation: frozen seeds stay locked in the climate of the year they were harvested. Meanwhile, crop pests mutate, rainfall patterns shift, and growing seasons warm each decade. Without smallholders planting, crossbreeding, and selecting resilient heritage lines in open fields every year, stored seeds risk emerging into an environment they can no longer survive.\nConsequently, agricultural scientists view deep-freeze vaults and living community seed networks as interdependent partners. Permafrost storage preserves a genetic backup against sudden catastrophe, while continuous field cultivation keeps crop diversity evolving alongside a changing planet.",
    teach:
      "Determining a central idea in high-school nonfiction requires tracking how an author builds and refines a point across paragraphs rather than grabbing the first sentence as the whole message. Paragraph 1 introduces the Svalbard vault's real strength as a frozen backup—and notes the popular misconception that it is a solo cure-all. Paragraph 2 introduces a critical complication: static frozen seeds cannot co-evolve with shifting pests and climate. Paragraph 3 synthesizes both strands into the refined central idea: cold storage and active field farming are necessary partners, not substitutes. An objective summary captures that entire arc accurately while omitting personal opinions or judgmental commentary.",
    guided: {
      prompt: "How does paragraph 2 reshape the initial portrait of the Svalbard Global Seed Vault introduced in paragraph 1?",
      choices: [
        "It argues that Arctic permafrost temperatures are too unstable to preserve barley or lentil collections safely",
        "It shifts the discussion away from global farming to criticize how newspapers report on Arctic engineering",
        "It qualifies the vault's 'cure-all' image by noting frozen seeds cannot adapt to evolving pests and climates",
      ],
      correct: 2,
      hint: "Look at the contrast signaled by 'Yet' at the start of paragraph 2 and note what happens to frozen seeds while environments change.",
    },
    practice: {
      prompt: "Which statement best captures the refined central idea developed across all three paragraphs of the seed-vault passage?",
      choices: [
        "Community farmers should close deep-freeze seed vaults because frozen samples lose viability within one year",
        "Protecting crop diversity requires pairing frozen backup vaults with active field cultivation that keeps adapting",
        "The Svalbard Global Seed Vault has solved global food security by freezing over one million grain varieties",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each textual element from the seed-vault essay to how it shapes the central idea or tests summary objectivity.",
      pairs: [
        ["Paragraph 1: permafrost backup + 'cure-all' media portrait", "Establishes the vault's value and the partial view the essay will qualify"],
        ["Paragraph 2: frozen seeds vs. mutating pests and warming seasons", "Introduces the key biological constraint that refines the claim"],
        ["Paragraph 3: vaults and community seed networks as partners", "Articulates the balanced central idea integrating both systems"],
        ["Adding 'Politicians foolishly ignore farmers' to a summary", "Opinionated editorializing that violates objective summarizing"],
      ],
    },
    check: {
      prompt: "Which brief summary of the passage stays completely objective while reflecting how the author refines the central idea?",
      choices: [
        "The passage explains that frozen vaults back up crops against crisis, but active field farming is also vital for adaptation.",
        "The author rightly scolds short-sighted journalists for praising Svalbard and proves that frozen seed banks are a costly error.",
        "Carved into Arctic permafrost at minus eighteen degrees Celsius, the Svalbard vault holds over a million barley and wheat varieties.",
      ],
      correct: 0,
    },
    reteach:
      "To condense a complex nonfiction essay without flattening its nuance or injecting bias, follow a three-beat map: Start (what opening idea or common assumption does the author set on the table?), Pivot (what evidence or constraint complicates or qualifies that starting point?), and Synthesis (what refined central claim brings both halves together?). Then audit your summary for opinion words—like 'foolishly,' 'clearly the best,' or 'should immediately'—and replace them with neutral reporting verbs such as 'explains,' 'contrasts,' and 'concludes.'",
    transfer: {
      setting: "Library research abstract",
      prompt: "An urban-forestry article notes that planting young street trees cools neighborhoods, adds that half of saplings die within five years without summer watering budgets, and concludes that canopy gains depend equally on planting and multi-year maintenance. Which objective abstract fits best?",
      choices: [
        "The article reports that cooling neighborhoods through urban trees requires funding multi-year care alongside planting.",
        "The article blasts municipal leaders for carelessly wasting public funds on saplings that inevitably wither within five years.",
        "The article ranks the exact broadleaf species that shade residential sidewalks fastest during August afternoon heat waves.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate summarizes the seed-vault passage as: 'Svalbard's frozen vault is impressive, yet it is completely useless because climate change ruins old seeds.' Which revision corrects both the factual distortion and the subjective tone?",
      choices: [
        "Svalbard's vault stands as humanity's finest agricultural achievement, even though reporters sometimes inflate its storage count.",
        "Smallholders in warm regions consistently grow hardier lentils than agronomists studying minus-eighteen-degree Arctic chambers.",
        "The essay shows frozen vaults offer vital emergency backup, yet must partner with field farming so crops keep evolving.",
      ],
      correct: 2,
      rubric: {
        what: "determining a central idea, tracing how details refine it across sections, and producing an objective summary",
        notYet: "Copies only the opening paragraph's focus or injects personal judgment that exaggerates or distorts the author's balanced claim.",
        partly: "Identifies the overall topic and stays mostly neutral but overlooks how a middle complication reshapes the final central idea.",
        yes: "Tracks how specific details qualify and refine the central idea from start to finish and condenses the text accurately without opinion.",
      },
    },
  },

  "ccss.ela.ri.9-10.3": {
    materials: "sequence-and-connection flowchart cards (Trigger / Technical Pivot / Institutional Reuse / Modern Outcome) and a history-of-technology reading",
    stimulus:
      "From Telegraph Cables to Deep-Sea Ocean Observatories\nWhen the first transatlantic telegraph cable snapped in 1858, engineers realized they knew almost nothing about the topography of the ocean floor. Forced to survey safer paths for future lines, British and American ships began dropping weighted sounding reels across the Atlantic, inadvertently discovering the towering Mid-Atlantic Ridge. A century later, Cold War naval agencies strung miles of armored hydrophone cables across those same mapped basins to track distant submarines. After declassification in the 1990s, oceanographers repurposed both the seafloor routes and the listening technology into permanent cabled observatories—real-time sensor networks that now monitor undersea earthquakes, hydrothermal vents, and seasonal blue-whale migrations.",
    teach:
      "Analyzing how an author unfolds an explanation means looking past a simple timeline to see why the writer ordered each step and how one stage enables the next. Notice the causal chain linking four eras in 'From Telegraph Cables to Deep-Sea Ocean Observatories': the 1858 cable failure creates an urgent knowledge gap; that gap motivates systematic bathymetric mapping; those mapped corridors later guide Cold War hydrophone deployment; and the 1990s declassification transforms military listening arrays into civilian science observatories. Each transition ('Forced to survey', 'A century later', 'across those same mapped basins', 'After declassification') explicitly stitches one historical event onto the foundation built by the previous step.",
    guided: {
      prompt: "Why does the author open an essay about modern ocean observatories with the snapping of the 1858 transatlantic telegraph cable?",
      choices: [
        "It identifies the failure that sparked seafloor mapping, the foundation for every later network",
        "It criticizes nineteenth-century telegraph crews for ignoring blue-whale migrations while laying copper lines",
        "It warns that undersea earthquakes have snapped deep-ocean research cables repeatedly since the 1990s",
      ],
      correct: 0,
      hint: "Trace what the 1858 failure forced engineers to discover and how that discovery gets reused a century later.",
    },
    practice: {
      prompt: "How does the author connect Cold War naval hydrophones to modern marine science without making the shift feel abrupt?",
      choices: [
        "By arguing that migrating whales disrupted submarine tracking until civilian oceanographers removed the cables",
        "By showing 1990s declassification let scientists repurpose naval corridors and acoustic gear for research",
        "By comparing nineteenth-century weighted sounding reels against modern orbital radar satellites above the sea",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each developmental stage in the ocean-observatory passage to the logical link connecting it to the rest of the explanation.",
      pairs: [
        ["1858 telegraph cable snaps", "Catalyzing problem exposing ignorance of seafloor terrain"],
        ["Weighted sounding surveys reveal Mid-Atlantic Ridge", "Unintended discovery providing the first deep-ocean maps"],
        ["Cold War hydrophones laid along mapped basins", "Military expansion applying earlier bathymetric knowledge"],
        ["1990s declassification into cabled observatories", "Civilian repurposing converting defense gear into live earth science"],
      ],
    },
    check: {
      prompt: "What logical bridge would disappear if an editor deleted the phrase 'across those same mapped basins' from the third sentence?",
      choices: [
        "Readers would lose track of which historical century followed the 1858 transatlantic telegraph cable break",
        "Readers would mistakenly assume that hydrothermal vents form only along shallow coastal beaches and harbors",
        "Readers would miss how nineteenth-century telegraph surveys directly guided Cold War cable placement",
      ],
      correct: 2,
    },
    reteach:
      "Strong explanatory writers rarely pile up disconnected dates; they engineer a bridge between every link in the chain. To map how an author introduces, develops, and connects events, draw arrows between sentences and label each arrow with a connector verb: 'triggers,' 'reveals,' 'enables,' 'complicates,' or 'repurposes.' Checking transition phrases like 'Forced to,' 'along those same,' and 'After' shows exactly how each stage prepares the reader to understand the next.",
    transfer: {
      setting: "Engineering museum exhibit plaque",
      prompt: "An exhibit traces medical imaging from 1895 glass-tube X-ray shadows, to 1970s rotating CT scanners combining multiple angles by computer, to modern 3D surgical guides. Which transitional framing best connects stage 1 to stage 2?",
      choices: [
        "Because flat X-rays overlapped bones and tissue, rotating CT beams used computers to map clear slices.",
        "Although glass tubes originated in Germany in 1895, hospital architects favored wider corridors for modern suites.",
        "Rotating CT machines instantly rendered every conventional dental and orthopedic X-ray obsolete worldwide.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this historical process note: 'Railroad companies struggled with conflicting town noon times in the 1870s. To prevent scheduling collisions, rail executives adopted four standardized time zones in 1883—a private timetable system that Congress later codified into federal law in 1918.' How does the author connect these three events?",
      choices: [
        "As three separate inventions showing how watchmakers steadily refined brass springs over fifty years",
        "As a problem-solution-codification chain where rail hazards led to standards later enacted into law",
        "As an institutional clash proving federal lawmakers rejected private railroad schedules for solar noon",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how an author orders, introduces, develops, and connects a sequence of ideas or events in informational text",
        notYet: "Lists events in isolation without explaining how earlier developments trigger, enable, or reshape later steps.",
        partly: "Identifies the chronological order accurately but gives only a general link without naming the causal or conceptual bridge.",
        yes: "Maps the precise causal, problem-solution, or repurposing connections linking each stage and transition across the full explanation.",
      },
    },
  },

  "ccss.ela.ri.9-10.4": {
    materials: "lexical-cluster highlighters (Confinement Diction / Technical Hydrology Terms / Renewal Verbs), tone-arc strip, and an environmental essay",
    stimulus:
      "The Concrete River: Reclaiming the Los Angeles Channel\nAfter catastrophic 1938 floods, army engineers encased fifty-one miles of the Los Angeles River inside an armored concrete trough. Entombed beneath gray embankments and barricaded by chain-link fences, the waterway was treated less like a living floodplain than a choked storm drain built to flush rainwater out to sea. Today, hydrologists and community coalitions are rethinking that hard shell: by widening soft-bottom stretches, carving off-channel percolation basins, and restoring native willow stands along the riparian corridor, planners hope to unspool the river's natural bends and let groundwater breathe back into parched aquifers.",
    teach:
      "In high-school informational prose, individual words gain force when they travel in clusters that steer meaning and tone simultaneously. Look at how 'The Concrete River' operates across three distinct lexical layers: first, a cluster of harsh confinement words—'encased,' 'armored,' 'entombed,' 'barricaded,' 'choked'—establishes a somber, almost claustrophobic tone portraying mid-century engineering as imprisonment; second, technical terms—'floodplain,' 'percolation basins,' 'riparian corridor,' 'aquifers'—ground the piece in hydrological credibility; and third, kinetic renewal verbs—'unspool' and 'breathe'—pivot the tone toward measured ecological optimism. Tracking word clusters reveals how diction shapes attitude even inside factual reporting.",
    guided: {
      prompt: "What cumulative impact do the words 'encased,' 'entombed,' 'barricaded,' and 'choked' have on the passage's first half?",
      choices: [
        "They form a neutral engineering specification describing how thick concrete walls resist summer cracking",
        "They build harsh confinement imagery framing the 1938 channelization as burying a living river",
        "They create a lighthearted tone suggesting residents adopted the dry concrete channel as a skate park",
      ],
      correct: 1,
      hint: "Notice what shared image connects 'entombed,' 'barricaded,' and 'choked'—how do those words make a reader feel about the concrete channel?",
    },
    practice: {
      prompt: "In the third sentence, what does the technical term 'riparian corridor' refer to, and why does the author pair it with figurative verbs like 'unspool' and 'breathe'?",
      choices: [
        "It names an elevated highway crossing the channel, paired with 'breathe' to suggest easing commuter traffic",
        "It names an underground steel culvert, paired with 'unspool' to describe pulling miles of electrical cable",
        "It names the vegetated riverbank zone, paired with organic verbs to fuse scientific rigor with hope",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each word or phrase from 'The Concrete River' into the lexical cluster through which it shapes meaning and tone.",
      pairs: [
        ["'armored concrete trough' and 'entombed'", "Confinement cluster establishing a stark, critical tone"],
        ["'barricaded' and 'choked storm drain'", "Restriction imagery emphasizing severed ecological life"],
        ["'percolation basins' and 'riparian corridor'", "Technical hydrology diction establishing scientific authority"],
        ["'unspool the river's natural bends' and 'breathe'", "Restorative figurative verbs pivoting toward cautious hope"],
      ],
    },
    check: {
      prompt: "How does the author's tone shift between the opening description of the 1938 concrete channel and the final sentence about restoring native willows?",
      choices: [
        "From somber critique of rigid containment to measured, pragmatic hope for restoration",
        "From enthusiastic admiration for flood engineering to bitter hostility toward neighborhood coalitions",
        "From sarcastic humor about rainfall totals to dry legal detachment across the closing hydrology plan",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing diction in nonfiction, stop zooming in on one word at a time—group related words into clusters and look at what they do together. Underline figurative or emotionally charged words in one color and discipline-specific technical terms in another. Ask two questions: What shared mood does the figurative cluster project (alarm, reverence, confinement, renewal)? And how does placing technical terminology beside it keep the author's voice authoritative rather than purely emotional? That two-layer lens unlocks RI.9-10.4 cleanly.",
    transfer: {
      setting: "Environmental impact editorial",
      prompt: "An editorial about retired coal mines shifts from describing 'scarred ridges,' 'leached tailings,' and 'hollowed valleys' in paragraph 1 to 'mycorrhizal fungi,' 'stabilized topsoil,' and 'stitched meadows' in paragraph 2. What cumulative effect does this shift create?",
      choices: [
        "It argues that fungal studies have failed to establish native grasses anywhere near retired coal sites",
        "It pivots from stark ecological damage to grounded recovery by pairing soil science with healing imagery",
        "It replaces clear geological terminology with vague metaphors that conceal what land planners propose",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this urban-transit essay excerpt: 'Decades of widening arterial roads carved jagged moats between historic blocks, severing pedestrian footpaths. Installing raised crosswalks and shade plazas begins to mend that civic fabric while calming peak-hour throughput.' How do the word clusters work together?",
      choices: [
        "The opening words praise highway expansion as bold design while the closing lines reject shade plazas",
        "Every term in the excerpt belongs to neutral traffic-engineering jargon carrying zero tonal attitude",
        "Division imagery ('jagged moats,' 'severing') critiques barriers, while 'mend' and 'throughput' blend hope with rigor",
      ],
      correct: 2,
      rubric: {
        what: "determining figurative, connotative, and technical meanings and analyzing the cumulative impact of word clusters on tone",
        notYet: "Defines a single word in isolation without tracking how neighboring diction clusters build or pivot the passage's tone.",
        partly: "Identifies either the emotional tone or technical vocabulary accurately but does not explain how the two layers interact.",
        yes: "Decodes figurative, connotative, and technical terms precisely and explains how cumulative lexical clusters steer meaning and tone.",
      },
    },
  },

  "ccss.ela.ri.9-10.5": {
    materials: "paragraph-role mapping cards (Anecdotal Hook / Core Thesis / Strategic Counterargument / Broadened Reframe) and a numbered civic commentary",
    stimulus:
      "Should Public Libraries Lend Tools Alongside Books?\n[1] Last winter, Maya Chen borrowed a thermal-imaging camera from her neighborhood library, spotted three unsealed draft gaps around her apartment windows, and trimmed forty dollars from her January heating bill—without buying a two-hundred-dollar gadget she would use once.\n[2] Stories like hers explain why dozens of municipal library systems now maintain 'libraries of things' stocked with torque wrenches, sewing machines, and soil meters. Far from distracting from literacy, shared equipment extends a library's founding mission: pooling community resources so household income does not dictate who can learn, repair, or build.\n[3] Skeptics fairly note that power tools require inspection benches, replacement blades, and clear liability waivers that paperbacks never demand. Yet pilot branches in Sacramento and Minneapolis have kept damage rates under two percent by pairing brief orientation checklists with modest late fees and local hardware donations.\n[4] Seen through that lens, lending a miter saw alongside a carpentry manual is not mission drift; it updates civic infrastructure for an economy where practical tools are increasingly expensive to own alone.",
    teach:
      "Every strong paragraph or pivot sentence in an informational argument performs a deliberate structural job to develop and refine the writer's claim. In 'Should Public Libraries Lend Tools Alongside Books?', paragraph 1 does not state the thesis yet—it deploys a concrete human anecdote to make shared utility tangible before any abstract policy debate begins. Paragraph 2 widens from Maya's experience to state the core claim linking tool-lending to equity. Paragraph 3 strengthens credibility by naming fair objections (maintenance, liability) and answering them with pilot-program data ('under two percent'). Finally, paragraph 4 reframes the debate from 'distraction' to 'updated civic infrastructure,' refining the thesis at a higher conceptual altitude.",
    guided: {
      prompt: "What structural job does paragraph 3 perform in developing the author's case for municipal tool-lending libraries?",
      choices: [
        "It retreats from the essay's thesis by conceding that power tools are too risky for public branches",
        "It repeats Maya Chen's apartment heating story using more formal administrative library terminology",
        "It anticipates realistic maintenance objections and counters them with pilot damage-rate data",
      ],
      correct: 2,
      hint: "Look at how paragraph 3 opens with 'Skeptics fairly note' and then pivots with 'Yet pilot branches.'",
    },
    practice: {
      prompt: "Within paragraph 2, how does the second sentence ('Far from distracting from literacy, shared equipment extends a library's founding mission') refine the claim introduced in the first sentence?",
      choices: [
        "It anchors tool lending in a civic equity principle rather than presenting it as a passing novelty",
        "It narrows the claim to propose lending workshop equipment exclusively to licensed carpenters",
        "It predicts that public branches will gradually remove printed books to store extra torque wrenches",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each numbered paragraph of the library commentary to its specific structural function in advancing the writer's argument.",
      pairs: [
        ["Paragraph 1 (Maya Chen's thermal camera)", "Concrete anecdote illustrating practical household impact"],
        ["Paragraph 2 (founding mission of pooled resources)", "Thesis statement grounding the trend in civic equity"],
        ["Paragraph 3 (skeptics' maintenance concerns + pilot data)", "Concession and empirical rebuttal strengthening credibility"],
        ["Paragraph 4 (updating civic infrastructure)", "Conceptual reframe elevating the claim beyond 'mission drift'"],
      ],
    },
    check: {
      prompt: "Why does placing Maya Chen's story in paragraph 1 rather than opening immediately with paragraph 3's liability debate make the essay's structure more effective?",
      choices: [
        "Because municipal voters already distrust pilot library branches in Sacramento and Minneapolis",
        "Because showing a tangible household benefit first builds interest before weighing logistics",
        "Because editorial house rules prohibit referencing apartment heating costs after paragraph 1",
      ],
      correct: 1,
    },
    reteach:
      "When analyzing text structure in RI.9-10.5, separate what a paragraph says (its content) from what a paragraph does (its architectural job). Ask what would collapse if you pulled that sentence or section out: Would the thesis lose its human anchor? Would an obvious counterargument go unanswered? Would a key definition or qualification vanish? Naming functional roles—illustrates, defines, qualifies, concedes, rebuts, synthesizes—lets you explain exactly how parts refine the whole.",
    transfer: {
      setting: "Newspaper op-ed workshop",
      prompt: "In an op-ed favoring later high-school start times, the author inserts a brief paragraph acknowledging bus-schedule costs and afternoon athletics before showing how two districts staggered routes without cutting sports. What structural role does that section play?",
      choices: [
        "It adds an unrelated digression about district bus routing solely to extend the column length",
        "It replaces the author's sleep-health thesis with a proposal for shorter varsity sports seasons",
        "It addresses predictable practical objections by pairing cost awareness with workable models",
      ],
      correct: 2,
    },
    show: {
      prompt: "Examine the closing sentence of the library essay: 'Seen through that lens, lending a miter saw alongside a carpentry manual is not mission drift; it updates civic infrastructure.' How does this single sentence refine the author's overall argument?",
      choices: [
        "It synthesizes earlier evidence to reframe tool lending as modernized public infrastructure",
        "It introduces fresh survey statistics from Minneapolis branches that were missing from paragraph 3",
        "It softens paragraph 2's thesis by advising readers to buy carpentry manuals at hardware stores",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how specific sentences, paragraphs, or sections develop, qualify, and refine an author's claims",
        notYet: "Restates surface facts inside a paragraph without identifying the structural job that paragraph performs for the overall argument.",
        partly: "Identifies a paragraph's broad role such as 'hook' or 'counterargument' but leaves vague how it refines or strengthens the thesis.",
        yes: "Pinpoints the exact architectural function of sentences and sections and explains how their placement advances and refines the author's case.",
      },
    },
  },

  "ccss.ela.ri.9-10.6": {
    materials: "rhetorical-triangle analysis board (Speaker / Audience / Purpose / Appeals & Devices), speech transcript, and device-tag cards",
    stimulus:
      "Address to the Harbor Revitalization Commission — Remarks by Captain Daria Kowalski, Marine Trades Instructor\nCommissioners, for twenty-two years I have taught high-school apprentices to weld aluminum hulls and overhaul marine diesels on Pier 6. Every speaker tonight agrees that families deserve sunlit walking paths along our waterfront. Yet if redevelopment prices out working boatyards, we trade living craft for a postcard backdrop. We need piers where welders earn union wages; we need piers where teenagers learn hydraulics beside veteran mechanics; we need piers where ferries and research boats can still be repaired after a storm. Who benefits from a sparkling promenade if the city must tow its own rescue vessels sixty miles away for a rudder weld?",
    teach:
      "To analyze point of view and rhetoric at the Grades 9–10 level, examine who is speaking, what outcome they seek from a specific audience, and how each rhetorical device steers that audience's judgment. Captain Kowalski speaks as a veteran marine-trades educator addressing city commissioners—her opening twenty-two-year credential establishes practical ethos. Next, she offers a strategic concession ('Every speaker tonight agrees that families deserve sunlit walking paths') so commissioners hear her as reasonable rather than anti-park. Then she sharpens her stance with antithesis ('living craft' versus 'postcard backdrop'), builds rhythmic urgency through anaphora ('We need piers where'), and seals the case with a pointed rhetorical question exposing the civic risk to emergency rescue vessels.",
    guided: {
      prompt: "Why does Captain Kowalski begin by acknowledging that 'families deserve sunlit walking paths along our waterfront' before criticizing current redevelopment plans?",
      choices: [
        "She builds common ground through concession, showing she favors balance rather than opposing parks",
        "She intends to pledge that marine-trades apprentices will volunteer to pave the walking paths personally",
        "She hopes to downplay her own background on Pier 6 so commissioners regard her as a waterfront visitor",
      ],
      correct: 0,
      hint: "Consider how conceding a point the audience already values affects a speaker's credibility before presenting a contrasting warning.",
    },
    practice: {
      prompt: "How does the anaphora—repeating 'we need piers where' across three parallel clauses—advance Kowalski's rhetorical purpose?",
      choices: [
        "It signals private doubt over whether local teenagers still enroll in marine welding apprenticeships",
        "It proves that Pier 6 lacks enough physical dock frontage to service ferries and research vessels together",
        "It builds urgency while stacking economic, educational, and storm-repair reasons for working piers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each rhetorical move in Captain Kowalski's harbor speech to the strategy it employs and its effect on the commission.",
      pairs: [
        ["'for twenty-two years I have taught apprentices on Pier 6'", "Ethos establishing firsthand local authority and expertise"],
        ["'trade living craft for a postcard backdrop'", "Antithesis contrasting durable work against surface scenery"],
        ["Repeating 'We need piers where' across three clauses", "Anaphora layering civic, educational, and economic stakes"],
        ["Closing question on towing rescue vessels sixty miles", "Rhetorical question highlighting a concrete public-safety risk"],
      ],
    },
    check: {
      prompt: "What does the closing rhetorical question about towing city rescue vessels sixty miles accomplish that a purely emotional plea about nostalgia would not?",
      choices: [
        "It calculates that waterfront promenades cost exactly sixty times more than marine diesel workshops",
        "It shifts the argument to public safety and municipal duty—priorities commissioners must uphold",
        "It prompts commissioners to suspend public comment for an immediate floor vote on ferry ticket fares",
      ],
      correct: 1,
    },
    reteach:
      "Spotting a rhetorical device by name is only half the work; high-school rhetorical analysis always answers the 'so what?' question for the speaker's actual audience. Use the three-step lens: (1) Point of View & Purpose—what stake does the speaker hold, and what decision do they want the audience to make? (2) Device—what specific move appears on the page (ethos, concession, antithesis, anaphora, rhetorical question)? (3) Audience Effect—how does that exact phrasing nudge these listeners to reconsider their priorities?",
    transfer: {
      setting: "Student senate floor debate",
      prompt: "Arguing to keep the campus darkroom open, a photography senior tells budget officers: 'Digital tablets serve every department well—yet cutting the darkroom trades tactile craft for disposable filters. Will our arts magnet truly thrive when students can click presets but never measure light by hand?' Which rhetorical moves work together here?",
      choices: [
        "Statistical budget projections paired with formal legal citations from district curriculum statutes",
        "Concession, antithesis ('tactile craft' vs. 'disposable filters'), and a pointed rhetorical question",
        "Personal attacks questioning whether student budget officers have ever visited a photography exhibit",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which analytical statement best explains Captain Kowalski's point of view and how her rhetoric advances it before the Harbor Revitalization Commission?",
      choices: [
        "As a marine educator urging mixed-use docks, she pairs ethos, concession, anaphora, and a safety question to show boatyards serve the whole city.",
        "As an opponent of all waterfront recreation, she relies exclusively on hostile accusations to press commissioners into canceling public parks entirely.",
        "As a neutral urban historian outlining coastal zoning rules, she avoids persuasive phrasing so commissioners can vote without rhetorical pressure.",
      ],
      correct: 0,
      rubric: {
        what: "determining an author's point of view and purpose and analyzing how rhetorical appeals and devices advance that perspective",
        notYet: "Names a general topic or labels a single device without connecting the speaker's stance to how the rhetoric influences the intended audience.",
        partly: "Identifies the speaker's point of view and one rhetorical device accurately, needing deeper explanation of how multiple moves work together.",
        yes: "Clearly defines the author's perspective and purpose and analyzes precisely how ethos, concession, figurative contrast, and syntax move the audience.",
      },
    },
  },

  "ccss.ela.ri.9-10.7": {
    materials: "medium-comparison matrix (Print Journal vs. Documentary Segment: Emphasized Details / Omitted Details / Audience Effect) and paired Dust Bowl sources",
    stimulus:
      "Paired Accounts: The 1935 Great Plains Shelterbelt Project\nAccount A — Agricultural History Journal (Print Excerpt): Between 1935 and 1942, the Prairie States Forestry Project planted roughly 220 million drought-tolerant trees—including bur oak, Osage orange, and eastern red cedar—across 18,600 miles of windbreak strips from North Dakota to Texas. Federal ledger tables document an average cost of $14 million and show a 35 to 60 percent reduction in downwind soil loss where mature shelterbelts stood.\nAccount B — Documentary Film Segment Breakdown ('Roots Against the Wind'): Opens on archival sepia film of wind scouring bare wooden porch steps while a crackling 1935 radio bulletin warns of black blizzards. A ninety-year-old Kansan's voice trembles as he recalls carrying galvanized water buckets alongside his sisters to keep waist-high cottonwood saplings alive during 104-degree summers. The sequence closes with a slow drone sweep across emerald lines of tall windbreaks framing golden wheat fields today.",
    teach:
      "When two different mediums cover the exact same historical subject, each medium's built-in strengths determine which details move into the spotlight and which fade into the background. Account A, a print history journal, excels at precision, scale, and verification: it emphasizes exact multi-year dates, species lists, total tree counts, federal budgets, and erosion-reduction percentages—while omitting sensory atmosphere and individual emotion. Account B, an audiovisual documentary, cannot easily hold dense budget tables on screen, so it emphasizes lived human endurance through weathered voice narration, crackling period audio, sepia dust footage, and a visual before-and-after contrast from bleak 1935 porches to sweeping green windbreaks today. Comparing both mediums yields a fuller understanding than either delivers alone.",
    guided: {
      prompt: "Which aspect of the 1935 Shelterbelt Project receives primary emphasis in the print journal (Account A) yet is left out of the documentary breakdown (Account B)?",
      choices: [
        "The sound of crackling 1935 radio storm bulletins warning Kansas families about oncoming dust clouds",
        "Quantified policy scale—220 million trees, $14 million spent, and measured erosion reductions",
        "The lived pride of a ninety-year-old resident remembering siblings watering young saplings in heat",
      ],
      correct: 1,
      hint: "Compare the verifiable numbers and policy scope in Account A against the sensory storytelling choices in Account B.",
    },
    practice: {
      prompt: "What unique insight does the documentary's audiovisual pairing—shifting from sepia dust footage and a trembling voice to a sweeping green drone shot—convey that Account A's tables cannot capture as vividly?",
      choices: [
        "The emotional endurance of 1930s drought alongside a sweeping visual contrast with green windbreaks today",
        "The exact botanical names of drought-tolerant oak and cedar species planted from North Dakota to Texas",
        "The precise federal appropriation line items authorized by Congress between 1935 and 1942",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Assign each emphasized detail or editorial choice to the print journal account, the audiovisual documentary segment, or both accounts.",
      pairs: [
        ["Federal cost ($14 million) and 35–60% erosion reduction", "Emphasized in the print historical journal (Account A)"],
        ["Crackling 1935 radio audio and sepia porch footage", "Emphasized in the audiovisual documentary (Account B)"],
        ["Family labor hauling galvanized water buckets in 104°F heat", "Emphasized in the audiovisual documentary (Account B)"],
        ["Long-term ecological persistence of Great Plains windbreaks", "Shared across both print and audiovisual accounts"],
      ],
    },
    check: {
      prompt: "Suppose a high-school student relied ONLY on Account B (the documentary segment) to write a policy report evaluating whether the federal government should fund modern windbreak grants. What key limitation would weaken that report?",
      choices: [
        "Account B leaves viewers uncertain whether any windbreak saplings survived past the summer of 1935",
        "Account B depicts Kansas farm families as broadly opposed to planting shelterbelts along their acres",
        "Account B delivers vivid testimony and imagery yet omits total costs, acreage, and erosion data",
      ],
      correct: 2,
    },
    reteach:
      "Every medium filters reality through its own tools—print excels at dense tables, citations, dates, and exact comparisons, while video, audio, and photography excel at vocal emotion, pacing, spatial scale, and sensory immersion. When comparing two accounts of the same topic, avoid declaring one medium simply 'better.' Instead ask three parallel questions: What details does Medium A foreground? What details does Medium B foreground? And what crucial context would a citizen miss by consulting only one of the two?",
    transfer: {
      setting: "Media literacy seminar",
      prompt: "Compare a printed wildfire-recovery audit (detailing grant formulas, culvert diameters, and rebuild timelines) with a five-minute radio feature (recording chainsaws, residents' voices sorting charred heirlooms, and community potluck chatter). What comparative conclusion is sharpest?",
      choices: [
        "The radio feature demonstrates that the printed audit's culvert measurements and timelines are inaccurate",
        "Both accounts highlight identical engineering metrics because radio producers read city spreadsheets verbatim",
        "The print audit details funding and engineering scope, whereas the radio piece conveys grief and solidarity",
      ],
      correct: 2,
    },
    show: {
      prompt: "A researcher wants to explain BOTH the measurable policy effectiveness and the lived human sacrifice of the 1935 Shelterbelt Project. Which synthesis best explains how Accounts A and B complement each other?",
      choices: [
        "Draw on Account A solely for dramatic storm audio and Account B solely for documenting federal appropriations",
        "Pair Account A's budgets and erosion data with Account B's personal testimony and visual transformation",
        "Discard Account A in favor of Account B because eyewitness recollections automatically verify federal ledgers",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how print and audiovisual accounts of the same subject emphasize or omit distinct details to shape audience understanding",
        notYet: "Summarizes only one account or claims one medium is more truthful without examining which details each medium foregrounds or leaves out.",
        partly: "Notes surface format differences (words vs. video) but does not connect specific emphasized or omitted details to what each account achieves.",
        yes: "Systematically compares emphasized and omitted details across mediums and explains how combining print and audiovisual evidence deepens understanding.",
      },
    },
  },

  // =========================================================================
  // ARGUMENT VERIFICATION & SEMINAL U.S. DOCUMENTS (2 skills)
  // =========================================================================

  "ccss.ela.ri.9-10.8.verification": {
    materials: "claim-and-fallacy audit grid (Checkable Claim / Relevant Evidence / Reasoning Flaw), verification checklist cards, and a town opinion letter",
    stimulus:
      "Opinion Letter: Ban Automated Checkout Lanes Statewide\nLast month, I watched two elderly neighbors struggle with a self-checkout barcode scanner at Ridgeview Market, proving that automated kiosks confuse virtually every shopper in our state. Even worse, regional grocery receipts fell six percent in the quarter after Ridgeview installed six kiosks—plain evidence that automated lanes drive customers out of town. Meanwhile, state labor records show that retail cashier shifts across our county dropped 11 percent over three years as self-checkout terminals spread. Lawmakers now face a simple choice: ban every automated register statewide tomorrow, or watch our neighborhoods lose human connection forever.",
    teach:
      "Auditing a persuasive argument requires separating what can be verified against a public record from where the writer's reasoning breaks down. Look closely at this opinion letter: the sentence citing state labor records showing an 11 percent county drop in cashier shifts is a checkable empirical claim relevant to workforce impact. Yet the surrounding argument commits three classic logical fallacies. Drawing a statewide conclusion about 'virtually every shopper' from two neighbors is a hasty generalization; blaming a six-percent regional sales dip on six kiosks without ruling out other factors like roadwork or inflation is a post hoc causal fallacy; and insisting lawmakers must either ban every register tomorrow or lose human connection forever sets up a false dilemma that ignores moderate policies like staffing minimums.",
    guided: {
      prompt: "Which sentence in the opinion letter presents a checkable factual claim supported by relevant public data rather than an unsupported leap?",
      choices: [
        "The opening claim that two neighbors struggling proves automated kiosks confuse every shopper statewide",
        "The closing warning that lawmakers must either ban automated lanes immediately or lose human connection",
        "The report that state labor records show an 11 percent county drop in cashier shifts over three years",
      ],
      correct: 2,
      hint: "Separate a specific statement tied to verifiable state labor records from sweeping generalizations or all-or-nothing warnings.",
    },
    practice: {
      prompt: "Why does the author's reasoning about the six-percent quarterly drop in regional grocery receipts fail the test of valid causal evidence?",
      choices: [
        "Because regional supermarkets are legally prohibited from releasing quarterly sales totals to residents",
        "Because blaming kiosks merely because sales fell afterward commits a post hoc causal fallacy",
        "Because a six-percent retail drop is mathematically smaller than the eleven-percent cashier reduction",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each segment of the automated-checkout letter to the argument-evaluation category that describes it accurately.",
      pairs: [
        ["Two struggling neighbors -> 'confuse virtually every shopper'", "Hasty generalization from an insufficient sample"],
        ["Sales fell after kiosks arrived -> 'kiosks drive customers away'", "Post hoc fallacy mistaking sequence for sole cause"],
        ["'Ban every register tomorrow or lose human connection forever'", "False dilemma erasing moderate regulatory options"],
        ["State labor records showing an 11% three-year cashier shift drop", "Verifiable empirical claim relevant to labor impact"],
      ],
    },
    check: {
      prompt: "Suppose a town committee verifies that state labor records genuinely document an 11 percent decline in county cashier shifts. Why is that single verified statistic still insufficient by itself to prove a total statewide ban is the best policy?",
      choices: [
        "One county staffing figure neither proves statewide trends nor evaluates balanced options like lane minimums",
        "Any opinion column containing one logical fallacy automatically invalidates every official state labor record cited",
        "County employment statistics become unreliable the moment an editorial appears in a community newspaper",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating an argument under RI.9-10.8, run a three-step verification audit instead of judging solely by whether you agree with the conclusion. Step 1: Underline checkable factual claims and separate them from value judgments. Step 2: Test the evidence for relevance and sufficiency—two anecdotes cannot represent an entire state, and a sequence of two events does not prove causation. Step 3: Name specific reasoning shortcuts—hasty generalization, post hoc causation, straw man, ad hominem, or false dilemma—to see precisely where logic overreaches the record.",
    transfer: {
      setting: "School board budget hearing",
      prompt: "A speaker opposing a campus solar project argues: 'Last Tuesday's cloudy afternoon proves solar panels cannot power our school, and anyone supporting the bond simply does not care about art teachers.' Which two fallacies appear in this statement?",
      choices: [
        "Hasty generalization from one afternoon paired with a straw-man claim about supporters' motives",
        "Relevant empirical comparison paired with an accurate summary of municipal bond interest schedules",
        "False analogy comparing rooftop solar arrays to art easels paired with verified county power bills",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this municipal debate excerpt: 'Three downtown commuters received parking citations last week; clearly the transit authority hates small businesses, so voters must abolish all parking meters immediately or watch Main Street board up.' Which evaluation best delineates the argument's flaws?",
      choices: [
        "The speaker supplies sufficient multi-year merchant data to justify removing every meter in the district",
        "The speaker presents sound civic reasoning because parking citations directly measure store profitability",
        "The speaker makes a hasty generalization from three tickets and poses a false dilemma ignoring moderate reforms",
      ],
      correct: 2,
      rubric: {
        what: "delineating claims from reasoning, evaluating evidence relevance and sufficiency, and identifying fallacies in arguments",
        notYet: "Agrees or disagrees with the writer's conclusion personally without separating checkable claims from fallacious leaps.",
        partly: "Spots one exaggeration or weak example accurately but struggles to name how the reasoning flaw weakens validity or sufficiency.",
        yes: "Distinguishes verifiable claims from logical fallacies (hasty generalization, post hoc, false dilemma, straw man) and evaluates evidence sufficiency rigorously.",
      },
    },
  },

  "ccss.ela.ri.9-10.9": {
    materials: "paired seminal-document comparison chart (Historical Context / View of 1776 Ideals / Tone & Purpose / Shared Theme) and annotated 1852/1863 U.S. speech excerpts",
    stimulus:
      "Paired Seminal U.S. Documents\nDocument A — Frederick Douglass, 'What to the Slave Is the Fourth of July?' (Rochester, New York, July 5, 1852, excerpt): 'The signers of the Declaration of Independence were brave men... The principles contained in that instrument are saving principles. Stand by those principles, be true to them on all occasions, in all places, against all foes, and at whatever cost... What, to the American slave, is your 4th of July? I answer: a day that reveals to him, more than all other days in the year, the gross injustice and cruelty to which he is the constant victim.'\nDocument B — Abraham Lincoln, 'Gettysburg Address' (Gettysburg, Pennsylvania, November 19, 1863, excerpt): 'Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal. Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure... that this nation, under God, shall have a new birth of freedom—and that government of the people, by the people, for the people, shall not perish from the earth.'",
    teach:
      "Analyzing seminal U.S. documents side by side reveals how American writers in different historical crises returned to the same founding concepts—liberty, equality, and civic duty—while answering them in sharply distinct rhetorical modes. In 1852, speaking before abolition reached federal policy, Frederick Douglass affirms the Declaration's 'saving principles' specifically to sharpen his blistering indictment of national hypocrisy: celebrating independence while enslaving millions mocks those very ideals. Eleven years later on a Civil War battlefield, Abraham Lincoln invokes the same 1776 'proposition that all men are created equal' not to expose peacetime complacency, but to frame wartime sacrifice as a solemn test requiring 'a new birth of freedom.' Reading both texts together shows how foundational principles function as an ongoing moral standard rather than a finished achievement.",
    guided: {
      prompt: "How do Frederick Douglass (1852) and Abraham Lincoln (1863) similarly draw upon the Declaration of Independence in these paired excerpts?",
      choices: [
        "Both treat 1776 ideals of liberty and equality as enduring moral standards testing the nation",
        "Both argue that the 1776 Declaration should be abandoned because its authors rejected self-government",
        "Both celebrate the United States as having already fulfilled every promise of liberty before 1852",
      ],
      correct: 0,
      hint: "Compare Douglass's 'saving principles' with Lincoln's 'dedicated to the proposition that all men are created equal'—what role does 1776 play in both speeches?",
    },
    practice: {
      prompt: "What crucial difference separates how Douglass and Lincoln deploy the founding promise in response to their distinct historical moments?",
      choices: [
        "Douglass addresses Union soldiers at a battlefield cemetery, while Lincoln addresses an abolitionist society in peacetime",
        "Douglass separates himself ('your 4th') to indict slavery, while Lincoln uses 'our' and 'we' to rally wartime renewal",
        "Douglass concentrates strictly on congressional tax tariffs, while Lincoln avoids mentioning liberty or equality entirely",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Assign each thematic or rhetorical feature to Douglass's 1852 address, Lincoln's 1863 Gettysburg Address, or both seminal U.S. texts.",
      pairs: [
        ["Calls the Declaration's ideals 'saving principles' to expose brutal hypocrisy", "Frederick Douglass (1852)"],
        ["Uses 'your 4th of July' to highlight enslaved Americans' exclusion", "Frederick Douglass (1852)"],
        ["Frames Civil War sacrifice as testing whether a free republic can endure", "Abraham Lincoln (1863)"],
        ["Treats 1776 liberty and equality as an unfinished civic obligation", "Shared theme across both seminal documents"],
      ],
    },
    check: {
      prompt: "Why does Douglass praise the signers' 'saving principles' in the first half of Document A right before delivering his stark condemnation of 'your 4th of July'?",
      choices: [
        "To apologize in advance for questioning whether Independence Day ceremonies should feature parades",
        "To claim that the Declaration of Independence legally abolished slavery across all states in 1776",
        "To judge slavery by his audience's own professed creed so abolition cannot be dismissed as alien",
      ],
      correct: 2,
    },
    reteach:
      "When connecting two seminal U.S. texts, move past simply stating 'both talk about freedom.' Anchor your comparison on three specific axes: (1) Shared Concept—what foundational civic ideal (equality, self-government, consent of the governed, constitutional rights) links both texts? (2) Historical Moment & Audience—what crisis or injustice shapes each speaker's stance? (3) Strategic Treatment—how do pronouns, tone, and structure differ as one writer challenges exclusion and another calls for collective renewal?",
    transfer: {
      setting: "Constitutional studies symposium",
      prompt: "In 1848, Elizabeth Cady Stanton opened the Declaration of Sentiments with 'We hold these truths to be self-evident: that all men and women are created equal,' intentionally echoing Thomas Jefferson's 1776 Declaration of Independence. How does Stanton's move parallel Douglass's strategy in 1852?",
      choices: [
        "Both invoke revered 1776 language to expose exclusion and press the nation to honor its creed",
        "Both reject the phrasing of 1776 completely in favor of older British parliamentary charters",
        "Both limit their civic appeals strictly to military mobilization during active wartime crises",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which synthesis best connects Douglass's 'What to the Slave Is the Fourth of July?' and Lincoln's 'Gettysburg Address' around their shared national issue?",
      choices: [
        "Douglass dismissed American founding charters outright, while Lincoln argued those ideals required no renewed sacrifice.",
        "Both invoke the 1776 creed—Douglass to indict betrayal under slavery, Lincoln to summon a wartime 'new birth of freedom.'",
        "Both speakers concentrate primarily on maritime trade treaties rather than domestic equality or constitutional survival.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how seminal U.S. historical and literary documents address shared civic themes from distinct historical stances",
        notYet: "Summarizes only one historical document or notes a vague topic like 'America' without comparing how each text treats shared founding concepts.",
        partly: "Identifies the shared focus on 1776 liberty and equality accurately but leaves vague how historical context shapes each author's distinct tone and strategy.",
        yes: "Synthesizes shared constitutional and moral themes across seminal U.S. texts while precisely distinguishing each author's audience, context, and rhetorical approach.",
      },
    },
  },

  // =========================================================================
  // LITERATURE ANALYSIS (7 skills)
  // =========================================================================

  "ccss.ela.rl.9-10.10": {
    materials: "close-reading poetry annotation key (Imagery / Speaker Attitude / Shift / Line Citation) and a Grade 9-10 narrative poem",
    stimulus:
      "The Watchmaker's Ledger\nAfter my uncle closed the storefront blind,\nhe left no silver, only twelve glass jars\nof balance wheels and one cloth-bound account\nwhere every repair held a customer's note:\n'June—Mrs. Cho's pocket watch, dropped on stone;\nkeep the bent chime; her father wound it last.'\nAbove his workbench hung the brass regulator,\nits pendulum still at quarter after three.\nI lifted the small key, braced for cold rust,\nexpecting dead springs to snap beneath my thumb.\nInstead, the escapement caught with a soft click—\nnot grand, not loud, only steady as breath—\nand in the quiet dust I understood\nhow keeping time means keeping what outlasts us.",
    teach:
      "Reading complex Grades 9–10 poems, dramas, and stories independently means anchoring every interpretive claim in concrete textual evidence—word choice, imagery, shifts, and speaker reactions—rather than imposing a broad slogan from memory. In 'The Watchmaker's Ledger', the opening lines seem modest ('no silver, only twelve glass jars'), yet Mrs. Cho's margin note ('keep the bent chime; her father wound it last') immediately redefines repair work as safeguarding memory. Notice the decisive shift at 'Instead, the escapement caught with a soft click': the speaker's dread of brittle decay ('cold rust,' 'dead springs') transforms into quiet continuity ('steady as breath'), culminating in the double meaning of 'keeping time'—both mechanical precision and honoring human devotion across generations.",
    guided: {
      prompt: "Why does the poet include Mrs. Cho's handwritten ledger note ('keep the bent chime; her father wound it last') near the start of 'The Watchmaker's Ledger'?",
      choices: [
        "To demonstrate that the uncle ran out of replacement chimes for repairing older pocket watches",
        "To show early on that the shop safeguarded personal memory rather than mere mechanical perfection",
        "To fault neighborhood customers for cluttering a business account book with overly long instructions",
      ],
      correct: 1,
      hint: "Think about why Mrs. Cho specifically wanted the flawed 'bent chime' left untouched—what does that show about the shop's true craft?",
    },
    practice: {
      prompt: "How does the speaker's expectation change at line 11 ('Instead, the escapement caught with a soft click')?",
      choices: [
        "The speaker grows disappointed that the brass regulator clicks too quietly to hear from the street",
        "The speaker realizes the uncle concealed valuable silver coins behind the stalled pendulum case",
        "The speaker moves from fearing brittle breakage to discovering steady continuity in the uncle's craft",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each textual detail from 'The Watchmaker's Ledger' to the interpretive insight it supports.",
      pairs: [
        ["'no silver, only twelve glass jars of balance wheels'", "Contrasts modest material wealth with practical craft inheritance"],
        ["'keep the bent chime; her father wound it last'", "Shows imperfection carrying irreplaceable emotional devotion"],
        ["'braced for cold rust, expecting dead springs'", "Captures the speaker's initial fear of irreversible loss"],
        ["'steady as breath' and 'keeping what outlasts us'", "Links mechanical rhythm to living continuity across generations"],
      ],
    },
    check: {
      prompt: "What double meaning operates inside the closing line, 'how keeping time means keeping what outlasts us'?",
      choices: [
        "It links mechanical clock maintenance with preserving human love and memory beyond one lifetime",
        "It warns young apprentices that brass regulators inevitably wear out faster than cloth ledgers",
        "It laments that shopkeepers spend too many quiet hours indoors tracking customers' appointments",
      ],
      correct: 0,
    },
    reteach:
      "When approaching a challenging high-school poem, play, or story on your own, walk through three grounded passes before finalizing an interpretation. Pass 1 tracks literal action: who is present, what objects appear, and what physically happens? Pass 2 hunts for the turning point—often signaled by a pivot word like 'Instead,' 'Yet,' or a sudden sensory sound—where emotion or understanding changes. Pass 3 ties your concluding claim back to at least two specific lines or images so every word of your reading is defensible from the text itself.",
    transfer: {
      setting: "AP-prep seminar discussion",
      prompt: "In a short stage monologue, a retired ferry pilot hands his daughter a salt-stained compass and says, 'Maps tell you where the shoals sat last Tuesday; this brass needle only asks whether you're honest about north.' Which text-grounded interpretation is strongest?",
      choices: [
        "The pilot insists that printed nautical charts are prohibited aboard modern municipal commuter ferries",
        "The pilot contrasts shifting maps with steadfast inner integrity, passing down a moral compass",
        "The pilot confesses he lost his bearings during Tuesday's fog and urgently needs a digital receiver",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate argues that 'The Watchmaker's Ledger' is mainly a sad poem about an apprentice disappointed by a small inheritance. Which evidence-backed reading corrects that view using details from the full poem?",
      choices: [
        "The poem closes with the apprentice selling all twelve glass jars and locking the storefront permanently",
        "The poem celebrates cash value because the old brass regulator turns out to be worth far more than silver",
        "Despite 'no silver' and dread of 'cold rust,' the ledger note and steady clock reveal quiet reverence",
      ],
      correct: 2,
      rubric: {
        what: "independently comprehending complex Grades 9-10 poems, stories, and dramas and defending interpretations with specific textual details",
        notYet: "Offers a surface paraphrase of one line or assigns a generic theme without linking it to imagery, shifts, or specific citations.",
        partly: "Captures the general mood and literal events accurately but leaves out how a turning point or wordplay deepens the text's meaning.",
        yes: "Integrates literal details, structural shifts, imagery, and double meanings across the full literary text to defend a nuanced interpretation.",
      },
    },
  },

  "ccss.ela.rl.9-10.2.development": {
    materials: "theme-progression arc map (Initial Motif / Complicating Choice / Refined Theme / Objective Summary Check) and a three-part short story",
    stimulus:
      "The Borrowed Violin\n[Part I] For four years after her grandfather's death, Maya kept his cedar violin sealed inside its burgundy velvet case on the highest closet shelf. Whenever dust settled on the latches, she wiped it away carefully, proud that the varnished bridge remained unmarked by fresh rosin.\n[Part II] On the eve of regional conservatory auditions, ninth-grader Jonah knocked on her porch holding a snapped scroll—his school-loan instrument had fallen off a wet bus step. Maya stared at the high shelf for a full minute, imagining a hairline crack or stray scratch, before lifting the burgundy case down and handing him the bow.\n[Part III] Two evenings later, Jonah returned the violin with pale rosin dusting the spruce belly and a single faint smudge where his chin had rested. As Maya tightened the bow and drew an open G across the room, the wood rang fuller than she remembered—warmed back into voice. Setting the case beside her music stand instead of the closet shelf, she realized that guarding an heirloom from touch had only been another way of silencing it.",
    teach:
      "A literary theme is rarely announced cleanly in the opening paragraph; instead, authors build and refine it across concrete details, recurring motifs, and pivotal character choices. Trace the motif of the cedar violin and rosin dust across 'The Borrowed Violin': in Part I, Maya equates devotion with untouched preservation, sealing the violin high on a closet shelf free of rosin. Part II introduces a moral test when Jonah's broken instrument forces her to weigh pristine safety against living need. Part III resolves and refines the theme through concrete sensory proof—the faint chin smudge, pale rosin dust, and fuller acoustic tone—showing that honoring a legacy means keeping it alive through shared use rather than locking it away as a static relic.",
    guided: {
      prompt: "How does the recurring detail of rosin dust on the violin's spruce top develop the story's theme from Part I to Part III?",
      choices: [
        "It demonstrates that Jonah neglected to polish the cedar finish carefully after finishing his audition",
        "It shows that vintage violins produce fuller tone only after resting untouched in closet air for years",
        "It shifts from a blemish Maya feared in Part I to welcome proof in Part III of living use",
      ],
      correct: 2,
      hint: "Compare how Maya views 'unmarked by fresh rosin' in Part I with her reaction to 'pale rosin dusting the spruce belly' in Part III.",
    },
    practice: {
      prompt: "Which statement articulates the nuanced theme developed across all three parts of 'The Borrowed Violin' without reducing it to a vague cliché?",
      choices: [
        "Honoring an heirloom means keeping it alive through shared use rather than sealing it away untouched",
        "Conservatory violinists should always carry spare instruments when boarding public buses in wet rain",
        "Lending cherished family possessions to neighbors inevitably leaves permanent scars on fragile wood",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each story turning point in 'The Borrowed Violin' to its role in shaping and refining the theme.",
      pairs: [
        ["Part I: Violin sealed on the highest closet shelf, unmarked by rosin", "Establishes Maya's initial belief that love equals untouched preservation"],
        ["Part II: Jonah arrives with a snapped scroll; Maya hesitates then lends it", "Introduces the ethical tension testing cautious guarding against generosity"],
        ["Part III: Faint smudge, pale rosin, and wood ringing fuller than remembered", "Refines the theme with sensory proof that active use deepens vitality"],
        ["Part III: Placing the case beside her music stand instead of the closet", "Physical symbol confirming Maya's transformed understanding of stewardship"],
      ],
    },
    check: {
      prompt: "Which brief summary of 'The Borrowed Violin' stays strictly objective while capturing how the plot develops the central theme?",
      choices: [
        "Maya selfishly hides a priceless heirloom for years until a careless neighbor drops his school violin and teaches her generosity.",
        "After sealing her grandfather's violin untouched for years, Maya lends it to Jonah; its warmer tone shows her heirlooms live through use.",
        "Maya enthusiastically coaches Jonah for regional conservatory auditions and spends two evenings adjusting his violin bow and open strings.",
      ],
      correct: 1,
    },
    reteach:
      "To trace how a literary theme grows rather than slapping a one-word topic like 'music' or 'sharing' onto a story, track one recurring object or habit from beginning to end. Ask three linked questions: (1) What does the character believe about that object at the opening? (2) What dilemma or encounter forces that belief under pressure? (3) What small physical change at the ending proves how the character's insight deepened? Turning that arc into one complete, objective claim gives you a true Grades 9–10 theme statement.",
    transfer: {
      setting: "Literary journal critique",
      prompt: "In a short story about a family bakery, an elder hides his handwritten sourdough notebook in a locked safe during chapter 1, opens it reluctantly to train a skeptical niece during a holiday rush in chapter 2, and leaves blank pages for her own notes at the end. How does the notebook motif develop the theme?",
      choices: [
        "It demonstrates that contemporary bakers prefer storing digital recipes rather than writing in paper ledgers",
        "It reveals that the niece plans to launch a rival neighborhood bakery using her uncle's private yeast starter",
        "It tracks a shift from guarding tradition privately to renewing craft by welcoming the next generation",
      ],
      correct: 2,
    },
    show: {
      prompt: "Why is the final physical detail—Maya setting the violin case beside her music stand instead of returning it to the top closet shelf—essential to the theme's completion?",
      choices: [
        "It enacts her shift from sealed safekeeping to active playing through concrete action",
        "It signals that Maya plans to transfer permanent ownership of the cedar violin to Jonah next week",
        "It shows that Maya can no longer reach the top closet shelf safely without borrowing a wooden stool",
      ],
      correct: 0,
      rubric: {
        what: "determining a literary theme, tracing how recurring motifs and turning points refine it across a text, and summarizing objectively",
        notYet: "Names only a single topic word like 'family' or inserts personal judgment without connecting specific story details to thematic growth.",
        partly: "States a reasonable lesson from the ending but overlooks how earlier motifs and the middle dilemma build toward that insight.",
        yes: "Traces recurring details and turning points from introduction through refinement to articulate a nuanced theme and an objective summary.",
      },
    },
  },

  "ccss.ela.rl.9-10.3": {
    materials: "competing-motives character web (Internal Conflict / Foil Interaction / Plot Consequence) and a one-act dramatic excerpt",
    stimulus:
      "Stage Excerpt — The Harbor Inspector's Dilemma\n[A cold dockside office, November. RENATA VANCE, port safety inspector, lays an ultrasound thickness sheet beside a red detention tag. Her younger brother MATEO, captain of the trawler 'Alba,' stands in oilskins while clerk LIN watches quietly.]\nMATEO: Four weeks of crab season, Renata. Two mortgages on the boat. Sign the provisional clearance and I'll haul her into drydock in December—you know I don't cut corners.\nRENATA: (tapping the sheet) Four millimeters of steel left along the forward strake, Mateo. Gale warning hits forty-five knots tonight.\nMATEO: You grew up eating off that deck. Dad patched worse plates with twice the swell running!\nLIN: (quietly) Harbor master needs the log signed before the five-o'clock tide, Ms. Vance.\nRENATA: (pauses, glances at Mateo's worn gloves, then clips the red detention tag onto his manifest) Vessel 'Alba' is held at Pier 3 pending plate replacement. Mateo—take my truck keys. I'll call Sal's yard myself tonight to get you a credit bay.",
    teach:
      "Complex characters drive Grades 9–10 drama and fiction because they hold genuinely competing motives—neither option is painless, and every interaction forces those loyalties into the open. Notice Renata Vance's internal collision: she deeply loves her brother and understands the financial peril of two mortgages (shown when she pauses at his worn gloves and offers her truck keys and shipyard credit), yet her sworn duty to keep a crew alive in a forty-five-knot gale forbids signing off on four-millimeter hull plates. Her interactions with both Mateo (whose appeal to family debt escalates emotional pressure) and Lin (whose quiet reminder of the five-o'clock tide forces an immediate public decision) propel the plot into an irreversible turning point while deepening the play's theme of integrity under personal cost.",
    guided: {
      prompt: "Which pair of competing motives defines Renata Vance's internal conflict in 'The Harbor Inspector's Dilemma'?",
      choices: [
        "Devotion to her brother's livelihood versus her duty to prevent a fatal hull failure in a gale",
        "Ambition to claim command of the trawler 'Alba' versus hesitation to confront clerk Lin before five",
        "Resentment toward her father's seamanship versus eagerness to end commercial crabbing off Pier 3",
      ],
      correct: 0,
      hint: "Weigh what Renata risks for Mateo's livelihood against what the ultrasound reading and gale warning demand of her.",
    },
    practice: {
      prompt: "How does clerk Lin's single quiet line ('Harbor master needs the log signed before the five-o'clock tide, Ms. Vance') shape Renata's interaction with Mateo and advance the plot?",
      choices: [
        "It exposes that Lin secretly falsified the ultrasound hull readings to push Mateo out of fishing",
        "It convinces Mateo to schedule immediate drydock welding voluntarily before the gale hits shore",
        "It adds an official deadline and public witness, preventing Renata from stalling or bending rules",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each character action or stage direction in the harbor scene to what it reveals about character complexity or plot momentum.",
      pairs: [
        ["Mateo invoking 'two mortgages' and 'eating off that deck'", "Uses family obligation and financial desperation to sway Renata"],
        ["Renata pausing to glance at Mateo's worn gloves", "Visual stage beat revealing empathy despite firm duty"],
        ["Renata clipping the red detention tag onto the manifest", "Irreversible turning-point action advancing conflict and plot"],
        ["Renata offering truck keys and calling Sal's yard for credit", "Shows she seeks to soften personal harm without bending safety law"],
      ],
    },
    check: {
      prompt: "Why does the playwright include Renata's final gesture—handing Mateo her truck keys and promising to call Sal's shipyard for credit—right after detaining his boat?",
      choices: [
        "To hint that Renata plans to cancel the red detention tag once clerk Lin steps out of the office",
        "To show protective care alongside strict duty, keeping her character human and multi-dimensional",
        "To establish that Mateo lives too far from Pier 3 to walk home safely wearing wet winter oilskins",
      ],
      correct: 1,
    },
    reteach:
      "Flat characters want only one simple thing; complex characters are pulled by at least two legitimate desires that collide in a crisis. When analyzing RL.9-10.3, map a character's two competing pulls on opposite sides of a T-chart, then look at stage directions, small pauses, and secondary characters who turn up the pressure. Finally, trace the chain outward: how does the character's agonizing choice trigger the next plot complication and illuminate the work's deeper theme?",
    transfer: {
      setting: "Theater rehearsal table-read",
      prompt: "In an act-two rehearsal scene, student editor Tariq discovers his best friend fabricated a quote in an award-winning campus profile; knowing exposure will cost his friend a scholarship, Tariq prints a full retraction yet stays late to help his friend draft an honest apology. What makes Tariq a complex character advancing the theme?",
      choices: [
        "He delights in exposing classmates publicly so he can claim the school's top journalism prize himself",
        "He upholds truth despite painful loyalty costs while staying compassionate, driving fallout and theme",
        "He avoids emotional conflict by burying the fabricated quotation until graduation ceremonies finish",
      ],
      correct: 1,
    },
    show: {
      prompt: "How do the conflicting motivations of Renata and Mateo interact to advance both the plot and the emerging theme of 'The Harbor Inspector's Dilemma'?",
      choices: [
        "Mateo's desperate appeal collides with Renata's safety duty, forcing a detention that strains trust yet shows care requires boundaries.",
        "Renata and Mateo quickly agree that four millimeters of hull steel can endure forty-five knots, ending the conflict before high tide.",
        "Clerk Lin overrules both siblings by assuming command of the trawler, shifting the play's theme away from loyalty toward port finance.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how complex characters' competing motives and interactions develop across a text and advance plot and theme",
        notYet: "Labels a character with one flat trait like 'mean' or 'strict' without recognizing internal conflict or how interactions propel the plot.",
        partly: "Identifies a character's main conflict accurately but stops short of connecting secondary interactions or stage beats to plot and theme.",
        yes: "Explains how competing motives, subtle textual cues, and interpersonal pressure drive character evolution, turning points, and thematic depth.",
      },
    },
  },

  "ccss.ela.rl.9-10.5": {
    materials: "narrative-structure timeline strip (Story Chronology vs. Author's Sequence: In Medias Res / Flashback / Pacing Shift / Delayed Reveal) and a suspense excerpt",
    stimulus:
      "The Unopened Envelope on Platform Four\n[Scene 1 — Present, 11:42 p.m.] Under the flickering sodium lamp on Platform Four, Elena tore her return ticket cleanly in two and dropped the halves into the bin. Beside her boot sat a thick manila envelope sealed with brass brads—the one she had refused to open since leaving the laboratory.\n[Scene 2 — Six Weeks Earlier] 'Just initial the ventilation log, Elena,' Dr. Kapoor had urged, sliding the binder across the fume hood while the grant auditor waited in the lobby. 'The sensor drift was minor. One flag freezes our fellowship funding for a year.' Elena remembered staring at the blank signature line while the exhaust fan rattled unevenly overhead.\n[Scene 3 — Present, 11:44 p.m.] Two minutes before the night express arrived, Elena knelt on the cold concrete. She flattened the brass prongs. She pulled out the yellow carbon copy. On the safety-waiver line sat neither her initials nor Dr. Kapoor's—only the crisp stamped seal of the university provost, dated three days before the audit.",
    teach:
      "Authors rarely tell a suspenseful story in flat A-to-B-to-C order; manipulating event order, time shifts, and sentence pacing controls exactly what the reader knows and feels at every beat. Watch how 'The Unopened Envelope on Platform Four' engineers mystery, tension, and surprise across three compact scenes: Scene 1 drops readers 'in medias res' with an unexplained act—Elena tearing up her return ticket beside a sealed envelope—creating immediate mystery. Scene 2 inserts a flashback six weeks earlier that supplies the stakes (pressured lab-safety signatures) and primes readers to assume the envelope holds either Elena's or Dr. Kapoor's guilt. Scene 3 snaps back to the platform and abruptly slows pacing with three short, clipped sentences ('She flattened... She pulled... On the safety-waiver line...') to stretch suspense right before a delayed revelation that overturns every expectation.",
    guided: {
      prompt: "Why does the author begin Scene 1 'in medias res' with Elena tearing her ticket beside a sealed envelope rather than opening chronologically six weeks earlier in the lab?",
      choices: [
        "To demonstrate that regional night express trains depart erratically after eleven o'clock at night",
        "To spark immediate mystery about why Elena cancels her trip and what the envelope hides",
        "To prove Elena had already spotted the provost's stamped seal before ever stepping onto Platform Four",
      ],
      correct: 1,
      hint: "Compare what questions flood a reader's mind when Scene 1 withholds the lab conflict until Scene 2.",
    },
    practice: {
      prompt: "What specific structural effect does the author achieve in Scene 3 by writing three short, staccato sentences ('Elena knelt on the cold concrete. She flattened the brass prongs. She pulled out the yellow carbon copy.')?",
      choices: [
        "Slowing the pacing beat by beat to intensify suspense right before the closing twist",
        "Skipping swiftly across several weeks of laboratory hearings so the story concludes by midnight",
        "Showing that Elena feels calm and unconcerned about what the yellow carbon copy might contain",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural decision in 'The Unopened Envelope on Platform Four' to the reader effect it creates.",
      pairs: [
        ["Opening 'in medias res' with a torn ticket and sealed envelope", "Creates immediate mystery by withholding backstory"],
        ["Inserting the six-weeks-earlier fume-hood flashback", "Builds tension and misdirects expectations toward Dr. Kapoor or Elena"],
        ["Returning to 11:44 p.m. with clipped, single-action sentences", "Slows pacing to amplify suspense second by second"],
        ["Revealing the provost's pre-dated seal in the final clause", "Delivers structural surprise that widens the conspiracy's scope"],
      ],
    },
    check: {
      prompt: "How would the reader's experience change if the author had placed the university provost's stamped waiver at the very start of Scene 1?",
      choices: [
        "The lab flashback beside Dr. Kapoor's fume hood would require far more chemical ventilation jargon",
        "Elena would have missed the midnight express train before reaching the concrete bench on Platform Four",
        "The mystery and closing twist would vanish, replaced by dramatic irony while waiting for Elena to learn",
      ],
      correct: 2,
    },
    reteach:
      "When examining story structure under RL.9-10.5, separate what happened (chronological timeline) from when the writer lets the reader see it (narrative order). Notice three deliberate levers authors pull: (1) Opening 'in medias res' plants curiosity immediately; (2) Strategic flashbacks supply motives or plant plausible red herrings; and (3) Sentence-length pacing—stretching a two-second action across crisp separate sentences—turns a routine motion like opening an envelope into coiled suspense.",
    transfer: {
      setting: "Screenwriting workshop",
      prompt: "A mystery pilot opens with a courtroom juror dropping a brass key into a storm drain, cuts to a flashback showing a locksmith arguing with the defendant three days earlier, and waits until the final scene to show whose locker the key opens. How does this nonlinear order shape viewer response?",
      choices: [
        "It scrambles the plot accidentally so viewers lose track of which character serves on the courtroom jury",
        "It eliminates dramatic curiosity by explaining the locksmith's entire motive during the opening shot",
        "It sparks initial mystery, directs suspicion via flashback, and holds tension until the final reveal",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which structural analysis best explains how Scene 2's flashback sets up the surprise ending in Scene 3 of 'The Unopened Envelope on Platform Four'?",
      choices: [
        "Scene 2 confirms that Elena forged Dr. Kapoor's initials while the grant auditor waited in the lobby",
        "Scene 2 funnels suspicion onto Elena and Dr. Kapoor, making the provost's pre-dated stamp genuinely shocking",
        "Scene 2 slows the narrative down so heavily that readers forget the midnight train approaching the platform",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how authorial choices in event order, flashbacks, pacing, and withheld information generate mystery, tension, or surprise",
        notYet: "Retells plot events in chronological order without noticing how flashbacks, pacing shifts, or withheld clues affect the reader.",
        partly: "Identifies a flashback or surprise ending accurately but gives only a brief label without explaining how structure steers reader expectations.",
        yes: "Analyzes how nonlinear sequencing, pacing control, and delayed revelation work together to engineer mystery, suspense, and surprise.",
      },
    },
  },

  "ccss.ela.rl.9-10.6": {
    materials: "cultural-context lens cards (Social Norms / Setting Rhythms / Narrator Values / Avoiding Outside Stereotypes) and a coastal Kerala narrative excerpt",
    stimulus:
      "Monsoon Ledger, Kochi\nBefore the southwest monsoon broke over Fort Kochi in early June, Ammamma spread burlap tarps across the courtyard to turn the black peppercorns one last time. Beside her on the veranda steps, Devika copied moisture weights into the blue export ledger while keeping her acceptance letter to the naval architecture institute in Chennai folded inside her physics notebook. In their lane, a daughter did not announce departure like a solitary victory; a household—kudumbam—was an interlocking hull whose planks held only when each timber answered the swell together. Yet as Ammamma tested a peppercorn between thumb and forefinger and murmured, 'Old wharves rot if nobody learns to build new hulls,' Devika felt the silence between duty and ambition open by a careful inch.",
    teach:
      "Reading literature from outside the United States under RL.9-10.6 asks us to understand a narrator's or character's perspective within its own cultural, geographic, and social framework—never flattening it into a simplistic stereotype of 'tradition versus rebellion.' In 'Monsoon Ledger, Kochi', set in coastal Kerala, India, the approaching June monsoon governs daily labor and urgency, while the concept of 'kudumbam' (interdependent family stewardship) shapes how Devika views her acceptance to a university in Chennai: she does not resent her family or seek an abrupt break, because she genuinely values shared household responsibility. Equally important, Ammamma's quiet remark about building 'new hulls' shows that elders inside a traditional community are not static obstacles—she bridges maritime heritage and modern engineering within her own idiom.",
    guided: {
      prompt: "In 'Monsoon Ledger, Kochi', why does Devika keep her Chennai university acceptance letter folded inside her physics notebook instead of announcing it immediately as a solo triumph?",
      choices: [
        "Because she suspects her physics instructor submitted an inaccurate score to the engineering admissions board",
        "Because she feels completely detached from her grandmother's seasonal pepper-drying work on the veranda",
        "Because within her family's 'kudumbam' ethic, major departures are weighed collectively rather than solo",
      ],
      correct: 2,
      hint: "Re-read the sentence explaining how 'kudumbam' compares a household to an 'interlocking hull' where planks answer the swell together.",
    },
    practice: {
      prompt: "How does Ammamma's closing line ('Old wharves rot if nobody learns to build new hulls') complicate a simplistic outside assumption about elders in traditional households?",
      choices: [
        "It reveals Ammamma hopes Devika will skip university to finance a larger spice warehouse in Fort Kochi",
        "It uses local maritime imagery to quietly endorse Devika's marine engineering within family continuity",
        "It signals that Ammamma refuses to speak with Devika again until the June monsoon rains finish passing",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each textual clue from 'Monsoon Ledger, Kochi' to how it grounds the narrative in its specific regional and cultural perspective.",
      pairs: [
        ["Turning black peppercorns before the early June southwest monsoon", "Grounds daily rhythm and urgency in coastal Kerala's seasonal trade"],
        ["Comparing 'kudumbam' to an interlocking ship hull", "Expresses collective family obligation as mutual strength, not blind constraint"],
        ["Folding the Chennai letter inside a physics notebook", "Shows Devika balancing quiet respect for elders with genuine ambition"],
        ["Ammamma saying 'Old wharves rot if nobody learns to build new hulls'", "Bridges heritage and modern education through shared maritime metaphor"],
      ],
    },
    check: {
      prompt: "Which critical reading error should a high-school reader avoid when interpreting a world-literature narrator like Devika?",
      choices: [
        "Assuming from an outside individualist lens that Devika's restraint signals weakness or resentment",
        "Paying close attention to local terms like 'kudumbam' and seasonal markers like the June monsoon",
        "Analyzing how coastal shipbuilding metaphors express shared respect between elders and young people",
      ],
      correct: 0,
    },
    reteach:
      "When reading literature set outside the United States, swap judgment for contextual curiosity. Ask three anchoring questions: (1) What material environment—climate, work, regional history—shapes daily life in this setting? (2) What local values or social expectations govern how characters show respect, loyalty, or dissent? (3) How do individual characters negotiate those values with nuance rather than acting as flat symbols? Reading a perspective on its own terms reveals layers that hurried outside assumptions miss.",
    transfer: {
      setting: "World literature reading circle",
      prompt: "In a story set in postwar Kyoto, a young potter declines a gallery dealer's offer to stamp his personal signature on tea bowls his master's kiln fired together, explaining that 'clay remembers every hand that wedged it.' Which contextual reading honors the narrator's own perspective?",
      choices: [
        "Reading his refusal through a workshop ethos of shared lineage rather than assuming low confidence",
        "Concluding that Japanese ceramicists are legally barred from signing tea bowls offered to galleries",
        "Treating his remark as indirect proof that he resents collaborating with senior craftspeople at the kiln",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare Devika in 'Monsoon Ledger, Kochi' with a narrator in a contemporary Lagos novel who sends half his first engineering paycheck home to fund a younger cousin's tuition while postponing buying a car. What cross-textual insight about reading world perspectives in context emerges?",
      choices: [
        "Both narrators feel silently trapped by outdated expectations that halt every personal career ambition",
        "Both stories show that young engineers in India and Nigeria share identical climates and household customs",
        "Reading both within reciprocal family ethics reveals dignity and agency where outsiders see only sacrifice",
      ],
      correct: 2,
      rubric: {
        what: "analyzing a point of view or cultural experience in literature from outside the United States on its own contextual terms",
        notYet: "Applies broad stereotypes or outside cultural assumptions without attending to the specific social norms and values within the text.",
        partly: "Notes cultural details such as setting or local vocabulary accurately but leaves unclear how those values shape the narrator's choices.",
        yes: "Interprets non-U.S. perspectives rigorously within their own cultural and historical contexts, recognizing nuance across both elders and youth.",
      },
    },
  },

  "ccss.ela.rl.9-10.7": {
    materials: "artistic-medium comparison frame (Poetic/Verbal Emphasis vs. Visual/Spatial Emphasis / Shared Subject / Omissions) and paired lighthouse treatments",
    stimulus:
      "Paired Artistic Treatments — The Lighthouse Keeper's Final Watch\nMedium A — Lyric Poem Excerpt ('Last Rotation at Cape Hatteras'):\nFor thirty winters I timed my pulse to the brass clockwork,\nthe Fresnel prism sweeping white ribs over black shoals.\nTomorrow a circuit board will blink without a thumb on the wick,\nno wool coat smelling of kerosene, no logbook ink drying at four.\nStill, on the spiral stair, my boot finds every worn tread by heart.\n\nMedium B — Oil Painting Gallery Description ('Final Watch,' 36 × 48 in.):\nPainted in stark indigo and slate chiaroscuro, the canvas tilts upward from wet granite steps. In the lower-right corner, a tiny dark silhouette in an oilskin coat descends away from the tower carrying one small amber lantern. Above him, the towering brick lighthouse fills two-thirds of the vertical frame, its top lantern room blazing with cold, bluish-white electric glare beneath an empty storm sky.",
    teach:
      "When two artistic mediums represent the very same key scene, each art form transforms what the audience experiences through what it chooses to emphasize or omit. In 'Last Rotation at Cape Hatteras' (Medium A), lyric poetry excels at interiority, time, and non-visual senses: the first-person voice foregrounds thirty years of memory, tactile muscle memory on worn stairs, the smell of kerosene, and private grief over automation ('circuit board will blink without a thumb'). By contrast, the oil painting 'Final Watch' (Medium B) cannot speak the keeper's inner thoughts directly, so it translates that displacement into scale, composition, and color temperature: shrinking the departing human figure to a tiny corner silhouette holding warm amber light beneath a looming brick tower topped by cold bluish-white electric glare.",
    guided: {
      prompt: "Which element of the lighthouse keeper's departure receives rich emphasis in the lyric poem (Medium A) yet is necessarily omitted or unspoken in the oil painting (Medium B)?",
      choices: [
        "Thirty years of inner memory plus non-visual senses like kerosene scent and drying logbook ink",
        "The stark upward vertical contrast between a massive brick tower and a small departing silhouette",
        "The cold bluish-white electric beacon blazing from the top lantern room under an empty storm sky",
      ],
      correct: 0,
      hint: "Look for inner memories, time spans, and non-visual senses (smell, pulse, habitual touch) that words can name directly.",
    },
    practice: {
      prompt: "In the oil painting 'Final Watch,' how do scale and color contrast communicate the theme of human replacement by automation without using a single spoken line?",
      choices: [
        "By depicting an intricate technical diagram of an automated circuit board painted across wet granite",
        "By dwarfing the keeper's tiny amber lantern beneath a looming tower lit with cold electric glare",
        "By crowding the spiral staircase with cheering municipal engineers celebrating the new beacon wiring",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Assign each artistic emphasis or compositional choice to the lyric poem, the oil painting, or both artistic treatments.",
      pairs: [
        ["First-person memories of thirty winters and kerosene scent", "Emphasized by the lyric poem (Medium A)"],
        ["Warm amber handheld lantern vs. cold bluish-white tower glare", "Emphasized by the oil painting's color contrast (Medium B)"],
        ["Upward tilt making the tower fill two-thirds of the vertical frame", "Emphasized by the oil painting's visual scale (Medium B)"],
        ["Quiet poignancy of a veteran keeper displaced by automation", "Shared emotional core across both artistic mediums"],
      ],
    },
    check: {
      prompt: "Why does omitting the keeper's facial expression in 'Final Watch'—showing only a small dark silhouette in the lower-right corner—strengthen the painting's impact?",
      choices: [
        "It implies the artist lacked enough fine brushes or oil pigment to render realistic facial details",
        "It leads viewers to think the brick tower has already crumbled into the dark coastal shoals below",
        "It shifts focus from one named biography to universal human smallness beside vast impersonal machinery",
      ],
      correct: 2,
    },
    reteach:
      "Comparing two artistic representations of one scene works best when you inventory each medium's native tools. A written poem, play, or novel commands interior monologue, flashbacks across decades, sound, smell, and figurative phrasing; a painting, photograph, or film frame commands composition, scale, lighting, color temperature, and posture. Place both treatments side by side and ask: What does Medium A reveal that Medium B leaves out—and how does Medium B translate a quiet internal feeling into something immediately visible?",
    transfer: {
      setting: "Art museum and literature seminar",
      prompt: "Compare Shakespeare's written banquet scene in 'Macbeth' (where dialogue lets readers hear Macbeth's frantic inner dread as Banquo's ghost appears) with a stark modern stage staging that uses an empty spotlighted chair with no actor seated in it. What does the stage choice emphasize?",
      choices: [
        "Macbeth's isolated guilt—forcing viewers to see the same empty chair his bewildered guests see",
        "A historical finding that medieval Scottish banquet halls lacked wooden chairs for royal nobles",
        "Every silent detail of Macbeth's childhood backstory left out of the original printed playscript",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparative analysis best explains how 'Last Rotation at Cape Hatteras' and 'Final Watch' represent the same farewell differently for their audiences?",
      choices: [
        "The poem praises automated beacons enthusiastically, whereas the painting faults keepers for leaving granite steps wet.",
        "Both artistic mediums convey identical sensory evidence because the oil canvas transcribes all five lines across the sky.",
        "The poem highlights thirty-year memory and non-visual senses, while the painting uses dwarfing scale and warm-vs.-cold light.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how two different artistic mediums represent a key scene by comparing what each emphasizes, transforms, or omits",
        notYet: "Describes only one artistic work or lists basic surface facts without comparing how each medium shapes audience experience.",
        partly: "Identifies one clear visual or verbal difference accurately but does not explain what each medium gains or omits through that choice.",
        yes: "Compares specific verbal and visual techniques side by side, explaining precisely what each medium emphasizes, omits, and communicates.",
      },
    },
  },

  "ccss.ela.rl.9-10.9": {
    materials: "source-transformation matrix (Classical Element Retained / Element Inverted or Challenged / Modern Thematic Shift) and paired Icarus texts",
    stimulus:
      "Source and Transformation — Icarus Reimagined\nSource Summary — Ovid's 'Metamorphoses' (Book VIII, Daedalus and Icarus): Imprisoned on Crete, master craftsman Daedalus fashions wings of feathers bound with wax and warns his son Icarus to steer a middle path—neither too low toward ocean spray nor too high toward the blazing sun. Exhilarated by flight, Icarus ignores his father's counsel, soars recklessly upward in youthful hubris, melts the wax bindings, and plunges into the sea.\nModern Short Story Excerpt — 'Thermal Drift': At dawn above the cedar ridge, seventeen-year-old glider pilot Samira checks her failing telemetry battery—ten percent left—and hears her father's voice crackling over radio: 'Stay below the ridge line, Sam. Wind shear's climbing.' Below the smog layer, bulldozers are already cutting an illegal access road into protected watershed timber. Knowing the high thermal will strain her carbon wings and likely force a rough ditching in the gravel wash, Samira banks upward anyway—not for the thrill of altitude, but to clear the ridge smoke long enough for her nose camera to transmit timestamped proof to the forestry board.",
    teach:
      "When modern authors draw on classical, biblical, or Shakespearean source material, they rarely copy the original plot point for point; they keep recognizable anchors so readers notice precisely what they transform or challenge. In 'Thermal Drift,' the author preserves Ovid's unmistakable architecture: a winged youth, a cautious father urging a safe middle path, atmospheric danger aloft, and a perilous climb above the boundary. Yet the story deliberately inverts the central motive and moral meaning of Ovid's myth: whereas classical Icarus climbs out of heedless hubris and dies as a cautionary lesson against youthful pride, Samira climbs knowingly with clear-eyed civic purpose—risking her glider to expose illegal logging. Recognizing what a later text retains versus challenges reveals how literature conducts a dialogue across centuries.",
    guided: {
      prompt: "Which core structural elements from Ovid's myth of Daedalus and Icarus does 'Thermal Drift' intentionally retain so readers recognize the allusion?",
      choices: [
        "An ancient timber labyrinth on Crete and an escape from a tyrannical island king using beeswax",
        "A young flyer in crafted wings, a father's boundary warning, and a perilous upward climb anyway",
        "A violent storm across the Mediterranean Sea summoned by angry deities punishing mountain crews",
      ],
      correct: 1,
      hint: "List the parallel characters, warning, and vertical upward action shared between Ovid's summary and Samira's dawn flight.",
    },
    practice: {
      prompt: "How does 'Thermal Drift' fundamentally transform the thematic meaning of Icarus's upward climb?",
      choices: [
        "It argues that carbon-fiber glider wings can safely resist severe wind shear on ten percent battery",
        "It faults the father over the radio for failing to explain how dawn mountain updrafts strengthen",
        "It replaces reckless hubris with deliberate civic witness—reframing defiance as principled risk",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each element of 'Thermal Drift' into whether it preserves an anchor from Ovid's Icarus myth or transforms/challenges the original source.",
      pairs: [
        ["Father warning over radio to 'stay below the ridge line'", "Retained anchor echoing Daedalus's middle-course counsel"],
        ["Carbon-winged glider strained by high mountain updrafts", "Updated modern parallel for wax-and-feather flight"],
        ["Climbing upward to transmit evidence of illegal logging", "Major transformation turning hubris into ethical responsibility"],
        ["Clear-eyed acceptance of a rough ditching rather than blind thrill", "Challenge to Ovid's portrait of heedless youthful pride"],
      ],
    },
    check: {
      prompt: "Why is Samira's explicit interior clarification—'not for the thrill of altitude, but to clear the ridge smoke long enough to transmit timestamped proof'—a decisive signal of how the author engages Ovid?",
      choices: [
        "It directly answers and overturns Icarus's thrill-seeking vanity so the moral inversion stands out",
        "It suggests the modern writer misremembered why Ovid's Icarus flew too close to the blazing sun",
        "It informs forestry rangers that digital nose cameras cannot record images below ten percent power",
      ],
      correct: 0,
    },
    reteach:
      "Analyzing source transformation under RL.9-10.9 works cleanly with a three-word test: Keep, Update, Challenge. First, identify what the modern author keeps from the classical or canonical source (plot skeleton, character roles, symbolic motifs) so the echo stays audible. Second, notice what gets updated into a new setting or medium (wax wings to a carbon glider, shouted advice to a crackling radio). Third—and most important—pinpoint what the later work challenges or inverts about the source's morality, hero, or ending, because that shift carries the new author's fresh theme.",
    transfer: {
      setting: "Comparative literature seminar",
      prompt: "A contemporary one-act play adapts Sophocles's 'Antigone' by setting it in a flooded coastal town where a teenage paramedic defies a mayor's evacuation curfew to retrieve a neighborhood's missing medical records—and instead of dying isolated like Antigone, she rallies neighbors to force a public council vote. What transformation stands out most?",
      choices: [
        "The play severs every link to 'Antigone' simply because town mayors are elected rather than ancient kings",
        "It keeps the clash between decree and conscience yet replaces solitary tragedy with collective action",
        "The play mirrors Sophocles's original plot faithfully without altering the ending, conflict, or tone",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which literary claim best analyzes how 'Thermal Drift' draws on and transforms Ovid's tale of Icarus?",
      choices: [
        "Keeping Ovid's wings, fatherly warning, and risky climb yet swapping hubris for civic witness turns warning into courage.",
        "By relocating the flight from the Mediterranean Sea to a cedar ridge, 'Thermal Drift' repeats Ovid's exact caution on pride.",
        "Because Samira pilots a modern glider with a radio and camera, 'Thermal Drift' shares no meaningful link with Ovid's myth.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how a later literary work draws on, adapts, and transforms characters, motifs, and themes from an earlier source",
        notYet: "Notes only surface setting differences (ancient vs. modern) or overlooks how the later work revises the earlier text's theme.",
        partly: "Identifies shared elements from the classical source accurately but gives only a brief statement of how the modern text changes its meaning.",
        yes: "Maps precisely what the later work retains, updates, and challenges from the earlier source and explains how that transformation builds a fresh theme.",
      },
    },
  },
};
