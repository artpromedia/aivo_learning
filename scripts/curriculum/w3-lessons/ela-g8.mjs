/**
 * Wave 3 Grade 8 Reading and Language Arts skill lessons (`ela-g8`).
 *
 * Covers all 28 Grade 8 Reading and Language Arts skills across vocabulary
 * acquisition and nuance (L.8.4–L.8.6), informational text analysis and
 * argument evaluation (RI.8.1–RI.8.10), and literary analysis, structure,
 * point of view, adaptation, and mythic reworking (RL.8.1–RL.8.10).
 *
 * Every lesson follows the 7-phase instructional arc with authentic Grade 8
 * literary, informational, paired-source, dramatic, and poetic passages
 * (`stimulus`), self-paced access, balanced choice keys, and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (9 skills)
  // =========================================================================

  "ccss.ela.8.l.4": {
    materials: "four-step word-resolution cards (Context, Roots, Reference, Check), annotation highlighters, and a Grade 8 science reading packet",
    stimulus:
      "Restoring the Oyster Reefs of Chesapeake Bay\nFor decades, heavy runoff made the northern estuary so turbid that sunlight could barely reach submerged meadow grass. Marine biologists launched a recovery project by dumping cleaned oyster shells onto bare mudflats to form a sturdy substrate where drifting larvae could attach. As new oyster beds grew into stacked reefs, the filter feeders began to mitigate nitrogen pollution—each adult oyster clearing up to fifty gallons of cloudy water per day.",
    teach:
      "Self-sufficient Grade 8 readers do not gamble on one vocabulary habit; they combine context, word structure, and references, then verify the fit. In 'Restoring the Oyster Reefs of Chesapeake Bay', cause-and-effect context defines 'turbid'—sunlight barely reaches the grass because the water is clouded with runoff. Word parts unlock 'substrate': 'sub-' (under) plus 'strat-' (layer) points to the underlying surface where oyster larvae anchor. For a multiple-meaning word like 'bed', surrounding reef details rule out bedroom furniture and point to a seafloor colony, while a quick dictionary check confirms that 'mitigate' means to make a harmful problem less severe rather than erase it overnight.",
    guided: {
      prompt: "In 'Restoring the Oyster Reefs of Chesapeake Bay', which multi-strategy sequence best resolves 'substrate' and confirms its exact sense?",
      choices: [
        "Combine 'sub-' (under) and 'strat-' (layer) with context about larvae attaching to shell mats, then confirm 'underlying base surface' in a science glossary",
        "Look only at the word 'mudflats' nearby and conclude that 'substrate' must mean a type of drifting young shellfish",
        "Assume 'substrate' means to take away or subtract because its opening letters look similar to the math term 'subtract'",
      ],
      correct: 0,
      hint: "Break 'substrate' into its Latin prefix and root, check what the larvae are attaching onto in the sentence, and verify in a reference.",
    },
    practice: {
      prompt: "Read the opening sentence of the Chesapeake Bay passage again. How does the surrounding sentence clarify the meaning of 'turbid' before you open a dictionary?",
      choices: [
        "The mention of heavy runoff implies that the northern bay flows only during winter storms",
        "The effect clause showing that sunlight can barely reach underwater grass signals that the water is murky and thick with sediment",
        "The pairing with 'estuary' indicates that 'turbid' refers to the salty taste of tidal ocean water",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each target word from the Chesapeake Bay excerpt to the primary strategy that unlocks it most reliably.",
      pairs: [
        ["turbid ('sunlight could barely reach submerged grass')", "Cause-and-effect context clues in the sentence"],
        ["substrate ('sub-' + 'strat-' where larvae attach)", "Latin word parts checked against sentence context"],
        ["bed (furniture vs. layered seafloor colony)", "Multiple-meaning filtering using subject context"],
        ["mitigate (lessening vs. erasing nitrogen pollution)", "Context inference refined with a dictionary check"],
      ],
    },
    check: {
      prompt: "A student infers from the final sentence that 'mitigate' means 'permanently eliminate.' After checking a dictionary entry reading 'to make less severe or painful,' how should the student revise their reading of the passage?",
      choices: [
        "Keep the original guess because biologists expect oysters to remove every trace of runoff instantly",
        "Ignore the dictionary because science articles use 'mitigate' only for measuring water volume",
        "Adjust the meaning to recognize that oysters significantly reduce nitrogen pollution without completely erasing it",
      ],
      correct: 2,
    },
    reteach:
      "Think of Grade 8 word resolution as a four-station loop you run in any order that fits the text. Station 1 scans sentence logic—causes, contrasts, and examples—to narrow the neighborhood of meaning. Station 2 slices recognizable Greek or Latin roots and prefixes to catch structural clues. Station 3 opens a general dictionary or domain glossary whenever two shades of meaning stay blurry. Station 4 closes the loop by plugging the verified meaning back into the original sentence to make sure the author's logic holds steady.",
    transfer: {
      setting: "Robotics engineering notebook",
      prompt: "A robotics manual notes: 'Before testing the arm, calibrate the optical sensors to compensate for ambient gym glare that can skew distance readings.' Which strategy combination best resolves 'ambient'?",
      choices: [
        "Link the Latin root 'ambi-' (around) with the gym-glare context to infer 'surrounding', then verify the exact sense in a dictionary",
        "Treat 'ambient' as a brand name for optical lenses because it sits directly before the word 'gym'",
        "Guess that 'ambient' means bright flashing light because gym spotlights flicker during competitions",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this ecology brief: 'Because invasive kudzu proliferates across sunny clearings, park rangers mow boundary strips to contain its rapid advance.' Which word-solving process most accurately resolves 'proliferates'?",
      choices: [
        "Assume 'proliferates' means 'withers slowly' because park rangers are forced to mow around the clearings",
        "Pair the prefix 'pro-' (forth) and the 'rapid advance' clue to infer 'multiplies and spreads quickly', then verify in a dictionary",
        "Focus solely on the word 'sunny' and conclude that 'proliferates' describes plants turning bright yellow",
      ],
      correct: 1,
      rubric: {
        what: "combining context clues, classical word parts, and reference verification to resolve unknown or multiple-meaning Grade 8 words",
        notYet: "Relies on an unchecked surface guess or focuses on a misleading spelling resemblance without testing context or consulting a reference.",
        partly: "Applies either context clues or word parts accurately to build a plausible guess, needing a prompt to verify or refine the exact meaning.",
        yes: "Selects a purposeful mix of context logic, morpheme analysis, and reference checking to lock in the exact contextual meaning of Grade 8 vocabulary.",
      },
    },
  },

  "ccss.ela.8.l.4a": {
    materials: "syntactic-role anchor cards (Subject, Action Verb, Modifier), competing-clue highlighters, and civic news excerpts",
    stimulus:
      "The City Council's Transit Hearing\nAt Tuesday's packed hearing, Councilwoman Ortiz moved to table the shuttle proposal until engineers finished reviewing bridge load limits. Several riders groaned, mistaking her motion for a refusal, yet the chair reminded them that the budget committee still planned to sanction the route once safety tests passed. Meanwhile, transit planners presented a grave forecast showing that delayed repairs would check commuter growth across the river district for five years.",
    teach:
      "In Grade 8 prose, a single word often pulls in two directions unless you weigh both the overall paragraph logic and the word's exact syntactic slot. Notice how 'table' sits right after 'moved to' with a direct object ('the shuttle proposal'): its verb position rules out a piece of furniture or a data chart and activates the parliamentary meaning 'postpone for later discussion.' Next, look at 'sanction'—an auto-antonym that can mean either 'penalize' or 'officially approve.' Weighing the contrast word 'yet' alongside 'once safety tests passed' tips the scale toward 'approve,' just as 'check' acting as a transitive verb before 'commuter growth' means 'restrain or slow down' rather than 'inspect.'",
    guided: {
      prompt: "In the transit hearing excerpt, why must 'sanction' mean 'officially approve' rather than 'impose a penalty on'?",
      choices: [
        "Because 'sanction' always carries a positive meaning whenever it appears in city government meetings",
        "Because the contrast 'yet' reassures groaning riders that the committee plans to authorize the route after safety tests pass",
        "Because the word 'committee' appears directly before 'sanction' and committees cannot issue penalties",
      ],
      correct: 1,
      hint: "Look at how the word 'yet' contrasts the riders' fear of refusal with what the chair promises once safety tests pass.",
    },
    practice: {
      prompt: "Examine how the word 'check' works in the final sentence: 'delayed repairs would check commuter growth across the river district for five years.' Which pair of clues determines its meaning?",
      choices: [
        "Its placement after 'would' and the phrase 'river district' prove it refers to writing a bank check for bridge construction",
        "Its connection to 'planners' shows it means inspecting bus tickets before riders board each morning",
        "Its verb slot paired with the negative 'grave forecast' of delayed repairs signals that it means 'hold back or slow down'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each potentially ambiguous word from the transit hearing article to the syntactic and contextual clue that settles its meaning.",
      pairs: [
        ["table ('moved to table the shuttle proposal until engineers finished')", "Infinitive verb slot + 'until' shows postponing a vote"],
        ["sanction ('yet the committee planned to sanction the route')", "Contrast pivot + reassuring tone points to approval"],
        ["grave ('presented a grave forecast showing delayed repairs')", "Adjective before 'forecast' signals serious concern"],
        ["check ('delayed repairs would check commuter growth')", "Verb acting on 'growth' in a warning means restrain"],
      ],
    },
    check: {
      prompt: "Suppose a reporter wrote a different sentence: 'Council members threatened to sanction the contractor for missing three bridge deadlines.' What shifts the meaning of 'sanction' in this new sentence?",
      choices: [
        "The verb 'threatened' and the cause 'missing three bridge deadlines' shift the context toward imposing a penalty",
        "The mention of a contractor turns 'sanction' from a verb into a plural noun naming a bridge girder",
        "The plural subject 'Council members' changes 'sanction' into a word meaning 'postpone indefinitely'",
      ],
      correct: 0,
    },
    reteach:
      "When a word could swing two ways, run a two-beam spotlight over the sentence before deciding. Beam 1 checks syntax: is the word acting as a noun, an action verb taking an object, or an adjective describing a noun? That single step eliminates half the false meanings immediately—like realizing 'grave' before 'forecast' cannot mean a burial site. Beam 2 weighs the paragraph's directional signals—words like 'yet,' 'until,' 'threatened,' or 'reassured'—to see which direction the author's logic pushes.",
    transfer: {
      setting: "Historical treaty analysis",
      prompt: "A history essay states: 'Because the trade pact lacked independent oversight, inspectors missed three years of forged shipping manifests, an oversight that triggered congressional hearings.' How do syntax and context separate the two uses of 'oversight'?",
      choices: [
        "Both occurrences mean 'careless mistake' because forged manifests appeared during the entire three-year period",
        "The first 'oversight' paired with 'independent' means watchful supervision, while the second linked to 'missed' means an accidental error",
        "The first 'oversight' is a verb meaning 'to look over,' while the second is an adjective describing congressional hearings",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this editorial line: 'Rather than temper her criticism after the noisy walkout, the senator sharpened her opening remarks.' Which combination of clues settles the meaning of 'temper' here?",
      choices: [
        "Its link to 'noisy walkout' proves 'temper' is a noun naming the senator's loud burst of anger",
        "Its placement beside 'criticism' indicates 'temper' refers to heating and cooling metal for microphones",
        "Its infinitive verb role contrasted with 'sharpened' through 'Rather than' shows it means 'soften or tone down'",
      ],
      correct: 2,
      rubric: {
        what: "weighing syntactic position and competing sentence-level context signals to resolve ambiguous or multiple-meaning words",
        notYet: "Selects a familiar everyday meaning of an ambiguous word without checking its part of speech or paragraph logic.",
        partly: "Identifies either the grammatical role or one surrounding clue, while leaving a competing context signal unresolved.",
        yes: "Synthesizes a word's syntactic function with contrast, tone, and paragraph-level clues to resolve ambiguous Grade 8 vocabulary accurately.",
      },
    },
  },

  "ccss.ela.8.l.4b": {
    materials: "root-wheel pivot cards (-cede/-cess, -vert/-vers, -tract, -ject), prefix strips, and paired history/science excerpts",
    stimulus:
      "Two Briefs on Movement and Yielding\nCoastal Weather Log: Low barometric readings normally precede a coastal storm surge by six hours. Once the eye passes inland, floodwaters slowly recede from the salt marshes, exposing tangled eelgrass.\nCivic History Note: During the 1860 crisis, delegates warned that if southern states chose to secede from the Union, compromise talks would collapse. Moderate lawmakers tried to intercede before either faction refused to concede any ground.",
    teach:
      "Holding a single Latin or Greek root steady while rotating prefixes around it unlocks an entire family of Grade 8 words at once. Across both briefs, the root 'cede' (also spelled 'ceed' or 'cess') keeps its core meaning: 'to go, move, or yield.' Attach 'pre-' (before) and 'precede' means to go before; attach 're-' (back) and 'recede' means to move back; attach 'se-' (apart) and 'secede' means to withdraw apart from a union. Rotating 'inter-' (between) yields 'intercede' (step between disputing sides), while 'con-' (with/thoroughly) gives 'concede' (yield a point or territory).",
    guided: {
      prompt: "Using the steady root 'cede' (go or yield) and its prefix, what exact action do moderate lawmakers attempt when they 'intercede' in the civic history note?",
      choices: [
        "They withdraw apart from the legislature so the debate cannot reach a formal vote",
        "They move ahead of the earlier delegates to deliver the opening address first",
        "They step between the opposing factions to mediate before talks break down",
      ],
      correct: 2,
      hint: "Keep 'cede' anchored to 'go or step,' then check what the prefix 'inter-' (as in 'interstate' or 'interact') adds.",
    },
    practice: {
      prompt: "In the coastal weather log, how do the prefixes on 'precede' and 'recede' organize the timeline of the storm surge?",
      choices: [
        "'Pre-' (before) places low pressure ahead of the surge, whereas 're-' (back) tracks floodwaters pulling back from the marshes afterward",
        "'Pre-' (again) signals repeated waves hitting the shore, whereas 're-' (apart) describes marshes splitting into islands",
        "Both prefixes signal forward motion, differing only in whether water or air pressure is being measured",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each word built on the Latin root '-vert/-vers' (turn) to the meaning created by its prefix.",
      pairs: [
        ["divert (di- 'aside/away' + vert 'turn')", "Redirect traffic or water onto an alternate path"],
        ["revert (re- 'back' + vert 'turn')", "Return to an earlier state, habit, or rule"],
        ["avert (a-/ab- 'away from' + vert 'turn')", "Turn away or prevent an approaching danger"],
        ["subvert (sub- 'under' + vert 'turn')", "Undermine or overturn a system from beneath"],
      ],
    },
    check: {
      prompt: "A historian writes: 'After three months of fruitless negotiations, the council refused to protract the dispute any longer and voted to retract its earlier fee.' Anchored on the Latin root 'tract' (pull or draw), what do 'protract' and 'retract' mean here?",
      choices: [
        "'Protract' means to erase completely, and 'retract' means to celebrate publicly",
        "'Protract' means to draw out or lengthen in time, and 'retract' means to pull back or withdraw",
        "'Protract' means to shorten suddenly, and 'retract' means to trace a map twice",
      ],
      correct: 1,
    },
    reteach:
      "When a long academic word looks intimidating, freeze the root in the center of your workspace and spin only the prefix in front of it. Take 'ject' (throw): 'e-ject' throws out, 'in-ject' throws in, 'pro-ject' throws forward, and 're-ject' throws back. Or take 'cede' (go/yield): 'pre-' goes before, 're-' goes back, 'se-' goes apart, 'inter-' goes between. Once you know a dozen high-leverage Grade 8 roots and their common directional prefixes, dozens of unfamiliar words become transparent equations.",
    transfer: {
      setting: "Astronomy observatory log",
      prompt: "An astronomer logs: 'Tonight Mars begins apparent retrograde motion, seeming to drift backward against the fixed stars, while solar flares eject charged particles across interplanetary space.' How do the classical affixes decode 'retrograde' and 'interplanetary'?",
      choices: [
        "'Retro-' (forward) + 'grade' (star) names bright flares, and 'inter-' (inside) + 'planetary' names a planet's core",
        "'Retro-' (distant) + 'grade' (orbit) names outer moons, and 'inter-' (without) + 'planetary' names deep empty space",
        "'Retro-' (backward) + 'grade' (step) describes backward movement, and 'inter-' (between) + 'planetary' names space between planets",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this civics note: 'Rather than secede from the regional water compact, downstream towns asked an independent arbitrator to intercede so neither side would have to concede vital drought reserves.' Which breakdown accurately explains all three '-cede' words?",
      choices: [
        "'Secede' (go apart/withdraw), 'intercede' (step between/mediate), and 'concede' (yield/give up)",
        "'Secede' (step forward/lead), 'intercede' (pull back/retreat), and 'concede' (go before/predict)",
        "'Secede' (yield/surrender), 'intercede' (withdraw/depart), and 'concede' (step between/divide)",
      ],
      correct: 0,
      rubric: {
        what: "holding a Greek or Latin root steady while interpreting how shifting prefixes alter word meaning in Grade 8 texts",
        notYet: "Guesses word meanings from surface sounds or confuses directional prefixes when decoding related root-family words.",
        partly: "Identifies the shared root accurately and decodes one or two prefixes, with occasional swaps among less familiar prefixes like 'se-' or 'pro-'.",
        yes: "Anchors the classical root steadily and tracks each prefix accurately to explain and apply related Grade 8 words in context.",
      },
    },
  },

  "ccss.ela.8.l.4c": {
    materials: "reference decision chart (General Dictionary, Specialized Glossary, Thesaurus, Etymology Guide) and digital entry cards",
    stimulus:
      "Architectural Restoration Brief & Reference Entries\nBrief Excerpt: 'Inspectors photographed the crumbling limestone facade before carpenters installed timber braces to buttress the north wall. Above the entrance, a slender steel cantilever extends twelve feet without outer columns.'\nDictionary Entry — buttress (BUH-tris): 1. n. a projecting masonry support built against a wall. 2. v. to prop up, reinforce, or strengthen an argument or structure.\nArchitecture Glossary — cantilever: a rigid structural beam anchored at only one end while carrying a load along its projecting span.",
    teach:
      "Knowing which reference answers your exact question saves time and prevents misreading. A general print or digital dictionary gives pronunciation (showing 'facade' is pronounced /fə-ˈsäd/, not 'fa-kade'), syllabication, part of speech, and multiple numbered senses—critical for seeing that 'buttress' functions here as a verb ('to buttress the north wall') rather than a stone pier noun. When a technical field narrows a word's meaning, a specialized subject glossary outperforms a general dictionary, giving the precise engineering specification for 'cantilever.' Meanwhile, a thesaurus helps refine word choice for tone, and an etymology dictionary traces historical origin without replacing current usage.",
    guided: {
      prompt: "A student reading the restoration brief is unsure whether 'buttress' names a stone pillar or an action performed by timber braces. Which reference feature answers that exact question directly?",
      choices: [
        "The part-of-speech labels and numbered definitions in a general dictionary entry for 'buttress'",
        "A list of near-synonyms for 'timber' in a pocket thesaurus",
        "A historical map showing where limestone quarries operated in 1890",
      ],
      correct: 0,
      hint: "Look at what separates sense 1 (n.) from sense 2 (v.) inside the reference panel provided above.",
    },
    practice: {
      prompt: "An eighth grader preparing an oral presentation on the restoration brief wants to say 'facade' aloud accurately and explain why a 'cantilever' needs no outer columns. Which pair of references matches those two goals?",
      choices: [
        "A thesaurus for the spoken pronunciation of 'facade' and a rhyming guide for how a 'cantilever' carries weight",
        "A digital dictionary's pronunciation key/audio for 'facade' and an architecture glossary for the load mechanics of 'cantilever'",
        "An etymology index for the spoken stress of 'facade' and a spell-checker for the engineering rules of 'cantilever'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific word question a Grade 8 reader faces to the most direct reference tool for answering it.",
      pairs: [
        ["How to pronounce 'facade' and confirm its part of speech", "General print or digital dictionary"],
        ["Exact structural rules defining a 'cantilever' beam", "Specialized architecture or engineering glossary"],
        ["Finding a sharper verb than 'support' to fit a formal tone", "Thesaurus cross-checked with a dictionary"],
        ["Tracing how the word 'quaint' shifted meaning since medieval English", "Etymology dictionary or word-history note"],
      ],
    },
    check: {
      prompt: "Why is it risky for a student revising an essay on the restoration brief to swap 'buttress' with a random thesaurus synonym like 'crutch' without checking a dictionary?",
      choices: [
        "Because digital thesauruses list only obsolete words that modern readers never recognize",
        "Because general dictionaries ban writers from using metaphorical nouns in nonfiction essays",
        "Because a thesaurus groups loosely related words without detailing part of speech, nuance, or grammatical fit",
      ],
      correct: 2,
    },
    reteach:
      "Before opening a tab or flipping pages, name the exact job you need done. Need pronunciation, syllabication, or part of speech? Go straight to a general dictionary. Need the exact technical boundary of a term in science, law, music, or architecture? Head to a specialized glossary or textbook index. Need fresher word choices while revising? Browse a thesaurus, then double-check your pick in a dictionary so its connotation and grammar fit the sentence cleanly.",
    transfer: {
      setting: "School orchestra rehearsal",
      prompt: "During rehearsal, the conductor asks cellists to warm their 'timbre' and hold the final 'fermata.' You want to know how to pronounce 'timbre' aloud and confirm the exact musical symbol and rule for 'fermata.' Which reference pair gets you straight to both answers?",
      choices: [
        "A digital dictionary with audio pronunciation for 'timbre' and a specialized music glossary for 'fermata'",
        "A general thesaurus for 'timbre' pronunciation and a biographical encyclopedia for 'fermata'",
        "A spell-check list for 'timbre' sound quality and a style manual for 'fermata' rhythm",
      ],
      correct: 0,
    },
    show: {
      prompt: "While reading a U.S. Supreme Court summary, a student encounters 'habeas corpus' (an unfamiliar legal doctrine) and 'precedent' (unsure whether it is stressed on the first or second syllable as a noun). Which reference plan solves both efficiently?",
      choices: [
        "Check a thesaurus for both terms so the student can substitute simpler everyday words into the court quote",
        "Consult a specialized legal glossary for 'habeas corpus' and a general dictionary's pronunciation and noun entry for 'precedent'",
        "Read only the etymology of both Latin roots without checking modern legal usage or pronunciation marks",
      ],
      correct: 1,
      rubric: {
        what: "selecting general and specialized print or digital references directly to verify pronunciation, exact meaning, or part of speech",
        notYet: "Turns to a mismatched tool—such as using a thesaurus for pronunciation or technical definitions—without matching tool to question.",
        partly: "Chooses an accurate general dictionary for basic meaning, needing guidance to select specialized glossaries or pronunciation/part-of-speech fields.",
        yes: "Matches each lexical question directly to the appropriate general or specialized reference and interprets pronunciation, part of speech, and domain meaning accurately.",
      },
    },
  },

  "ccss.ela.8.l.4d": {
    materials: "Inference-and-Verify two-column logs, dictionary entry cards, and field-expedition reading excerpts",
    stimulus:
      "Field Notes from an Arctic Ice-Core Expedition\nDay 14: After ten hours hauling core tubes across wind-scoured sastrugi, the crew returned to camp thoroughly enervated, barely able to lift spoons of stew. Earlier, a cracked sulfur pocket beneath the meltwater pond had released a noisome vapor that drove everyone upwind. Before lights-out, Dr. Chen sat beside the lantern to peruse the day's density logs line by line, catching two decimal errors no one had spotted on the ice.",
    teach:
      "An educated first guess is a starting hypothesis, not a finished answer—especially in Grade 8 texts full of deceptive look-alikes. Look at three traps in the Arctic field notes. Seeing 'enervated' might make a reader guess 'energized,' yet closing the loop against the context ('barely able to lift spoons') and a dictionary proves it means the exact opposite: drained of strength. Similarly, 'noisome' looks like 'noisy,' yet 'vapor that drove everyone upwind' plus a dictionary check corrects the guess to 'foul-smelling or harmful.' Even 'peruse' trips many readers who assume it means 'skim casually'; testing it against 'line by line, catching two decimal errors' confirms the dictionary definition: 'examine carefully and thoroughly.'",
    guided: {
      prompt: "A student first guesses that 'enervated' means 'filled with nervous energy.' What happens when the student closes the loop against the sentence context and a dictionary?",
      choices: [
        "The check confirms the first guess because hauling heavy ice cores produces adrenaline in cold weather",
        "The check corrects the guess: 'barely able to lift spoons' and the dictionary confirm 'enervated' means drained of energy",
        "The check shows that 'enervated' is a typo for 'elevated' referring to the expedition's high camp altitude",
      ],
      correct: 1,
      hint: "Compare the initial sound-alike guess ('energized') with the crew's physical state at dinner: 'barely able to lift spoons.'",
    },
    practice: {
      prompt: "Before checking a dictionary, an eighth grader guesses that 'noisome' means 'loud and roaring.' Which step best tests and corrects that preliminary inference in the expedition notes?",
      choices: [
        "Keeping the guess because sulfur pockets underground can sometimes rumble during summer thaws",
        "Counting the syllables in 'noisome' to confirm that it belongs to the same word family as 'noise'",
        "Re-reading 'vapor that drove everyone upwind' and checking a dictionary to confirm 'noisome' means offensive-smelling or noxious",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each preliminary guess about a word in the expedition notes to the verification verdict after checking context and a dictionary.",
      pairs: [
        ["Guessing 'enervated' means 'energized'", "Corrected: context and dictionary show 'drained of vitality'"],
        ["Guessing 'noisome' means 'very loud'", "Corrected: upwind vapor clue and dictionary show 'foul-smelling'"],
        ["Guessing 'peruse' means 'read thoroughly'", "Confirmed: 'line by line, catching decimal errors' matches dictionary"],
        ["Guessing 'wind-scoured' means 'scraped bare by wind'", "Confirmed: ice-field imagery and dictionary sense align"],
      ],
    },
    check: {
      prompt: "Why does the detail 'catching two decimal errors no one had spotted on the ice' provide a crucial verification check on the meaning of 'peruse'?",
      choices: [
        "It confirms that 'peruse' means reading with close, careful attention rather than glancing casually over a page",
        "It proves that Dr. Chen skimmed the notebook rapidly because the lantern oil was running low",
        "It shows that 'peruse' applies strictly to correcting arithmetic mistakes in laboratory spreadsheets",
      ],
      correct: 0,
    },
    reteach:
      "Every word inference should end with a two-part reality check: 'Substitute and Verify.' First, substitute your guessed meaning right into the sentence and read it aloud—if 'returned thoroughly energized, barely able to lift spoons' contradicts itself, your alarm bell should ring immediately. Second, open a dictionary to see whether your guess was confirmed, sharpened, or flipped, and jot down one sentence explaining why the check changed or locked in your understanding.",
    transfer: {
      setting: "Biology lab report",
      prompt: "A lab reflection reads: 'Our group stood bemused when the yeast solution failed to produce bubbles even after we double-checked the warm water temperature.' A classmate guesses 'bemused' means 'amused and laughing.' What does closing the loop reveal?",
      choices: [
        "The check confirms 'amused' because unexpected science mishaps make lab partners laugh",
        "The check corrects the guess: the puzzling lack of bubbles and the dictionary show 'bemused' means confused or bewildered",
        "The check changes the guess to 'bored' because waiting for yeast requires several quiet minutes",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this civics excerpt: 'Although critics dismissed the grassroots petition as a quixotic dream, volunteers still gathered ten thousand verified signatures.' A student initially guesses 'quixotic' means 'quick and effortless.' Which verification response closes the loop accurately?",
      choices: [
        "The student keeps 'quick and effortless' because the opening letters 'qui-' resemble the word 'quick'",
        "The student drops the word completely since 'although' shows the petition succeeded anyway",
        "The student tests 'quick' against 'dismissed the petition as a quixotic dream,' checks a dictionary, and revises the meaning to 'exceedingly idealistic and impractical'",
      ],
      correct: 2,
      rubric: {
        what: "verifying a preliminary word-meaning inference against sentence context and a dictionary, and articulating whether the check confirmed or corrected the guess",
        notYet: "Stops after an initial spelling or sound-alike guess without testing whether the guess fits the sentence or checking a reference.",
        partly: "Consults context or a dictionary to check an inference, needing help to explain how the check confirmed, narrowed, or reversed the first guess.",
        yes: "Consistently closes the loop by testing preliminary inferences against sentence logic and dictionary definitions, clearly stating how the check confirmed or corrected them.",
      },
    },
  },

  "ccss.ela.8.l.5": {
    materials: "layered-language analysis chart (Irony, Pun, Word Relations, Connotation), colored pencils, and a satirical column",
    stimulus:
      "Student Newspaper Column — 'Our Glorious Twelve-Minute Lunch'\nThanks to our newly streamlined bell schedule, eighth graders now enjoy a luxurious twelve-minute feast—assuming we spend only seven of those minutes waiting in line for lukewarm pasta. Truly, nothing builds academic stamina like sprinting across the cafeteria while clutching a carton of milk. As the assistant principal assures us, the tight block 'keeps the day moving,' though it leaves students little room to digest either lunch or fifth-period algebra. When a daily meal starts feeling less like a pause and more like a timed ration, perhaps the schedule is what needs trimming.",
    teach:
      "Experienced Grade 8 writers rarely deploy one language tool in isolation; they layer irony, wordplay, contrasts, and connotations so the reader feels the argument before it is stated outright. In this column, verbal irony opens the piece: calling a rushed twelve-minute meal 'glorious' and 'luxurious' says the opposite of what the writer actually thinks to expose absurdity. Midway through, the pun on 'digest' plays on two meanings at once—breaking down food physically and absorbing algebra mentally. Finally, the contrast between 'feast' and 'pause' versus 'ration' uses word relationships and loaded connotations to frame the schedule as harsh and stingy rather than merely efficient.",
    guided: {
      prompt: "In 'Our Glorious Twelve-Minute Lunch', how does the writer's play on the word 'digest' reinforce the column's central complaint?",
      choices: [
        "It argues that students should study algebra textbooks while standing in the cafeteria line",
        "It suggests that cafeteria pasta contains ingredients that make math equations harder to read",
        "It links physical rushed eating and mental overload in one pun, showing that a hurried lunch harms learning too",
      ],
      correct: 2,
      hint: "Notice the two objects attached to 'digest': 'either lunch or fifth-period algebra.' What does 'digest' mean for each?",
    },
    practice: {
      prompt: "Why does the columnist pair flattering words like 'glorious' and 'luxurious' with gritty details like 'seven minutes waiting in line for lukewarm pasta'?",
      choices: [
        "The clash creates verbal irony that highlights how cramped and unappealing the new lunch period actually feels",
        "The praise proves the writer supports shorter lunch blocks as long as pasta stays on the weekly menu",
        "The pairing shows that the writer accidentally mixed two different rough drafts together before printing",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each phrase from 'Our Glorious Twelve-Minute Lunch' to the specific language device shaping its impact on the reader.",
      pairs: [
        ["'a luxurious twelve-minute feast' for lukewarm pasta", "Verbal irony stating the opposite of reality"],
        ["'little room to digest either lunch or fifth-period algebra'", "Pun fusing two simultaneous meanings of one verb"],
        ["'less like a pause and more like a timed ration'", "Word-relationship contrast and loaded connotation"],
        ["'perhaps the schedule is what needs trimming'", "Figurative double meaning turning 'trimming' back on policy"],
      ],
    },
    check: {
      prompt: "What tonal shift occurs when the writer replaces the neutral word 'meal' with the loaded word 'ration' in the final sentence?",
      choices: [
        "It makes the lunchroom sound like an upscale neighborhood restaurant with small tasting plates",
        "It evokes emergency scarcity and strict control, pushing readers to view the shortened lunch as unfair",
        "It shifts the column into an objective math breakdown of cafeteria calorie counts per student",
      ],
      correct: 1,
    },
    reteach:
      "When reading sharp commentary or literature, peel back language in three quick layers. Layer 1 checks for irony: do the writer's glowing words clash with the actual facts right beside them? Layer 2 checks for double meanings or puns: is a single key verb or noun doing two jobs at once? Layer 3 checks word pairings and spin: how do paired opposites like 'pause' versus 'ration' steer your sympathy? Reading all three layers together reveals how the writer works on the audience.",
    transfer: {
      setting: "Local theater review",
      prompt: "A drama critic writes about a slow mystery play: 'The three-hour thriller moved with breathtaking glacier speed, leaving the audience completely in the dark—mostly because the plot never turned on a single clue.' How do irony and wordplay combine in this review?",
      choices: [
        "The critic praises the authentic Arctic stage lighting while noting that the theater seats were cold",
        "The critic uses literal weather vocabulary to summarize a play set aboard an Antarctic ship",
        "The critic uses verbal irony ('breathtaking glacier speed') and a pun ('in the dark') to mock both the sluggish pace and confusing plot",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this commentary on a crowded bike rack: 'Our school's state-of-the-art parking solution—twelve bent slots for ninety cyclists—certainly keeps riders on their toes, though mostly while untangling handlebars.' Which analysis captures how the figurative devices work together?",
      choices: [
        "Verbal irony ('state-of-the-art') exposes the broken rack while the idiom pun ('on their toes') mocks the daily tangle humorously",
        "The writer uses technical engineering jargon to explain why ninety bikes fit smoothly inside twelve metal slots",
        "The sentence relies on strict literal praise to thank administrators for upgrading the bike rack",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how verbal irony, puns, word relationships, and connotations combine to shape tone and persuade readers",
        notYet: "Reads ironic praise or puns at literal face value without recognizing the clash between surface words and intended meaning.",
        partly: "Spots either the irony or the pun accurately, while missing how contrasting connotations deepen the author's underlying point.",
        yes: "Unpacks verbal irony, double-meaning puns, and connotative contrasts together, clearly explaining their combined effect on the reader.",
      },
    },
  },

  "ccss.ela.8.l.5b": {
    materials: "word-relationship bridge cards (Cause/Effect, Part/Whole, Degree, Item/Category, Contrast) and volcanology brief",
    stimulus:
      "Inside a Volcanic Observatory\nSeismographs perched along Mount Rainier's rim register each faint tremor long before an eruption becomes likely. Geologists map the collapsed caldera at the summit—a vast basin carved into the upper flank of the volcano—alongside glassy bands of obsidian, a dark igneous rock cooled in minutes. By tracking whether vents stay dormant or turn volatile, and whether glowing fissures shift from merely smoldering to blindingly incandescent, researchers build reliable warning models.",
    teach:
      "Naming the exact relationship binding two words sharpens your grasp of both terms—not just the unfamiliar one. In 'Inside a Volcanic Observatory', five distinct bridges connect key pairs. 'Tremor' and 'eruption' share a precursor/cause-and-effect link, showing that small quakes warn of larger blasts. 'Caldera' and 'volcano' stand in a part-to-whole relation, locating the crater inside the mountain structure. 'Obsidian' and 'igneous rock' form an item-to-category link that pins down obsidian's geological class. 'Dormant' and 'volatile' operate as antonyms (quiet versus explosively unpredictable), while 'smoldering' and 'incandescent' climb a degree-of-intensity ladder from dim embers to white-hot glow.",
    guided: {
      prompt: "In the observatory passage, how does recognizing the degree-of-intensity relationship between 'smoldering' and 'incandescent' deepen your understanding of 'incandescent'?",
      choices: [
        "It shows 'incandescent' is a stronger, blindingly white-hot stage far beyond low 'smoldering' embers",
        "It proves that 'smoldering' and 'incandescent' are strict opposites describing hot lava versus cold ash",
        "It reveals that 'incandescent' is a small rocky part located underneath a 'smoldering' vent",
      ],
      correct: 0,
      hint: "Look at the signal phrase 'shift from merely smoldering to blindingly incandescent'—notice the climb in intensity.",
    },
    practice: {
      prompt: "Look at the pairing 'obsidian : igneous rock' and 'caldera : volcano' in the passage. How do those two relationships differ?",
      choices: [
        "Both pairs are cause-and-effect chains showing how lava creates mountain ranges",
        "'Obsidian : igneous rock' is an item-to-category relationship, whereas 'caldera : volcano' is a physical part-to-whole relationship",
        "'Obsidian : igneous rock' contrasts opposites, whereas 'caldera : volcano' compares degrees of volcanic heat",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each word pair from the volcanic observatory report by the exact relationship that binds the two terms.",
      pairs: [
        ["dormant : volatile", "Antonym / contrast relationship"],
        ["caldera : volcano", "Part-to-whole structural relationship"],
        ["obsidian : igneous rock", "Item-to-category classification"],
        ["smoldering : incandescent", "Degree-of-intensity progression"],
      ],
    },
    check: {
      prompt: "Using the antonym relationship established between 'dormant' and 'volatile' in the final sentence, which analogy follows the exact same relationship?",
      choices: [
        "fissure : mountain (part to whole)",
        "raindrop : downpour (degree of intensity)",
        "placid : turbulent (calm contrasted with unstable)",
      ],
      correct: 2,
    },
    reteach:
      "When two words sit side by side in a text or analogy, write a crisp bridge sentence linking them before choosing a meaning. Say aloud: 'A caldera is a structural part of a volcano' (part-to-whole), 'Obsidian is one type of igneous rock' (item-to-category), or 'Incandescent is a much more intense glow than smoldering' (degree). Once you name the bridge precisely, both words lock into sharp focus—and you can test any unfamiliar term by seeing whether it fits the same bridge.",
    transfer: {
      setting: "Music theory seminar",
      prompt: "A conductor explains: 'Think of the prelude as the opening doorway to the symphony, contrast crisp staccato notes against smooth legato phrases, and let the strings grow from a murmur to a full crescendo.' Which breakdown accurately names the three word relationships?",
      choices: [
        "prelude:symphony (part-to-whole), staccato:legato (antonym contrast), murmur:crescendo (degree of volume)",
        "prelude:symphony (cause-to-effect), staccato:legato (item-to-category), murmur:crescendo (synonym match)",
        "prelude:symphony (degree of speed), staccato:legato (part-to-whole), murmur:crescendo (antonym contrast)",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this biology sentence: 'Just as a mild drought can deepen into a scorching famine, a localized blight can threaten an entire harvest.' Which word relationship connects 'drought' and 'famine' here, and what does it clarify about 'blight'?",
      choices: [
        "A part-to-whole link showing that a blight is one healthy seed inside a harvest basket",
        "A cause-and-escalation link showing that a blight is a plant disease capable of devastating a whole crop",
        "An antonym contrast showing that a blight protects crops whenever droughts arrive early",
      ],
      correct: 1,
      rubric: {
        what: "identifying the specific relationship between paired words and using that relationship to deepen understanding of each term",
        notYet: "Treats paired words as generic synonyms without identifying whether they relate by contrast, degree, category, part-whole, or cause-effect.",
        partly: "Names a valid relationship for familiar pairs, needing support to transfer that bridge accurately to decode an unfamiliar Grade 8 term.",
        yes: "Precisely names word relationships (antonym, degree, part/whole, item/category, cause/effect) and leverages them to sharpen the meaning of unfamiliar terms.",
      },
    },
  },

  "ccss.ela.8.l.5c": {
    materials: "connotation continuum strips (Negative / Neutral / Positive), tone-audit cards, and paired 1919 press clippings",
    stimulus:
      "Two Accounts of the 1919 Mill Strike Captain\nAccount A (Mill Owners' Gazette): 'Rosa Delgado proved utterly bullheaded during Thursday's bargaining, clinging to her willful demands with scheming persistence while keeping the union's stingy strike fund locked tight. Her notorious speeches have stirred unrest across three river towns.'\nAccount B (Workers' Chronicle): 'Rosa Delgado stood resolute during Thursday's bargaining, advancing her firm proposals with strategic persistence while guarding the union's frugal strike fund carefully. Her renowned speeches have inspired solidarity across three river towns.'",
    teach:
      "Two words can share nearly the same dictionary denotation yet push a reader's judgment in opposite directions. Compare the near-twin sets in these two 1919 newspapers. 'Bullheaded,' 'willful,' 'firm,' 'persistent,' and 'resolute' all describe refusing to back down easily. Account A chooses 'bullheaded' and 'willful'—words carrying stubborn, irrational blame—while Account B chooses 'resolute' and 'firm,' framing the exact same refusal as principled courage. The same spin runs through 'scheming' versus 'strategic,' 'stingy' versus 'frugal,' and 'notorious' versus 'renowned.' Judging connotation lets you spot bias in sources and choose the fairest word in your own writing.",
    guided: {
      prompt: "Both accounts agree that Rosa Delgado spent the union's strike money very carefully. How do the words 'stingy' and 'frugal' differ in connotation?",
      choices: [
        "'Stingy' means spending money on luxury goods, while 'frugal' means refusing to use a bank account",
        "Both share the denotation of spending sparingly, but 'stingy' implies selfish greed whereas 'frugal' implies wise, careful stewardship",
        "Both words carry an identical neutral tone, differing only in whether a newspaper supports factory owners",
      ],
      correct: 1,
      hint: "Notice that both words point to guarding money closely—ask which one makes Delgado sound selfish and which makes her sound wise.",
    },
    practice: {
      prompt: "Look at the pair 'notorious' (Account A) and 'renowned' (Account B). What shared denotation links them, and how does each word steer the reader?",
      choices: [
        "Both mean quiet and unknown, with 'notorious' hinting at shyness and 'renowned' hinting at secrecy",
        "Both mean legally elected, with 'notorious' marking a short term and 'renowned' marking a long career",
        "Both mean widely known, yet 'notorious' implies fame for wrongdoing while 'renowned' implies admiration and respect",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort these near-twin terms describing Rosa Delgado's determination and planning along the connotation spectrum.",
      pairs: [
        ["bullheaded / scheming", "Negative connotation implying stubbornness or trickery"],
        ["persistent / firm", "Balanced or neutral-steady connotation"],
        ["resolute / strategic", "Positive connotation implying principled, smart leadership"],
        ["willful / stingy", "Negative connotation implying selfish rigidity"],
      ],
    },
    check: {
      prompt: "A neutral textbook historian wants to describe Delgado's refusal to abandon safety demands without taking either newspaper's side. Which word choice is the fairest fit?",
      choices: [
        "'persistent' or 'firm,' because both convey steady determination without adding insult or hero-worship",
        "'bullheaded,' because it proves Delgado refused to negotiate on any point at all",
        "'scheming,' because all labor negotiations involve hidden plans behind closed doors",
      ],
      correct: 0,
    },
    reteach:
      "Line up near-synonyms on a three-zone thermometer: icy negative on the left, steady neutral in the center, warm positive on the right. Every word on the strip points to the same observable fact—like refusing to give in—yet 'bullheaded' chills the reader against the person, 'firm' reports the stance evenly, and 'resolute' wins admiration. Whenever an article makes you suddenly dislike or admire someone, circle the adjectives and test whether a neutral twin could describe the exact same facts.",
    transfer: {
      setting: "Product safety consumer report",
      prompt: "An independent testing lab reviews a budget bicycle helmet that passed every impact test cleanly. Why should the reviewer describe the helmet as 'inexpensive' rather than 'cheap'?",
      choices: [
        "Because 'cheap' can be used only for clothing and groceries, never for safety gear",
        "Because 'inexpensive' neutrally reports low cost, whereas 'cheap' connotes shoddy materials that contradict the safety test results",
        "Because 'inexpensive' proves the helmet costs less than every other brand sold online",
      ],
      correct: 1,
    },
    show: {
      prompt: "A principal writes a recommendation for an eighth-grade science captain who speaks up clearly during debates. Which sentence distinguishes connotation most accurately to match a supportive purpose?",
      choices: [
        "Maya is an arrogant speaker who dominates lab discussions with pushy questions.",
        "Maya is a nosy teammate who pries into every hypothesis before her peers finish speaking.",
        "Maya is an assertive speaker who engages lab discussions with inquisitive questions.",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing nuanced connotations among words sharing a denotation and selecting the word that fits an author's fair purpose",
        notYet: "Treats near-synonyms as fully interchangeable without noticing whether a word injects negative blame or positive praise.",
        partly: "Identifies strongly negative versus positive words, needing practice distinguishing subtle middle-ground words like 'firm' versus 'willful.'",
        yes: "Accurately contrasts negative, neutral, and positive connotations among near-synonyms and chooses the exact word that matches tone and fairness.",
      },
    },
  },

  "ccss.ela.8.l.6": {
    materials: "Tier 2 academic & Tier 3 domain word matrix, precision-revision strips, and an urban climate report",
    stimulus:
      "Urban Heat Islands and Canopy Equity\nSatellite thermal maps reveal a stark disparity across neighborhoods: districts with under ten percent tree cover average nine degrees hotter during July heatwaves than shaded districts two miles away. Researchers note that low-albedo asphalt roofs absorb solar radiation, while leafy trees cool the local microclimate through transpiration. To address the gap, city planners drafted transparent criteria to allocate planting grants toward neighborhoods where heat risk and limited park access strongly correlate, prioritizing feasible street-tree designs.",
    teach:
      "A working Grade 8 vocabulary blends two essential toolkits: Tier 2 general academic words that cross every school subject ('disparity,' 'criteria,' 'allocate,' 'correlate,' 'feasible') and Tier 3 domain-specific terms built for a particular discipline ('albedo,' 'microclimate,' 'transpiration'). Notice how each word does heavy lifting cleanly: 'disparity' captures an unfair gap more precisely than 'difference,' 'correlate' shows two patterns move together without falsely claiming one caused the other, and 'allocate' specifies purposeful budget distribution. Building this stock means gathering a new term the moment it unlocks deeper comprehension or sharper expression.",
    guided: {
      prompt: "In 'Urban Heat Islands and Canopy Equity', why does the author use the Tier 2 academic verb 'correlate' rather than 'cause' when linking heat risk and limited park access?",
      choices: [
        "'Correlate' is a specialized botany term used exclusively to describe how tree roots absorb rainwater",
        "'Correlate' replaces 'cause' only to make the sentence longer for an adult newspaper audience",
        "'Correlate' accurately shows that high heat risk and sparse parks appear together without claiming limited parks alone create heatwaves",
      ],
      correct: 2,
      hint: "Think about the difference in math and science between two factors moving together versus one directly causing the other.",
    },
    practice: {
      prompt: "In the urban heat report, which statement accurately distinguishes a Tier 2 cross-subject academic word from a Tier 3 environmental-science term?",
      choices: [
        "'Allocate' transfers across civics, math, and essays, whereas 'transpiration' belongs specifically to plant and climate science",
        "'Albedo' transfers across every literary and historical subject, whereas 'feasible' is restricted strictly to forestry field manuals",
        "'Disparity' and 'microclimate' are interchangeable everyday words that carry identical informal meanings across all topics",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each academic or domain term from the urban heat report with its precise role in the passage.",
      pairs: [
        ["disparity", "Tier 2 word naming an unequal gap between neighborhoods"],
        ["allocate", "Tier 2 verb meaning to distribute funds according to a plan"],
        ["albedo", "Tier 3 science term measuring how much sunlight a surface reflects"],
        ["transpiration", "Tier 3 biology term for cooling moisture released by leaves"],
      ],
    },
    check: {
      prompt: "A student summarizes the city planners' planting strategy: 'The city made clear rules to hand out tree money for workable street plans.' Which revision upgrades the sentence with accurate Grade 8 academic vocabulary without losing clarity?",
      choices: [
        "The city invented arbitrary rumors to hoard tree funds for microscopic sidewalks.",
        "The city established clear criteria to allocate planting grants for feasible street-tree designs.",
        "The city erased public criteria to evaporate funding across every asphalt boulevard.",
      ],
      correct: 1,
    },
    reteach:
      "Think of your academic vocabulary like a well-organized workshop drawer. One side holds all-purpose Tier 2 precision tools—words like 'criteria,' 'disparity,' 'correlate,' 'allocate,' and 'feasible'—that sharpen arguments in history, science, math, and ELA alike. The other side holds specialist Tier 3 tools—like 'albedo' or 'transpiration'—that name exact mechanisms in one field. Whenever a vague word like 'stuff,' 'gap,' or 'workable' blurs your meaning, pull the exact precision tool from the drawer and check its fit.",
    transfer: {
      setting: "Civics mock council proposal",
      prompt: "An eighth-grade civics team writes a resolution requesting repair money for a youth center roof. Which sentence uses Grade 8 academic and civic vocabulary accurately?",
      choices: [
        "Our committee built consensus around a transparent amendment that sets strict fiscal criteria before council allocates emergency repair funds.",
        "Our committee built transpiration around a low-albedo amendment that correlates roof shingles with parliamentary jokes.",
        "Our committee built disparity around an infeasible precedent that deletes every budget audit before voting.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this student science-fair abstract: 'Our data show a clear link between daily screen brightness and battery drain, so our power-saving mode is doable on older tablets.' Which revision accurately deploys Grade 8 academic terms for 'clear link' and 'doable'?",
      choices: [
        "Our data show a clear disparity between brightness and battery drain, making the mode arbitrary on older tablets.",
        "Our data show a strong correlation between screen brightness and battery drain, making the power-saving mode feasible on older tablets.",
        "Our data show a wide allocation between screen brightness and battery drain, making the mode dormant on older tablets.",
      ],
      correct: 1,
      rubric: {
        what: "acquiring and accurately applying Grade 8 general academic and domain-specific vocabulary for precise comprehension and expression",
        notYet: "Relies on vague everyday substitutes or inserts academic words in ways that clash with their true meaning or grammatical role.",
        partly: "Understands Grade 8 academic words during reading, needing support to deploy them accurately in summary or revision tasks.",
        yes: "Distinguishes Tier 2 academic and Tier 3 domain terms accurately and deploys them with precision to express complex Grade 8 ideas.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (10 skills)
  // =========================================================================

  "ccss.ela.8.ri.1": {
    materials: "evidence-strength ranking ladder (Direct Proof / Partial Hint / Tangential Fact), citation strips, and ecology report",
    stimulus:
      "The Hidden Engineers of the Prairie\nTourists stopping along South Dakota highways often laugh at black-tailed prairie dogs standing upright like sentinels and barking alarm calls. Yet field ecologists classify these small rodents as a keystone species whose disappearance would unravel grassland ecosystems. Hydrologists measured rainwater soaking into prairie-dog burrow networks three times faster than into unturned sod, recharging dry plains aquifers during brief summer cloudbursts. Their abandoned tunnels also provide essential nesting chambers for burrowing owls and shelter for endangered black-footed ferrets, while their constant clipping stimulates fresh grass shoots higher in nitrogen and protein for grazing bison.",
    teach:
      "Grade 8 RI.8.1 raises the bar beyond finding any true detail from the text: you must identify the evidence that *most strongly* backs up an explicit statement or an inference. Suppose you argue that prairie dogs actively improve soil and plant resources for other prairie animals rather than merely coexisting beside them. The fact that tourists laugh at their barking is true in the passage, yet it proves nothing about ecosystem engineering. By contrast, citing that burrow networks soak up rainwater three times faster and that constant clipping generates higher-protein grass shoots directly substantiates the claim with measurable ecological mechanisms.",
    guided: {
      prompt: "A student makes the inference that removing prairie dogs would trigger a chain reaction harming multiple other grassland species. Which evidence from the passage most strongly supports this inference?",
      choices: [
        "Abandoned prairie-dog tunnels supply essential nesting chambers for burrowing owls and shelter for endangered black-footed ferrets, while clipped grass raises protein for bison",
        "Highway tourists frequently stop their cars in South Dakota to watch prairie dogs stand upright on dirt mounds",
        "Black-tailed prairie dogs live in South Dakota and bark alarm calls whenever visitors walk near their colonies",
      ],
      correct: 0,
      hint: "Look past entertaining surface details and choose the sentence that directly connects prairie dogs to the survival and nutrition of other species.",
    },
    practice: {
      prompt: "Which detail from 'The Hidden Engineers of the Prairie' provides the strongest direct proof that prairie-dog colonies help dry plains retain water?",
      choices: [
        "Field ecologists describe black-tailed prairie dogs as small burrowing rodents across western states",
        "Hydrologists recorded rainwater infiltrating burrow networks three times faster than unturned sod, helping recharge aquifers",
        "Summer cloudbursts across South Dakota tend to be brief and unpredictable for highway travelers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Rank each true detail from the prairie-dog report by how strongly it backs the claim that prairie dogs act as vital ecosystem engineers.",
      pairs: [
        ["Burrows soak up rainwater three times faster to recharge aquifers", "Strongest quantitative ecosystem proof"],
        ["Tunnels shelter endangered ferrets and nesting burrowing owls", "Strong direct inter-species dependency proof"],
        ["Ecologists label them a keystone species", "General expert classification needing mechanism support"],
        ["Tourists laugh at prairie dogs barking like upright sentinels", "Colorful detail irrelevant to ecological engineering"],
      ],
    },
    check: {
      prompt: "A student claims that prairie dogs compete with bison by stripping the plains bare of edible grass. Which textual evidence most directly refutes that claim?",
      choices: [
        "Tourists photograph bison and prairie dogs along the same scenic South Dakota highway overlooks",
        "Prairie dogs dig branching tunnels deep beneath the top layer of unturned sod",
        "Constant clipping by prairie dogs stimulates fresh grass shoots richer in nitrogen and protein for grazing bison",
      ],
      correct: 2,
    },
    reteach:
      "Many informational passages pack colorful facts right beside high-octane evidence. Before citing a quote, run the 'So What?' test on every candidate detail. Ask: 'If a skeptical reader only saw this one sentence, would it compel them to accept my inference, or could they shrug and say it proves very little?' Discard merely true background facts—like tourist reactions—and lead with concrete measurements, cause-and-effect links, or direct multi-species outcomes.",
    transfer: {
      setting: "Public library funding brief",
      prompt: "A city budget report argues that extending evening library hours improves eighth-grade coursework completion. Which citation from the report most strongly backs that claim?",
      choices: [
        "After the branch added two weeknight hours, homework-hub sign-ins rose 64 percent and students completed 410 more online research assignments per month",
        "The main library building opened in 1962 and features tall arched windows facing the municipal park",
        "Several librarians reported that autumn evenings feel quieter than crowded Saturday afternoons",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this energy brief: 'Modern geothermal heat pumps draw steady 55-degree warmth from ten feet underground, cutting winter heating bills by 48 percent in a five-year Minnesota school trial, though the shiny brass manifolds look sleek in basement utility rooms.' Which citation most strongly supports the inference that geothermal upgrades yield long-term operating savings?",
      choices: [
        "The shiny brass manifolds inside the basement utility room create a tidy, modern visual layout",
        "Underground temperatures ten feet beneath the schoolyard hover near 55 degrees during autumn",
        "A five-year Minnesota school trial documented a 48 percent reduction in winter heating costs",
      ],
      correct: 2,
      rubric: {
        what: "selecting and citing the single piece of textual evidence that most strongly supports an explicit or inferred informational analysis",
        notYet: "Cites any factually accurate sentence from the passage without weighing whether it directly proves the analytical claim.",
        partly: "Selects relevant evidence that hints at the claim, needing coaching to choose measurable or causal proof over general descriptions.",
        yes: "Distinguishes strongest evidence from merely true or tangential details and leads with the proof that directly substantiates explicit or inferred claims.",
      },
    },
  },

  "ccss.ela.8.ri.10": {
    materials: "independent literary-nonfiction annotation guide (Craft, Evidence, Context, Evaluation) and archival memoir packet",
    stimulus:
      "From 'Night Shift at the Foundry' (Literary Nonfiction)\nBy 1894, the Bessemer converter along the Allegheny River had become a second sun that never set. Payroll ledgers preserved in the county archive record twelve-hour rotations split by a brass whistle loud enough to rattle kitchen teacups half a mile uphill. My great-grandfather's paybook lists two dollars and ten cents a shift beside neat pencil tallies of coal dust scrubbed from coat collars. When historians chart industrial output in crisp rising curves, they measure tonnage accurately—yet the kitchen clock, reset to the furnace's pulse, records a quieter transformation in how working families measured rest, meals, and citizenship.",
    teach:
      "Reading top-band Grades 6–8 literary nonfiction independently means tracking two strands at once: verifiable historical evidence and literary craft working together to advance an author's insight. In 'Night Shift at the Foundry', the author anchors the essay in primary artifacts—1894 county payroll ledgers and a great-grandfather's two-dollar-ten-cent paybook—while using figurative language ('a second sun that never set,' 'rattle kitchen teacups,' 'the furnace's pulse') to show how industrial machinery dictated domestic life. Evaluating this high-band text requires seeing how the closing contrast between 'crisp rising curves' and 'the kitchen clock' critiques histories that track only tonnage while overlooking human cost.",
    guided: {
      prompt: "In 'Night Shift at the Foundry', why does the author contrast historians' 'crisp rising curves' with 'the kitchen clock, reset to the furnace's pulse'?",
      choices: [
        "To argue that nineteenth-century steel mills failed to keep accurate records of annual iron tonnage",
        "To show that economic charts capture production totals while missing how round-the-clock factory shifts reshaped everyday family life",
        "To complain that pocket watches and kitchen clocks sold in 1894 kept unreliable time near rivers",
      ],
      correct: 1,
      hint: "Notice what the author grants ('they measure tonnage accurately') right before the dash—and what the kitchen clock captures instead.",
    },
    practice: {
      prompt: "How does calling the Bessemer converter 'a second sun that never set' function within this literary nonfiction passage?",
      choices: [
        "It supplies a technical meteorology report about Allegheny River valley temperatures during winter",
        "It suggests that foundry owners installed glass skylights so workers could read payroll ledgers outdoors",
        "It conveys the relentless, around-the-clock glare of continuous industrial labor overriding natural day-and-night cycles",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each element from 'Night Shift at the Foundry' by the literary-nonfiction strand it represents.",
      pairs: [
        ["1894 county payroll ledgers recording twelve-hour shifts", "Archival primary-source evidence"],
        ["'a second sun that never set'", "Figurative metaphor showing nonstop industrial schedule"],
        ["Great-grandfather's $2.10 paybook and scrubbed collars", "Personal family artifact grounding lived experience"],
        ["Critique of tonnage charts missing human rhythms", "Reflective analytical claim evaluating historical framing"],
      ],
    },
    check: {
      prompt: "What makes 'Night Shift at the Foundry' a strong model of literary nonfiction rather than either pure fiction or a dry encyclopedia entry?",
      choices: [
        "It weaves verifiable archival documents and family wage records with deliberate imagery to interpret social history",
        "It invents fictional steelworkers and dramatic dialogue while avoiding any dates, wages, or historical sites",
        "It lists chronological steel-production totals without offering any voice, figurative craft, or human perspective",
      ],
      correct: 0,
    },
    reteach:
      "When tackling complex literary nonfiction on your own, read with a four-corner checklist instead of waiting for a guide. Corner 1 spots the factual spine (dates, ledgers, scientific measurements). Corner 2 unpacks the literary craft (metaphors, sensory anchors, rhythms). Corner 3 traces the pivot sentence—often signaled by 'yet' or a dash—where the author reveals the deeper thesis. Corner 4 evaluates how well the evidence and voice together earn that larger claim.",
    transfer: {
      setting: "Documentary essay collection",
      prompt: "A naturalist memoir blends fifty years of banding-station migration counts with a memory of autumn warblers tapping against downtown glass towers, concluding that 'our skylines have grown taller than our foresight.' What independent reading synthesis best captures the essay's achievement?",
      choices: [
        "The essay mixes unrelated genres, weakening the fifty-year census numbers with an emotional memory",
        "The essay unites long-term empirical bird counts with vivid personal observation to critique shortsighted urban design",
        "The essay functions primarily as an architectural blueprint for installing brighter skyscraper spotlights",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this literary-nonfiction excerpt: 'Ship manifests from 1908 list 412 barrels of salted cod beside six cratefuls of letters bound for Lisbon; a customs clerk stamped only the barrels as valuable cargo, yet every battered cedar chest of ink carried the ballast that kept two distant harbors tethered.' Which independent evaluation captures the author's method and central point?",
      choices: [
        "The author misreads the 1908 manifest by treating wooden cargo crates as literal iron weights used to steer boats",
        "The author uses purely statistical maritime trade records to prove cod prices rose sharply in Lisbon",
        "The author pairs an archival customs manifest with the metaphor of 'ballast' to argue that human correspondence held communities together beyond economic value",
      ],
      correct: 2,
      rubric: {
        what: "independently comprehending and evaluating complex Grade 8 literary nonfiction by integrating archival evidence, figurative craft, and central perspective",
        notYet: "Summarizes only isolated surface facts or misreads figurative commentary as literal reporting in complex nonfiction.",
        partly: "Grasps the basic topic and factual details independently, needing prompting to connect literary craft to the author's broader evaluative claim.",
        yes: "Independently synthesizes primary evidence, figurative devices, and reflective structure to evaluate top-band middle-school literary nonfiction.",
      },
    },
  },

  "ccss.ela.8.ri.2": {
    materials: "central-idea architecture diagram (Core Idea + Supporting Pillars + Objective Summary Filter) and wildlife article",
    stimulus:
      "How Nighttime Light Reshapes Migrating Songbirds\nEvery spring and autumn, billions of songbirds travel after dusk, steering by star patterns and Earth's magnetic field. Bright urban skyglow scrambles those cues, pulling exhausted warblers and thrushes down into glittering downtown canyons where they circle illuminated towers until dawn. Ornithologists estimate that glass collisions kill hundreds of millions of birds annually in North America, with peaks occurring during foggy nights when lighted windows loom brightest. Yet field trials prove the crisis is solvable: when Chicago's 'Lights Out' program dimmed upper-floor office lights during migration weeks, building collisions at a major lakefront convention hall plummeted by 80 percent.",
    teach:
      "Determining a Grade 8 central idea means seeing how supporting ideas interlock to build a full message—not stopping at a one-word topic like 'birds.' In this article, the central idea is that artificial city lighting severely disrupts nocturnal bird migration, yet targeted dimming policies sharply cut fatal collisions. Notice how each supporting idea advances that spine: paragraph details explain *why* night light harms navigation (scrambling star and magnetic cues), quantify the *scale* of the danger (hundreds of millions of glass strikes), and prove *feasibility* of a remedy (Chicago's 80 percent drop). An objective summary captures that whole arc accurately without inserting personal opinions like 'city leaders are careless.'",
    guided: {
      prompt: "Which statement captures the full central idea of 'How Nighttime Light Reshapes Migrating Songbirds' rather than only one supporting detail?",
      choices: [
        "Songbirds prefer traveling during spring and autumn evenings because daytime predators remain active",
        "Chicago built a large convention hall near the lakefront that stays open late during foggy nights",
        "Artificial city light disrupts nocturnal songbird navigation and causes massive collisions, yet dimming tall buildings during migration dramatically reduces deaths",
      ],
      correct: 2,
      hint: "Include both halves of the article's arc: the problem caused by nighttime light and the proven solution introduced after 'Yet.'",
    },
    practice: {
      prompt: "How does the supporting detail about Chicago's 'Lights Out' program develop the article's central idea?",
      choices: [
        "It shifts the passage from diagnosing an ecological hazard to demonstrating with measured data that practical lighting changes rapidly curb bird deaths",
        "It contradicts the earlier ornithologists' estimates by claiming glass collisions occur only in lakeside Midwestern cities",
        "It introduces an unrelated history of architectural design to show how office skyscrapers lower electricity costs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each supporting idea from the songbird article to the structural job it performs in developing the central idea.",
      pairs: [
        ["Songbirds navigate after dusk using stars and magnetic fields", "Establishes the biological baseline vulnerable to glare"],
        ["Urban skyglow pulls exhausted flocks into illuminated towers", "Explains the mechanism connecting city lights to collisions"],
        ["Hundreds of millions of birds die annually in glass strikes", "Documents the national scale and urgency of the hazard"],
        ["Chicago's dimming program cut convention-hall strikes by 80%", "Demonstrates concrete proof that a targeted remedy works"],
      ],
    },
    check: {
      prompt: "Three students draft one-sentence summaries of the article. Which draft is a genuinely objective summary?",
      choices: [
        "Selfish skyscraper owners leave pointless office lights burning all night and ought to face steep fines until they save innocent songbirds.",
        "Bright city lighting confuses nocturnal migrating songbirds and drives fatal window strikes, though dimming high-rise lights during migration seasons cut collisions by 80 percent in a Chicago trial.",
        "Migrating warblers and thrushes are fascinating travelers that use magnetic fields every spring and look stunning near Chicago's lakefront.",
      ],
      correct: 1,
    },
    reteach:
      "Build a central idea like a bridge resting on pillars. First, list the three or four supporting pillars—here: navigation baseline, light-induced trap, scale of loss, and Chicago's 80 percent drop. Next, lay a single beam across *every* pillar so none is left dangling; if your sentence covers only collisions and skips the dimming solution, widen the beam. Finally, pass your summary through an objectivity filter: strip out value judgments ('selfish,' 'amazing,' 'should') and stick strictly to what the text establishes.",
    transfer: {
      setting: "School board sustainability summary",
      prompt: "A district report explains that cafeteria food waste adds methane to landfills, shows how share tables and trayless lunches trimmed waste by 35 percent at two pilot middle schools, and estimates $42,000 in annual hauling savings. Which objective summary reflects the central idea and its supporting cast?",
      choices: [
        "Every school board member should feel proud of pilot cafeterias because trayless lunches are clearly the smartest policy ever adopted.",
        "Methane gas from landfills threatens regional air quality whenever students throw away extra vegetables.",
        "District pilot schools demonstrated that share tables and trayless service curb landfill-bound cafeteria waste by 35 percent while saving significant hauling costs.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this brief: 'Ancient Roman aqueducts relied on precise gravity slopes rather than mechanical pumps to carry spring water forty miles into cities. Underground clay pipes kept water cool and shielded it from dust, while raised stone arches bridged only deep valleys. Today, civil engineers study those low-energy gradients to design drought-resilient water lines.' Which statement best analyzes how the supporting ideas develop the central idea?",
      choices: [
        "Details on gravity slopes, buried pipes, and selective stone arches explain the engineering ingenuity that still guides modern low-energy water design",
        "The mention of forty-mile stone arches proves Roman engineers ignored underground pipes whenever crossing mountain valleys",
        "The closing reference to modern drought replaces the main idea so the passage is really about twenty-first-century rainfall",
      ],
      correct: 0,
      rubric: {
        what: "determining a central idea, tracing how supporting ideas build it across an informational text, and crafting an objective summary",
        notYet: "Names a broad topic or copies one colorful fact while mixing personal opinions into the summary.",
        partly: "Identifies the central idea accurately for part of the text, needing refinement to connect later supporting pivots or remove evaluative bias.",
        yes: "Articulates the full central idea, explains how each supporting idea advances it, and summarizes the passage accurately and objectively.",
      },
    },
  },

  "ccss.ela.8.ri.3": {
    materials: "connection-device cards (Comparison, Analogy, Category), three-column timeline mat, and communications essay",
    stimulus:
      "Three Waves of Long-Distance Messaging\nBefore instant texting, societies crossed distance using three distinct transmission categories: visual, electrical, and photonic. In the 1790s, French engineer Claude Chappe erected hilltop semaphore towers whose pivoting wooden arms signaled messages across miles—an approach limited by fog and nightfall. Five decades later, Samuel Morse's electrical telegraph liberated messages from clear skies, yet both Morse and Chappe still relied on skilled human operators stationed at relay hubs. Modern fiber-optic cables pulse laser light through hair-thin glass strands; every fifty miles, optical amplifiers boost fading signals much like Pony Express riders swapping fresh horses to keep urgent dispatches racing coast to coast.",
    teach:
      "Authors rarely pile people, inventions, and eras together at random; they use deliberate devices—categories, comparisons/contrasts, and analogies—to show how elements connect and split apart. Look at the three moves in 'Three Waves of Long-Distance Messaging.' First, categorizing messaging into 'visual, electrical, and photonic' groups centuries of hardware by physical medium. Second, comparing and contrasting Claude Chappe and Samuel Morse distinguishes their weather limits (semaphore stopped by fog versus all-weather wire) while highlighting a shared bottleneck (human relay operators). Third, the analogy comparing optical amplifiers to Pony Express riders swapping fresh horses makes unfamiliar fiber-optic physics immediately tangible.",
    guided: {
      prompt: "In 'Three Waves of Long-Distance Messaging', how does the author both connect and distinguish Claude Chappe's semaphore and Samuel Morse's telegraph?",
      choices: [
        "The author distinguishes them by weather limits (Chappe's visual towers failed in fog while Morse's wires worked anytime) yet connects them through their shared reliance on human relay operators",
        "The author groups both inventions under the photonic category because both relied on brightly lit hilltop beacons",
        "The author argues that Chappe and Morse collaborated in France during the 1790s to lay underground glass cables",
      ],
      correct: 0,
      hint: "Look closely at sentence 3—notice the contrast ('liberated messages from clear skies') right beside the shared link ('yet both ... still relied on').",
    },
    practice: {
      prompt: "What analytical purpose does the author's Pony Express analogy serve in the final sentence of the passage?",
      choices: [
        "It argues that fiber-optic networks travel more slowly across open prairies than mounted nineteenth-century riders",
        "It clarifies how optical amplifiers refresh weakening laser pulses over long distances by linking an unfamiliar technology to a familiar relay image",
        "It proves that Samuel Morse modeled the original electrical telegraph directly on frontier horse-trading routes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each textual move from 'Three Waves of Long-Distance Messaging' to the specific connective device the author deploys.",
      pairs: [
        ["Grouping systems into visual, electrical, and photonic waves", "Categorization organizing technologies by physical medium"],
        ["Contrasting Chappe's fog limits with Morse's all-weather wire", "Comparison distinguishing capabilities between inventors"],
        ["Linking Chappe and Morse through trained relay operators", "Comparison highlighting an unexpected shared dependency"],
        ["Likening optical amplifiers to Pony Express horse swaps", "Analogy translating technical physics into a concrete parallel"],
      ],
    },
    check: {
      prompt: "Why does categorizing messaging technologies by transmission medium (visual, electrical, photonic) deepen a reader's analysis more than listing inventions strictly by inventor name?",
      choices: [
        "It eliminates the need to mention any historical engineers, dates, or limitations in the passage",
        "It proves that visual messaging disappeared permanently the year electrical wires were invented",
        "It highlights the underlying scientific shift powering each leap in speed and reliability across centuries",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing RI.8.3, act like an architect studying blueprints: ask *how* the author wired two ideas together. Did the writer sort items into labeled buckets (categories)? Did the writer place two people or eras side by side to show a surprising similarity or sharp boundary (comparison/contrast)? Or did the writer borrow a familiar real-world process—like swapping horses at a relay post—to illuminate an abstract mechanism (analogy)? Naming the exact connective device reveals why the author linked those elements on purpose.",
    transfer: {
      setting: "Medical history exhibit",
      prompt: "A museum wall panel divides historical immunity methods into three categories—live variolation, weakened-pathogen vaccines, and mRNA templates—and compares mRNA to 'a temporary recipe card the cell reads and recycles without ever storing the raw germ.' How do category and analogy work together here?",
      choices: [
        "Categories organize medical milestones by how each triggers immunity, while the recipe-card analogy clarifies how mRNA teaches cells safely without introducing live germs",
        "Categories prove that older vaccines never worked, while the recipe-card analogy shows doctors cooked medicine in hospital kitchens",
        "Both devices function strictly as chronological timelines listing the birth years of famous immunologists",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this civics excerpt: 'Municipal governments divide spending into two categories: capital budgets for multi-decade assets like bridges and operating budgets for yearly needs like bus fuel. Treating an operating shortfall with a thirty-year capital bond resembles taking out a home mortgage to pay a weekly grocery bill.' How does the author connect and distinguish ideas here?",
      choices: [
        "The author blurs capital and operating budgets together to prove cities should stop purchasing bus fuel entirely",
        "The author distinguishes long-term from recurring expenses through categories, then uses a mortgage-and-groceries analogy to expose the risk of mismatched borrowing",
        "The author compares bridge construction to supermarket chains solely to explain why bridge tolls vary by season",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how an informational text connects and distinguishes individuals, ideas, or events through comparisons, analogies, and categories",
        notYet: "Retells isolated facts about each person or concept without identifying how the author grouped, contrasted, or linked them.",
        partly: "Identifies a comparison, category, or analogy in the text, needing support to explain how that device clarifies distinctions or relationships.",
        yes: "Accurately identifies categories, comparisons, and analogies and analyzes how each deliberate device illuminates connections and distinctions.",
      },
    },
  },

  "ccss.ela.8.ri.4": {
    materials: "word-impact dissection cards (Technical / Figurative / Connotative / Allusion), tone wheel, and tech-policy editorial",
    stimulus:
      "Editorial: 'A Trojan Horse in the Terms of Service'\nMost teenagers tap 'Accept' on a free app's forty-page agreement without suspecting they have wheeled a digital Trojan horse straight into their backpacks. Beneath cheerful pastel icons, background telemetry silently harvests precise geolocation logs and sells behavioral profiles to third-party brokers. Like slot machines calibrated for one more pull, infinite-scroll feeds nudge users back whenever attention dips—while burying privacy controls behind maze-like opt-out defaults.",
    teach:
      "Serious Grade 8 nonfiction weaves technical precision with figurative punch, loaded connotations, and allusions to steer tone. In this editorial, technical terms—'telemetry,' 'geolocation,' and 'opt-out defaults'—establish credible industry expertise. Against that cool technical backdrop, the mythological allusion to a 'digital Trojan horse' warns readers that a seemingly free gift hides a stealthy invader inside. Meanwhile, the analogy comparing infinite-scroll feeds to 'slot machines calibrated for one more pull' and predatory verbs like 'harvests' and 'burying' tilt the tone from neutral reporting into urgent, skeptical warning.",
    guided: {
      prompt: "How does the allusion to a 'digital Trojan horse' shape both the meaning and tone of the opening sentence?",
      choices: [
        "It suggests that smartphone software originated in ancient Greek engineering guilds",
        "It frames free apps as appealing gifts that secretly smuggle surveillance into users' lives, creating an alarmed, cautionary tone",
        "It lightens the editorial's mood by turning forty-page privacy contracts into an adventure tale",
      ],
      correct: 1,
      hint: "Recall what happened in the Trojan War when citizens willingly rolled a gift horse through their own gates—and link that to tapping 'Accept.'",
    },
    practice: {
      prompt: "Why does the editorialist choose the verb 'harvests' ('silently harvests precise geolocation logs') instead of a neutral verb like 'collects'?",
      choices: [
        "Because 'harvests' is a required software-engineering term found inside smartphone coding manuals",
        "Because 'harvests' praises tech companies for cultivating healthy digital communities for teenagers",
        "Because 'harvests' treats users' personal movements like a crop extracted for corporate profit, sharpening the critical tone",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each phrase from 'A Trojan Horse in the Terms of Service' by the type of word choice and rhetorical impact it creates.",
      pairs: [
        ["'telemetry' and 'opt-out defaults'", "Technical terms establishing industry accuracy"],
        ["'wheeled a digital Trojan horse into their backpacks'", "Mythological allusion signaling hidden betrayal inside a gift"],
        ["'Like slot machines calibrated for one more pull'", "Analogy portraying app design as engineered compulsion"],
        ["'silently harvests' and 'maze-like'", "Connotative language projecting stealth and frustration"],
      ],
    },
    check: {
      prompt: "What effect is created by placing 'cheerful pastel icons' immediately before 'background telemetry silently harvests precise geolocation logs'?",
      choices: [
        "The sharp tonal contrast exposes a gap between a friendly surface appearance and intrusive hidden tracking",
        "The pairing proves that pastel screen colors drain less smartphone battery than dark-mode layouts",
        "The description indicates that the editorialist admires the graphic design more than privacy laws",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing loaded prose, separate the writer's words into two trays. Tray A holds technical terms ('telemetry,' 'geolocation') that carry exact, objective definitions and build authority. Tray B holds figurative, connotative, and allusive choices ('Trojan horse,' 'slot machines,' 'harvests') that supply the emotional voltage. Ask yourself: if you swapped every Tray B phrase for plain neutral words, how would the author's attitude flatten? The gap between the original and the plain version shows the exact tonal impact.",
    transfer: {
      setting: "Environmental policy commentary",
      prompt: "A hydrologist writes: 'Shrinking alpine snowpack is the canary in the coal mine for western reservoirs; ignoring dropping groundwater recharge rates today mortgages our grandchildren's harvests.' How do the allusion and figurative verb shape the tone?",
      choices: [
        "They establish a playful, nostalgic mood celebrating historic nineteenth-century mining towns",
        "The mining allusion casts melting snowpack as an urgent early hazard signal, and 'mortgages' frames inaction as reckless debt pushed onto future generations",
        "They serve purely as literal geological terms describing bird habitats near underground coal seams",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this sports-medicine article: 'Treating youth pitch-count limits as mere suggestions turns an athlete's elbow into a ticking metronome; orthopedic surgeons warn that repetitive ulnar-ligament microtears quietly stockpile damage long before pain surfaces.' Which analysis accurately explains the impact of the author's technical and figurative choices?",
      choices: [
        "The technical phrase 'ulnar-ligament microtears' creates humor, while 'ticking metronome' argues that baseball games need faster music",
        "The author avoids figurative language entirely so the paragraph maintains a strictly detached medical tone",
        "Technical anatomy terms build medical authority while the 'ticking metronome' analogy and 'stockpile' convey an urgent warning about hidden cumulative injury",
      ],
      correct: 2,
      rubric: {
        what: "analyzing technical, figurative, and connotative meanings—including analogies and allusions—and explaining how they shape tone in informational prose",
        notYet: "Defines isolated words literally without explaining how analogies, allusions, or loaded verbs steer the passage's tone.",
        partly: "Identifies an allusion, analogy, or loaded word accurately, needing depth to connect that choice to the author's overall tone and argument.",
        yes: "Distinguishes technical, figurative, and connotative meanings and insightfully analyzes how analogies, allusions, and diction shape meaning and tone.",
      },
    },
  },

  "ccss.ela.8.ri.5": {
    materials: "numbered-sentence dissection strips, paragraph-role cards (Hook / Pivot / Mechanism / Refinement / Contrast / Takeaway), and materials-science excerpt",
    stimulus:
      "Why Concrete Ages Faster Than Roman Mortar (Single Paragraph)\n(1) Most drivers assume modern highway concrete must be stronger than two-thousand-year-old Roman harbor walls. (2) Yet coastal engineers have found that Roman marine concrete actually grows sturdier after centuries of crashing waves, whereas modern concrete often crumbles within fifty years. (3) The secret lies in hot-mixed volcanic ash and tiny white pockets of quicklime locked inside the ancient blend. (4) Whenever hairline fractures let rainwater or seawater seep inside, those lime pockets dissolve and recrystallize, automatically sealing cracks before they widen. (5) Modern Portland cement, by contrast, lacks those reactive lime clasts, leaving interior steel rebar exposed to rust that splits the slab from within. (6) Copying this self-healing chemistry could dramatically extend the lifespan of contemporary coastal bridges and seawalls.",
    teach:
      "Grade 8 RI.8.5 zooms inside a single paragraph to see how every sentence acts like a precision gear refining one key concept. Watch the six sentences of this materials-science paragraph work in sequence: sentence 1 voices a common assumption; sentence 2 pivots sharply with 'Yet' to introduce the surprising counter-fact; sentence 3 unveils the core chemical ingredients; sentence 4 refines the concept by explaining the active self-healing mechanism triggered by water; sentence 5 sharpens the concept further through contrast with rusting modern rebar; and sentence 6 zooms out to the modern engineering payoff. Removing or swapping even one sentence breaks the logical chain.",
    guided: {
      prompt: "In the numbered paragraph on Roman mortar, what specific role does sentence 4 ('Whenever hairline fractures let rainwater or seawater seep inside...') play in developing the key concept?",
      choices: [
        "It contradicts sentence 3 by arguing that volcanic ash weakens mortar whenever ocean storms hit",
        "It shifts the paragraph to a new topic about ancient Roman shipbuilding tools and harbor taxes",
        "It refines sentence 3 by explaining the exact dynamic process through which quicklime pockets repair cracks when water enters",
      ],
      correct: 2,
      hint: "Sentence 3 names the ingredients ('volcanic ash and pockets of quicklime'). Ask what sentence 4 adds that sentence 3 has not yet explained.",
    },
    practice: {
      prompt: "How do sentences 1 and 2 work together to launch the paragraph's structure?",
      choices: [
        "Sentence 1 states a widespread assumption so sentence 2 can overturn it with a sharp contrast, focusing attention on the puzzle of Roman durability",
        "Sentence 1 and sentence 2 repeat the same claim in identical words to emphasize that highways need frequent repaving",
        "Sentence 1 presents the engineering conclusion first, and sentence 2 provides a minor side footnote about drivers",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each numbered sentence from the Roman mortar paragraph to the exact structural job it executes.",
      pairs: [
        ["Sentence 1 (drivers assuming modern concrete must be stronger)", "Introduces a conventional misconception to set up contrast"],
        ["Sentence 2 (coastal engineers finding Roman concrete grows sturdier)", "Pivots to the core claim challenging the opening assumption"],
        ["Sentence 5 (modern Portland cement lacking reactive lime clasts)", "Contrasts modern corrosion to highlight why the ancient formula excels"],
        ["Sentence 6 (copying self-healing chemistry for modern coastal bridges)", "Connects the scientific mechanism to future practical impact"],
      ],
    },
    check: {
      prompt: "What would the paragraph lose if an editor deleted sentence 5 ('Modern Portland cement, by contrast...') while keeping sentences 1 through 4 and 6?",
      choices: [
        "The reader would no longer know how long ago ancient Roman harbor walls were constructed",
        "The paragraph would lose the direct chemical explanation for *why* modern concrete crumbles faster, weakening the contrast raised in sentence 2",
        "Sentence 4 would stop making sense because quicklime pockets require modern steel rebar to dissolve",
      ],
      correct: 1,
    },
    reteach:
      "Dissecting a tight nonfiction paragraph works like labeling parts of a bridge: do not merely summarize *what* each sentence says—name *what job* each sentence does for the sentence before and after it. Ask: does this sentence challenge an assumption? Introduce a cause? Zoom in to refine a mechanism? Contrast a counter-case? State an implication? Testing what breaks if you remove that one sentence reveals its exact structural role.",
    transfer: {
      setting: "Economics textbook paragraph",
      prompt: "Consider this five-sentence economics paragraph: '(1) Buyers rarely wait passively when they believe prices will jump next month. (2) Instead, anticipating higher prices pushes families to stock up immediately. (3) That sudden rush empties store shelves and gives sellers reason to raise tags even sooner. (4) Unlike a temporary storm shortage that fades once trucks roll in, expectation-driven price hikes can feed on themselves for months. (5) Central banks therefore monitor consumer surveys closely alongside factory data.' What role does sentence 4 serve?",
      choices: [
        "It repeats sentence 1's opening claim without adding any fresh distinction",
        "It provides a concluding recommendation explaining why shoppers should ignore weather forecasts",
        "It sharpens the concept of expectation-driven inflation by contrasting its self-reinforcing cycle against short-lived supply disruptions",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this numbered astronomy paragraph: '(1) Comets are often nicknamed dirty snowballs, yet that label oversimplifies their rugged crusts. (2) Close-up probe photographs of Comet 67P revealed steep cliffs, dusty boulders, and pitted plains harder than packed ice. (3) Only when sunlight bakes through that dark outer shell do buried volatile gases erupt into bright jets. (4) Understanding this layered armor explains why spacecraft anchors bounced off the surface during the 2014 landing.' Which analysis accurately explains sentence 3's structural function?",
      choices: [
        "Sentence 3 bridges the hard-crust description in sentence 2 and the mission puzzle in sentence 4 by explaining how buried gases react beneath the dark shell",
        "Sentence 3 abandons the paragraph's focus on Comet 67P to argue that the 'dirty snowball' nickname is completely accurate",
        "Sentence 3 serves as a concluding summary that replaces the evidence gathered by the 2014 spacecraft landing",
      ],
      correct: 0,
      rubric: {
        what: "analyzing the internal structure of an informational paragraph and explaining the precise role of individual sentences in developing and refining a key concept",
        notYet: "Paraphrases what a sentence mentions without explaining its structural role relative to surrounding sentences and the key concept.",
        partly: "Labels the opening or closing sentence's role accurately, needing support to explain how interior sentences refine, contrast, or bridge concepts.",
        yes: "Pinpoints the exact functional job of each sentence in a paragraph and explains how removing or altering a sentence shifts conceptual clarity.",
      },
    },
  },

  "ccss.ela.8.ri.6": {
    materials: "counterargument-response matrix (Author's Stance / Opposing View Acknowledged / Concession / Rebuttal Evidence) and policy editorial",
    stimulus:
      "Opinion Essay: 'Keep Later Start Times for Middle Schools'\nShifting middle-school first bell from 7:30 a.m. to 8:35 a.m. should remain permanent district policy. Critics understandably worry that a later dismissal trims daylight for autumn sports and forces bus routes to be redrawn at added expense. Those scheduling pressures are real, and athletic directors worked hard during last fall's transition. Yet our district's own transportation audit showed that swapping high-school and elementary bus tiers held net routing costs flat, while portable field lighting solved practice windows. More importantly, circadian sleep research confirms adolescent brains naturally delay melatonin release past 10:30 p.m., and our first-year data already show a 22 percent drop in morning tardiness and fewer afternoon nurse visits.",
    teach:
      "Skilled Grade 8 authors strengthen their point of view not by pretending critics do not exist, but by acknowledging conflicting viewpoints fairly and answering them with stronger evidence. In this essay, the author's purpose is to defend keeping an 8:35 a.m. middle-school start time. Notice the disciplined three-step counterargument move: first, the author accurately names opposing concerns (sports daylight and bus costs); second, the author grants a fair concession ('Those scheduling pressures are real'); third, the author answers each concern directly—using the district's own bus-tier audit and portable lighting to neutralize logistics, then pivoting to adolescent sleep biology and a 22 percent tardiness drop to outweigh remaining friction.",
    guided: {
      prompt: "How does the author strengthen their credibility when addressing critics' concerns about sports daylight and bus routing?",
      choices: [
        "By acknowledging those concerns fairly as real scheduling pressures before countering them with the district's bus-tier audit and portable field lighting",
        "By insisting that after-school athletics do not matter to middle-school students or local families",
        "By hiding the existence of bus-routing challenges so readers focus exclusively on melatonin biology",
      ],
      correct: 0,
      hint: "Look at sentences 2 through 4: notice how the author treats the opposing viewpoint before bringing in the audit data.",
    },
    practice: {
      prompt: "Which phrase in the essay signals the author's concession to the other side, and what immediately follows it?",
      choices: [
        "'portable field lighting solved practice windows,' followed by a request to cancel morning bus service",
        "'Those scheduling pressures are real,' followed by 'Yet' introducing district audit data that answers the cost and daylight objections",
        "'circadian sleep research confirms,' followed by an admission that earlier bells improved afternoon attendance",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Map each part of 'Keep Later Start Times for Middle Schools' to its exact rhetorical move in managing conflicting viewpoints.",
      pairs: [
        ["'Shifting first bell to 8:35 a.m. should remain permanent policy'", "Author's explicit point of view and policy claim"],
        ["'Critics understandably worry about sports daylight and bus routes'", "Acknowledgment of conflicting viewpoints"],
        ["'Those scheduling pressures are real, and directors worked hard'", "Measured concession validating opponents' effort"],
        ["'Swapping bus tiers held costs flat' and '22% drop in tardiness'", "Evidence-backed rebuttal answering opposing concerns"],
      ],
    },
    check: {
      prompt: "Suppose a rival columnist had written: 'Only lazy parents who want extra sleep oppose 7:30 a.m. bells.' How does the essay above handle conflicting viewpoints differently?",
      choices: [
        "Both writers refuse to mention opposing concerns because counterarguments weaken persuasive essays",
        "The essay above changes sides halfway through and ends up endorsing the 7:30 a.m. schedule",
        "The essay above treats critics respectfully and answers concrete logistical objections with audited district evidence rather than name-calling",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing RI.8.6, look for a three-beat rhythm inside any persuasive or explanatory text. Beat 1: What is the author's stance or purpose? Beat 2: Where does the author bring an opposing viewpoint or conflicting piece of evidence onto the stage—often signaled by 'critics argue,' 'admittedly,' or 'some studies suggest'? Beat 3: How does the author respond—by refuting the claim with stronger data, conceding a minor part while proving a larger priority outweighs it, or showing a practical workaround?",
    transfer: {
      setting: "Neighborhood zoning forum",
      prompt: "A city planner proposing protected bike lanes writes: 'Main Street shopkeepers rightly fear losing twelve curbside parking spots during weekend rushes. However, pedestrian-count logs from three comparable corridors show foot-and-bike traffic lifted storefront sales by 14 percent once rear-lot signage opened.' How does the planner respond to conflicting viewpoints?",
      choices: [
        "By acknowledging shopkeepers' parking worry fairly and answering it with comparable sales data plus a rear-lot signage solution",
        "By claiming Main Street shops have no weekend customers and therefore need zero parking spaces",
        "By abandoning the bike-lane proposal immediately after mentioning curbside parking",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this energy commentary: 'Opponents correctly point out that offshore wind turbines require high upfront cable investments compared with patching aging gas plants. Yet twenty-year lifecycle figures show zero fuel volatility and declining maintenance costs, paying back initial wiring within nine years.' Which analysis accurately describes the author's point of view and counterargument strategy?",
      choices: [
        "The author remains completely undecided because upfront cable expenses and lifecycle fuel savings cancel each other out",
        "The author favors offshore wind and responds to upfront-cost criticism by conceding initial expense while reframing the comparison over a twenty-year payback horizon",
        "The author rejects offshore wind by highlighting high upfront wiring bills and ignoring lifecycle savings",
      ],
      correct: 1,
      rubric: {
        what: "determining an author's point of view or purpose and analyzing how the author acknowledges and answers conflicting evidence or viewpoints",
        notYet: "Confuses an acknowledged counterargument with the author's own stance or misses where the author answers opposing evidence.",
        partly: "Identifies the author's stance and notes an opposing view, needing precision to explain how the author concedes, refutes, or outweighs it.",
        yes: "Accurately identifies the author's point of view and analyzes the exact strategy—concession, refutation, or reframing—used to answer conflicting viewpoints.",
      },
    },
  },

  "ccss.ela.8.ri.7": {
    materials: "medium-tradeoff comparison grid (Print / Digital Interactive / Documentary Video / Audio Podcast) and curator memo",
    stimulus:
      "Curator's Planning Memo: Presenting the 1906 San Francisco Earthquake\nOur museum team is choosing mediums for an eighth-grade exhibit on the 1906 quake and fires:\n• Format A (Print Archival Report): Prints exact fault-slip tables, historic newspaper transcripts, and footnoted engineering specs readers can pause and verify line by line.\n• Format B (Six-Minute Documentary Video): Combines 1906 newsreel footage, animated fault rupture graphics, and eyewitness voiceovers, though fixed pacing moves past numeric tables quickly.\n• Format C (Interactive Digital Map): Lets learners scrub an hour-by-hour time slider watching fires cross city blocks and click hydrants that lost pressure, yet requires screen access and offers shorter narrative text.\n• Format D (Audio Podcast Interview): Captures a seismologist's nuanced voice and live questioning about modern retrofits, without visual maps or archival photographs.",
    teach:
      "No single medium is 'best' for every informational job; each format trades one strength for a limitation. Evaluating mediums in Grade 8 means matching format features directly to what a learner needs to understand. Format A (print archival report) excels at slow, citable precision—letting readers verify footnoted specs—yet cannot animate how a fault slips or fires spread hour by hour. Format B (documentary video) delivers emotional eyewitness tone and motion graphics, though its linear pace glosses over dense data tables. Format C (interactive map) makes spatial-temporal cause and effect hands-on via the time slider, while Format D (audio podcast) conveys conversational nuance without visual spatial clarity.",
    guided: {
      prompt: "If an eighth-grade class specifically needs to trace *how broken water mains allowed fires to spread block by block over three days*, which medium offers the strongest advantage and what tradeoff comes with it?",
      choices: [
        "Format D (audio podcast), because listening to spoken dialogue automatically displays neighborhood hydrant maps",
        "Format C (interactive digital map), because learners can scrub hourly fire expansion and click failed hydrants—trading off deeper narrative commentary and requiring screen access",
        "Format A (print archival report), because printed footnotes animate live flame progression across San Francisco blocks",
      ],
      correct: 1,
      hint: "Match the spatial, hour-by-hour goal to the format built for geographic scrubbing, then check the limitation noted in that same bullet.",
    },
    practice: {
      prompt: "What distinct advantage does Format A (print archival report) hold over Format B (six-minute documentary video) for students writing an evidence-based research paper?",
      choices: [
        "Print reports supply eyewitness voiceovers and historic film footage that documentary videos omit",
        "Print reports require zero reading stamina because animated graphics summarize every engineering fact",
        "Print reports let students pause, cross-check exact fault-slip numbers, and cite footnoted transcripts without fighting a fixed video pace",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each exhibit medium from the curator's memo to its primary communicative advantage and built-in limitation.",
      pairs: [
        ["Print Archival Report", "Best for verifiable numbers and footnotes; lacks motion or audio"],
        ["Six-Minute Documentary Video", "Unites archival film, voice, and animation; fixed pace skips dense specs"],
        ["Interactive Digital Map", "Shows hour-by-hour spatial spread; needs screen and trims long prose"],
        ["Audio Podcast Interview", "Captures expert tone and dialogue; offers no visual maps or photos"],
      ],
    },
    check: {
      prompt: "Why might the museum curator pair Format B (short documentary video) with Format A (printed archival packet) rather than relying on video alone?",
      choices: [
        "The video builds vivid visual and emotional context for the disaster while the print packet supplies exact, verifiable data and primary transcripts that video pacing passes over",
        "Combining two formats doubles the total running time without giving learners any different kinds of information",
        "Print archival packets are needed solely to repeat the exact same voiceover script spoken in the video",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any medium using a two-column scale: 'What This Medium Makes Easy' versus 'What This Medium Leaves Out.' Print excels at nonlinear rereading, exact citations, and dense tables, yet stays static. Video excels at showing movement, facial expression, and sound together, yet rushes past footnotes. Interactive digital tools excel at letting users test 'what-if' timelines or spatial layers, yet depend on devices and concise captions. Always judge the medium against the exact topic and audience task.",
    transfer: {
      setting: "Community emergency-preparedness campaign",
      prompt: "A coastal town wants residents to learn two things: (1) how to shut off a home gas valve step by step, and (2) a full checklist of seventy-two-hour medical and water supplies to keep on the refrigerator during a power outage. Which medium pairing matches those two tasks best?",
      choices: [
        "An audio-only radio essay for the valve turn and a screen-only interactive app for power-outage checklists",
        "A short step-by-step instructional video showing exact valve hand-turns paired with a waterproof printed checklist readable without electricity",
        "A 40-page academic print monograph for the valve turn and a silent slideshow for the supply list",
      ],
      correct: 1,
    },
    show: {
      prompt: "A science teacher is comparing two mediums for teaching how tectonic plates form deep ocean trenches: a three-minute animated 3D cross-section video versus a five-page printed journal article with sediment charts. Which evaluation weighs both advantages and disadvantages fairly?",
      choices: [
        "The 3D video is universally superior for every classroom task because printed charts never contain useful geological evidence",
        "The printed article is completely outdated because students cannot understand ocean trenches unless they hear dramatic music",
        "The 3D video excels at visualizing submerged plate movement over time, whereas the printed article excels at presenting precise sediment data and citations for close study",
      ],
      correct: 2,
      rubric: {
        what: "weighing specific advantages and disadvantages of print, digital, video, and audio mediums for presenting a particular topic or idea",
        notYet: "Declares one medium simply 'better' or 'more fun' without analyzing concrete affordances and limitations tied to the topic.",
        partly: "Identifies a genuine advantage of one medium, needing follow-through to weigh its drawbacks or compare a complementary format.",
        yes: "Evaluates both gains and tradeoffs across multiple mediums and matches format choices directly to the demands of a specific topic and task.",
      },
    },
  },

  "ccss.ela.8.ri.8": {
    materials: "argument-audit checklist (Claim / Sound Reasoning / Sufficient Proof / Irrelevant Proof Flag) and local editorial draft",
    stimulus:
      "Editorial Draft: 'Replace Synthetic Turf with Native Grass'\n(1) Our town should replace the high school's worn synthetic turf field with deep-rooted native grass before fall sports begin. (2) University heat sensors recorded synthetic crumb-rubber surfaces reaching 152°F on August afternoons—40 degrees hotter than adjacent natural grass—increasing heat-exhaustion risk for athletes. (3) Hydrology tests also showed native grass absorbs two inches of storm runoff per hour, cutting street flooding along Oak Avenue. (4) Besides, the neighboring town's mayor just ran a marathon in three hours, and green is our school mascot's traditional color. (5) Finally, one sophomore slipped on turf during an October drizzle last year, which proves synthetic fields cause injuries in every single game.",
    teach:
      "Evaluating an argument in Grade 8 means inspecting three parts separately: Are the reasoning links sound? Is the evidence relevant and sufficient? And has any irrelevant proof slipped in to pad the page? In this editorial draft, sentences 2 and 3 offer relevant, concrete evidence tied directly to athlete safety and town flooding. Sentence 4, however, sneaks in completely irrelevant proof: a neighboring mayor's marathon time and a mascot's color prove nothing about field safety, durability, or cost. Sentence 5 illustrates unsound reasoning and insufficient evidence—jumping from one sophomore's rainy slip to claiming turf causes injuries 'in every single game' is a classic hasty generalization.",
    guided: {
      prompt: "Which sentence in the editorial draft introduces completely irrelevant evidence that does not support the claim about replacing synthetic turf?",
      choices: [
        "Sentence 2, because August surface temperatures affect only summer visitors rather than school athletes",
        "Sentence 3, because stormwater runoff along Oak Avenue involves rain instead of grass height",
        "Sentence 4, because another town's mayor running a marathon and a mascot's color have no logical bearing on field performance or safety",
      ],
      correct: 2,
      hint: "Look for facts that may be completely true yet offer zero real-world reason for a town to choose grass over artificial turf.",
    },
    practice: {
      prompt: "Why does sentence 5 ('one sophomore slipped on turf during an October drizzle last year, which proves synthetic fields cause injuries in every single game') demonstrate unsound reasoning?",
      choices: [
        "It draws an extreme universal conclusion from a single isolated incident, making the evidence wildly insufficient for the claim",
        "It uses university sensor data that contradicts the August temperature readings in sentence 2",
        "It leaves out the sophomore's name, which automatically makes any injury report irrelevant",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Audit each piece of support from the turf-versus-grass editorial draft according to its evidential quality.",
      pairs: [
        ["Sensors showing turf 40°F hotter than grass in August", "Relevant, measurable safety evidence"],
        ["Hydrology data showing grass absorbs 2 inches of runoff/hr", "Relevant quantitative community-impact proof"],
        ["Neighboring mayor's marathon time and mascot's green color", "Irrelevant evidence beside the point"],
        ["One rainy slip proving injuries happen in every single game", "Insufficient proof and hasty generalization"],
      ],
    },
    check: {
      prompt: "To make the overall argument truly sufficient for a town budget vote, what crucial category of relevant evidence is still missing from the draft even after deleting sentences 4 and 5?",
      choices: [
        "A list of famous professional stadiums that painted their mascots along the sideline",
        "Comparative multi-year maintenance costs, irrigation needs, and playability limits during heavy rain for both field types",
        "Another personal story about a single athlete who prefers the smell of freshly cut lawns",
      ],
      correct: 1,
    },
    reteach:
      "Treat every argument like a courtroom exhibit table and stamp each piece of evidence with one of three verdicts. Stamp 'RELEVANT & SOUND' when data directly tests the claim without exaggerating. Stamp 'INSUFFICIENT / UNSOUND' when one isolated anecdote is stretched into a sweeping rule ('every,' 'always,' 'never'). Stamp 'IRRELEVANT' when a flashy fact—like a celebrity hobby or school colors—distracts attention without proving a single link in the claim.",
    transfer: {
      setting: "Student council debate on phone pouches",
      prompt: "A speaker arguing for lockable classroom phone pouches states: (A) A three-school pilot saw quiz scores rise 9 percent; (B) The principal wears a stylish blue lanyard; (C) Teachers logged 35 fewer off-task interruptions per week. Which audit accurately evaluates the speaker's proof?",
      choices: [
        "All three points are equally strong because they all mention school staff or classroom activities",
        "Points A and C are irrelevant because quiz scores fluctuate naturally, while Point B builds trust in leadership",
        "Points A and C supply relevant academic and behavioral evidence, whereas Point B is irrelevant filler that should be flagged and cut",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this proposal: 'Our city should expand free evening transit shuttles to the community college. Survey logs show 420 night students currently miss lab sessions when bus route 12 stops at 7:00 p.m. Also, our city flag has three gold stars, and two drivers once said they dislike winter traffic—which proves no one ever rides buses after sunset.' Which evaluation accurately diagnoses the argument?",
      choices: [
        "The 420-student survey provides relevant evidence of need, whereas the city flag is irrelevant proof and the drivers' remark is stretched into a self-contradictory hasty generalization",
        "The city flag detail supplies strong civic reasoning, while the 420-student survey is irrelevant because it measures night classes",
        "Every sentence relies on sound, sufficient quantitative proof with no logical flaws or off-topic filler",
      ],
      correct: 0,
      rubric: {
        what: "delineating an argument, evaluating reasoning soundness and evidence sufficiency, and flagging irrelevant evidence",
        notYet: "Accepts every statement supporting the claim as strong proof without spotting off-topic filler or overgeneralized leaps.",
        partly: "Flags an obviously off-topic detail accurately, needing practice diagnosing insufficient evidence or hasty generalizations.",
        yes: "Delineates claim and support cleanly, distinguishes relevant from irrelevant proof, and pinpoints unsound reasoning or missing evidence.",
      },
    },
  },

  "ccss.ela.8.ri.9": {
    materials: "two-source disagreement tracker (Matter of Fact vs. Matter of Interpretation) and paired municipal composting reports",
    stimulus:
      "Paired Texts on Riverdale's Municipal Composting Program\nSource A — City Sanitation Annual Audit: 'In its first twelve months, Riverdale's curbside composting program diverted 1,420 tons of kitchen scraps from the county landfill. Startup expenses totaled $180,000 for bins and collection trucks. Because landfill tipping fees dropped sharply and the city sold finished mulch to parks, the program is already a clear fiscal success.'\nSource B — Taxpayers' Watchdog Bulletin: 'Scale tickets reviewed from transfer stations show Riverdale diverted 1,180 tons of compostable waste—not the higher figure circulated earlier. While startup costs indeed reached $180,000, household sign-ups plateaued at only 34 percent, proving the upfront $180,000 price tag was an unwise fiscal burden.'",
    teach:
      "When two reputable-looking sources disagree on the same topic, Grade 8 RI.8.9 demands a razor-sharp distinction: are they clashing over a *matter of fact* (a verifiable number, date, or event) or a *matter of interpretation* (how to judge the meaning or value of agreed-upon facts)? Look closely at the Riverdale composting pair. On diverted tonnage, Source A reports 1,420 tons while Source B reports 1,180 tons from transfer-station scale tickets—that is a direct disagreement of *fact* requiring verification of weighing records. On the $180,000 startup cost, however, both sources agree on the exact dollar figure yet clash over *interpretation*: Source A judges it a 'clear fiscal success' based on lower tipping fees and mulch sales, whereas Source B judges the same $180,000 an 'unwise fiscal burden' given 34 percent household sign-up.",
    guided: {
      prompt: "Where in the Riverdale composting sources do the two authors disagree on a verifiable *matter of fact* rather than on interpretation?",
      choices: [
        "They report conflicting totals for how many tons of kitchen scraps were actually diverted from the landfill (1,420 tons versus 1,180 tons)",
        "They disagree over whether the city spent $180,000 on startup bins and collection trucks",
        "They disagree over whether 34 percent household participation should be viewed as encouraging or disappointing",
      ],
      correct: 0,
      hint: "Find the single measurable quantity where Source A and Source B print two incompatible numbers.",
    },
    practice: {
      prompt: "Both Source A and Source B agree that Riverdale spent $180,000 launching curbside composting. Why do they still reach opposite conclusions about that figure?",
      choices: [
        "Because Source B accidentally converted startup dollars into metric tons while summarizing the city sanitation audit",
        "Because they clash on interpretation: Source A cites lower landfill fees as success, while Source B cites 34 percent sign-up as poor value",
        "Because Source A reports on a composting pilot conducted in a neighboring county ten years before Riverdale's program",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each point of comparison across Source A and Source B as an agreement, a disagreement of fact, or a disagreement of interpretation.",
      pairs: [
        ["Startup outlay totaled $180,000 for bins and trucks", "Shared factual agreement across both sources"],
        ["1,420 diverted tons (Source A) vs. 1,180 diverted tons (Source B)", "Disagreement on a verifiable matter of fact"],
        ["'Clear fiscal success' vs. 'unwise fiscal burden' for the same cost", "Disagreement on interpretation and value criteria"],
        ["Focusing on tipping-fee savings vs. focusing on 34% sign-up rate", "Divergent emphasis shaping opposing interpretations"],
      ],
    },
    check: {
      prompt: "If an investigative eighth-grade journalist wanted to resolve the factual conflict between Source A and Source B, what step would settle it directly?",
      choices: [
        "Polling residents on whether they personally like the smell of finished park mulch",
        "Choosing whichever bulletin uses stronger emotional adjectives to describe city spending",
        "Auditing the original certified transfer-station weight tickets and checking whether Source A included yard brush alongside kitchen scraps",
      ],
      correct: 2,
    },
    reteach:
      "Draw a T-chart whenever two informational texts clash. Label the left column 'FACT CHECK (Can a scale, calendar, or ledger prove who is right?)'—like 1,420 tons versus 1,180 tons. Label the right column 'INTERPRETATION CHECK (Do they share the same fact yet weigh it with different priorities?)'—like viewing the same $180,000 through tipping-fee savings versus 34 percent participation. Separating factual errors from interpretive lenses keeps you from confusing an opinion dispute with a math mistake.",
    transfer: {
      setting: "Science fair peer-review comparison",
      prompt: "Two summaries review the same Arctic glacier study. Summary 1 states the glacier shrank 18 meters between 2015 and 2025 and calls the pace 'alarming.' Summary 2 states the glacier shrank 12 meters in that decade and calls the retreat 'a manageable regional cycle.' Which breakdown accurately diagnoses their disagreements?",
      choices: [
        "They clash on a matter of fact over total meters retreated (18 m vs. 12 m) and also clash on interpretation over whether the trend is alarming or manageable",
        "They agree completely on every measurement and disagree only on which Arctic island the glacier occupies",
        "Both disagreements are purely matters of personal interpretation because glacier lengths cannot be measured",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two local briefs on a new town skatepark. Brief 1: 'Built in 2023 for $250,000, the park draws 90 teens daily and cut downtown sidewalk skating complaints in half—a worthwhile civic investment.' Brief 2: 'Built in 2023 for $250,000, the park sees only 35 teens daily and sits empty during rain, making the investment poorly targeted.' Which analysis pinpoints both conflict types accurately?",
      choices: [
        "The briefs disagree on the construction year as a fact and agree completely on how worthwhile the investment has been",
        "The briefs share the $250,000 cost fact, clash on a matter of fact over daily attendance (90 vs. 35 teens), and clash on interpretation over whether the park justifies its cost",
        "The briefs disagree solely on interpretation because daily attendance counts are always expressions of opinion",
      ],
      correct: 1,
      rubric: {
        what: "analyzing conflicting informational sources on one topic and distinguishing disagreements on verifiable facts from disagreements on interpretation",
        notYet: "Notes vaguely that two articles 'have different opinions' without pinpointing specific factual contradictions versus interpretive differences.",
        partly: "Spots either a factual contradiction or an opposing viewpoint accurately, needing support to separate both conflict layers cleanly.",
        yes: "Pinpoints exact points of agreement, factual contradictions, and divergent interpretations across conflicting texts and explains how each type can be evaluated.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (9 skills)
  // =========================================================================

  "ccss.ela.8.rl.1": {
    materials: "literary evidence-strength cards (Decisive Proof / Supporting Hint / Scenic Background) and short-story excerpt",
    stimulus:
      "The Unopened Envelope\nOctober wind rattled the pantry screen as Elena set two chipped mugs beside the blue kettle. Searching the high shelf for cinnamon, she bumped a faded flour tin and watched a square cream envelope flutter onto the linoleum—addressed to her grandmother in 1974 from the Regional Conservatory of Music, its wax flap cracked open yet the reply slip inside still blank. Footsteps sounded in the hallway. Elena's grandmother froze in the doorway, smoothed the creased corner with her thumb until the paper lay flat, then slipped the envelope back beneath the tin. 'Don't you dare reschedule your Saturday audition because of my errands,' she told Elena briskly, turning toward the stove so Elena would not see her blinking.",
    teach:
      "In Grade 8 literature (RL.8.1), citing *any* true line from the story is no longer enough—you must pick the evidence that *most strongly* proves your explicit or inferred claim. Suppose you infer that Elena's grandmother still carries quiet regret over giving up her own musical opportunity in 1974 and wants Elena to claim the chance she missed. Mentioning the chipped mugs or the October wind is accurate to the scene, yet those scenic details prove nothing about regret. By contrast, combining two decisive actions—her grandmother smoothing the creased letter carefully before hiding it again, then briskly warning Elena not to cancel her Saturday audition while hiding her tears at the stove—carries the inference with unmistakable force.",
    guided: {
      prompt: "A reader infers that Elena's grandmother secretly regrets leaving her 1974 conservatory invitation unanswered. Which textual evidence most strongly carries that inference?",
      choices: [
        "Elena sets two chipped mugs beside the blue kettle while October wind rattles the pantry screen",
        "Her grandmother gently smooths the creased 1974 letter flat before hiding it again and turns toward the stove to conceal her blinking eyes",
        "The cream envelope sits behind a jar of cinnamon on the high pantry shelf above the linoleum floor",
      ],
      correct: 1,
      hint: "Look for physical gestures that expose quiet emotion and long-held attachment to the 1974 letter rather than kitchen scenery.",
    },
    practice: {
      prompt: "Which detail from 'The Unopened Envelope' provides the strongest direct evidence that Elena's grandmother originally opened the conservatory letter yet never mailed an acceptance?",
      choices: [
        "The envelope flutters down onto the kitchen linoleum after Elena bumps the flour tin",
        "Elena's grandmother speaks briskly from the doorway while insisting on Saturday plans",
        "The envelope's wax flap is cracked open, yet the enclosed reply slip remains completely blank",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Rank each accurate detail from 'The Unopened Envelope' by how strongly it supports the claim that the grandmother protects Elena's musical dream because of her own sacrifice.",
      pairs: [
        ["'Don't you dare reschedule your Saturday audition,' turning away to hide blinking", "Strongest decisive proof linking regret to Elena's chance"],
        ["Smoothing the 1974 conservatory letter carefully before hiding it beneath the tin", "Strong corroborating proof of enduring personal longing"],
        ["Wax flap cracked open with the reply slip still blank", "Explicit factual proof of the unmailed 1974 invitation"],
        ["Two chipped mugs beside a blue kettle in October wind", "Atmospheric setting detail unrelated to the central claim"],
      ],
    },
    check: {
      prompt: "Why is the grandmother's sudden command—'Don't you dare reschedule your Saturday audition because of my errands'—stronger evidence of her motivation than simply noting that she froze in the doorway?",
      choices: [
        "Freezing shows surprise alone, whereas tying her emotional reaction directly to protecting Elena's audition reveals her determination that Elena not repeat her own missed chance",
        "Freezing in the doorway proves the grandmother had forgotten where she originally placed the cinnamon tin",
        "Spoken dialogue is always accepted as true proof in stories, whereas physical actions never reveal character feelings",
      ],
      correct: 0,
    },
    reteach:
      "When picking literary evidence, sort candidate quotes into three buckets before writing your response. Bucket 1 holds *scenic wallpaper* (weather, furniture colors) that sets mood without proving character motives. Bucket 2 holds *partial clues* (freezing in surprise) that leave multiple explanations open. Bucket 3 holds *decisive proof*—the exact gesture, object detail, or line of dialogue that locks your inference into place so tightly no other reading fits better. Always lead your analysis with Bucket 3.",
    transfer: {
      setting: "Book club discussion panel",
      prompt: "In a novel chapter, a new transfer student claims he 'barely cares' about joining the robotics squad, yet the narrator notes he lingered outside the workshop window for forty minutes memorizing the chassis sketches, wore a green fleece hoodie, and arrived at school on Bus 14. Which evidence most strongly proves his claim of indifference is a protective mask?",
      choices: [
        "He arrived at school on Bus 14 wearing a clean green fleece hoodie",
        "He lingered outside the workshop window for forty minutes memorizing the team's chassis sketches despite claiming not to care",
        "The robotics workshop sits at the end of the east hallway near the double doors",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this story moment: 'After losing the regional chess semifinal, Marcus joked loudly with his teammates about terrible cafeteria pretzels, shook his opponent's hand with a steady grin, and later sat alone on the darkened gymnasium bleachers replaying his fatal seventeenth move on a pocket board until the custodian flicked the lights.' Which citation most strongly supports the inference that Marcus masks deep disappointment in public?",
      choices: [
        "The custodian switched off the gymnasium lights at the end of the tournament evening",
        "Marcus traded jokes with teammates about how stale the cafeteria pretzels tasted",
        "After joking cheerfully in front of teammates, Marcus stayed alone in the dark replaying his fatal seventeenth move on a pocket board",
      ],
      correct: 2,
      rubric: {
        what: "selecting and citing the strongest textual evidence to support explicit and inferred literary analysis",
        notYet: "Cites scenic background details or surface dialogue without testing whether the evidence directly backs the inference.",
        partly: "Chooses a relevant character detail that points toward the inference, needing refinement to lead with the most decisive proof.",
        yes: "Evaluates competing textual details and leads with the strongest, most decisive literary evidence supporting explicit and inferred analysis.",
      },
    },
  },

  "ccss.ela.8.rl.10": {
    materials: "independent literature synthesis mat (Imagery, Extended Metaphor, Speaker Shift, Theme) and lyric poem folio",
    stimulus:
      "Inventory of the Lighthouse Keeper's Daughter\nTwelve winters I polished the brass Fresnel ring\nuntil salt-clouded prisms sang white across shoals,\ncounting freighters in ledger ink neat as my father's,\ntrusting each beam to keep hulls off the teeth of the reef.\n\nTonight I pack none of the charts or the oil cans—\nonly one brass key worn smooth as a river stone.\nLet the automated beacon sweep empty black water;\nmy compass no longer points inward to keep the stair swept.\nStill, on inland streets far from foghorn or tidewall,\nmy pulse keeps the rhythm: four seconds of dark, two of light.",
    teach:
      "Handling top-band Grades 6–8 literature independently means synthesizing form, extended metaphor, tonal shift, and theme without step-by-step handholding. In 'Inventory of the Lighthouse Keeper's Daughter,' notice how the two stanzas split the speaker's life across time. Stanza 1 captures dutiful apprenticeship through maritime craft—polishing prisms, matching her father's neat ledger ink, protecting ships from 'the teeth of the reef.' Stanza 2 pivots on 'Tonight' into departure as automation replaces human keepers, refusing the charts yet pocketing one smooth brass key. The closing couplet resolves the tension with layered maturity: she leaves the lighthouse behind, yet its four-dark/two-light beacon cadence remains permanently woven into her identity.",
    guided: {
      prompt: "In 'Inventory of the Lighthouse Keeper's Daughter,' what shift occurs between stanza 1 and stanza 2, and why does the speaker still pack the single worn brass key?",
      choices: [
        "She moves from hating ocean storms to wanting a career installing automated harbor lights for shipping companies",
        "She forgets the oil cans in a rush and grabs the brass key only so she can unlock her apartment door inland",
        "She transitions from dutiful apprenticeship to independent departure, keeping the worn key as a chosen tribute to the heritage that shaped her",
      ],
      correct: 2,
      hint: "Compare what she leaves behind ('charts or oil cans') with what she chooses to carry ('one brass key worn smooth') and how her pulse still beats at the end.",
    },
    practice: {
      prompt: "Read the final two lines of the poem: 'Still, on inland streets far from foghorn or tidewall, / my pulse keeps the rhythm: four seconds of dark, two of light.' How does this closing metaphor deepen the poem's meaning?",
      choices: [
        "It reveals that even after claiming independence far inland, the disciplined rhythm of her upbringing remains an inseparable part of who she is",
        "It warns that moving to an inland city causes irregular heartbeats whenever foghorns stop sounding",
        "It proves the speaker regrets leaving the coast and plans to return to polish the Fresnel lens next winter",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each poetic element from 'Inventory of the Lighthouse Keeper's Daughter' to its analytical contribution.",
      pairs: [
        ["'hulls off the teeth of the reef'", "Personification conveying lethal coastal danger the beam held back"],
        ["'ledger ink neat as my father's'", "Detail establishing precision, obedience, and family inheritance"],
        ["'Let the automated beacon sweep empty black water'", "Turn marking technological change and release from duty"],
        ["'my pulse keeps the rhythm: four seconds of dark, two of light'", "Extended metaphor uniting departure with enduring roots"],
      ],
    },
    check: {
      prompt: "How would you characterize the speaker's complex tone across the full poem?",
      choices: [
        "Bitter and resentful toward her father for forcing her to polish brass prisms every winter",
        "Bittersweet and self-possessed—proud of her craft and steady in claiming her own path while honoring what stays inside her",
        "Comic and carefree, poking fun at old-fashioned coastal lighthouses replaced by modern switches",
      ],
      correct: 1,
    },
    reteach:
      "When approaching a dense Grade 8 poem, story, or drama solo, read it in two calm passes. Pass 1 tracks the literal situation: who is speaking, what has changed ('Twelve winters' versus 'Tonight'), and what concrete objects anchor the scene (ledger, charts, brass key). Pass 2 unlocks the deeper resonance: ask why the writer chose *that* closing image ('my pulse keeps the rhythm') and what emotional tension—like independence versus belonging—the work holds open without reducing it to a simplistic slogan.",
    transfer: {
      setting: "Independent drama anthology",
      prompt: "In a compact one-act play on a rain-slick train platform, an older brother hands his sister his battered compass while joking that 'north works even where sidewalks end,' then waits until the tail-lamp vanishes before folding the empty ticket stub into his breast pocket. Which independent analysis holds all layers together?",
      choices: [
        "The brother gives away broken camping gear solely because he no longer enjoys walking outdoors",
        "The scene focuses purely on train-schedule delays caused by heavy autumn rainfall",
        "Through understated humor, a symbolic heirloom, and a quiet private gesture, the playwright portrays protective love navigating the ache of parting",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this short prose-poem: 'Grandfather's orchard fell to highway gravel twenty summers ago, leaving one gnarled quince tree crooked behind the gas station's cinder wall. Every October its sour golden globes drop unnoticed onto oil-stained asphalt—stubbornly keeping an appointment no map remembers.' Which independent interpretation captures the piece's central craft and theme?",
      choices: [
        "By personifying the lone quince tree as 'keeping an appointment no map remembers,' the passage honors quiet resilience and living memory persisting beside modern pavement",
        "The passage functions as a local agricultural pamphlet advising gas-station owners to pave over sour fruit trees",
        "The mention of twenty summers proves the narrator believes highways should be closed every October during fruit harvests",
      ],
      correct: 0,
      rubric: {
        what: "independently reading and analyzing complex Grade 8 poems, dramas, and stories by synthesizing imagery, structural shifts, tone, and theme",
        notYet: "Retells literal surface events in complex literature without unpacking metaphorical language, tonal shifts, or layered themes.",
        partly: "Identifies a central image or tonal shift independently, needing deeper synthesis to connect poetic or dramatic craft to theme.",
        yes: "Independently integrates figurative craft, structural turns, nuanced tone, and theme to construct a compelling Grade 8 literary analysis.",
      },
    },
  },

  "ccss.ela.8.rl.2": {
    materials: "theme-braid graphic organizer (Character Choice + Setting Pressure + Plot Turn -> Theme) and short story",
    stimulus:
      "The Bridge Keeper's Toll\nThree days of mountain thaw had swollen the Redstone River until brown eddies slapped against the keystone of the old stone bridge. Inspecting the lower arch at dusk, apprentice mason Mateo spotted a jagged hairline split widening beneath the wagon lane. His master, Harlan, glanced over Mateo's shoulder and lowered his lantern. 'Say nothing until Monday's harvest fair finishes,' Harlan muttered. 'If the council closes our bridge tonight, the valley guild blames my stonework and strips our winter contract.' Listening to timber rafts groan below in the dark current, Mateo weighed Harlan's favor against the crowded market carts due at sunrise—then walked straight up the muddy hill and rang the town warning bell himself.",
    teach:
      "A Grade 8 theme is never a single noun like 'honesty' or 'floods'; it is an insight about human life braided tightly out of setting, character conflict, and plot. Watch the three strands interlock in 'The Bridge Keeper's Toll.' The rising, roaring river (setting) supplies urgent physical pressure that turns delay into danger. Harlan's fear of losing his guild contract versus Mateo's conscience (character) creates the moral test. Mateo's climb up the muddy hill to ring the bell (plot climax) crystallizes the theme: protecting a community's safety sometimes requires risking personal security and breaking loyalty with powerful mentors. An objective summary recounts those exact story events cleanly without inserting lecture-style advice.",
    guided: {
      prompt: "How do the setting, character conflict, and plot decision braid together to develop the theme of 'The Bridge Keeper's Toll'?",
      choices: [
        "The swelling floodwater creates immediate danger, Harlan's fear of losing a contract tests Mateo's loyalty, and Mateo's choice to ring the bell develops the theme that public duty outweighs self-interest",
        "The autumn harvest fair provides cheerful background scenery so readers focus solely on traditional stone-arch masonry techniques",
        "Harlan's lowered lantern proves that older mentors never understand how spring snowmelt affects wooden rafts",
      ],
      correct: 0,
      hint: "Trace all three braided strands—rising river (setting), mentor pressure (character), and ringing the bell (plot)—into one unified insight.",
    },
    practice: {
      prompt: "Why does the author include the sensory detail 'Listening to timber rafts groan below in the dark current' right before Mateo climbs the hill?",
      choices: [
        "To introduce a subplot about timber merchants competing against stone masons for winter contracts",
        "To tie the menacing setting directly to Mateo's internal turning point, showing how the river's raw force clarifies the stakes of staying silent",
        "To suggest that Mateo plans to abandon masonry altogether and become a riverboat pilot after the fair",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each narrative strand from 'The Bridge Keeper's Toll' to the way it builds the story's central theme.",
      pairs: [
        ["Swollen river slapping the keystone as rafts groan in the dark", "Setting pressure raising immediate physical stakes"],
        ["Harlan urging silence to protect their guild contract", "Character conflict pitting self-interest against ethics"],
        ["Mateo ringing the town warning bell before sunrise carts arrive", "Plot climax enacting courageous public responsibility"],
        ["'Protecting others can require defying a mentor at personal cost'", "Developed theme synthesized from all three strands"],
      ],
    },
    check: {
      prompt: "Which draft offers an accurate, *objective* summary of 'The Bridge Keeper's Toll' free of personal judgment?",
      choices: [
        "Cowardly master mason Harlan cares only about greedy money, proving young apprentices are always wiser and braver than stubborn adults.",
        "This thrilling story takes place near a flooded stone bridge and teaches readers that everyone should learn how to inspect concrete cracks.",
        "When floodwaters widen a crack in the town's stone bridge before harvest fair, apprentice Mateo rejects his mentor Harlan's request for silence to save their contract and rings the town alarm bell.",
      ],
      correct: 2,
    },
    reteach:
      "Think of theme development like a three-strand rope: pull any strand away and the rope unravels. Strand 1 asks *where the pressure lives* (setting). Strand 2 asks *what inner struggle tests the protagonist* (character). Strand 3 asks *what decisive action changes the outcome* (plot). Once you trace all three strands, state the theme as a complete insight about human experience—and when summarizing objectively, stick strictly to what happened without adding words like 'greedy,' 'heroic,' or 'thrilling.'",
    transfer: {
      setting: "Literary magazine review",
      prompt: "In a short story set in a drought-parched orchard, two sisters argue over whether to share their dwindling well water with a newcomer family who once outbid them at auction; when dust storms kill the newcomer's seedlings, the older sister opens the irrigation gate at midnight. Which theme statement best reflects the braided plot, setting, and character change?",
      choices: [
        "Choosing shared survival and compassion over lingering resentment can mend community fractures during times of scarcity",
        "Auctions held during dry summers always produce unfair real-estate prices for neighboring orchard families",
        "Opening irrigation gates at midnight saves more groundwater than watering seedlings at noon",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this story sketch: 'During a winter power outage in a high-rise apartment building, reclusive pianist Clara refuses to open her door until she hears an elderly neighbor struggling on the darkened stairwell; dragging her battery lantern into the hall, she turns the landing into a warm gathering spot where neighbors trade blankets and soup.' Which analysis best shows how setting, character, and plot develop the theme?",
      choices: [
        "The winter outage explains why modern apartment buildings require backup hallway generators for elderly tenants",
        "The darkened, freezing stairwell (setting) pushes reclusive Clara (character) to step outside her isolation with her lantern (plot), developing the theme that shared hardship can spark unexpected community connection",
        "Clara's piano career is the main subject of the story, while the winter outage serves merely as a brief transition between scenes",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how a literary theme develops through characters, setting, and plot, and producing an objective summary",
        notYet: "Reduces theme to a single topic word or writes a summary loaded with personal opinions rather than story events.",
        partly: "States a reasonable theme or clean plot summary, needing clearer analysis of how setting pressure and character choices shape that theme.",
        yes: "Braids setting, character conflict, and plot turns cleanly to explain theme development and writes a concise, completely objective summary.",
      },
    },
  },

  "ccss.ela.8.rl.3": {
    materials: "catalyst-tracker cards (Propels Action / Reveals Character / Provokes Decision), highlighter pens, and one-act drama excerpt",
    stimulus:
      "Act II, Scene 3 — The Debate Coach's Office\n[State Finals are tomorrow morning. NADIA and DEVON sit across from COACH MORALES, who slides a highlighted photocopy across the desk.]\nCOACH MORALES: I found the exact same energy statistics—and three identical opening paragraphs—in last year's championship brief from Ridgeview High.\nDEVON (shrugging, leaning back): Look, everybody recycles evidence packets on the circuit. Judges barely glance at footnotes at state finals anyway.\nNADIA (staring at Devon, her binder slipping off her lap): You told me you compiled that section from the Department of Energy archive yourself.\nDEVON: I saved us six hours! Do you want a trophy or a bibliography medal?\n[Silence. Nadia picks up her binder, walks to the recycling bin, drops Devon's stack inside, and reaches for her laptop.]\nNADIA: Coach, lock the library doors behind us if you have to. I'm writing a clean brief tonight—with or without a partner.",
    teach:
      "In Grade 8 drama and fiction (RL.8.3), a single line of dialogue or sharp incident acts like a switch thrown on a railway track: it does three distinct narrative jobs—propelling the plot forward, exposing who a character really is under pressure, or provoking an irreversible decision. Watch Coach Morales's single opening sentence ('I found the exact same energy statistics... in last year's championship brief') ignite the scene: that inciting disclosure propels the crisis forward immediately. Next, Devon's casual line ('Judges barely glance at footnotes... Do you want a trophy or a bibliography medal?') strips away his polished exterior, revealing opportunistic ambition. Finally, that reveal provokes Nadia's decisive break—dropping his stack into the bin and committing to rebuild the brief honestly overnight.",
    guided: {
      prompt: "In Act II, Scene 3, what specific aspect of Devon's character is exposed by his line, 'Do you want a trophy or a bibliography medal?'",
      choices: [
        "He genuinely forgot which website he consulted while compiling Department of Energy charts",
        "He prizes winning prestige over academic honesty and dismisses citation integrity as trivial",
        "He hopes Coach Morales will disqualify their squad so he does not have to travel to state finals",
      ],
      correct: 1,
      hint: "Contrast the two prizes Devon mocks against each other—what does choosing 'trophy' over 'bibliography medal' say about his values?",
    },
    practice: {
      prompt: "How does Coach Morales sliding the highlighted photocopy across the desk function structurally in this scene?",
      choices: [
        "It resolves the conflict peacefully by congratulating both debaters on finding reliable Ridgeview research",
        "It shifts the play's setting from a school office to the state championship auditorium",
        "It serves as the catalytic incident that propels the plot into immediate ethical crisis and shatters Nadia's trust in her partner",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific line or stage incident from Act II, Scene 3 to its primary dramatic function.",
      pairs: [
        ["Coach Morales slides the highlighted Ridgeview photocopy across the desk", "Incident propelling the plot into immediate crisis"],
        ["Devon shrugs: 'Judges barely glance at footnotes at state finals'", "Dialogue revealing Devon's willingness to cut ethical corners"],
        ["Nadia's binder slips off her lap as she confronts Devon's lie", "Physical reaction exposing Nadia's shock at his betrayal"],
        ["Nadia drops Devon's stack in the bin and opens her laptop", "Decision provoked by Devon's refusal to take accountability"],
      ],
    },
    check: {
      prompt: "If Devon had apologized immediately and offered to verify every source from scratch, how would the trajectory of the scene have changed?",
      choices: [
        "Nadia would not have been provoked to reject him as a partner—proving it is Devon's defiant rationalization, not just the plagiarism discovery, that forces her break",
        "Coach Morales would have thrown away the Ridgeview photocopy and ignored the copied paragraphs completely",
        "The scene would still end identically because Nadia had already planned to quit the debate team before entering",
      ],
      correct: 0,
    },
    reteach:
      "When a question asks how one line or event matters in a story or play, map it with a simple three-arrow test: 'Before -> Spark -> After.' Point to the exact spark—say, Devon's dismissive shrug or Nadia dropping the papers into the recycling bin. Then check which of three arrows fires strongest: Does it *propel action* by launching a new complication? Does it *reveal character* by unmasking hidden motives? Or does it *provoke a decision* that locks a character onto a brand-new path? Many pivotal moments fire two arrows at once.",
    transfer: {
      setting: "Mystery novel reading group",
      prompt: "In a detective novel, an inheritance lawyer casually mentions over tea, 'Your uncle always wrote his codicils with purple fountain ink—never black ballpoint,' right after the heir hands over a fresh black-ink will. How does that single remark reshape the plot?",
      choices: [
        "It merely adds harmless color detail about nineteenth-century stationery supplies",
        "It exposes a hidden clue that propels the detective's suspicion and provokes the heir to scramble for an alibi",
        "It confirms that the uncle trusted the heir completely with every family legal document",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this story exchange: 'When the trail map tore in half during the hailstorm, older scout Ben snapped, \"I'm taking the ridge shortcut alone—stick with the slow campers if you want.\" Quiet newcomer Priya checked the compass needle, strapped the extra dry jacket onto the youngest hiker's pack, and pointed calmly toward the sheltered valley stream.' How does Ben's line operate in the scene?",
      choices: [
        "It proves Ben knows the safest mountain route back to base camp during hailstorms",
        "It slows the story's pacing by introducing an unrelated disagreement about camping gear brands",
        "It exposes Ben's panicked selfishness under stress while provoking Priya to step forward as the group's calm, protective leader",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how particular lines of dialogue or story incidents propel action, reveal aspects of character, or provoke decisive turning points",
        notYet: "Summarizes the dialogue line literally without linking it to plot momentum, character traits, or a resulting character decision.",
        partly: "Connects a pivotal line to either character traits or plot action, needing fuller explanation of how it provokes the turning point.",
        yes: "Pinpoints exactly how specific dialogue lines or incidents propel action, unmask character motives, and provoke decisive choices.",
      },
    },
  },

  "ccss.ela.8.rl.4": {
    materials: "figurative-tone lens cards (Analogy, Allusion, Connotative Verb/Image) and short-story excerpt",
    stimulus:
      "The Greenhouse Key\nFor eleven years after Uncle Owen disappeared, the glass conservatory behind the orchard stayed padlocked under choking ivy. When Malik finally twisted the rusted key, humid air exhaled across his face like the breath of a sleeping giant. Vines tangled across the iron rafters like the rigging of a sunken schooner, and dusty glass jars lined the cedar bench in amber silence. On the center workbench sat Owen's leather field ledger bound with a brass clasp—an unguarded Pandora's latch tempting Malik to pry open a decade of hushed family secrets.",
    teach:
      "In Grade 8 literature (RL.8.4), figurative word choices—especially analogies and allusions to classic myths or texts—do far more than decorate a paragraph; they program the reader's expectations and tone. Look at the three craft engines driving 'The Greenhouse Key.' First, the analogy comparing tangled overhead vines to 'the rigging of a sunken schooner' casts the abandoned room as a ghostly, submerged wreck frozen in time. Second, the mythological allusion to 'Pandora's latch' warns that opening Owen's ledger promises irresistible discovery tangled with potential trouble. Third, charged words like 'choking,' 'exhaled,' and 'hushed' fuse awe with suspense so the room feels alive and guarded.",
    guided: {
      prompt: "In 'The Greenhouse Key,' what double effect does the author achieve by calling the brass clasp on Uncle Owen's ledger 'an unguarded Pandora's latch'?",
      choices: [
        "It suggests Uncle Owen sailed to ancient Greece to purchase rare brass hinges for his workbench",
        "It makes the greenhouse feel bright and comical, showing Malik expects a cheerful birthday surprise inside",
        "It conveys both Malik's intense curiosity and an ominous warning that uncovering hidden family secrets may unleash troubling consequences",
      ],
      correct: 2,
      hint: "Remember the myth of Pandora's box: she could not resist opening the forbidden container, and doing so released unforeseen trouble into the world.",
    },
    practice: {
      prompt: "How does comparing the overhead vines to 'the rigging of a sunken schooner' shape the atmosphere of the conservatory?",
      choices: [
        "It transforms an ordinary overgrown greenhouse into an eerie, shipwrecked relic sealed beneath the surface of time",
        "It proves that Uncle Owen built wooden sailboats inside the conservatory before moving away",
        "It creates a bustling, energetic harbor tone that makes the orchard sound noisy and crowded",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each specific word choice in 'The Greenhouse Key' to the literary device and tonal effect it delivers.",
      pairs: [
        ["'choking ivy' wrapping the padlocked glass", "Connotative participle suggesting suffocation and neglect"],
        ["'humid air exhaled across his face like the breath of a sleeping giant'", "Personification and simile adding eerie, waking tension"],
        ["'rigging of a sunken schooner'", "Analogy casting the room as a ghostly submerged wreck"],
        ["'an unguarded Pandora's latch'", "Mythological allusion foreshadowing tempting, risky secrets"],
      ],
    },
    check: {
      prompt: "How would the tone of the opening sentence change if the author replaced 'stayed padlocked under choking ivy' with 'remained closed behind leafy green ivy'?",
      choices: [
        "The tone would grow far more menacing and mysterious because 'leafy green' hints at dangerous wild animals",
        "The eerie, suffocating sense of deliberate concealment would flatten into a mild, ordinary garden description",
        "The meaning and emotional tension would stay identical because both phrases describe the exact same plant species",
      ],
      correct: 1,
    },
    reteach:
      "When dissecting literary language for RL.8.4, run the 'Swap-and-Feel' check on key analogies, allusions, and charged verbs. Ask two rapid questions: First, *what outside world* did the writer import? ('Sunken schooner' imports a quiet shipwreck; 'Pandora' imports curiosity meeting peril.) Second, *what disappears* if you swap that phrase for plain prose? Watching the mystery and dread drain out proves exactly how those specific words steer meaning and tone.",
    transfer: {
      setting: "Poetry critique workshop",
      prompt: "A teen poet describes an overly ambitious student runner collapsing before the finish line: 'He chased applause on borrowed wax wings, his breath ticking like an overwound pocket watch.' How do the allusion and analogy work together?",
      choices: [
        "Both images celebrate the runner's smooth mechanical pacing and praise his lightweight aerodynamic racing gear down the stretch",
        "Both images turn the championship track meet into a lighthearted comedy comparing student athletes to antique watchmakers",
        "The Icarus allusion ('wax wings') casts ambition as risky overreach, while the 'overwound pocket watch' analogy conveys taut physical strain",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this novel line: 'Every dinner at Grandfather's house felt like walking a tightrope strung above a quiet minefield, where one misplaced joke could shatter the porcelain truce.' Which analysis best explains how the author's figurative choices shape meaning and tone?",
      choices: [
        "The tightrope-and-minefield analogy and 'porcelain truce' reveal a fragile, hyper-tense family atmosphere where peace looks neat yet threatens to explode at any slip",
        "The imagery indicates Grandfather collects military antiques and fine dinnerware in the dining room",
        "The metaphor creates a playful circus mood showing how much the family enjoys telling jokes at dinner",
      ],
      correct: 0,
      rubric: {
        what: "determining figurative and connotative meanings and analyzing how analogies, allusions, and charged diction shape literary meaning and tone",
        notYet: "Interprets analogies or allusions literally or names a device without explaining how it shapes mood, meaning, or character tension.",
        partly: "Recognizes the general positive or negative tone of a figurative phrase, needing deeper explanation of how an allusion or analogy adds layered meaning.",
        yes: "Unpacks analogies, allusions, and connotative diction accurately and explains with nuance how they steer literary meaning and tone.",
      },
    },
  },

  "ccss.ela.8.rl.5": {
    materials: "dual-structure comparison blueprint (Form / Pacing / Perspective / Stylistic Effect) and paired storm texts",
    stimulus:
      "Paired Literary Texts — The Harbor Snowstorm\nText 1 ('Logbook of the 7:15 Ferry' — Time-Stamped Prose):\n7:15 PM: Dock lines cast off. Visibility half a mile; sleet stinging the pilothouse glass.\n7:42 PM: Engine two drops oil pressure mid-channel. Captain orders lifejackets distributed calmly by row.\n8:10 PM: Tugboat horn cuts the squall from starboard. First tow line secured; thirty-eight passengers reach North Pier dry.\n\nText 2 ('Whiteout' — Braided Lyric Poem):\nWhite wind erases the pier lamps—\n  (July smelled of warm cedar planks and salt spray\n   when we dangled bare heels above green tidewater.)\nNow steel rails burn through wool gloves,\n  (how thin the wall between summer and ice)\nand every bell buoy tolls from nowhere at all.",
    teach:
      "Comparing two literary structures in Grade 8 (RL.8.5) reveals that *how* a text is built shapes *what* it means just as deeply as its topic. Both 'Logbook of the 7:15 Ferry' and 'Whiteout' confront a winter harbor storm, yet their contrasting architectures produce completely different styles and meanings. Text 1 uses chronological, time-stamped log entries and clipped declarative sentences, producing a disciplined, documentary style centered on procedure, collective crisis management, and chronological rescue. Text 2 uses a braided lyric poem alternating present-tense storm lines with italicized summer memory stanzas, collapsing linear time to convey sensory disorientation, fragile memory, and emotional vulnerability.",
    guided: {
      prompt: "How does the differing structure of Text 1 (time-stamped logbook) versus Text 2 (braided lyric poem) change each text's meaning and style?",
      choices: [
        "Text 1's time stamps build brisk procedural focus on rescue, whereas Text 2's braided memory stanzas create intimate emotional disorientation",
        "Text 1's rhyming stanzas slow the storm rescue down deliberately, whereas Text 2's log entries present an official Coast Guard accident brief",
        "Both texts follow an identical chronological rescue sequence, differing only in whether the harbor squall hits before sunset or after midnight",
      ],
      correct: 0,
      hint: "Compare what Text 1's clock stamps highlight (order, facts, rescue) with what Text 2's parenthetical summer flashbacks highlight (feeling, contrast, disorientation).",
    },
    practice: {
      prompt: "Why does the poet of 'Whiteout' interrupt the storm lines with italicized summer memories in parentheses instead of telling the summer story first in chronological order?",
      choices: [
        "Because the poet forgot the exact calendar dates of both the July harbor trip and the winter squall",
        "Because interleaving warm July planks directly inside freezing steel rails sharpens emotional contrast and mirrors how a chilled mind flashes back for comfort",
        "Because italicized parentheses are mandatory whenever a poem mentions wooden docks or salt spray",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each structural feature from the paired storm texts to the stylistic or thematic effect it creates.",
      pairs: [
        ["Sequential clock headers (7:15 PM, 7:42 PM, 8:10 PM)", "Builds brisk documentary tension and clear cause-to-rescue order"],
        ["Clipped fragments ('Engine two drops oil pressure')", "Conveys disciplined maritime focus under operational stress"],
        ["Parenthetical July memories braided between blizzard lines", "Contrasts fleeting warmth against sudden winter isolation"],
        ["Open-ended closing image ('bell buoy tolls from nowhere')", "Sustains haunting uncertainty rather than neat rescue closure"],
      ],
    },
    check: {
      prompt: "Suppose an author rewrote 'Logbook of the 7:15 Ferry' without time stamps, replacing the rescue outcome with long flashbacks about the captain's childhood summers. What would be gained and what would be lost?",
      choices: [
        "Nothing would change because flashbacks and time-stamped entries produce the exact same pacing and style",
        "The story would become shorter and more strictly technical than a maritime incident log",
        "It would gain psychological depth into the captain's inner life, while losing the taut, real-time procedural suspense of the original logbook structure",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two literary structures, put both pieces side by side on an architectural blueprint and ask three structural questions: (1) How does each text handle *time*—straight clock order, flashbacks, or parallel braided scenes? (2) How does each text break into *units*—time-stamped entries, chapters, dramatic acts, or alternating stanzas? (3) How does each text *close*—clean resolution or lingering resonance? Linking those structural choices directly to mood and meaning unlocks RL.8.5 completely.",
    transfer: {
      setting: "Comparative literature seminar",
      prompt: "A seminar compares two stories about an estranged grandfather: Story A uses a frame narrative where an adult granddaughter opens an old trunk and flashbacks jump across fifty years; Story B uses a single-room, real-time one-act play unfolding over fifteen continuous minutes at a kitchen table. How do those contrasting structures shape each work's style?",
      choices: [
        "Story A's flashback frame supports sweeping reflection across decades, whereas Story B's real-time play compresses claustrophobic tension into every line",
        "Story A excludes personal memory because frame narratives record dates alone, whereas Story B leaps backward and forward across fifty separate years",
        "Both structures generate identical emotional pacing and dramatic style because both narratives explore reconciliation with an estranged grandfather",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two literary texts about a neighborhood mural being painted over: Text A is a dual-perspective prose chapter alternating between the muralist's quiet journal and the building owner's clipped budget memos; Text B is a sonnet progressing from vibrant color imagery in its opening twelve lines to a stark whitewash couplet at the end. Which structural comparison is most accurate?",
      choices: [
        "Text A focuses exclusively on one artist's feelings, whereas Text B presents a balanced financial debate between two sides",
        "Text A's alternating documents expose competing civic values side by side, whereas Text B's compressed sonnet turn delivers sudden emotional grief over erased art",
        "Both texts rely on identical rhyming stanzas and chronological journal dates to mourn the painted wall",
      ],
      correct: 1,
      rubric: {
        what: "comparing and contrasting the structures of two or more literary texts and analyzing how each differing structure shapes meaning and style",
        notYet: "Compares only surface plot topics between two texts without examining how differing structures—such as chronology, stanzas, or perspective shifts—shape meaning.",
        partly: "Identifies structural differences between the two texts accurately, needing clearer analysis of how each form shapes tone, pacing, or theme.",
        yes: "Contrasts two literary structures precisely and explains how each text's formal design directly produces its distinct style, pacing, and meaning.",
      },
    },
  },

  "ccss.ela.8.rl.6": {
    materials: "knowledge-gap map (What Audience Knows vs. What Character Believes -> Suspense / Humor) and short story",
    stimulus:
      "The Surprise Inspection\nReaders of the county culinary newsletter knew Chef Alvarez always visited student-run cafés unannounced, dressed in her faded paint-splattered gardener's coat so nobody would polish the counters just for her. On Friday afternoon, she stepped quietly into Oakridge Middle's bakery club and requested one plain scone. Club manager Tariq—convinced she was a lost parent wandering in from the art hallway—chuckled and slid her a slightly scorched batch from the back rack. 'Go ahead and take two on the house,' Tariq whispered proudly. 'We hide the lopsided ones for walk-ins and save our real butter glaze for actual food critics.' Across the counter, Chef Alvarez lifted a tiny silver notebook from her paint-stained pocket and smiled politely.",
    teach:
      "Dramatic irony happens when the author hands the reader crucial information that a character does not possess—creating an electric gap between points of view. In 'The Surprise Inspection,' paragraph 1 lets us in on Chef Alvarez's undercover disguise before she ever crosses the threshold. Because *we* know who she is while Tariq believes she is a lost parent from the art wing, every boast he makes lands twice at once: comic cringe (ironic humor) as he proudly confesses to hiding scorched scones from 'actual food critics,' and tightening suspense as the silver notebook emerges from her coat pocket. Without that opening knowledge gap, the scene would feel like an ordinary bakery mistake instead of sharp dramatic irony.",
    guided: {
      prompt: "In 'The Surprise Inspection,' what exact difference in point of view creates dramatic irony during Tariq's conversation at the counter?",
      choices: [
        "Tariq knows Chef Alvarez's identity immediately, whereas the reader does not discover she is a critic until the final word",
        "The reader knows the quiet visitor in the paint-splattered coat is undercover critic Chef Alvarez, whereas Tariq assumes she is a lost parent and casually admits serving subpar scones",
        "Both Chef Alvarez and Tariq mistakenly believe the bakery club is closed for Friday afternoon art classes",
      ],
      correct: 1,
      hint: "Compare what the narrator told the audience in sentence 1 against what Tariq believes when he slides the scorched scones across the counter.",
    },
    practice: {
      prompt: "How does the closing image—'Chef Alvarez lifted a tiny silver notebook from her paint-stained pocket and smiled politely'—heighten the effect of dramatic irony?",
      choices: [
        "It reveals that Chef Alvarez actually came to purchase sketching supplies from the art hallway",
        "It erases all tension by showing Chef Alvarez did not hear Tariq's whispered confession",
        "It combines dry humor with sharp suspense as the reader anticipates the exact moment Tariq realizes he has just undermined his own club's inspection",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each story element from 'The Surprise Inspection' by how it builds or triggers the dramatic-irony knowledge gap.",
      pairs: [
        ["Narrator revealing Chef Alvarez's undercover gardener's-coat habit", "Establishes audience privilege ahead of the character"],
        ["Tariq mistaking paint splatters for a wandering art-hall parent", "Creates the character's blind spot and false confidence"],
        ["'We save our real butter glaze for actual food critics'", "Ironic line producing comic cringe through double meaning"],
        ["Silver notebook rising quietly from the coat pocket", "Builds suspenseful anticipation of the imminent reveal"],
      ],
    },
    check: {
      prompt: "Suppose the author cut sentence 1 completely so the reader only learned who Chef Alvarez was *after* Tariq handed over the scorched scones. How would that change the literary effect?",
      choices: [
        "It would replace ongoing dramatic irony and anticipatory cringe with a single brief twist surprise at the end",
        "It would double the dramatic irony because readers would know even more than Chef Alvarez herself",
        "It would make Tariq appear more respectful of undercover visitors during the counter exchange",
      ],
      correct: 0,
    },
    reteach:
      "Measure dramatic irony by drawing two thought bubbles above a scene: one labeled 'AUDIENCE KNOWS' and one labeled 'CHARACTER THINKS.' Whenever a wide gap opens between those bubbles, watch what emotion rushes into the space. If the hidden truth involves physical peril—like a villain waiting behind a door—the gap creates *suspense*. If the hidden truth exposes a character's boastful blunder—like Tariq lecturing an undercover food critic about saving good pastries for critics—the gap generates *comic irony* and cringeworthy tension.",
    transfer: {
      setting: "Stage comedy rehearsal",
      prompt: "In Act I of a school comedy, the audience watches two pranksters swap the choir director's speech cards with the science teacher's frog-dissection notes before assembly. In Act II, the choir director strides confidently to the podium announcing, 'Today's spring concert explores harmony at its most delicate,' before turning to card two. What effect does this perspective gap create?",
      choices: [
        "It creates factual confusion because the audience cannot tell who switched the note cards",
        "It generates gleeful comic suspense as the audience anticipates the absurd clash before the unsuspecting director reads aloud",
        "It establishes somber tragedy by convincing viewers that the school choir will disband permanently",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this thriller passage: 'Two pages earlier, the narrator showed the locked cellar latch slipping silently off its hook. Upstairs, Leo hummed while brewing cocoa, reassuring his younger sister that old houses always creak in November wind and strolling casually toward the basement stairwell to grab extra blankets.' How does the gap in knowledge create the passage's primary effect?",
      choices: [
        "Because Leo understands old-house carpentry better than the narrator, the scene feels soothing and relaxed",
        "Because neither Leo nor the reader suspects anything unusual downstairs, the passage builds light situational comedy",
        "Because the reader knows the cellar latch opened while Leo assumes the sound is harmless wind, the contrast generates intense suspense as Leo walks toward danger",
      ],
      correct: 2,
      rubric: {
        what: "analyzing how differences between character knowledge and audience knowledge (such as dramatic irony) create suspense, humor, or tension",
        notYet: "Retells the plot twist without identifying the exact knowledge gap between what the audience knows and what the character believes.",
        partly: "Identifies what the reader knows that the character misses, needing clearer analysis of whether the gap generates suspense, humor, or both.",
        yes: "Pinpoints the exact perspective gap creating dramatic irony and explains clearly how that gap engineers suspense, humor, or ironic tension.",
      },
    },
  },

  "ccss.ela.8.rl.7": {
    materials: "adaptation audit board (Faithful Anchor / Deliberate Departure / Director-Actor Impact) and script-vs.-film notes",
    stimulus:
      "Script Excerpt & Director's Film Notes — 'The Lantern at Mile Four'\nOriginal Stage Script:\n[Fog blankets an empty harbor pier. CLARA stands alone holding a brass compass.]\nCLARA (whispering to herself): Six months searching the wrong coast, and not a single signal fire left burning. Dad always said a broken compass only leads you in circles. Maybe letting go is the one honest heading I have left.\n[She drops the compass straight into the black water and exits briskly.]\n\nFilm Adaptation Production Notes:\n• Cuts four of Clara's six spoken lines, leaving only 'Maybe letting go is the one honest heading.'\n• Adds a slow overhead drone pullback revealing a faint rescue-boat searchlight rounding the outer breakwater just out of Clara's sight.\n• Directs the actor to pause twice with trembling fingers before slowly opening her palm, holding the camera on the compass sinking through dark water.",
    teach:
      "Evaluating an adaptation in Grade 8 (RL.8.7) goes far beyond keeping score of 'faithful' versus 'changed.' Your job is to measure *how far* the filmed or live production stays faithful or departs from the script, then weigh *why* the director and actor made those choices and what each choice gains or sacrifices. Here, the film stays faithful to the foggy pier setting, the brass compass prop, and Clara's core gesture of surrender. Yet it makes three bold departures: trimming her explanatory monologue (trusting film close-ups over speech), changing her brisk drop into trembling hesitation (deepening visible inner conflict), and adding an overhead drone shot of an approaching rescue boat Clara cannot see—injecting painful dramatic irony absent from the stage script.",
    guided: {
      prompt: "How does the film director's decision to add an overhead drone shot of a distant rescue boat fundamentally alter the meaning of Clara's action compared with the original stage script?",
      choices: [
        "It follows the original stage directions faithfully so audiences experience the exact same quiet sense of closure",
        "It proves the film crew ran out of harbor fog machines and had to shoot from higher altitude",
        "It departs from the script's quiet finality by introducing tragic dramatic irony—showing viewers that help is seconds away just as Clara gives up hope",
      ],
      correct: 2,
      hint: "In the script, Clara appears truly alone and ready to move on; ask what changes for viewers when the camera shows a rescue light Clara cannot see.",
    },
    practice: {
      prompt: "Why might a film director cut four lines of Clara's whispered monologue while instructing the actor to hesitate twice with trembling fingers?",
      choices: [
        "Film close-ups let trembling hands and silence show Clara's grief visually, avoiding heavy spoken exposition that feels natural on stage yet wordy on camera",
        "Film actors are prohibited from speaking more than one sentence whenever scenes take place near ocean water",
        "Cutting those lines hides the fact that Clara's compass originally belonged to her father so the plot becomes simpler",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each production choice in the film adaptation of 'The Lantern at Mile Four' by its fidelity to the script and dramatic impact.",
      pairs: [
        ["Retaining the foggy pier, brass compass, and single surrender line", "Faithful anchor preserving core visual symbol and setting"],
        ["Cutting four lines of whispered backstory monologue", "Medium-driven trim relying on close-up acting over speech"],
        ["Replacing a brisk drop with twice-hesitating trembling fingers", "Actor choice transforming calm resolve into agonizing doubt"],
        ["Adding an unseen rescue searchlight via overhead drone shot", "Major departure injecting tragic irony absent from the script"],
      ],
    },
    check: {
      prompt: "A critic argues that cutting Clara's line about her father's advice ('Dad always said a broken compass only leads you in circles') is a costly departure. What strong textual reason supports the critic's judgment?",
      choices: [
        "Without that line, viewers cannot tell that the object in Clara's hand is made of shiny brass",
        "Cutting the father's quote removes the explicit family backstory that explains why the compass carries personal guilt and symbolic weight",
        "Keeping the father's quote would have prevented the drone camera from lifting above the harbor breakwater",
      ],
      correct: 1,
    },
    reteach:
      "Judge any stage or film adaptation with a three-question scorecard rather than saying 'the book was better.' Question 1: What stayed faithful (core plot, setting, key symbol)? Question 2: What departed—cut dialogue, shifted pacing, altered lighting, added camera angles, or different actor delivery? Question 3: Did each departure *earn its keep*—did it unlock visual emotion or new irony suited to film/stage, or did it flatten character motivation that the original text worked hard to build?",
    transfer: {
      setting: "Middle-school theater showcase",
      prompt: "A classic short play describes a pompous mayor slipping on a brass horn in bright daylight while townsfolk laugh heartily. A student director stages the exact same script under dim blue spotlights, slows the mayor's speech to a weary whisper, and tells the townsfolk to watch in uneasy silence. How should a reviewer evaluate these directorial choices?",
      choices: [
        "The director followed the playwright's exact comic intent because none of the spoken words were rewritten",
        "Lighting and pacing cannot change a play's meaning as long as the same brass horn prop appears on stage",
        "While faithful to the spoken text, the director's somber lighting, hushed delivery, and silent crowd depart sharply from slapstick comedy to reframe the scene as sad public humiliation",
      ],
      correct: 2,
    },
    show: {
      prompt: "In a suspense novel, a spy secretly unlocks a safe during four tense pages of silent internal thoughts about her captured brother. In the movie adaptation, the director cuts all voiceover narration, adds a loudly ticking hallway clock and rapid cross-cuts to approaching boots on the stairs, and has the actor glance once at a cracked photo of her brother taped inside her watch. Which evaluation weighs these adaptation choices most thoughtfully?",
      choices: [
        "The adaptation departs effectively from internal monologue by translating stakes into audio-visual suspense—ticking, cross-cuts, and the watch photo—though losing subtle shades of the novel's inner reasoning",
        "The adaptation is completely unfaithful and ineffective because deleting internal monologue makes it impossible to show why the spy cares about the safe",
        "The adaptation reproduces the novel word for word with zero meaningful changes to pacing, perspective, or character expression",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how faithfully a filmed or live adaptation follows or departs from a text or script and evaluating the impact of director and actor choices",
        notYet: "Merely lists one surface difference between script and production without evaluating how director or actor choices shift meaning or tone.",
        partly: "Identifies faithful elements and departures accurately, needing deeper evaluation of what a directorial choice gains or sacrifices.",
        yes: "Distinguishes faithful anchors from deliberate departures and insightfully evaluates how camera, staging, pacing, and acting choices reshape meaning.",
      },
    },
  },

  "ccss.ela.8.rl.9": {
    materials: "myth-to-modern remix chart (Traditional Pattern / Archetype / Modern Transformation) and paired Icarus texts",
    stimulus:
      "Old Myth & Modern Reworking\nTraditional Myth Summary — Daedalus and Icarus: Master inventor Daedalus crafts wings of feathers and wax to escape Crete, warning his son Icarus not to fly too low near sea spray nor too high near the scorching sun. Intoxicated by soaring flight, Icarus ignores the warning, climbs skyward until the wax melts, and plunges into the sea.\n\nModern Fiction Excerpt — 'Solar Glider 9': Aerospace finalist Maya built an ultralight carbon-wing glider alongside her cautious engineer father, who set a strict 3,000-foot ceiling because experimental solar glue softens under high-altitude thermal glare. Mid-flight, watching live viewer counts rocket past fifty thousand on her helmet feed, Maya muttered, 'Just five hundred feet higher for the record clip,' and pulled the stick upward. When the right wing spar delaminated in thin air, Maya yanked her emergency recovery chute—landing safely in an alfalfa field, staring at her cracked livestream camera and realizing how close applause had come to costing everything.",
    teach:
      "Modern fiction constantly remixes timeless myths, traditional stories, and sacred narratives—not by copying them blindly, but by *rendering them new* for a contemporary world (RL.8.9). Compare 'Daedalus and Icarus' with 'Solar Glider 9.' The modern story directly inherits three classic mythic elements: the inventor-mentor and ambitious-youth archetypes (engineer father and Maya), the ascent-warning-hubris event pattern (ignoring the altitude limit until adhesive fails under heat), and the core theme that reckless overreach invites downfall. Yet look at how the author renders the material *new*: solar glue and carbon wings replace feathers and wax, viral livestream clout replaces solitary thrill, and Maya's emergency recovery chute replaces fatal drowning—turning an ancient tragedy into a modern reckoning with digital fame and personal accountability.",
    guided: {
      prompt: "Which elements in 'Solar Glider 9' are drawn directly from the traditional myth of Daedalus and Icarus?",
      choices: [
        "The mentor-craftsperson and bold-youth archetypes, the ignored altitude warning, heat-softened wing adhesive, and the theme of overreaching ambition",
        "The setting on the Mediterranean island of Crete and the ancient goal of escaping an imprisoned labyrinth",
        "The use of livestream camera feeds, carbon-fiber spars, and an emergency parachute landing in an alfalfa field",
      ],
      correct: 0,
      hint: "Separate the classic inherited bones (character types, plot pattern, central flaw) from the brand-new twenty-first-century updates.",
    },
    practice: {
      prompt: "How does the author of 'Solar Glider 9' render the ending of the Icarus myth genuinely *new* rather than merely repeating its tragic outcome?",
      choices: [
        "By proving that Maya's father set an overly cautious altitude ceiling that had no scientific basis",
        "By letting Maya deploy a recovery chute and survive to confront how chasing viral applause nearly led to disaster, shifting fatal tragedy into modern self-reckoning",
        "By eliminating all mechanical failure so Maya breaks the altitude record cleanly on her livestream",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each element in 'Solar Glider 9' to whether it preserves a traditional mythic pattern or renders the source material new.",
      pairs: [
        ["Cautious engineer father building wings with an eager child", "Preserved traditional mentor/youth archetype"],
        ["Ignoring the safe ceiling until thermal glare softens wing glue", "Preserved ascent-and-hubris event pattern"],
        ["Pulling higher specifically to push livestream views past 50,000", "Rendered new: reframing hubris around modern social-media clout"],
        ["Surviving via backup chute to stare at the cracked camera", "Rendered new: shifting fatal punishment into contemporary reckoning"],
      ],
    },
    check: {
      prompt: "Why does replacing Icarus's private joy of flying toward the sun with Maya's glance at 'live viewer counts rocketing past fifty thousand' deepen the modern story's relevance for Grade 8 readers?",
      choices: [
        "It shows that modern teenagers never experience excitement outdoors unless they fly gliders",
        "It removes the theme of hubris completely so the story becomes solely a technical aviation manual",
        "It updates ancient pride into a recognizable contemporary temptation—risking safety and judgment for online validation",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing a modern remix of a myth or traditional tale, split your notebook into two linked columns: 'INHERITED BONES' and 'RENDERED NEW.' Under 'Inherited Bones,' record the timeless archetypes (wise builder, daring youth), event sequence (warning -> temptation -> fall), and universal theme (overreach). Under 'Rendered New,' trace every deliberate change in setting, motivation, or resolution—like trading wax for solar glue, solitary pride for livestream numbers, and drowning for survival and reflection. Explaining *why* the modern writer changed those pieces is the heart of RL.8.9.",
    transfer: {
      setting: "Film and literature club",
      prompt: "A sci-fi series follows starship captain Lin trying to steer her homesick crew back to Earth past hypnotic holographic distress beacons, a one-eyed asteroid-mine warlord, and mutiny over forbidden cargo, before returning home to find corporate rivals trying to auction off her family's shipyard. Which analysis best explains how the series reworks Homer's Odyssey?",
      choices: [
        "It draws on the Odyssey's quest-homecoming event pattern, siren and Cyclops trials, and usurped-home finale while rendering them new through futuristic space travel and corporate takeover stakes",
        "It copies Homer's bronze-age Greek ships and gods unchanged, adding zero contemporary themes or setting shifts",
        "It shares only the coincidence of having a female captain, bearing no structural link to traditional mythic voyages",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this modern story premise: 'In a contemporary graphic novel, ambitious software intern Ari signs an unread contract offering instant viral fame for his music app, slowly realizing each automated upgrade strips away his friends' authentic songs until his studio sits sleek, profitable, and completely silent—echoing the legend of King Midas.' Which analysis accurately explains how the traditional myth is reworked?",
      choices: [
        "The graphic novel misunderstands King Midas because Ari creates digital music software instead of handling gold coins",
        "The graphic novel preserves Midas's wish-granting pattern and greed-turns-joy-lifeless theme while rendering the myth new through algorithmic fame that replaces human artistry with empty polish",
        "The graphic novel follows the Midas story solely by setting the final chapter inside an ancient palace vault",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how modern fiction draws on themes, event patterns, or character types from traditional myths or stories and explaining how the material is rendered new",
        notYet: "Notes vaguely that two stories seem similar without naming shared archetypes, plot patterns, or how the modern text transforms them.",
        partly: "Identifies shared plot parallels or character types between myth and modern story, needing sharper analysis of how modern changes refresh the theme.",
        yes: "Pinpoints inherited themes, archetypes, and event patterns accurately and analyzes thoughtfully how the modern work transforms the source material.",
      },
    },
  },
};
