/**
 * Wave 3 Grade 8 Writing skill lessons (`writing-g8`).
 *
 * Covers all 38 Grade 8 writing and language skills across sentence construction
 * and conventions (L.8.1–L.8.3), two-sided argument (W.8.1), whole-system
 * informative writing (W.8.2), full-craft narrative writing (W.8.3), production,
 * revision, publishing, and routine scheduling (W.8.4–W.8.6, W.8.10), and
 * source-based research and literary/nonfiction evidence (W.8.7–W.8.9).
 *
 * Every lesson follows the 7-phase instructional arc with authentic Grade 8
 * student drafts or source excerpts (`stimulus`), self-paced access, honest
 * digital recognition checks (R12), and observable composition rubrics.
 */

export const lessons = {
  // =========================================================================
  // SENTENCE CONSTRUCTION & CONVENTIONS (10 skills)
  // =========================================================================

  "ccss.writing.8.l.1": {
    materials: "verb-system reference chart (verbals, active/passive voice, five moods), color-coded highlighters, and a Grade 8 draft packet",
    stimulus:
      "Student Workshop Guide Draft — Operating the Makerspace Laser Cutter\n(1) Calibrating the focus lens prevents scorched plywood edges. (2) Before loading scrap acrylic, check the exhaust hose and turn on the air assist. (3) If the ventilation fan were disconnected, fumes would collect inside the enclosure. (4) Press the green start button, and then the cutting bed should be watched by the operator until the cycle ends.",
    teach:
      "Mastering the full English verb system means controlling three moving parts together across a piece: verbals (verb forms working as nouns or modifiers), voice (active versus passive), and mood (indicative, imperative, interrogative, conditional, and subjunctive). In the makerspace draft, sentence 1 opens with a gerund phrase ('Calibrating the focus lens') as its subject, sentence 2 uses active imperatives ('check', 'turn on') for clear instructions, and sentence 3 pairs subjunctive 'were' with conditional 'would collect' for a hypothetical hazard. Sentence 4 breaks that control by jolting from an active imperative ('Press') into a passive indicative ('should be watched by the operator'). Keeping all three systems aligned ensures every sentence matches the writer's exact purpose.",
    guided: {
      prompt: "In the makerspace draft, which revision fixes sentence 4 so it maintains consistent active voice and imperative mood from start to finish?",
      choices: [
        "Press the green start button, and watch the cutting bed until the cycle ends.",
        "The green start button should be pressed, and then watch the cutting bed until it ends.",
        "Pressing the green start button, the cutting bed is watched by the operator until finished.",
      ],
      correct: 0,
      hint: "Both actions are direct safety instructions to the operator, so keep both verbs in active imperative command form.",
    },
    practice: {
      prompt: "Look at sentences 1 through 3 in the makerspace draft. Which sentence combines a verbal phrase acting as the subject with an active indicative main verb?",
      choices: [
        "Sentence 2, because it commands the reader to inspect the hose before cutting",
        "Sentence 1, because 'Calibrating the focus lens' acts as the noun subject of 'prevents'",
        "Sentence 3, because it describes what would happen under a hypothetical condition",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each grammatical feature from the makerspace draft to the exact job it performs in the sentence.",
      pairs: [
        ["'Calibrating the focus lens' in sentence 1", "Gerund phrase acting as the sentence subject"],
        ["'scorched' before 'plywood edges' in sentence 1", "Past participle acting as an adjective"],
        ["'check the exhaust hose' in sentence 2", "Active imperative verb giving a direct step"],
        ["'were disconnected ... would collect' in sentence 3", "Subjunctive and conditional pair stating a hazard"],
      ],
    },
    check: {
      prompt: "A student adds a fifth sentence to the makerspace draft: 'To protect the mirror, the lid must be wiped down after class by every student.' Which revision keeps the opening infinitive phrase logically attached while restoring direct active voice?",
      choices: [
        "To protect the mirror, wiping down the lid happens after class by every student.",
        "The mirror is protected to wipe down the lid after every robotics class.",
        "To protect the mirror, every student must wipe down the lid after class.",
      ],
      correct: 2,
    },
    reteach:
      "When proofreading a multi-sentence draft for verb control, run a three-part diagnostic rather than checking by ear alone. First, underline verbals (-ing, -ed/-en, or 'to + verb' forms) and confirm whether each functions cleanly as a noun or modifier without dangling. Second, verify whether the subject performs the action (active) or receives it (passive) and change accidental passives back to active. Third, check mood consistency: instructions belong in imperative, facts in indicative, and hypothetical conditions in subjunctive-conditional pairs.",
    transfer: {
      setting: "Chemistry lab manual",
      prompt: "A student writes for a lab protocol: 'Measuring the saline solution carefully, the beaker must be heated gently until crystals appear.' Which revision repairs the dangling verbal and stabilizes the voice and mood?",
      choices: [
        "After measuring the saline solution carefully, heat the beaker gently until crystals appear.",
        "Measuring the saline solution carefully, crystals will be made to appear by gentle heat.",
        "If the saline solution were measured, the beaker should be heated until crystals appear.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which two-sentence addition to a woodshop safety guide demonstrates deliberate control of a verbal, active voice, and appropriate mood without accidental shifts?",
      choices: [
        "Wearing goggles shields your eyes from splinters. The sawdust should be swept up before you leave the bench.",
        "Wearing goggles shields your eyes from splinters. Sweep the sawdust from your bench before shutting off the lights.",
        "To wear goggles, your eyes are shielded from splinters. Sweep the sawdust and the lights are turned off afterward.",
      ],
      correct: 1,
      rubric: {
        what: "controlling verbals, active and passive voice, and verb moods deliberately across a paragraph without accidental shifts",
        notYet: "Leaves dangling verbals or shifts randomly between active/passive voice and different moods within a short passage.",
        partly: "Uses verbals and target moods accurately in most sentences, with one unintentional voice or mood shift remaining.",
        yes: "Integrates verbals, active or passive voice, and purposeful moods cleanly across every sentence with zero accidental shifts.",
      },
    },
  },

  "ccss.writing.8.l.1a": {
    materials: "three-column verbal sorting mat (Gerund / Participle / Infinitive), sentence strips, and a Grade 8 draft excerpt",
    stimulus:
      "Student Feature Draft — Restoring the Riverfront Mural\n(1) Scraping flaking paint off the concrete overpass took three Saturday mornings. (2) Volunteers carried freshly mixed primer up the narrow scaffolding. (3) The chipped bricks along the lower border required waterproof sealant before any color went on. (4) Neighborhood artists met after sunset to sketch the migrating herons across the central panels.",
    teach:
      "Verbals are words built from verbs that step out of the main-verb slot to serve as nouns, adjectives, or adverbs. A gerund always ends in -ing and acts as a noun—like 'Scraping' in sentence 1, which serves as the subject of 'took'. A participle ends in -ing, -ed, -en, or an irregular past form and acts as an adjective—like 'flaking' describing 'paint', 'mixed' describing 'primer', 'chipped' describing 'bricks', and 'migrating' describing 'herons'. An infinitive pairs 'to' with a base verb—like 'to sketch' in sentence 4—and can function as a noun, an adjective, or an adverb explaining why the artists met.",
    guided: {
      prompt: "In sentence 1 of the riverfront mural draft ('Scraping flaking paint off the concrete overpass took three Saturday mornings'), how do the two -ing verbals differ in grammatical function?",
      choices: [
        "Both 'Scraping' and 'flaking' act as adjectives describing the overpass.",
        "'Scraping' acts as an adjective modifying 'paint', while 'flaking' acts as the noun subject.",
        "'Scraping' acts as a gerund serving as the subject, while 'flaking' acts as a participle modifying 'paint'.",
      ],
      correct: 2,
      hint: "Ask what took three Saturday mornings (the noun subject) versus which word describes what kind of paint it was.",
    },
    practice: {
      prompt: "In sentence 4 of the draft ('Neighborhood artists met after sunset to sketch the migrating herons across the central panels'), what job does the infinitive phrase 'to sketch the migrating herons' perform?",
      choices: [
        "It functions as an adverb explaining why the neighborhood artists met after sunset.",
        "It functions as the main predicate verb telling what the herons did.",
        "It functions as a noun serving as the direct object of the preposition 'after'.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each verbal phrase from a community arts notebook by its verbal type and grammatical role.",
      pairs: [
        ["'Mixing exterior acrylics' in 'Mixing exterior acrylics requires steady ratios.'", "Gerund acting as a noun subject"],
        ["'weathered' in 'We patched the weathered concrete arch.'", "Past participle acting as an adjective"],
        ["'to protect' in 'They applied clear glaze to protect the colors.'", "Infinitive acting as an adverb of purpose"],
        ["'to paint' in 'Our hardest task was to paint the ceiling corner.'", "Infinitive acting as a predicate noun"],
      ],
    },
    check: {
      prompt: "Read the sentence: 'The team celebrated finishing the northern wall before the rainstorm arrived.' Which explanation accurately identifies the verbal 'finishing' and its role?",
      choices: [
        "'Finishing' is a participle modifying 'team' because it ends in -ing.",
        "'Finishing' is a gerund serving as the direct object of the verb 'celebrated'.",
        "'Finishing' is the main progressive verb showing an ongoing action in the past.",
      ],
      correct: 1,
    },
    reteach:
      "Because gerunds and present participles both end in -ing, rely on a substitution test rather than spelling alone. Try replacing the -ing phrase with the pronoun 'it' or 'something': in 'Scraping paint took hours', 'It took hours' still makes grammatical sense, proving 'Scraping' is a noun (gerund). In 'flaking paint', you cannot say 'it paint'—the word describes a noun, proving 'flaking' is an adjective (participle). For 'to + verb', check whether it names a thing (noun), modifies a noun (adjective), or answers 'why' (adverb).",
    transfer: {
      setting: "Bike co-op blog post",
      prompt: "A writer posts: 'Adjusting loose brake cables is the fastest way to keep a commuter bicycle safe on wet pavement.' Which analysis accurately explains both verbals in that sentence?",
      choices: [
        "'Adjusting' is a participle describing 'cables', and 'to keep' is a prepositional phrase.",
        "'Adjusting' is the main action verb, and 'to keep' is a gerund naming the pavement.",
        "'Adjusting' is a gerund acting as the subject, and 'to keep' is an infinitive acting as an adjective modifying 'way'.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which sentence uses a past participle as an adjective AND an infinitive as a noun subject?",
      choices: [
        "The volunteers repaired the cracked bench and decided to stain the oak slats.",
        "To restore the cracked bench became our club's favorite autumn project.",
        "Restoring the bench slowly helped the group notice several cracked bolts.",
      ],
      correct: 1,
      rubric: {
        what: "identifying and explaining how gerunds, participles, and infinitives function in general and in specific sentences",
        notYet: "Confuses verbals with main verbs or labels all -ing forms the same way regardless of how they work in the sentence.",
        partly: "Names gerunds, participles, and infinitives accurately but gives an incomplete explanation of their role as noun, adjective, or adverb.",
        yes: "Distinguishes gerunds, participles, and infinitives reliably and explains the exact grammatical role each verbal plays in its sentence.",
      },
    },
  },

  "ccss.writing.8.l.1b": {
    materials: "active/passive voice conversion strips (Actor -> Action -> Receiver cards), tense preservation guide, and a science log excerpt",
    stimulus:
      "Student Field Log — Willow Creek Water-Quality Survey\n(1) Eighth-grade ecology students collected thirty-two water samples along Willow Creek on Tuesday. (2) Each glass vial was labeled by the lab captain before the bus departed. (3) The county chemist will test the dissolved oxygen readings tomorrow morning. (4) Heavy autumn runoff has clouded the lower culvert since Monday.",
    teach:
      "Voice tells the reader whether the grammatical subject performs the verb's action or receives it. In active voice, the actor stands in the subject slot: 'Eighth-grade ecology students collected thirty-two water samples.' In passive voice, the receiver moves to the subject slot and the verb always combines a form of 'be' with a past participle: 'Thirty-two water samples were collected by eighth-grade ecology students.' When converting between voices, you must keep the original tense intact—changing simple past 'collected' to 'were collected', future 'will test' to 'will be tested', and present perfect 'has clouded' to 'has been clouded'.",
    guided: {
      prompt: "Convert sentence 2 of the Willow Creek log ('Each glass vial was labeled by the lab captain before the bus departed') into active voice while preserving its exact past tense.",
      choices: [
        "Each glass vial had been labeled by the lab captain before the bus departed.",
        "The lab captain labeled each glass vial before the bus departed.",
        "The lab captain is labeling each glass vial before the bus departed.",
      ],
      correct: 1,
      hint: "Move 'the lab captain' into the subject position and replace 'was labeled' with the matching simple past active verb.",
    },
    practice: {
      prompt: "How should sentence 3 ('The county chemist will test the dissolved oxygen readings tomorrow morning') be converted into passive voice without changing its future time frame?",
      choices: [
        "The dissolved oxygen readings were tested by the county chemist tomorrow morning.",
        "The dissolved oxygen readings are being tested by the county chemist tomorrow morning.",
        "The dissolved oxygen readings will be tested by the county chemist tomorrow morning.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each sentence from the creek survey into active voice or passive voice based on whether the subject performs or receives the action.",
      pairs: [
        ["The stream gauge recorded a two-inch rise overnight.", "Active voice"],
        ["Three fallen branches were cleared from the intake grate.", "Passive voice"],
        ["Local trout depend on cool, shaded riffles.", "Active voice"],
        ["New silt fences will be installed near the trailhead.", "Passive voice"],
      ],
    },
    check: {
      prompt: "Convert sentence 4 ('Heavy autumn runoff has clouded the lower culvert since Monday') into passive voice while keeping the present perfect tense accurate.",
      choices: [
        "The lower culvert has been clouded by heavy autumn runoff since Monday.",
        "The lower culvert was clouded by heavy autumn runoff since Monday.",
        "Heavy autumn runoff had been clouding the lower culvert since Monday.",
      ],
      correct: 0,
    },
    reteach:
      "A common trap is thinking every sentence containing 'was' or 'were' is passive—or accidentally shifting tense during a rewrite. Check two structural clues for true passive voice: (1) a form of 'be' ('is, are, was, were, will be, has been') immediately followed by a past participle ('labeled, tested, clouded'), and (2) the subject receiving rather than performing the verb. To convert active to passive, swap receiver to subject, insert the matching tense of 'be' plus the past participle, and place the actor in an optional 'by' phrase.",
    transfer: {
      setting: "School newspaper sports recap",
      prompt: "A reporter writes in passive voice: 'The tying goal was scored in the final minute by forward Maya Ortiz.' Which active-voice rewrite keeps the past tense and puts the athlete in the subject slot?",
      choices: [
        "The tying goal had been scored in the final minute by forward Maya Ortiz.",
        "Forward Maya Ortiz is scoring the tying goal in the final minute.",
        "Forward Maya Ortiz scored the tying goal in the final minute.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which pair correctly converts an active sentence into passive voice while preserving the exact verb tense?",
      choices: [
        "Active: 'The robotics team built the aluminum chassis.' -> Passive: 'The aluminum chassis was built by the robotics team.'",
        "Active: 'The robotics team built the aluminum chassis.' -> Passive: 'The aluminum chassis is built by the robotics team.'",
        "Active: 'The robotics team built the aluminum chassis.' -> Passive: 'The aluminum chassis has built the robotics team.'",
      ],
      correct: 0,
      rubric: {
        what: "forming active and passive verbs and converting sentences accurately between both voices while preserving tense",
        notYet: "Misidentifies active or passive structure, drops the 'be' auxiliary in passive voice, or alters verb tense during conversion.",
        partly: "Converts simple past or present sentences accurately between voices, with occasional tense slip on future or perfect forms.",
        yes: "Forms and converts active and passive sentences cleanly across past, present, future, and perfect tenses without altering meaning.",
      },
    },
  },

  "ccss.writing.8.l.1c": {
    materials: "five-mood reference wheel (Indicative, Imperative, Interrogative, Conditional, Subjunctive) and a civic briefing draft",
    stimulus:
      "Student Volunteer Briefing — Planning the Fall Seed Swap\n(1) Our neighborhood library hosts its annual heirloom seed swap on the first Saturday of October. (2) Pack each seed variety in a dry paper envelope and write the harvest year on the front. (3) Have the community gardeners confirmed how many folding tables we need? (4) If heavy rain strikes that morning, the organizers would shift the booths into the auditorium. (5) The library director requested that every volunteer arrive by 8:30 a.m., and she wished the courtyard were twice as wide.",
    teach:
      "Verb mood signals the writer's stance toward an action—whether stating a fact, issuing a command, asking a question, weighing a condition, or expressing a wish or formal requirement. In the seed-swap briefing, sentence 1 uses indicative mood ('hosts') to report a fact, sentence 2 uses imperative mood ('Pack', 'write') to direct volunteers, and sentence 3 uses interrogative mood ('Have ... confirmed?') to ask a question. Sentence 4 uses conditional mood ('would shift') for an outcome tied to an 'if' clause. Sentence 5 showcases both classic subjunctive forms: the base verb after a formal request ('requested that every volunteer arrive', not 'arrives') and 'were' for a wish contrary to reality ('wished the courtyard were').",
    guided: {
      prompt: "Look at sentence 5 of the volunteer briefing. Why does the writer use 'arrive' (instead of 'arrives') and 'were' (instead of 'was')?",
      choices: [
        "Both verbs are in the subjunctive mood to express a formal request and a wish contrary to current reality.",
        "Both verbs are in the imperative mood because the library director is giving a direct order to the reader.",
        "Both verbs are in the indicative mood because they report two completed events from last October.",
      ],
      correct: 0,
      hint: "Notice the trigger words 'requested that' and 'wished'—these signal non-factual demands or wishes.",
    },
    practice: {
      prompt: "Which revision rewrites the indicative sentence 'Volunteers sort the packets by planting season' into the conditional mood?",
      choices: [
        "Sort the packets by planting season before opening the doors.",
        "If gardeners donated extra bulbs, volunteers would sort the packets by planting season.",
        "Did volunteers sort the packets by planting season yesterday afternoon?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each sentence from the seed-swap planning notes to its exact verb mood.",
      pairs: [
        ["The greenhouse donated forty packets of basil.", "Indicative mood"],
        ["Place the shade-tolerant herbs near the south window.", "Imperative mood"],
        ["Could a late frost damage the unlabeled sprouts?", "Interrogative mood"],
        ["I wish the storage shed were insulated for winter.", "Subjunctive mood"],
      ],
    },
    check: {
      prompt: "A student wants to add a formal recommendation in the subjunctive mood to the planning memo. Which sentence forms the subjunctive accurately?",
      choices: [
        "The committee suggests that each table has a printed germination chart.",
        "The committee suggests that each table having a printed germination chart.",
        "The committee suggests that each table have a printed germination chart.",
      ],
      correct: 2,
    },
    reteach:
      "Distinguish the five moods by asking what job the verb does for the speaker. Indicative reports what is or was; interrogative asks a question; imperative addresses an understood 'you' with a command. The two trickiest Grade 8 moods—conditional and subjunctive—often travel together: conditional pairs a modal ('would, could, might') with a realistic or hypothetical outcome, whereas subjunctive uses special verb forms ('were' for singular contrary-to-fact 'if/wish' clauses, and the bare base verb like 'be', 'have', or 'arrive' after 'recommend/insist/suggest that').",
    transfer: {
      setting: "Student council charter",
      prompt: "While drafting student-council bylaws, you want to express a formal rule using the subjunctive mood. Which clause uses the correct Grade 8 subjunctive verb form?",
      choices: [
        "The charter requires that the treasurer submit a printed ledger before every vote.",
        "The charter requires that the treasurer submits a printed ledger before every vote.",
        "If the treasurer submitted a printed ledger, every vote takes half an hour.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which pair of sentences accurately demonstrates a contrary-to-fact subjunctive clause followed by a matching conditional result?",
      choices: [
        "If the gym was cooler, the orchestra plays without retuning between movements.",
        "If the gym were cooler, the orchestra could play without retuning between movements.",
        "Were the gym cooler, please ask the orchestra to retune between movements.",
      ],
      correct: 1,
      rubric: {
        what: "forming and using indicative, imperative, interrogative, conditional, and subjunctive verb moods intentionally",
        notYet: "Confuses subjunctive and conditional verbs with indicative forms or swaps moods without matching the sentence's purpose.",
        partly: "Forms indicative, imperative, and interrogative moods reliably, with occasional slips on subjunctive 'were' or base-verb clauses.",
        yes: "Forms and deploys all five moods deliberately, including contrary-to-fact 'were' and formal base-verb subjunctive constructions.",
      },
    },
  },

  "ccss.writing.8.l.1d": {
    materials: "voice-and-mood shift diagnostic checklist, colored edit pens, and a backstage crew handbook draft",
    stimulus:
      "Student Draft — Backstage Cue Sheet Protocol\n(1) Check every headset battery at 6:00 p.m., and then the intercom channel should be tested by the assistant stage manager. (2) When the overture finishes, the spotlight operator dims the aisle sconces and the main curtain is lifted slowly. (3) If the fog machine were left near the wood flats, dampness might warp the scenery, so unplug it immediately after Act One.",
    teach:
      "An inappropriate shift occurs when a sentence changes verb voice or mood midway without a rhetorical reason, jarring the reader's expectations. In sentence 1 of the backstage protocol, the opening clause speaks directly to the crew in active imperative mood ('Check every headset battery'), then abruptly flips into passive indicative ('the intercom channel should be tested by the assistant stage manager'). In sentence 2, the first clause tracks the actor in active voice ('the spotlight operator dims'), while the second clause suddenly hides the actor in passive voice ('the main curtain is lifted'). Steadying voice and mood keeps instructions crisp and parallel.",
    guided: {
      prompt: "How should sentence 1 of the backstage draft be revised to eliminate both the mood shift and the voice shift?",
      choices: [
        "Every headset battery should be checked at 6:00 p.m., and test the intercom channel next.",
        "Check every headset battery at 6:00 p.m., and the assistant stage manager tests the intercom channel.",
        "Check every headset battery at 6:00 p.m., and test the intercom channel with the assistant stage manager.",
      ],
      correct: 2,
      hint: "Keep both verbs in direct active imperative commands addressed to the stage crew.",
    },
    practice: {
      prompt: "Which revision of sentence 2 ('When the overture finishes, the spotlight operator dims the aisle sconces and the main curtain is lifted slowly') removes the unneeded shift from active to passive voice?",
      choices: [
        "When the overture finishes, the spotlight operator dims the aisle sconces and the fly crew lifts the main curtain slowly.",
        "When the overture is finished by the orchestra, the aisle sconces are dimmed and the main curtain lifts.",
        "When the overture finishes, dim the aisle sconces and the main curtain is lifted slowly.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence from a crew checklist to the exact shift problem it contains—or identify it as steady.",
      pairs: [
        ["Tape the floor spikes, and then the prop table must be locked.", "Shifts from imperative active to indicative passive"],
        ["The electrician patched the dimmer, and the cue was logged by Sam.", "Shifts from active voice to passive voice"],
        ["Read the safety card, and you should wear closed-toe shoes.", "Shifts from imperative mood to indicative mood"],
        ["Mute the backstage monitors, and coil the extra microphone cables.", "Steady imperative active across both clauses"],
      ],
    },
    check: {
      prompt: "A student drafts a rule for the theater sound booth: 'Lower the lobby speakers before the chime, and the recording deck ought to be armed.' Which critique accurately diagnoses the jolt?",
      choices: [
        "The sentence uses a gerund phrase that disagrees with the plural noun 'speakers'.",
        "The sentence shifts awkwardly from active imperative ('Lower') to passive indicative ('ought to be armed').",
        "The sentence mixes past tense and future tense inside two dependent clauses.",
      ],
      correct: 1,
    },
    reteach:
      "When two clauses share a single purpose—such as a pair of steps in a checklist or two simultaneous actions in a scene—they should normally share the same grammatical gear. Read compound sentences aloud and tag each verb with two letters: voice (A or P) and mood (Ind, Imp, Int, Cond, Subj). Whenever the tags change across 'and', 'but', or 'then' without a deliberate shift in focus, rewrite the second clause to match the first.",
    transfer: {
      setting: "Community garden volunteer sign",
      prompt: "A painted sign at the tool shed reads: 'Rinse mud off every trowel, and the watering cans should be hung upside down by gardeners.' Which edited line steadies both voice and mood for readers?",
      choices: [
        "Mud should be rinsed off every trowel, and hang the watering cans upside down.",
        "Rinse mud off every trowel, and hang the watering cans upside down on the rack.",
        "Rinse mud off every trowel, and watering cans are hung upside down by gardeners.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which two-clause sentence from a robotics competition checklist avoids every inappropriate shift in voice and mood?",
      choices: [
        "Inspect the battery terminals first, and then the alliance captain should sign the log.",
        "The battery terminals were inspected first, and the voltage reading is logged by Maya.",
        "Inspect the battery terminals first, and log the voltage reading on the alliance sheet.",
      ],
      correct: 2,
      rubric: {
        what: "recognizing and correcting inappropriate shifts in verb voice and mood within sentences and paragraphs",
        notYet: "Leaves mixed active-to-passive or imperative-to-indicative shifts unedited, or introduces a new shift while revising.",
        partly: "Repairs obvious imperative-to-indicative mood jolts, with an occasional active-to-passive voice slip left in compound clauses.",
        yes: "Spots unnecessary shifts in both verb voice and mood reliably and edits sentences into smooth, parallel constructions.",
      },
    },
  },

  "ccss.writing.8.l.2": {
    materials: "Grade 8 mechanics editing checklist (capitalization, pause/omission punctuation, spelling) and a historical draft",
    stimulus:
      "Student Historical Profile Draft — The First Transcontinental Telegraph\n(1) On october 24, 1861, chief justice Stephen Field sent the first transcontinental telegram from Sacramento, california, to President Abraham Lincoln. (2) Historians note that the new copper line 'rendered the Pony Express obsolete within forty-eight hours of its completion.' (3) One newspaper reporter marveled at the speed—messages that once required ten days by horseback now crossed the continent in minutes. (4) Engineers had to accomodate fierce Sierra Nevada blizzards while stringing wire across granite passes.",
    teach:
      "Standard English mechanics—capitalization, punctuation, and spelling—work together as one signal system that carries precision and credibility. In the telegraph draft, sentence 1 misses required proper-noun capitals on the month ('October'), the official title directly before a name ('Chief Justice'), and the state ('California'). Sentence 3 uses an em dash effectively to set off a dramatic explanation, while sentence 4 misspells 'accommodate' by dropping its second 'm'. When quoting sources selectively, writers also use a mid-sentence ellipsis to mark omitted words without distorting the original meaning.",
    guided: {
      prompt: "Which capitalization edit brings sentence 1 of the telegraph draft into full alignment with standard English rules?",
      choices: [
        "Capitalize 'October', 'Transcontinental Telegram', and 'California', while leaving 'chief justice' lowercase.",
        "Capitalize 'October', 'Chief Justice', and 'California', while leaving 'transcontinental telegram' lowercase.",
        "Capitalize 'Chief Justice' and 'California', while leaving 'october' and 'transcontinental telegram' lowercase.",
      ],
      correct: 1,
      hint: "Capitalize months, states, and official titles used directly before a person's name, but keep generic common nouns like 'transcontinental telegram' lowercase.",
    },
    practice: {
      prompt: "Suppose you want to shorten this historical quotation to focus on its core claim: 'Linemen hauled heavy iron reels across flooded alkali flats, endured subzero mountain winds, and completed the Salt Lake junction ahead of schedule.' Which quoted line uses an omission ellipsis cleanly without altering the meaning?",
      choices: [
        "\"Linemen hauled heavy iron reels ... and never finished the Salt Lake junction.\"",
        "\"Linemen hauled heavy iron reels, endured subzero mountain winds, and completed the Salt Lake junction\"",
        "\"Linemen hauled heavy iron reels ... and completed the Salt Lake junction ahead of schedule.\"",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mechanical edit in the telegraph profile to the standard English convention it resolves.",
      pairs: [
        ["Changing 'october' and 'california' to 'October' and 'California'", "Proper-noun capitalization"],
        ["Correcting 'accomodate' to 'accommodate'", "Standard Grade 8 spelling"],
        ["Using an em dash before 'messages that once required ten days'", "Punctuation for an emphatic break"],
        ["Using three spaced dots inside a shortened quotation", "Ellipsis indicating omitted source words"],
      ],
    },
    check: {
      prompt: "Look at sentence 4 of the draft: 'Engineers had to accomodate fierce Sierra Nevada blizzards while stringing wire across granite passes.' Which edit makes the sentence completely standard?",
      choices: [
        "Change 'accomodate' to 'accommodate' and leave 'Sierra Nevada' capitalized as a proper geographic name.",
        "Lowercase 'Sierra Nevada' because mountain ranges are common nouns, and keep 'accomodate' as written.",
        "Add a comma between 'fierce' and 'Sierra' and change 'blizzards' to 'Blizzards'.",
      ],
      correct: 0,
    },
    reteach:
      "Instead of hunting for every mechanical error at once, divide proofreading into three focused passes. Pass 1 checks proper nouns, months, geographic regions, and titles placed immediately before names. Pass 2 inspects internal punctuation—confirming commas, dashes, and mid-quote ellipses guide the reader cleanly without changing source meaning. Pass 3 scans slowly from the final sentence backward to spot high-frequency spelling traps like double letters ('accommodate', 'occurrence') that your eye skips when reading for content.",
    transfer: {
      setting: "Museum exhibit plaque",
      prompt: "A draft museum plaque reads: 'In november 1869, engineers opened the suez canal—connecting the Mediterranean and Red Seas—and reshaped global shipping routes.' Which edit brings the plaque up to publication mechanics?",
      choices: [
        "Capitalize 'November' and 'Suez Canal' while removing both em dashes and all capitals from 'Mediterranean'.",
        "Capitalize 'November' and 'Suez Canal' while keeping the paired em dashes and proper sea names intact.",
        "Lowercase 'Red Seas' and replace the second em dash with a semicolon right before the conjunction 'and'.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which sentence demonstrates complete command of Grade 8 capitalization, pause/omission punctuation, and spelling?",
      choices: [
        "In April 1860, Western Union—recognizing the limits of horseback relays—funded a separate crew to construct the Nevada line.",
        "In April 1860, Western Union, recognizing the limits of horseback relays—funded a seperate crew to construct the Nevada line.",
        "In April 1860, Western Union—recognizing the limits of horseback relays—funded an independant crew; to construct the Nevada line.",
      ],
      correct: 0,
      rubric: {
        what: "applying standard English capitalization, punctuation (including dashes and ellipses), and spelling consistently across a draft",
        notYet: "Leaves multiple proper-noun capitalization errors, mismatched pause punctuation, or uncorrected spelling slips in the final text.",
        partly: "Applies most capitalization and spelling conventions accurately, with one inconsistent pause mark or missed proper title.",
        yes: "Uses standard capitalization, purposeful commas, dashes, or omission ellipses, and accurate spelling cleanly throughout the piece.",
      },
    },
  },

  "ccss.writing.8.l.2a": {
    materials: "pause-mark comparison chart (Comma / Em Dash / Ellipsis), dialogue & transcript strips, and a Grade 8 interview excerpt",
    stimulus:
      "Student Transcript & Feature Excerpt — Interview with a Violin Luthier\n(1) Before carving the spruce soundboard, Elena checks the wood's moisture level with a brass gauge. (2) A single hairline crack—invisible to anyone without a magnifying lamp—can dull a cello's lowest string. (3) \"I thought I had ruined the scroll on my first instrument ... no, actually, my teacher showed me how to graft a clean maple patch,\" Elena recalled. (4) She set down her chisel, brushed curled shavings from her apron, and held the arch up to the north window.",
    teach:
      "Commas, dashes, and ellipses all signal pauses or breaks, yet each creates a distinct rhythm and rhetorical effect. Use commas for light, natural pauses—such as an introductory clause or a calm series ('set down her chisel, brushed curled shavings, and held the arch'). Use em dashes for an abrupt break, sudden shift in thought, or high-emphasis parenthetical aside ('—invisible to anyone without a magnifying lamp—'). Use an ellipsis mid-sentence to show hesitation, trailing reflection, or a character pausing to reconsider a memory before continuing ('on my first instrument ... no, actually').",
    guided: {
      prompt: "Why does the writer enclose 'invisible to anyone without a magnifying lamp' between em dashes in sentence 2 rather than plain commas?",
      choices: [
        "Em dashes sharpen the interruption and highlight how tiny yet consequential the crack is.",
        "Em dashes are required whenever a sentence mentions a scientific tool or musical instrument.",
        "Em dashes show that the writer deleted four words from Elena's original spoken sentence.",
      ],
      correct: 0,
      hint: "Compare the gentle flow of commas with the sharper spotlight created by a pair of em dashes.",
    },
    practice: {
      prompt: "In a narrative scene, a character realizes halfway through a sentence that she forgot the concert tickets at home. Which sentence uses a dash to create an abrupt mid-thought break?",
      choices: [
        "I unzipped my backpack, checked the front pocket, and pulled out the yellow folder.",
        "I reached into my coat pocket for the tickets—wait, I left them on the kitchen counter!",
        "Before stepping onto the subway platform, I double-checked the time on my watch.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each writing goal to the pause or break mark that creates the intended rhythm.",
      pairs: [
        ["Separating a calm introductory clause from the main clause", "Comma"],
        ["Cutting off a thought abruptly for a sudden realization", "Em dash"],
        ["Showing a speaker hesitating mid-sentence before correcting a memory", "Mid-sentence ellipsis"],
        ["Setting off an emphatic, high-contrast aside in the middle of a sentence", "Paired em dashes"],
      ],
    },
    check: {
      prompt: "Read Elena's draft quote: 'Wait, if we thin the bridge by half a millimeter ... yes, that opens up the resonance right away.' What effect does the mid-sentence ellipsis create here?",
      choices: [
        "It marks a routine item in a three-part series of woodworking steps.",
        "It signals that the sentence is a direct command to an apprentice.",
        "It captures a quiet, thoughtful pause while Elena tests the sound before speaking again.",
      ],
      correct: 2,
    },
    reteach:
      "Picture the three pause marks as three different ways a speaker breathes aloud. A comma is a quick, effortless breath that keeps the sentence gliding smoothly. A dash is a sharp turn of the head—a sudden interruption or bold spotlight you want the reader to feel immediately. An ellipsis is a slow, suspended silence while a speaker hesitates, trails in thought, or searches for the right phrase before picking back up. Matching the mark to the breath ensures your punctuation performs the meaning.",
    transfer: {
      setting: "Student podcast script",
      prompt: "You are scripting an audio drama where a narrator pauses thoughtfully mid-sentence while decoding an old map before spotting a hidden harbor. Which line uses punctuation to convey that exact hesitant pause?",
      choices: [
        "\"The coastline bends east past the shoals ... there it is, tucked behind the basalt ridge.\"",
        "\"The coastline bends east past the shoals, and a harbor sits behind the basalt ridge.\"",
        "\"The coastline—bends east—past the shoals to a harbor behind the basalt ridge.\"",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which revision best uses paired em dashes to emphasize a surprising interruption inside an informative sentence without breaking grammatical structure?",
      choices: [
        "Stradivarius violins—crafted in Cremona, Italy, they still inspire modern acoustic labs.",
        "Stradivarius violins—some over three hundred years old—still anchor modern acoustic studies.",
        "Stradivarius violins ... some over three hundred years old, still anchor modern acoustic studies.",
      ],
      correct: 1,
      rubric: {
        what: "choosing commas, em dashes, or ellipses deliberately to signal light pauses, sharp breaks, or hesitant shifts",
        notYet: "Uses only commas for every break, mixes an opening dash with a closing comma, or places ellipses arbitrarily.",
        partly: "Selects an appropriate comma, dash, or ellipsis in one context, with occasional mismatched pairs or overused dashes.",
        yes: "Deploys commas for smooth pauses, paired or single dashes for sharp breaks, and ellipses for deliberate hesitation cleanly and accurately.",
      },
    },
  },

  "ccss.writing.8.l.2c": {
    materials: "personal Grade 8 spelling log, morphology root-and-affix reference sheet, and a club newsletter draft",
    stimulus:
      "Student Astronomy Newsletter Draft — Observing the Perseid Meteor Shower\n(1) Every August, Earth crosses the dusty trail of Comet Swift-Tuttle, producing a dramatic nocturnal phenominon. (2) Our club chose a seperate hillside meadow outside town because city streetlights severly limit faint streaks. (3) The school principle approved our overnight permission form after confirming a clear safety consensus among chaperones. (4) Keep your flashlight lens stationary and cover it with red cellophane so the glare does not affect night vision.",
    teach:
      "In Grade 8, self-monitored spelling goes well beyond spell-check because automated tools routinely miss context-dependent homophones and academic root patterns. Look closely at the astronomy draft: 'phenominon' should be 'phenomenon' (from the Greek root with -men-), 'seperate' should be 'separate' (remember 'a rat' inside 'sep-a-rate'), and 'severly' drops the silent 'e' before '-ly' ('severely'). Most importantly, spell-check will not flag 'principle' in sentence 3 because it is a real word—yet a school leader is a 'principal', whereas a 'principle' is a fundamental rule. Meanwhile, sentence 4 uses 'stationary' (not moving) and 'affect' (verb meaning to influence) accurately.",
    guided: {
      prompt: "Look at sentence 3 of the astronomy draft ('The school principle approved our overnight permission form after confirming a clear safety consensus among chaperones'). Which spelling correction is needed?",
      choices: [
        "Change 'consensus' to 'concensus' because the word comes from 'census'.",
        "Change 'chaperones' to 'chaparones' and keep 'principle' unchanged.",
        "Change 'principle' to 'principal' because the sentence refers to the school administrator.",
      ],
      correct: 2,
      hint: "Spell-check accepts both 'principal' and 'principle', so check which meaning fits a school leader versus a moral rule.",
    },
    practice: {
      prompt: "Which edited version of sentences 1 and 2 corrects every misspelled academic word?",
      choices: [
        "Every August, Earth crosses the dusty trail of Comet Swift-Tuttle, producing a dramatic nocturnal phenomenon. Our club chose a separate hillside meadow outside town because city streetlights severely limit faint streaks.",
        "Every August, Earth crosses the dusty trail of Comet Swift-Tuttle, producing a dramatic nocturnal phenominon. Our club chose a separate hillside meadow outside town because city streetlights severely limit faint streaks.",
        "Every August, Earth crosses the dusty trail of Comet Swift-Tuttle, producing a dramatic nocturnal phenomenon. Our club chose a seperate hillside meadow outside town because city streetlights severly limit faint streaks.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each commonly confused Grade 8 word or tricky spelling to the context where it belongs.",
      pairs: [
        ["stationary", "A tripod locked still on level ground"],
        ["stationery", "Heavy cotton paper used for formal invitations"],
        ["definitely", "Derived from 'finite'—meaning without doubt"],
        ["occurrence", "Double 'c' and double 'r'—an event that happens"],
      ],
    },
    check: {
      prompt: "A student edits a science summary and writes: 'The humid air had an immediate affect on our telescope mirrors, causing a noticeable rhythm of condensation.' Which homophone needs correcting?",
      choices: [
        "Change 'rhythm' to 'rythm' because English drops the first 'h'.",
        "Change 'affect' to 'effect' because the sentence needs a noun after 'an immediate'.",
        "Change 'noticeable' to 'noticable' because the 'e' drops before '-able'.",
      ],
      correct: 1,
    },
    reteach:
      "Build a two-layer spelling routine before submitting any draft. First, use morphology—linking words to their base roots—so you remember 'def-in-ite-ly' (from 'finite'), 'oc-cur-rence' (doubling the final consonant of stressed 'cur'), and 'notice-able' (keeping the 'e' to keep the 'c' soft). Second, run a dedicated homophone audit on words spell-check ignores ('principal/principle', 'affect/effect', 'stationary/stationery', 'complement/compliment', 'council/counsel'). Keeping a personal ten-word watch list eliminates repeat errors.",
    transfer: {
      setting: "Civic debate brief",
      prompt: "Proofread this line from a student debate brief: 'The city counsel definitely needs an independent audit before approving a seperate transit budget.' Which correction fixes both spelling errors?",
      choices: [
        "Change 'definitely' to 'definately' and change 'independent' to 'independant'.",
        "Change 'counsel' to 'council' and change 'audit' to 'auditt'.",
        "Change 'counsel' to 'council' and change 'seperate' to 'separate'.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which sentence contains zero spelling or homophone errors across all academic and commonly confused words?",
      choices: [
        "The committee reached a unanimous concensus that the new observatory dome can accomodate thirty students.",
        "The committee reached a unanimous consensus that the new observatory dome can accommodate thirty students.",
        "The committee reached a unanimous consensus that the new observatory dome can accommodate thirty studants.",
      ],
      correct: 1,
      rubric: {
        what: "self-monitoring and correcting Grade 8 academic spellings, affix patterns, and context-dependent homophones before submission",
        notYet: "Relies solely on automated spell-check, leaving homophone swaps or frequent academic misspellings uncorrected.",
        partly: "Corrects most phonetic misspellings while missing an occasional root-pattern word or context homophone.",
        yes: "Proofreads independently across roots, affixes, and homophones so final writing requires no outside spelling edits.",
      },
    },
  },

  "ccss.writing.8.l.3": {
    materials: "genre-register comparison matrix (Editorial / Science Panel / Technical Guide) and a Grade 8 draft excerpt",
    stimulus:
      "Student Draft — Designing Quiet Study Zones in Our School Library\nVersion A (Editorial): \"Our school board should fund acoustic ceiling panels because hallway echo disrupts every afternoon study session. Imagine how sharply focus would climb if the reading alcove were shielded from gym noise.\"\nVersion B (Exhibit Sign): \"Perforated mineral-fiber tiles are mounted above the reading tables to absorb mid-frequency sound waves. Silence your devices before entering the alcove.\"",
    teach:
      "Grammar is not just a checklist of rules to obey—it is a stylistic instrument that shapes authority, tone, and clarity across genres. Compare the two drafts about library acoustics. Version A is an editorial arguing for funding, so it uses active voice ('should fund', 'disrupts') to spotlight responsibility and pairs conditional and subjunctive moods ('would climb if the reading alcove were shielded') to let readers envision a better outcome. Version B is an exhibit sign explaining hardware and etiquette, so it intentionally uses passive voice ('are mounted') to keep the spotlight on the acoustic tiles and shifts to a crisp imperative ('Silence your devices') for the closing visitor rule.",
    guided: {
      prompt: "Why does Version B open with passive voice ('Perforated mineral-fiber tiles are mounted above the reading tables') instead of naming the maintenance crew?",
      choices: [
        "Because public exhibit signs follow a strict rule forbidding active verbs in informative museum prose.",
        "Because putting acoustic tiles in the subject slot focuses readers on the hardware rather than the installer.",
        "Because passive verbs make an exhibit sign sound like a hypothetical wish rather than a factual description.",
      ],
      correct: 1,
      hint: "Think about what a library visitor reading an acoustic-design sign actually needs highlighted first: the installer or the panels.",
    },
    practice: {
      prompt: "Suppose the writer expands Version A (the editorial to the school board) with a sentence urging action. Which addition best aligns grammar and mood with the persuasive editorial style?",
      choices: [
        "The acoustic ceiling tiles inside the reading alcove were looked at closely by several eighth graders last week.",
        "Put up foam panels immediately along every hallway ceiling and never speak above a whisper near the bookshelves.",
        "If the district installed acoustic baffling this fall, students across all three grades would gain a calm workspace.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing context to the grammatical strategy that best reinforces its purpose and audience.",
      pairs: [
        ["Persuasive letter urging city officials to repair a crosswalk", "Active voice naming decision-makers plus conditional outcomes"],
        ["Science museum diagram explaining how a turbine operates", "Passive voice foregrounding components and processes"],
        ["Emergency tornado-drill placard posted inside a classroom", "Concise imperative verbs giving unambiguous steps"],
        ["Committee resolution proposing a new grading calendar", "Formal subjunctive clause stating the recommendation"],
      ],
    },
    check: {
      prompt: "A student writes a lab-method summary for a science fair board: 'I poured fifty milliliters of vinegar into the flask, and then I weighed the baking soda super carefully!' Which stylistic revision best aligns the grammar with a formal scientific method panel?",
      choices: [
        "Fifty milliliters of vinegar were poured into the flask before the baking soda was measured to the nearest tenth of a gram.",
        "Pour fifty milliliters of vinegar into your glass flask right now and weigh the fresh baking soda before bubbling starts.",
        "If fifty milliliters of vinegar were poured into the glass flask, a student might weigh the baking soda carefully afterward.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you revise a draft, ask two stylistic questions before polishing words: 'Who or what deserves the spotlight as my grammatical subject?' and 'What stance—reporting, persuading, instructing, or imagining—should my verb mood project?' A persuasive op-ed gains punch when active verbs hold actors accountable and conditional clauses project clear stakes. A technical sign or lab report gains objectivity when passive verbs keep attention squarely on materials and results. Grammar works best when form reinforces meaning.",
    transfer: {
      setting: "Public transit etiquette poster",
      prompt: "You are designing a three-line transit poster explaining priority seating and inviting riders to help keep doorways clear. Which wording uses grammar strategically for both parts of the poster?",
      choices: [
        "Priority seats near the doors are reserved for older adults and riders with disabilities. Step inward so boarding passengers have room.",
        "Drivers reserved priority seats near the doors last Tuesday morning. If you stepped inward, doorways might have stayed wide open.",
        "Are priority seats near the doors still reserved for riders? Stepping inward is an action that should be remembered by commuters.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which pairing demonstrates deliberate grammatical craft—matching voice and mood to each piece's exact rhetorical goal?",
      choices: [
        "Use imperative commands throughout a reflective personal memoir, and use passive voice throughout a persuasive editorial.",
        "Use simple indicative clauses uniformly across every subject so voice and mood never shift between different school genres.",
        "Use active voice and conditional framing in a civic editorial, and passive voice in a hardware diagram highlighting mechanism.",
      ],
      correct: 2,
      rubric: {
        what: "applying knowledge of voice, mood, and sentence grammar as deliberate stylistic tools matched to genre, audience, and purpose",
        notYet: "Applies grammar mechanically without considering how voice or mood choices shape tone, emphasis, or genre fit.",
        partly: "Matches voice or mood to purpose in one context, with uneven stylistic control when shifting to a different audience.",
        yes: "Selects voice, mood, and syntactic structures purposefully so grammar actively reinforces meaning across varied contexts.",
      },
    },
  },

  "ccss.writing.8.l.3a": {
    materials: "rhetorical-effect comparison cards (Actor Spotlight / Receiver Spotlight / Uncertainty / Formal Wish) and an inspection report excerpt",
    stimulus:
      "Student Municipal News & Engineering Excerpt — The Cedar Street Bridge Inspection\n(1) Overnight, three rusted expansion bolts were sheared along the bridge's eastern abutment, prompting an immediate lane closure. (2) City structural engineers inspected the steel trusses at dawn and confirmed that the main deck remains sound. (3) If winter freeze-thaw cycles were to widen the hairline mortar cracks, repair costs could double by April. (4) The chief inspector recommended that the transit bureau reroute heavy delivery trucks until welding finishes.",
    teach:
      "Good writers never pick active or passive voice—or conditional and subjunctive moods—at random; they angle the verb for a specific rhetorical effect. In sentence 1 of the bridge report, passive voice ('three rusted expansion bolts were sheared') is the sharper choice because the exact cause is unknown and the damaged bolts matter most to commuters. In sentence 2, active voice ('City structural engineers inspected ... and confirmed') spotlights accountability and reassures the public. In sentence 3, pairing subjunctive 'were to widen' with conditional 'could double' expresses calibrated scientific uncertainty rather than hype, while sentence 4 uses subjunctive 'reroute' to signal an official recommendation.",
    guided: {
      prompt: "Why is passive voice rhetorically effective in sentence 1 ('Overnight, three rusted expansion bolts were sheared along the bridge's eastern abutment')?",
      choices: [
        "It puts the damaged bolts first and accurately reflects that no specific human actor is known.",
        "It hides the bridge's location so commuters do not worry about the eastern abutment.",
        "It expresses a wish contrary to fact about the condition of the expansion bolts.",
      ],
      correct: 0,
      hint: "Notice two details: the event happened overnight with no stated actor, and commuters immediately need to know what broke.",
    },
    practice: {
      prompt: "A reporter wants to emphasize who deserves credit for restoring safe bus service across the Cedar Street Bridge. Which sentence angles the verb for that exact effect?",
      choices: [
        "Safe bus service across the eastern span was restored before Monday's morning commute.",
        "Welders from the municipal bridge crew restored safe bus service across the eastern span before Monday's commute.",
        "If welders were assigned to the eastern span, safe bus service might be restored by Monday.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each rhetorical effect a Grade 8 writer wants to achieve with the verb choice that produces it.",
      pairs: [
        ["Spotlighting the damaged artifact when the culprit is unknown", "Passive voice ('The bronze plaque was pried loose.')"],
        ["Emphasizing accountability for a civic decision", "Active voice ('The zoning board rejected the warehouse permit.')"],
        ["Signaling caution about an unproven future outcome", "Conditional mood ('Salt runoff might corrode the railing.')"],
        ["Voicing an official policy proposal or contrary-to-fact scenario", "Subjunctive mood ('She urged that the city fund inspections.')"],
      ],
    },
    check: {
      prompt: "Compare two drafts of an engineering memo:\nDraft 1: 'Winter frost will definitely crack the abutment and double the budget.'\nDraft 2: 'If winter freeze-thaw cycles were to widen the mortar seams, repair costs could double.'\nWhat rhetorical shift does Draft 2 achieve through its verb moods?",
      choices: [
        "It converts an active future warning into a passive historical report about last winter's repairs.",
        "It shifts a technical budget estimate into a direct imperative command aimed at winter commuters.",
        "It replaces overconfident certainty with measured subjunctive-conditional uncertainty tied to a condition.",
      ],
      correct: 2,
    },
    reteach:
      "Think of verb angle like camera framing in a documentary. Active voice points the lens at the actor ('Engineers welded the truss'); passive voice zooms in on the receiver or result when the actor is unknown or beside the point ('The truss was welded before dawn'). Meanwhile, conditional and subjunctive moods act as your honesty filter: instead of stating a hypothetical risk as guaranteed fact, pair subjunctive 'were' or 'suggested that' with conditional 'could/might' to signal uncertainty, caution, or formal recommendation.",
    transfer: {
      setting: "Archaeology dig field note",
      prompt: "An archaeologist finds an unbroken clay amphora in a shipwreck where no historical record names its maker. Which sentence angles the verb purposefully to keep focus on the artifact while acknowledging uncertainty about its origin?",
      choices: [
        "Someone sealed the clay amphora with pine resin centuries ago, and its faint stamp traces to Rhodes to map an earlier trade route.",
        "The clay amphora was sealed with pine resin, and if its stamp were traced to Rhodes, historians could map an earlier trade route.",
        "Seal the clay amphora with pine resin immediately, and historians will definitely trace its stamped handle back to ancient Rhodes.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which revision intentionally uses passive voice to spotlight a receiver in sentence 1, then shifts cleanly to subjunctive mood in sentence 2 to express an official safety recommendation?",
      choices: [
        "Two cracked lenses on Elm Avenue were replaced at dawn. The safety board recommended that the city install storm shields on every signal.",
        "A technician replaced two cracked traffic lenses on Elm Avenue at dawn. The safety chief demands that every commuter slow down in fog.",
        "Two cracked traffic lenses on Elm Avenue were replaced at dawn. If storm shields were installed, the lenses were never broken last year.",
      ],
      correct: 0,
      rubric: {
        what: "selecting active or passive voice and conditional or subjunctive moods intentionally to create emphasis, accountability, or calibrated uncertainty",
        notYet: "Chooses active, passive, conditional, or subjunctive verbs without connecting the grammatical choice to its intended rhetorical effect.",
        partly: "Uses active or passive voice purposefully for emphasis, with uneven control when signaling uncertainty or proposals via conditional/subjunctive moods.",
        yes: "Deploys active and passive voice alongside conditional and subjunctive moods deliberately to spotlight actors, foreground receivers, or calibrate uncertainty.",
      },
    },
  },

  // =========================================================================
  // OPINION / ARGUMENT WRITING (6 skills)
  // =========================================================================

  "ccss.writing.8.w.1": {
    materials: "two-sided argument architecture map (Claim -> Reasons/Evidence -> Fair Counterclaim -> Rebuttal -> Conclusion) and a policy essay draft",
    stimulus:
      "Student Policy Essay Excerpt — Rethinking Municipal Park Turf\nClaim: Our city parks department should replace aging synthetic turf strips along neighborhood playgrounds with native grass and shade-tree perimeters.\nEvidence: A 2025 county health thermal scan measured afternoon surface temperatures of 146°F on crumb-rubber turf compared to 87°F on irrigated clover-fescue lawns twenty feet away.\nCounterclaim & Rebuttal: Youth league directors reasonably point out that synthetic turf drains faster after spring storms and handles heavy cleat traffic. However, shifting practice schedules across two rotating natural-grass fields keeps maintenance costs below synthetic replacement fees while protecting young athletes from heat exhaustion.",
    teach:
      "A complete Grade 8 argument works like a well-engineered legal case: it advances a clear, debatable claim, backs every reason with relevant, verifiable evidence, engages the strongest opposing claim honestly rather than mocking it, answers that counterclaim with logic, and concludes as one unified whole. Notice how the parks essay refuses to ignore athletic scheduling concerns; instead, it names the drainage advantage of synthetic turf fairly, then weighs heat-safety data and rotating-field maintenance costs to show why native grass and shade remain the stronger municipal investment.",
    guided: {
      prompt: "In the parks essay excerpt, what makes the writer's argument function as a complete two-sided case rather than a one-sided opinion rant?",
      choices: [
        "It uses urgent emotional wording to insist that synthetic turf harms every neighborhood across the city.",
        "It catalogs ten separate park amenities while carefully avoiding any mention of critics or league schedules.",
        "It pairs thermal evidence for its claim with a fair look at turf drainage and a practical rebuttal.",
      ],
      correct: 2,
      hint: "Look for the structural pieces working together: evidence supporting the claim, an honest look at the opposing concern, and a reasoned answer to it.",
    },
    practice: {
      prompt: "A classmate argues that middle schools should ban smartphones during lunch, writes two strong paragraphs on face-to-face conversation, and stops immediately without addressing parent communication concerns. Which structural addition would make the essay a complete Grade 8 argument?",
      choices: [
        "Address parents' afternoon ride concerns, answer them with office messaging plans, and add a conclusion.",
        "Restate the smartphone ban claim three additional times in bold subheadings across the final page of the paper.",
        "Insert a long personal story describing the weekend you misplaced a phone charger at summer camp two years ago.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each paragraph move in a two-sided policy argument to the structural role it fulfills.",
      pairs: [
        ["Stating a debatable position on municipal park surfaces", "Central claim"],
        ["Citing the county thermal scan comparing 146°F to 87°F", "Relevant supporting evidence"],
        ["Noting that synthetic turf handles heavy rain and cleats", "Fair counterclaim acknowledgment"],
        ["Showing how rotating grass fields preserve play at lower cost", "Evidence-based rebuttal"],
      ],
    },
    check: {
      prompt: "Read this concluding sentence added to the parks essay: 'Therefore, synthetic turf should be ripped up everywhere because anyone who likes plastic grass clearly ignores heat science.' Why does this sentence weaken the whole argument?",
      choices: [
        "It refers back to heat science, which should appear strictly inside the opening body paragraph of an essay.",
        "It trades logical reasoning for a sweeping insult instead of synthesizing the weighed evidence.",
        "It brings in a brand-new temperature statistic from a neighboring county without giving the exact month.",
      ],
      correct: 1,
    },
    reteach:
      "Check any full Grade 8 argument against four interlocking pillars: (1) Claim—is your stance specific and debatable? (2) Support—does each reason rest on credible evidence rather than bare assertion? (3) Opposition—have you stated the smartest objection a thoughtful opponent would raise and answered it on its merits? (4) Synthesis—does your conclusion pull the evidence and rebuttal together into a clear verdict? If any pillar is missing, readers see a partial sketch instead of a finished case.",
    transfer: {
      setting: "City council youth hearing",
      prompt: "You are preparing a written statement urging the city to keep branch libraries open until 8:00 p.m. on weeknights. Which plan structures a complete two-sided Grade 8 argument?",
      choices: [
        "List every fiction series you enjoy reading after dinner and ask council members to recall their favorite childhood branch visits.",
        "Cite evening study data, address utility and staffing costs fairly, propose staggered shifts, and conclude with the payoff.",
        "Cite high after-school computer demand, leave out evening staffing budgets completely, and end with an emotional slogan about literacy.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which summary describes a Grade 8 argument draft that integrates every core component into one coherent whole?",
      choices: [
        "Opens with a narrow claim, backs two reasons with verified local surveys, dismisses opposing voters as stubborn, and repeats the opening line.",
        "Summarizes both sides of a local debate in equal detail while avoiding taking any position or weighing which evidence carries greater weight.",
        "States a clear claim, backs it with credible data, rebuts a realistic opposing claim logically, and closes with a grounded conclusion.",
      ],
      correct: 2,
      rubric: {
        what: "composing a complete two-sided argument that unites a clear claim, relevant evidence, fair counterclaim rebuttal, and a logical conclusion",
        notYet: "States a personal preference with minimal evidence and omits opposing perspectives or a logical concluding section.",
        partly: "Presents a claim with relevant evidence and mentions an opposing view, while leaving the rebuttal or conclusion underdeveloped.",
        yes: "Builds a cohesive two-sided argument uniting a clear claim, credible support, fair counterclaim engagement, and a reasoned conclusion.",
      },
    },
  },

  "ccss.writing.8.w.1a": {
    materials: "claim-vs-counterclaim distinction chart, logical outline strips, and a school-board letter draft",
    stimulus:
      "Student Letter Draft to the School Board — Expanding Youth Transit Passes\n\"Many residents worry that funding free year-round bus passes for middle-schoolers will strain the county transit budget during summer months when school is out. While protecting municipal reserves is essential, our proposal differs sharply from an open-ended subsidy: a targeted youth pass capped at local bus routes uses existing off-peak seats that already run half-empty in July. First, expanding summer mobility connects students to library internships and clinics; second, building transit habits early raises future adult ridership; third, matching federal youth-mobility grants can offset half the program cost.\"",
    teach:
      "In Grade 8, introducing a claim requires more than announcing your opinion—you must acknowledge alternate or opposing claims, explicitly distinguish your position from theirs, and preview a logical order for your reasons. Notice how the transit letter names the budget counterclaim honestly, concedes its underlying value ('protecting municipal reserves is essential'), and immediately draws a sharp boundary ('our proposal differs sharply from an open-ended subsidy') before mapping three logically ordered reasons from immediate student access to long-term ridership and grant funding.",
    guided: {
      prompt: "How does the opening paragraph of the transit letter set the writer's claim apart from the opposing budget claim?",
      choices: [
        "It argues that the county transit authority holds surplus reserves and requires zero spending limits in summer.",
        "It limits the claim to existing off-peak local seats rather than an open-ended subsidy, clarifying the divide.",
        "It agrees with skeptical taxpayers that summer bus passes cost too much and recommends canceling the proposal.",
      ],
      correct: 1,
      hint: "Look closely at the sentence right after 'While protecting municipal reserves is essential'—how does it refine the scope of the claim?",
    },
    practice: {
      prompt: "A student writes this opening for an argument about homework: 'Some teachers assign too much homework, and some parents think homework builds responsibility. I think homework should be redesigned.' Which revision better distinguishes the writer's claim from the opposing view?",
      choices: [
        "Homework remains widely unpopular among middle-schoolers, so district teachers should eliminate essays, reading logs, and math packets altogether.",
        "Parents and teachers debate nightly homework expectations every autumn, and both sides raise several thoughtful concerns worth examining.",
        "While supporters value independent practice, repetitive drills erode sleep; schools should shift to targeted practice three evenings a week.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sentence from a student's argument opening to the organizational job it performs.",
      pairs: [
        ["'Critics contend that later dismissal crowds evening sports schedules.'", "Acknowledges an opposing claim"],
        ["'Rather than cutting athletics, our plan trims fifteen minutes from homeroom.'", "Distinguishes the writer's claim from the objection"],
        ["'This proposal rests on sleep data, bus routing, and zero added cost.'", "Previews a logical sequence of reasons"],
        ["'Every middle school should shift first bell from 7:30 a.m. to 8:15 a.m.'", "Introduces the central claim"],
      ],
    },
    check: {
      prompt: "Look at the order of the three reasons in the transit letter: (1) summer access to internships and clinics, (2) future adult ridership habits, (3) matching federal grants covering half the cost. Why is this logical sequence effective?",
      choices: [
        "It progresses from immediate access to long-term ridership and finishes by answering the budget question.",
        "It sorts the three supporting reasons alphabetically so board members can memorize each heading rapidly.",
        "It tucks the strongest evidence inside the middle clause so skeptical voters overlook the cost objections.",
      ],
      correct: 0,
    },
    reteach:
      "Think of distinguishing your claim like drawing a clear map border. If you only write 'Some people disagree with me, but I am right', readers never see *how* your idea answers the real dispute. Use a three-step introduction frame: (1) State the opposing concern fairly in its strongest terms; (2) Draw the line that separates your specific claim from what critics fear ('Unlike an unlimited program, this plan...'); (3) Organize your reasons in an intentional sequence—such as urgent need first, long-term impact second, and practical feasibility last.",
    transfer: {
      setting: "Neighborhood zoning newsletter",
      prompt: "Neighbors oppose turning a vacant corner lot into a community bike-repair kiosk because they fear noisy late-night crowds. Which thesis statement acknowledges that concern and cleanly distinguishes your claim?",
      choices: [
        "Residents who complain about evening noise simply dislike commuter cyclists and want the vacant Oak Street corner to sit unused.",
        "Although Oak Street residents value quiet evenings, a dusk-closing repair kiosk adds daytime safety without late-night crowds.",
        "Public bicycle repair stations are common across several European cities and typically offer mounted tire pumps and hex wrenches.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which argument introduction best meets Grade 8 standards by presenting a claim, distinguishing it from an opposing view, and establishing a clear logical organization?",
      choices: [
        "Critics warn open-note science exams lower rigor, yet one student-built sheet tests analysis over recall—backed by cognitive data, pilot scores, and equity.",
        "Open-note science exams are fairer than closed-note tests, and although some adults think notes make quizzes too easy, I will discuss several classroom thoughts.",
        "Science teachers have used closed-note exams for many decades; memory matters, analysis matters, and study guides matter, so every teacher should decide alone.",
      ],
      correct: 0,
      rubric: {
        what: "introducing a claim, fairly acknowledging and distinguishing it from opposing claims, and organizing reasons and evidence logically",
        notYet: "States an opinion without acknowledging counterclaims or arranges supporting reasons in a disconnected list.",
        partly: "Mentions an opposing claim and lists clear reasons, yet leaves the boundary between claim and counterclaim blurry.",
        yes: "Introduces a focused claim, distinguishes it sharply from fair counterclaims, and maps reasons and evidence in a deliberate logical order.",
      },
    },
  },

  "ccss.writing.8.w.1b": {
    materials: "source-credibility audit cards (Accuracy, Authority, Relevance, Logical Link) and a cafeteria-waste evidence packet",
    stimulus:
      "Student Evidence Packet — Should Middle Schools Replace Single-Use Cafeteria Plastics?\nSource 1 (Municipal Solid Waste Audit, 2025): \"Across six district middle schools, replacing polystyrene trays and plastic forks with washable steel sets cut cafeteria landfill weight by 62% and broke even on dishwashing costs within fourteen months.\"\nSource 2 (Anonymous Social-Media Thread): \"My cousin says metal trays are totally gross and schools waste a billion gallons of water washing them.\"\nSource 3 (Plastic Packaging Trade Blog): \"Disposable foam trays keep lunch lines moving effortlessly and never chip.\"",
    teach:
      "In Grade 8, backing up a claim requires two paired standards: accurate, credible evidence AND sound logical reasoning that shows you truly understand the topic. Compare the three entries in the cafeteria packet. Source 1 comes from a verifiable municipal audit with measured percentages and a fourteen-month break-even timeline. Source 2 relies on anonymous hearsay and an invented exaggeration ('a billion gallons'). Source 3 comes from a plastics trade group with a direct financial stake in selling disposable foam—meaning a skeptical reader will check its bias and note that it ignores waste costs entirely.",
    guided: {
      prompt: "Which source from the evidence packet provides accurate, credible backing that an informed skeptic would accept for replacing single-use cafeteria plastics?",
      choices: [
        "Source 1, because the municipal audit cites measured six-school waste drops and a fourteen-month break-even.",
        "Source 2, because candid family anecdotes capture daily cafeteria reactions more vividly than municipal reports.",
        "Source 3, because a packaging trade blog understands plastic supply chains better than district administrators.",
      ],
      correct: 0,
      hint: "Look for verifiable measurements, transparent scope (six district middle schools), and independence from commercial sales pressure.",
    },
    practice: {
      prompt: "A writer cites Source 1's 62% landfill reduction to support the claim that washable trays are practical. Which reasoning sentence best connects that evidence to the claim without making an unsupported leap?",
      choices: [
        "Because cafeteria landfill weight fell by 62%, eighth graders across the district will earn markedly higher science scores.",
        "Cutting landfill weight 62% with a fourteen-month payback shows washable sets lower waste without permanent extra cost.",
        "A 62% drop is such a large number that it proves local towns should outlaw every plastic container in grocery aisles.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each candidate piece of evidence for a school-sustainability argument by whether it withstands skeptical scrutiny or falls short.",
      pairs: [
        ["District facilities ledger documenting utility and detergent costs over two semesters", "Credible, relevant evidence"],
        ["Promotional flyer from a company selling foam lunch trays", "Biased commercial source"],
        ["Unverified comment claiming dishwashers use 'a billion gallons a week'", "Exaggerated, unverified claim"],
        ["State environmental agency report comparing reusable vs. single-use lifecycles", "Credible, relevant evidence"],
      ],
    },
    check: {
      prompt: "Suppose a student wants to show thorough understanding of the topic while citing Source 1. Which follow-up detail demonstrates strong logical reasoning rather than cherry-picking?",
      choices: [
        "Leaving out the fourteen-month break-even period and claiming reusable steel sets cost zero dollars upfront.",
        "Citing Source 2's viral thread as proof that opponents raise zero realistic operational questions about trays.",
        "Noting both the upfront purchase price of steel trays and how the fourteen-month payback offsets that cost.",
      ],
      correct: 2,
    },
    reteach:
      "Test every piece of evidence like an investigative editor asking three rapid questions: (1) Who produced this source, and do they profit from one outcome? (2) Can the numbers or facts be verified against an independent record? (3) Does my explanation stay strictly inside what the evidence actually proves? Even a rock-solid statistic loses credibility if your reasoning exaggerates its scope into a sweeping claim the data never measured.",
    transfer: {
      setting: "Science policy debate",
      prompt: "Students are debating whether their town should plant drought-tolerant native shrubs along highway medians. Which source-and-reasoning pair best survives scrutiny?",
      choices: [
        "State botany data showing native shrubs use 70% less irrigation, paired with reasoning on lower town water bills.",
        "A mower retailer's brochure arguing green turf looks tidier, paired with reasoning that native shrubs always look messy.",
        "A traveler's blog praising roadside wildflowers in another state, paired with reasoning that medians never need upkeep.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which argument body excerpt demonstrates accurate, credible evidence paired with logical, topic-grounded reasoning?",
      choices: [
        "Everyone knows older diesel buses pollute neighborhoods, so electric fleets are clearly worth any budget cost, according to a quick social-media poll.",
        "An electric-bus vendor advertises its cabins as the quietest built, which proves school districts should retire every diesel bus across the state by June.",
        "A 2025 state transit pilot across four districts found electric buses cut fuel and upkeep 38% per mile, offsetting higher sticker prices over twelve years.",
      ],
      correct: 2,
      rubric: {
        what: "supporting claims with logical reasoning and accurate, relevant evidence from credible sources that demonstrates topic understanding",
        notYet: "Relies on hearsay, biased commercial claims, or illogical leaps that overstate what the source actually demonstrates.",
        partly: "Cites a credible source relevant to the claim, while leaving the logical link or trade-offs only partially explained.",
        yes: "Selects accurate, credible evidence and unpacks its exact logical significance—including scope and trade-offs—with clear topic mastery.",
      },
    },
  },

  "ccss.writing.8.w.1c": {
    materials: "logical-connector matrix (Concession / Contrast-Rebuttal / Cause-Effect / Evidence Link) and an argument draft",
    stimulus:
      "Student Argument Draft — Later Middle-School Start Times and Sleep Biology\n(1) Pediatric sleep studies show that adolescents experience a biological shift in melatonin release around 11:00 p.m. (2) Early 7:20 a.m. bells routinely leave eighth graders short of the eight to ten hours required for memory consolidation. (3) Athletic coaches worry that pushing first period to 8:30 a.m. will squeeze afternoon daylight for outdoor practices. (4) Installing portable field lights at two central parks resolves the late-autumn sunset bottleneck without sacrificing student alertness.",
    teach:
      "Strong arguments do not merely pile sentences next to each other; they use precise words, phrases, and clauses to wire claims, counterclaims, reasons, and evidence into one logical circuit. Without connectors, sentences 1 through 4 in the start-time draft read like four separate note cards. Watch what happens when you add logical clauses: 'Because pediatric sleep studies show ... , early 7:20 a.m. bells routinely leave...' links evidence to consequence, while 'Although athletic coaches reasonably worry ... , installing portable field lights nevertheless resolves...' clarifies the exact turn from counterclaim to rebuttal.",
    guided: {
      prompt: "Which connecting revision best clarifies the relationship between sentence 3 (the coaches' counterclaim) and sentence 4 (the writer's rebuttal)?",
      choices: [
        "Athletic coaches worry that pushing first period to 8:30 a.m. will squeeze afternoon daylight; furthermore, installing portable field lights resolves the bottleneck.",
        "Athletic coaches worry that pushing first period to 8:30 a.m. will squeeze afternoon daylight; for example, installing portable field lights resolves the bottleneck.",
        "Although athletic coaches worry that pushing first period to 8:30 a.m. will squeeze afternoon daylight, installing portable field lights nevertheless resolves the bottleneck.",
      ],
      correct: 2,
      hint: "Sentence 3 states an opposing concern and sentence 4 answers it—choose a concessive-contrast pair rather than an additive or example connector.",
    },
    practice: {
      prompt: "Which phrase or clause best wires sentence 1 (melatonin biology) to sentence 2 (lost sleep under 7:20 a.m. bells) to show cause and effect?",
      choices: [
        "Consequently, early 7:20 a.m. bells routinely leave eighth graders short of the eight to ten hours required for memory consolidation.",
        "By contrast, early 7:20 a.m. bells routinely leave eighth graders short of the eight to ten hours required for memory consolidation.",
        "Meanwhile, early 7:20 a.m. bells routinely leave eighth graders short of the eight to ten hours required for memory consolidation.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each argument connector or clause opener to the logical relationship it signals between ideas.",
      pairs: [
        ["'Although critics emphasize ...'", "Introduces a concession to a counterclaim"],
        ["'Nevertheless, the audit data demonstrate ...'", "Pivots from a counterclaim into a rebuttal"],
        ["'Because melatonin shifts later in puberty ...'", "Establishes a causal reason behind a claim"],
        ["'Specifically, attendance rose 9% in District 4 ...'", "Links a broad reason to concrete evidence"],
      ],
    },
    check: {
      prompt: "A student writes: 'Bus routes would require staggering elementary and middle-school pickups. Similarly, district planners solved that exact schedule clash in three neighboring counties at zero added bus cost.' Why is 'Similarly' the wrong connector here?",
      choices: [
        "Because 'Similarly' is restricted by formal convention to the final summarizing line of an essay conclusion.",
        "Because the second sentence counters the bus objection rather than adding a parallel obstacle, needing 'However'.",
        "Because 'Similarly' sounds overly conversational and casual inside a middle-school school-board argument essay.",
      ],
      correct: 1,
    },
    reteach:
      "Every connector acts like a road sign telling the reader which logical turn comes next. Putting 'Furthermore' before a rebuttal is like posting a 'Straight Ahead' sign before a U-turn—it confuses the logic even when your facts are solid. Before choosing a transition, label the two sentences it joins: Reason -> Evidence ('For instance', 'Specifically'), Cause -> Result ('Consequently', 'Because'), Claim -> Counterclaim ('Admittedly', 'While opponents argue'), or Counterclaim -> Rebuttal ('Yet', 'Even so', 'Nevertheless').",
    transfer: {
      setting: "Environmental policy memo",
      prompt: "You want to connect two sentences in a memo on banning leaf blowers: (A) 'Landscaping crews point out that electric batteries hold less charge than gas tanks.' (B) 'Swapping two lightweight backup packs takes under thirty seconds and eliminates exhaust fumes.' Which connector wires the counterclaim to the rebuttal cleanly?",
      choices: [
        "Landscaping crews point out that electric batteries hold less charge than gas tanks; in addition, swapping backup packs eliminates fumes.",
        "Landscaping crews point out that electric batteries hold less charge than gas tanks; as a result, swapping backup packs eliminates fumes.",
        "While crews note electric batteries hold less charge than gas, swapping backup packs nevertheless eliminates exhaust fumes.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which short argument passage uses words, phrases, and clauses to clarify every relationship among claim, evidence, counterclaim, and rebuttal?",
      choices: [
        "Schools should add daily advisory periods. Also, suspensions dropped 18% at Oakridge Middle. Also, some teachers worry about math minutes. Also, trimming one minute from passing periods protects core classes.",
        "Schools should add daily advisory periods because Oakridge cut suspensions 18%; although some teachers worry about math minutes, trimming passing time preserves core class hours.",
        "Schools should add daily advisory periods; however, suspensions dropped 18% at Oakridge Middle. Therefore, some teachers worry about math minutes, and for example, trimming passing time protects core classes.",
      ],
      correct: 1,
      rubric: {
        what: "using varied words, phrases, and clauses to create cohesion and clarify logical links among claims, counterclaims, reasons, and evidence",
        notYet: "Joins argument points with repetitive additive words ('also', 'and') or mismatched transitions that contradict the actual logic.",
        partly: "Uses accurate connectors between reasons and evidence, with uneven or repetitive signaling when pivoting across counterclaims.",
        yes: "Deploys precise causal, concessive, contrastive, and evidentiary connectors that make every logical link in the argument unmistakable.",
      },
    },
  },

  "ccss.writing.8.w.1d": {
    materials: "formal-register checklist (Objective Tone, Citation Integration, Measured Rebuttal) and an op-ed draft",
    stimulus:
      "Student Op-Ed Draft — Regulating Light Pollution Around Urban Observatories\n(1) Unshielded commercial floodlights scatter artificial skyglow across miles of night sky, interfering with both migratory songbirds and university astronomy programs. (2) According to Dr. Priya Nair of the State Dark-Sky Commission (2025), downward-hooded LED fixtures cut wasted upward glare by 74% without darkening sidewalks. (3) Sure, billboard owners totally freak out about retrofitting costs, which is honestly super dramatic when you look at the numbers! (4) Municipal rebates cover up to half of fixture replacements, making dark-sky ordinances financially manageable.",
    teach:
      "Holding a formal style is straightforward when stating plain facts, yet many Grade 8 drafts slip into casual slang right at the moment they introduce a counterclaim, quote a source, or deliver a sharp rebuttal. In the light-pollution op-ed, sentences 1, 2, and 4 maintain authoritative, measured academic prose—even while citing an expert smoothly. Sentence 3 shatters that credibility with colloquialisms ('totally freak out', 'honestly super dramatic'), second-person chat ('when you look'), and an exclamation point. Keeping formal register steady through counterclaims and citations makes your rebuttal harder to dismiss.",
    guided: {
      prompt: "Which revision of sentence 3 restores formal argumentative style while still acknowledging and answering billboard owners' cost concerns?",
      choices: [
        "Billboard owners whine far too loudly about retrofitting costs, and everyone watching the debate sees their weak excuse.",
        "Although billboard operators cite upfront retrofitting expenses, municipal rebate data show those costs remain manageable.",
        "I totally understand why billboard owners stress out about paying for light hoods, but hey, the budget numbers never lie!",
      ],
      correct: 1,
      hint: "Replace slang, emotional exaggeration, and second-person chat with precise nouns, measured verbs, and objective evidence framing.",
    },
    practice: {
      prompt: "A writer wants to introduce a formal citation from the International Dark-Sky Association inside a rebuttal paragraph. Which integration keeps the formal style intact?",
      choices: [
        "Check out this awesome quote from the Dark-Sky people that totally destroys the safety myth: 'Glare actually reduces nighttime visibility.'",
        "So basically the Dark-Sky crew wrote online that 'unshielded glare actually reduces nighttime visibility,' which is honestly pretty wild.",
        "As the International Dark-Sky Association (2024) notes, 'unshielded glare reduces nighttime visibility by constricting the eye's pupil.'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each rebuttal or citation phrasing into Formal Academic Register or Informal Conversational Register.",
      pairs: [
        ["'While retailers raise valid transition costs, phased compliance minimizes disruption.'", "Formal academic register"],
        ["'That whole safety argument is completely ridiculous and makes zero sense!'", "Informal conversational register"],
        ["'Municipal lighting audits (City of Mesa, 2025) corroborate these energy savings.'", "Formal academic register"],
        ["'You guys can obviously see why bright billboards ruin stargazing for everybody.'", "Informal conversational register"],
      ],
    },
    check: {
      prompt: "Why does replacing sarcastic phrasing ('totally freak out') with measured formal language ('express concern over upfront retrofitting costs') strengthen an argument for a civic audience?",
      choices: [
        "Measured diction signals fair authority and keeps readers focused on verifiable evidence rather than insults.",
        "Formal writing requires choosing the longest multi-syllable words available even when plainer words fit better.",
        "Civic committees follow strict procedural bylaws rejecting any written testimony that includes casual verbs.",
      ],
      correct: 0,
    },
    reteach:
      "When proofreading an argument for formal style, zoom in specifically on your 'hot spots'—the sentences where you introduce a source, state the opposition's view, or deliver your sharpest rebuttal. Check four markers: (1) Are contractions, slang ('super', 'totally'), and exclamation points removed? (2) Have you replaced direct chatty 'you' with precise actors ('residents', 'engineers', 'planners')? (3) Are citations introduced with analytical signal verbs ('documents', 'concludes', 'demonstrates') instead of 'says'? (4) Does the rebuttal challenge the opposing *reasoning* calmly rather than mocking opponents?",
    transfer: {
      setting: "State youth journalism submission",
      prompt: "Edit this rebuttal sentence from an essay on youth curfews so it maintains formal style across the citation and counterargument: 'Look, opponents say curfews cut crime, but the National Youth Justice Report basically proves that claim is bogus.'",
      choices: [
        "Opponents insist youth curfews reduce evening crime, yet the National Youth Justice Report pretty much wrecks that entire theory completely.",
        "Although proponents contend curfews deter offenses, the National Youth Justice Report (2024) finds no meaningful drop in evening crime.",
        "Look, although opponents argue that curfews cut evening crime rates, the National Youth Justice Report proves their argument is totally wrong.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which paragraph excerpt sustains a uniform formal style across a counterclaim, an embedded source citation, and a rebuttal?",
      choices: [
        "Critics argue shielded streetlights dim downtown streets. However, Oregon DOT trials (2025) show downward optics boost crosswalk contrast while cutting energy 31%.",
        "Critics argue shielded streetlights dim downtown streets. Seriously though, an Oregon traffic report shows focused optics make crosswalks way clearer and save huge cash!",
        "Critics argue shielded streetlights dim downtown streets. You can look up the Oregon Department of Transportation webpage yourself to see why new lights are a total win!",
      ],
      correct: 0,
      rubric: {
        what: "establishing and maintaining an objective, formal argumentative style throughout claims, counterclaims, citations, and rebuttals",
        notYet: "Shifts frequently into slang, direct chatty address, or dismissive emotional attacks when handling counterclaims or sources.",
        partly: "Maintains formal diction in opening and evidence sentences, with brief informal lapses during rebuttals or transitions.",
        yes: "Sustains a calm, authoritative formal register seamlessly across claims, counterclaims, integrated citations, and rebuttals.",
      },
    },
  },

  "ccss.writing.8.w.1e": {
    materials: "two-sided conclusion checklist (Synthesize Evidence -> Revisit Counterclaim -> Restate Claim Freshly -> Broader Stakes) and a draft essay",
    stimulus:
      "Student Argument Draft Summary — Funding Community Tool Libraries\nClaim: City recreation budgets should seed neighborhood tool-lending libraries inside existing community centers.\nCore Evidence: Household surveys show most power drills are used for fewer than fifteen minutes over their entire lifespan; pilot lending libraries in Tacoma and Minneapolis saved participating families an average of $420 per year while cutting landfill waste.\nCounterclaim Answered: Critics noted tool wear and liability paperwork; the writer answered with standard library-card waivers and volunteer repair nights.",
    teach:
      "A Grade 8 argumentative conclusion earns its persuasive weight precisely because it does not pretend the opposing side never existed. Rather than copying the thesis word for word or tacking on a brand-new statistic at the finish line, an effective concluding section synthesizes the strongest evidence, recalls why the counterclaims (maintenance and liability) do not overturn the case, and leaves readers with a clear implication that follows logically from the argument already presented.",
    guided: {
      prompt: "Based on the tool-library draft summary, which concluding paragraph best follows from and supports the two-sided argument?",
      choices: [
        "Even with routine repair nights and waivers, Tacoma and Minneapolis savings prove tool libraries turn idle gear into a civic asset.",
        "In conclusion, I proved tool libraries are wonderful, and cities should also fund free bicycle tracks and rooftop gardens at every school.",
        "As stated earlier, city recreation budgets should seed neighborhood tool libraries in community centers because drills run only fifteen minutes.",
      ],
      correct: 0,
      hint: "Look for the conclusion that weaves in the answered counterclaim (maintenance and waivers) alongside the core payoff without introducing unrelated new proposals.",
    },
    practice: {
      prompt: "Why does introducing a completely new, unexamined claim—such as 'Cities should also abolish private hardware store taxes'—weaken the concluding section of the tool-library essay?",
      choices: [
        "Because argumentative conclusions are restricted by formal essay rules to a single brief summary sentence.",
        "Because a conclusion must follow from evidence already weighed rather than opening an unproven new debate.",
        "Because private retail businesses and local tax policies cannot be referenced inside a civic budget essay.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each concluding-paragraph draft move by whether it strengthens or undermines a two-sided Grade 8 conclusion.",
      pairs: [
        ["Re-framing why the claim still stands after weighing maintenance waivers", "Strengthens the two-sided conclusion"],
        ["Copying the opening thesis sentence verbatim as the entire final paragraph", "Undermines the conclusion with flat repetition"],
        ["Introducing a brand-new topic with unverified numbers in the last line", "Undermines the conclusion with unsupported scope"],
        ["Connecting the proven savings to a concrete neighborhood takeaway", "Strengthens the two-sided conclusion"],
      ],
    },
    check: {
      prompt: "Read this draft closing line for the tool-library essay: 'Although volunteer repair nights and standard waivers cannot eliminate every scratched wrench, those minor upkeep steps are a small trade-off for saving families $420 a year and keeping durable steel out of landfills.' What makes this sentence persuasive?",
      choices: [
        "It promises city planners that lending libraries require zero maintenance oversight or liability forms.",
        "It shifts the essay's conclusion away from recreation centers toward private hardware rental chains.",
        "It weighs the acknowledged trade-off directly against proven savings, showing why the claim holds.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-sided conclusion as the closing summation in a courtroom. A sharp attorney never ends by reading their opening statement off an index card, nor do they pull surprise evidence out of a briefcase at the last second. Instead, follow a three-beat cadence: (1) Acknowledge the real objection you already addressed ('Even with startup waivers and upkeep...'), (2) Synthesize why your evidence outweighs that trade-off, and (3) Close with the practical significance for your audience.",
    transfer: {
      setting: "School improvement editorial",
      prompt: "You wrote an argument supporting peer-led writing centers during study hall, answering critics' worries about student training with a two-week faculty certification workshop. Which concluding statement follows logically from that full case?",
      choices: [
        "With faculty certification ensuring reliable coaching, a peer writing center outweighs its brief startup training with daily support.",
        "In summary, peer writing centers help students, and schools should also replace hallway lockers with digital charging cubbies next fall.",
        "No parent or teacher could reasonably object to peer writing centers, so principals should enroll every student immediately without debate.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which closing section best concludes an argument for expanding municipal compost pickup after acknowledging odor concerns and collection-truck costs?",
      choices: [
        "Therefore, curbside compost pickup is obviously the only sensible choice, and anyone worried about kitchen bins ignores our local environment.",
        "Curbside compost pickup saves valuable landfill space every autumn; furthermore, solar streetlamps save cities millions of dollars every winter.",
        "Though sealed bins and route tweaks require upfront planning, cutting landfill methane and producing park mulch make curbside composting worthwhile.",
      ],
      correct: 2,
      rubric: {
        what: "writing a concluding statement or section that follows from the weighed evidence and reinforces why the claim holds after addressing counterclaims",
        notYet: "Repeats the thesis verbatim, drops off abruptly, or introduces unrelated claims that were never supported in the body.",
        partly: "Summarizes the writer's main reasons in fresh language without explicitly connecting back to the counterclaims weighed earlier.",
        yes: "Synthesizes the argument's core evidence alongside the answered counterclaims to deliver a grounded, logical closing takeaway.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE / EXPLANATORY WRITING (7 skills — first 4 in Chunk 2)
  // =========================================================================

  "ccss.writing.8.w.2": {
    materials: "whole-system explainer blueprint (Categories -> Selected Analysis -> Conceptual Links -> Synthesis) and a climate explainer draft",
    stimulus:
      "Student Informative Draft — How Urban Heat Islands Form and Cool\nCategory 1 (Surface Absorption): Dark asphalt roads and tar-gravel roofs absorb up to 90% of incoming solar radiation, re-radiating stored thermal energy well past midnight.\nCategory 2 (Airflow & Vegetation Loss): Dense concrete blocks trap calm air pockets while replacing shade trees that normally cool surrounding streets through evapotranspiration.\nCategory 3 (Integrated Cooling Responses): Cities cool neighborhoods most effectively by combining reflective roof coatings, permeable light-colored pavers, and continuous street-tree canopies rather than relying on a single intervention.",
    teach:
      "At Grade 8, informative writing moves beyond reciting scattered facts about a topic—it explains how a complex topic operates as an interconnected system. In the urban heat island draft, the writer selects high-value content, organizes it into three logical categories (surface absorption, airflow and vegetation loss, and integrated cooling responses), and analyzes how those factors interact. Instead of listing random weather trivia, every detail clarifies the cause-and-effect mechanics of the whole system in an objective, informative voice.",
    guided: {
      prompt: "What elevates the urban heat island draft into a strong Grade 8 whole-system informative piece rather than a simple collection of facts?",
      choices: [
        "It argues heatedly that city mayors must ban dark-painted commuter vehicles from downtown avenues immediately.",
        "It narrates a suspenseful summer afternoon story about a teenager biking to a crowded public pool during July.",
        "It groups selected science into clear categories and analyzes how heat absorption, airflow, and cooling interact.",
      ],
      correct: 2,
      hint: "Notice how the three categories work together objectively to explain both causes and linked solutions.",
    },
    practice: {
      prompt: "A writer is adding an analytical sentence to Category 1 of the heat-island explainer. Which addition deepens the explanation of the system rather than adding filler?",
      choices: [
        "Because stored heat releases slowly overnight, dense city centers stay 5°F–9°F warmer than wooded towns before dawn.",
        "Warm summer evenings remain many residents' favorite season for outdoor concerts, neighborhood picnics, and park rides.",
        "Road asphalt dates back to ancient paving trade routes and is mixed in several grades by commercial highway suppliers.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each informative-writing decision to how it strengthens a whole-system explanation.",
      pairs: [
        ["Grouping facts under Surface Absorption, Airflow, and Cooling Responses", "Creates logical thematic organization"],
        ["Explaining how nighttime heat release raises next-day baseline temperatures", "Analyzes cause-and-effect mechanisms"],
        ["Cutting amusing summer-vacation anecdotes from the science draft", "Selects strictly relevant content"],
        ["Explaining why roof coatings and tree canopies work better together", "Synthesizes components into one system"],
      ],
    },
    check: {
      prompt: "A student drafts an informative essay on how public water-treatment plants work, including detailed sections on filtration and disinfection, plus a long opinion paragraph scolding citizens for washing cars too often. What revision improves the informative focus?",
      choices: [
        "Add two stronger paragraphs lecturing homeowners about lawn sprinklers so the closing persuasion hits harder.",
        "Replace the scolding paragraph with an objective section explaining how storage towers and pressure deliver water.",
        "Cut the mechanical filtration category completely so the report focuses exclusively on household water-saving tips.",
      ],
      correct: 1,
    },
    reteach:
      "Treat a Grade 8 informative essay like an interactive systems diagram written in prose. Ask three editorial questions as you draft: (1) Have I broken the topic into broad, logical categories that show the whole picture? (2) Does every fact earn its seat by explaining *how* or *why* the system behaves as it does? (3) Have I kept my voice explanatory and analytical rather than slipping into argument or personal storytelling? When selection, organization, and analysis reinforce one another, the entire topic clicks into focus.",
    transfer: {
      setting: "STEM museum brochure",
      prompt: "You are writing an informative explainer on how suspension bridges stay stable in high wind. Which content plan examines the topic as a complete, analyzed system?",
      choices: [
        "Share your personal nervousness crossing tall bridges, list the world's three longest spans, and rate which vista looks finest at sunset.",
        "Trace only nineteenth-century steel foundry wages and blast-furnace recipes while skipping cables, towers, and deck aerodynamics entirely.",
        "Group sections into Load Distribution, Aerodynamic Deck Slots, and Expansion Joints, analyzing how all three counter forces together.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which informative paragraph excerpt demonstrates Grade 8 mastery of selecting, organizing, and analyzing relevant content within an explanatory system?",
      choices: [
        "Aquifers are neat underground water layers found beneath farms. Many rural families pump well water every summer, and heavy rain falls mostly in spring and autumn across northern states.",
        "Aquifers recharge as a linked system: permeable gravel filters rain downward while deep clay traps water under pressure, so urban paving reduces recharge faster than rain can refill the table.",
        "City councils must immediately outlaw concrete parking garages because regional groundwater is super precious and every neighborhood deserves reliable drinking water throughout dry summer seasons.",
      ],
      correct: 1,
      rubric: {
        what: "writing an informative explanation that selects, organizes, and analyzes relevant content to illuminate a topic as a coherent system",
        notYet: "Lists disconnected facts, drifts into personal opinion, or omits clear analysis of how ideas relate.",
        partly: "Organizes accurate facts under broad topics, with uneven analysis connecting how the categories interact as one system.",
        yes: "Selects high-leverage content, structures it into clear categories, and analyzes how components operate together in a steady informative style.",
      },
    },
  },

  "ccss.writing.8.w.2a": {
    materials: "category-grouping organizer, formatted heading/table samples, and a technical report opening",
    stimulus:
      "Student Technical Report Opening — Inside a Municipal Composting Facility\nIntroduction: \"Every weekday, municipal trucks haul forty tons of yard trimmings and cafeteria scraps to the Cedar Grove Composting Facility. Turning raw organic waste into tested garden soil unfolds across three connected phases: incoming sorting and carbon-nitrogen balancing, active microbial heating, and final curing and quality screening.\"\nPlanned Graphic: Process Table comparing Phase 1 (Days 1–3, Shredding & Blending), Phase 2 (Days 4–30, 140°F Thermophilic Breakdown), and Phase 3 (Days 31–60, Curing & Lab Testing).",
    teach:
      "An effective Grade 8 informative opening does two heavy jobs at once: it introduces the topic clearly while previewing the broader categories that will organize the rest of the piece. Instead of dumping fifteen small details into random paragraphs ('banana peels', 'wood chips', 'thermometers', 'screens'), the Cedar Grove writer clusters related ideas into three overarching categories—sorting and balancing, active heating, and curing and screening—and plans clear headings plus a compact process table so readers can scan timelines and temperatures at a glance.",
    guided: {
      prompt: "Why does the Cedar Grove introduction preview 'incoming sorting and carbon-nitrogen balancing, active microbial heating, and final curing and quality screening' before the body begins?",
      choices: [
        "To stretch the opening paragraph so it fills half a printed page before the first section heading begins.",
        "To orient readers with a clear roadmap of the broader categories organizing the entire explanation.",
        "To convince local residents to buy bagged garden soil directly from Cedar Grove rather than hardware stores.",
      ],
      correct: 1,
      hint: "Think about how a preview statement helps a reader mentally organize upcoming headings and technical steps.",
    },
    practice: {
      prompt: "A student gathered six research notes on municipal composting: (a) removing plastic bags, (b) mixing dry leaves with wet scraps, (c) bacteria generating 140°F heat, (d) turning windrows to supply oxygen, (e) sifting out twigs, (f) lab-testing pH. Which grouping correctly organizes all six notes into the three broader categories?",
      choices: [
        "Sorting & Balancing: (a, c); Microbial Heating: (b, f); Curing & Screening: (d, e).",
        "Sorting & Balancing: (c, d); Microbial Heating: (a, b); Curing & Screening: (e, f).",
        "Sorting & Balancing: (a, b); Microbial Heating: (c, d); Curing & Screening: (e, f).",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each visual or structural feature in a Grade 8 technical report to the comprehension purpose it serves best.",
      pairs: [
        ["Descriptive section headings matching the intro preview", "Signals clear shifts between broader categories"],
        ["Three-row phase table listing duration and temperature", "Lets readers compare timelines and conditions at a glance"],
        ["Labeled cross-section diagram of a compost windrow", "Clarifies hidden internal airflow and moisture layers"],
        ["Opening preview sentence naming the three operational stages", "Establishes the essay's overarching roadmap"],
      ],
    },
    check: {
      prompt: "Suppose the student wants to include a graphic alongside the 'Active Microbial Heating' section. Which visual genuinely aids comprehension rather than serving as mere decoration?",
      choices: [
        "A line graph tracking internal pile temperature across Days 1–60 with the 131°F threshold labeled.",
        "A brightly colored cartoon drawing of a smiling earthworm holding a tiny yellow garden shovel.",
        "A decorative frame of fallen autumn maple leaves repeated evenly around all four margins of the page.",
      ],
      correct: 0,
    },
    reteach:
      "When your research notes feel messy, zoom out one level before drafting. Write every detail on a separate slip and sort those slips into three or four big buckets—broad categories with clear, parallel names. Then put those exact bucket names into your introduction's preview sentence and reuse them as section headings. Finally, ask where a chart, labeled diagram, or comparison table can show numeric or spatial patterns faster than prose alone—never add clipart just to fill space.",
    transfer: {
      setting: "Civic energy guide",
      prompt: "You are writing an informative guide explaining how neighborhood solar microgrids keep clinics powered during storms. Which opening introduces the topic clearly and previews broader organizing categories?",
      choices: [
        "Solar panels rest on roofs, batteries fill basement racks, inverters switch voltage, and coastal winter storms knock down regional lines.",
        "Solar microgrids keep clinics powered during outages through three layers: rooftop generation, battery storage, and islanding switches.",
        "Neighborhood solar microgrids are remarkable contemporary inventions that every coastal resident and clinic staffer should study soon.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which draft plan best demonstrates Grade 8 mastery of previewing a topic, grouping ideas into broader categories, and selecting purposeful formatting or graphics?",
      choices: [
        "Intro previews three broad categories (Habitat Structure, Tidal Filtration, Storm Buffering) matched to headings and a labeled marsh diagram.",
        "Intro opens with 'Have you ever visited a coastal marsh?' followed by eight unheaded paragraph notes and an unlabeled snapshot of a sailboat.",
        "Intro lists twelve local salt-marsh grasses alphabetically, puts identical 'More Facts' headings above each section, and skips visual aids.",
      ],
      correct: 0,
      rubric: {
        what: "introducing a topic with a clear preview, grouping ideas into broader categories, and integrating helpful headings, graphics, or multimedia",
        notYet: "Opens without a topic preview, scatters details across ungrouped paragraphs, or inserts purely decorative visuals.",
        partly: "Previews the topic and uses basic headings, with one overlapping category or a graphic loosely tied to the prose.",
        yes: "Introduces the topic with a crisp preview, clusters details into coherent broader categories, and embeds informative headings or graphics purposefully.",
      },
    },
  },

  "ccss.writing.8.w.2b": {
    materials: "detail-selection rubric (High-Leverage vs. Available Trivia), source note cards, and a marine-science draft",
    stimulus:
      "Student Science Feature Draft — Bio-Acoustic Monitoring in Coral Reefs\nDraft Topic Sentence: \"Marine biologists increasingly use underwater microphones called hydrophones to diagnose coral reef health without disturbing fragile habitats.\"\nAvailable Notes:\n(A) Definition & Concrete Detail: Healthy reefs snap and hum at 60–75 decibels from snapping shrimp claws, parrotfish grazing, and damselfish calls, whereas bleached reefs drop into near-silence.\n(B) Expert Quotation: Acoustic ecologist Dr. Malik Osei notes, 'Sound travels four times farther than light underwater, letting a single hydrophone monitor an entire reef flat around the clock.'\n(C) Trivia Fact: Coral reefs appear on travel brochures in over forty tropical nations.\n(D) Tangential Detail: Hydrophones were originally developed during World War I to detect distant submarine propellers.",
    teach:
      "Developing an informative topic in Grade 8 is an act of curation—choosing the *best-serving* facts, definitions, concrete details, and quotations rather than dumping every available note onto the page. Look at the four notes for the coral-reef topic sentence. Note A defines the acoustic signature with concrete decibel measurements and living examples; Note B brings in an expert quotation explaining *why* sound outperforms visual surveys. Note C is generic travel trivia that explains nothing about hydrophones, and Note D—though historically true—sidetracks the paragraph away from reef diagnostics.",
    guided: {
      prompt: "Which pair of notes from the stimulus best develops the topic sentence about using hydrophones to diagnose coral reef health?",
      choices: [
        "Notes A and B, which provide decibel contrasts, species examples, and an expert reason why sound works.",
        "Notes C and D, which broaden the historical timeline by citing tropical tourism and World War I naval gear.",
        "Notes A and C, which pair reef sound levels with brochure counts across forty sunny vacation destinations.",
      ],
      correct: 0,
      hint: "Re-read the topic sentence closely: it focuses on *how* and *why* hydrophones diagnose reef health.",
    },
    practice: {
      prompt: "A writer wants to define 'acoustic enrichment' for Grade 8 readers inside the next paragraph of the reef feature. Which development move blends a crisp definition with a concrete experimental example?",
      choices: [
        "Acoustic enrichment is an exciting marine-science approach that coastal researchers frequently highlight at international ocean conferences.",
        "Acoustic enrichment—broadcasting healthy reef audio over rubble—doubled juvenile fish settlement in a six-week Great Barrier Reef trial.",
        "Acoustic enrichment relies on underwater sound waves, and tropical oceans shelter countless crabs, rays, sea stars, and kelp habitats.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each candidate detail for a paragraph on 'How Hydrophones Track Reef Recovery' into Well-Chosen Support or Low-Relevance Filler.",
      pairs: [
        ["Decibel readings comparing healthy reefs (70 dB) with bleached rubble (45 dB)", "Well-chosen concrete support"],
        ["Brief quotation from a reef acoustician explaining larval fish navigation", "Well-chosen expert quotation"],
        ["List of five coastal hotels that rent snorkeling fins to vacationers", "Low-relevance filler"],
        ["Remark that underwater cameras are expensive and sometimes leak in pools", "Low-relevance filler"],
      ],
    },
    check: {
      prompt: "A student already included three nearly identical sentences stating that healthy reefs are noisy. Which revision strengthens development under Grade 8 informative standards?",
      choices: [
        "Insert a fourth paraphrased line emphasizing once again that thriving coral reefs produce plenty of ocean noise.",
        "Swap every biological species name for general labels like 'ocean critters' so each sentence looks much shorter.",
        "Trim the repeats into one sharp line and explain how fish larvae follow that soundscape to settle on coral.",
      ],
      correct: 2,
    },
    reteach:
      "When choosing facts, definitions, details, and quotations from your research notes, apply the 'Job Test': point to the paragraph's topic sentence and ask, 'What exact job does this detail perform here?' A strong informative paragraph usually blends three distinct tools—a clear definition of any unfamiliar concept, a concrete quantified detail or example, and (where helpful) a tight expert quotation that adds insight you cannot easily paraphrase. Cut any fact that merely sounds interesting without deepening the central explanation.",
    transfer: {
      setting: "Engineering design report",
      prompt: "You are writing a paragraph explaining how base-isolation bearings protect hospitals during earthquakes. Which detail choice best develops that mechanism?",
      choices: [
        "Layered rubber-and-steel bearings absorb horizontal ground sway so upper floors move up to 60% less than fixed bases.",
        "Regional medical centers operate twenty-four hours daily and employ surgeons, pharmacists, lab technicians, and nurses.",
        "Historic earthquakes have been documented in civic diaries and temple records for thousands of years across six continents.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which informative body paragraph best demonstrates selecting well-chosen facts, definitions, concrete details, and quotations to illuminate its topic?",
      choices: [
        "Bioluminescence is when ocean animals glow brightly in dark water. Many deep-sea creatures swim miles below sunlit waves, and research submarines mount floodlights so film crews can capture clear footage for television.",
        "Deep-sea fish are fascinating because they glow in cold darkness. Marine biologists study glowing fish in coastal laboratories, where some species emit blue pulses while other reef species display green or faint red markings.",
        "Over 75% of twilight-zone animals use bioluminescence—cold light from luciferin reacting with oxygen. Hatchetfish match downwelling light to hide their silhouettes; as Dr. Edith Widder notes, 'light is survival language.'",
      ],
      correct: 2,
      rubric: {
        what: "developing an informative topic with well-chosen, relevant facts, definitions, concrete details, quotations, and examples",
        notYet: "Pads paragraphs with vague generalities, repeated assertions, or tangential trivia pulled indiscriminately from notes.",
        partly: "Includes relevant facts and one example, while leaving key technical terms undefined or relying on overly broad details.",
        yes: "Curates precise definitions, concrete quantified details, examples, and tightly integrated quotations that directly deepen explanation.",
      },
    },
  },

  "ccss.writing.8.w.2c": {
    materials: "transition-variety wheel (Cause/Effect, Contrast, Spatial/Structural, Exemplification, Synthesis) and an architecture draft",
    stimulus:
      "Student Architecture Draft — Why Arch Bridges Distribute Heavy Loads\n(1) A flat stone beam bends downward under heavy wagons, stretching its underside until brittle masonry cracks. (2) Also, an arch curves upward so gravity pushes each wedge-shaped stone tightly against its neighbors. (3) Also, that inward squeeze converts downward weight into compression traveling along the curve toward solid stone abutments at both riverbanks. (4) Also, ancient Roman builders constructed semicircular arches that carried aqueducts for centuries without mortar. (5) Also, modern engineers build sleek parabolic steel arches that span far wider canyons.",
    teach:
      "Transitions are the connective tissue of informative prose—and when a writer repeats the same generic glue ('Also', 'Next', 'Another thing'), cohesion turns mechanical and blurs *how* concepts actually relate. Look at the arch-bridge draft: sentence 2 contrasts an arch against a flat beam ('By contrast'), sentence 3 traces a mechanical consequence ('As a result' or 'Through this geometry'), sentence 4 offers a historical illustration ('For instance'), and sentence 5 tracks technological evolution across time ('Building on that principle, modern engineers...'). Varying transitions by logical function makes complex explanations effortless to follow.",
    guided: {
      prompt: "In the arch-bridge draft, replacing the mechanical 'Also' at the start of sentence 2 with which transition accurately signals the relationship between a flat beam and a curved arch?",
      choices: [
        "Similarly, an arch curves upward so gravity pushes each wedge-shaped stone tightly against its neighbors.",
        "Therefore, an arch curves upward so gravity pushes each wedge-shaped stone tightly against its neighbors.",
        "By contrast, an arch curves upward so gravity pushes each wedge-shaped stone tightly against its neighbors.",
      ],
      correct: 2,
      hint: "Sentence 1 explains how a flat beam cracks under tension, whereas sentence 2 explains how an arch behaves differently under load.",
    },
    practice: {
      prompt: "Which varied transition sequence best replaces the repeated 'Also' starters across sentences 3, 4, and 5 of the arch-bridge draft?",
      choices: [
        "Sentence 3: 'Through that squeeze,'; Sentence 4: 'Using that principle,'; Sentence 5: 'Centuries later,'",
        "Sentence 3: 'First of all,'; Sentence 4: 'Second in order,'; Sentence 5: 'Third and finally,'",
        "Sentence 3: 'However instead,'; Sentence 4: 'On the other hand,'; Sentence 5: 'Despite that contrast,'",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each conceptual link in an engineering explanation to the precise transition phrase that clarifies it.",
      pairs: [
        ["Showing how stone geometry produces compression at the banks", "Consequently / Through this curve"],
        ["Contrasting brittle stone tension with steel flexibility", "Whereas / By contrast"],
        ["Introducing Roman aqueducts as a concrete case of the principle", "For example / As one enduring illustration"],
        ["Shifting from ancient masonry to contemporary long-span bridges", "Building on that foundation / Centuries later"],
      ],
    },
    check: {
      prompt: "Why is a phrase-or-clause transition like 'Because stone resists crushing far better than stretching,' often stronger in Grade 8 informative writing than a lone stock word like 'Furthermore'?",
      choices: [
        "Because single-word connectors are considered outdated errors in contemporary scientific journals.",
        "Because it echoes the prior idea while naming the exact logical bridge into the next concept.",
        "Because longer opening phrases automatically guarantee a higher formal grade-level readability score.",
      ],
      correct: 1,
    },
    reteach:
      "To cure mechanical transitions, highlight the first three words of every sentence in a draft paragraph. If you see a chain of 'Also / Next / Another / Then', erase those placeholders and ask: 'What is the conceptual relationship between the sentence above and the sentence below?' Match each pair to its true relationship—contrast, consequence, illustration, time shift, or structural link—and mix single connectors with brief bridging clauses that carry a key concept forward.",
    transfer: {
      setting: "Biology textbook sidebar",
      prompt: "Connect these two sentences about leaf stomata cleanly without mechanical filler: (1) 'During midday heat, desert plants close microscopic leaf pores to conserve moisture.' (2) 'Closing those pores cuts off the carbon dioxide intake needed for daytime photosynthesis.'",
      choices: [
        "During midday heat, desert plants close leaf pores to save moisture. Also, closing those pores cuts off daytime carbon dioxide intake.",
        "During midday heat, desert plants close leaf pores to save moisture; however, that defense cuts off daytime carbon dioxide intake.",
        "During midday heat, desert plants close leaf pores to save moisture. For instance, closing those pores cuts off carbon dioxide intake.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which informative passage demonstrates varied, precise transitions that clarify conceptual relationships without sounding formulaic?",
      choices: [
        "Tidal turbines spin underwater like wind turbines. First, seawater is 800 times denser than air. Second, blades turn slowly yet create strong torque. Third, engineers coat rotor hubs against salt corrosion.",
        "Tidal turbines spin underwater like wind turbines. Also, seawater is 800 times denser than air. Also, blades turn slowly yet create strong torque. Also, engineers coat rotor hubs against salt corrosion.",
        "Although tidal turbines resemble wind units, seawater is 800 times denser; thus slow blades still yield strong torque, while engineers coat hubs against salt corrosion.",
      ],
      correct: 2,
      rubric: {
        what: "using appropriate, varied words, phrases, and clauses as transitions to build cohesion and clarify relationships among ideas",
        notYet: "Repeats stock additive starters ('also', 'next', 'another') or links ideas with transitions that misstate their conceptual relationship.",
        partly: "Uses accurate basic transitions between paragraphs while relying on repetitive single-word openers inside paragraphs.",
        yes: "Weaves varied, concept-bridging transitions across sentences and sections so cohesion feels natural and every logical relationship stays transparent.",
      },
    },
  },

  "ccss.writing.8.w.2d": {
    materials: "domain-vocabulary precision chart (Vague -> Precise Technical Term across categories) and a geothermal engineering brief",
    stimulus:
      "Student Science & Engineering Draft — How Geothermal Heat Pumps Regulate Building Temperature\nCategory 1 (Subsurface Thermal Stability): Ten feet below ground, bedrock and damp soil maintain a steady ambient temperature between 50°F and 55°F across every season.\nCategory 2 (Fluid Loop Mechanics): A closed loop of polyethylene piping circulates water-antifreeze fluid through vertical boreholes, absorbing thermal energy in winter or discharging excess indoor heat into the ground in summer.\nCategory 3 (Indoor Distribution — Draft Needing Revision): Inside the basement, a metal box thing squeezes the warm juice and pushes nice cozy air through pipes so rooms feel pretty good.",
    teach:
      "Precise language and domain-specific vocabulary do not belong only in your opening paragraph—they must hold steady across every category of an informative essay. In the geothermal brief, Categories 1 and 2 communicate with exact scientific precision ('ambient temperature', 'polyethylene piping', 'boreholes', 'discharging excess indoor heat'). Category 3 suddenly drops into vague filler ('metal box thing', 'warm juice', 'nice cozy air', 'pretty good'), stripping away the engineering clarity readers need to understand how the indoor heat exchanger and compressor actually finish the thermal cycle.",
    guided: {
      prompt: "Which revision of Category 3 maintains the precise domain-specific vocabulary established in Categories 1 and 2?",
      choices: [
        "Inside the basement, a big silver machine makes warm fluid really hot and blows great cozy air throughout the rooms.",
        "Inside the mechanical room, a refrigerant compressor concentrates thermal energy and moves it into building ductwork.",
        "Inside the basement, a metal thermal unit does various jobs with fluid temperatures so residents feel nice all winter.",
      ],
      correct: 1,
      hint: "Replace vague words like 'metal box thing' and 'warm juice' with accurate HVAC and thermodynamics terms such as 'compressor', 'heat exchanger', and 'ductwork'.",
    },
    practice: {
      prompt: "In an informative report on civic water treatment that spans chemistry, mechanical filtration, and public health, a writer uses 'coagulation' and 'flocculation' in Section 1, then writes 'the bad germs get zapped by special stuff' in Section 2. Which edit restores precision across categories?",
      choices: [
        "Delete 'coagulation' and 'flocculation' from Section 1 so the whole report relies on plain everyday guesses.",
        "Keep 'zapped by special stuff' inside quotation marks so readers recognize the phrase as casual humor.",
        "Revise the vague clause to 'residual pathogens are neutralized via ultraviolet light or calibrated chlorine.'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each vague draft phrase from a multi-category science explainer to its precise domain-specific replacement.",
      pairs: [
        ["'a metal box thing that squeezes heat'", "refrigerant compressor and heat exchanger"],
        ["'underground holes with plastic tubes'", "vertical boreholes fitted with polyethylene loops"],
        ["'how steady dirt temperature stays'", "subsurface ambient thermal stability"],
        ["'pushing unwanted summer heat away'", "discharging excess thermal energy into the ground"],
      ],
    },
    check: {
      prompt: "When a Grade 8 writer introduces an unfamiliar subject-area term like 'borehole' or 'evapotranspiration' in an informative piece, what is the best practice for keeping the text both precise and accessible?",
      choices: [
        "Use the exact domain term and pair it with a concise appositive or context clue on first mention.",
        "Skip subject-area vocabulary completely and explain every mechanism using broad words like 'thing' and 'stuff'.",
        "Stack five undefined technical terms into a single sentence without clarifying how any of them connect.",
      ],
      correct: 0,
    },
    reteach:
      "Think of precision across categories like keeping a camera lens focused from the first photograph to the last. When you shift into a subtopic you know slightly less well—such as moving from earth science into indoor mechanical engineering—it is tempting to fall back on placeholder nouns ('box', 'stuff', 'parts') and blurry verbs ('does', 'makes', 'moves'). Run a 'Vague-Word Sweep' on every section: circle words like 'thing', 'stuff', 'good', 'bad', and 'nice', then check your glossary or source notes for the exact noun and action verb that name what truly happens.",
    transfer: {
      setting: "Botany museum audio guide",
      prompt: "A draft gallery script explains desert cacti across three categories: root systems, stem storage, and pollination. Section 1 names 'fibrous shallow roots', while Section 3 says 'bats stick their faces in flowers and spread yellow dust around.' Which revision keeps precision steady?",
      choices: [
        "Rewrite Section 1 as 'thin stringy bottom strands' so every exhibit category sounds equally casual and chatty.",
        "Revise Section 3 to 'nocturnal bats transfer pollen grains across saguaro blossoms, enabling cross-pollination.'",
        "Retain 'yellow dust' because gallery visitors appreciate playful slang more than accurate botanical vocabulary.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which two-category excerpt holds precise language and domain-specific vocabulary steady from start to finish?",
      choices: [
        "Glacier Formation: Compressed snowfall recrystallizes into dense glacial ice under sustained weight. Landscape Carving: As basal ice slides downhill, embedded bedrock fragments abrade valley walls into U-shaped troughs.",
        "Glacier Formation: Compressed snowfall recrystallizes into dense glacial ice under sustained weight. Landscape Carving: When the huge frozen block slides down, rocks scratch up the hill sides into big round valleys.",
        "Glacier Formation: Lots of cold snow piles up and turns into super hard ice. Landscape Carving: As basal ice slides downhill, embedded bedrock fragments abrade valley walls into U-shaped troughs.",
      ],
      correct: 0,
      rubric: {
        what: "maintaining precise language and accurate domain-specific vocabulary consistently across every category of an informative piece",
        notYet: "Relies on vague general nouns and everyday filler phrases, or drops precision entirely in later sections.",
        partly: "Uses accurate domain terminology in one category while slipping into imprecise wording in secondary sections.",
        yes: "Sustains clear, accurate domain-specific vocabulary and concrete verbs evenly across every category while keeping terms intelligible to readers.",
      },
    },
  },

  "ccss.writing.8.w.2e": {
    materials: "multi-channel formality checklist (Body Prose, Section Headings, Table Titles, Image Captions) and a coastal ecology draft",
    stimulus:
      "Student Multimedia Explainer Draft — Salt Marshes as Coastal Storm Buffers\nHeading 1: Wave-Energy Attenuation Along Spartina Grasses\nBody Prose: \"Dense stands of smooth cordgrass (Spartina alterniflora) create hydrodynamic friction that slows incoming storm surges before waves strike upland roads.\"\nHeading 2: Why Mudflats Are Basically Nature's Giant Sponge!\nFigure 1 Caption: \"Check out this awesome graph showing how marsh width totally crushes wave height during coastal hurricanes!\"",
    teach:
      "In modern informative publishing, readers do not judge your style by body paragraphs alone—they scan headings, table titles, diagrams, and multimedia captions first. Maintaining a formal style in Grade 8 means keeping an objective, third-person academic register uniform across *every* channel of the piece. Look at the salt-marsh draft: Heading 1 and the body prose sound authoritative and publication-ready, but Heading 2 ('Basically Nature's Giant Sponge!') and the Figure 1 caption ('Check out this awesome graph ... totally crushes') abruptly break into casual slang and exclamation marks.",
    guided: {
      prompt: "Which revision of the Figure 1 caption brings it into uniform formal register with the body prose?",
      choices: [
        "Figure 1. Relationship between salt-marsh width and storm-wave height reduction during coastal surges.",
        "Figure 1. Look how hard wide salt marshes smash hurricane waves in this super clear coastal bar chart!",
        "Figure 1. Pretty cool wave-height numbers you can scan to see why wide marshes beat concrete seawalls.",
      ],
      correct: 0,
      hint: "Drop direct casual commands ('Check out'), slang ('awesome', 'crushes'), and exclamation points; state objectively what the figure displays.",
    },
    practice: {
      prompt: "Which replacement for Heading 2 ('Why Mudflats Are Basically Nature's Giant Sponge!') aligns cleanly with Heading 1 ('Wave-Energy Attenuation Along Spartina Grasses')?",
      choices: [
        "Mudflats Soak Up Tons of Floodwater Every Single Time!",
        "Tidal Sediment Absorption and Floodwater Retention in Mudflats",
        "Here Is Why You Should Really Appreciate Soggy Coastal Mudflats",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each multi-channel element of an informative digital report by whether it maintains uniform formal register or breaks formality.",
      pairs: [
        ["Table 2: Annual Carbon Sequestration Rates by Coastal Habitat", "Maintains uniform formal register"],
        ["Audio Clip Note: 'Hit play to hear crazy loud shorebirds!'", "Breaks formal register"],
        ["Subheading: Long-Term Sediment Accretion Under Rising Sea Levels", "Maintains uniform formal register"],
        ["Map Callout: 'Whoa, this tiny bay lost way too much shoreline!'", "Breaks formal register"],
      ],
    },
    check: {
      prompt: "A classmate argues that captions and subheadings should be slangy and chatty even in a formal science explainer so readers stay awake. What is the strongest editorial response?",
      choices: [
        "Formal captions should never name what a chart measures; they should print only a bare figure number.",
        "Body paragraphs should be converted into casual slang so the entire article matches the chatty captions.",
        "Strong informative pieces engage readers with crisp specifics while holding formal voice across every channel.",
      ],
      correct: 2,
    },
    reteach:
      "Before publishing an informative piece with headings, tables, or media, run a 'Channel Audit'. Read every non-prose element in isolation—your title, every subheading, every chart axis label, and every figure caption—from top to bottom. Remove exclamation marks, chatty imperatives ('Check out', 'Take a look'), contractions, and hype adjectives ('awesome', 'crazy', 'totally'). Replace them with crisp noun phrases and objective verbs so every visual channel speaks with the exact same authoritative voice as your paragraphs.",
    transfer: {
      setting: "School website robotics showcase",
      prompt: "Your team is posting an informative page on autonomous line-following sensors. The body text is formal, and an embedded video clip currently reads: 'Watch our bot nail this super tight hairpin turn without messing up!' Which caption formalizes that multimedia channel?",
      choices: [
        "Video 1. Infrared-array sensor adjusting wheel differential through a 30-centimeter hairpin turn.",
        "Video 1. Our awesome robot totally crushes a crazy sharp track corner on the very first run today!",
        "Video 1. Check out how you can program a club robot to never mess up sharp track corners ever again.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which complete three-channel set (Heading, Body Sentence, and Table Caption) sustains a uniform formal informative style throughout?",
      choices: [
        "Heading: Aquifer Recharge Basics; Body: 'Fractured limestone channels rainwater downward quickly.'; Caption: 'Table 1. Check out how much rain sinks into three rock types!'",
        "Heading: How Rocks Drink Rainwater!; Body: 'Fractured limestone channels rainwater downward quickly.'; Caption: 'Table 1. Infiltration rates across three sedimentary rock layers.'",
        "Heading: Subsurface Permeability Across Aquifers; Body: 'Fractured limestone channels rainwater downward.'; Caption: 'Table 1. Infiltration rates across limestone, sandstone, and clay.'",
      ],
      correct: 2,
      rubric: {
        what: "establishing and sustaining a consistent formal informative style across body prose, headings, charts, tables, and multimedia captions",
        notYet: "Mixes formal body sentences with slangy headings, hype-filled captions, or chatty second-person remarks.",
        partly: "Maintains formal prose and clean headings while leaving an informal caption or exclamation point in a graphic or media callout.",
        yes: "Holds an objective, publication-ready formal register evenly across body prose, headings, tables, graphics, and multimedia captions.",
      },
    },
  },

  "ccss.writing.8.w.2f": {
    materials: "category-synthesis conclusion organizer (Categories A + B + C -> Unified Takeaway) and an acoustics explainer draft",
    stimulus:
      "Student Multi-Section Explainer Summary — The Engineering of Silent Concert Halls\nCategory 1 (Exterior Isolation): Double-wall concrete shells mounted on elastomeric rubber pads block subway rumble and traffic vibrations from reaching the auditorium.\nCategory 2 (Interior Surface Geometry): Convex wooden diffusers scatter orchestral sound evenly across balconies without harsh slap-back echoes.\nCategory 3 (Seating & Air-Handling Acoustics): Upholstered chairs mimic the sound absorption of seated listeners during rehearsals, while wide, slow-moving air ducts cool the hall below human hearing thresholds.",
    teach:
      "An informative conclusion in Grade 8 should never feel like an abrupt cutoff or a robotic list reading 'In conclusion, I talked about walls, wood, and chairs.' Instead, a strong concluding section synthesizes the separate categories you examined, showing how they interlock into one supported takeaway that follows directly from the explanation. In the concert-hall explainer, silent exterior isolation means little if loud air vents hiss inside, and smooth wooden diffusers depend on predictable seat absorption—together, all three engineering layers turn architecture itself into an acoustic instrument.",
    guided: {
      prompt: "Which concluding paragraph best synthesizes all three categories of the concert-hall explainer into one supported takeaway?",
      choices: [
        "In summary, concert halls rely on double concrete walls, convex wooden diffusers, and quiet upholstered chairs. Many famous violinists love touring Mozart concertos across Europe.",
        "Concert halls cost huge public sums to construct, so every metropolitan city council should raise ticket prices or stop approving large downtown football stadiums immediately.",
        "Acoustic clarity depends on all three layers acting together: isolated concrete shells, sculpted wooden diffusers, and silent climate and seating systems deliver undistorted sound.",
      ],
      correct: 2,
      hint: "Look for the closing that pulls exterior isolation, interior diffusers, and seating/air systems into one unified insight without drifting into opinion or trivia.",
    },
    practice: {
      prompt: "A student ends the concert-hall explainer with: 'Finally, designers also install emergency exit lights along every carpeted aisle to satisfy fire safety codes.' Why does this closing fall short of Grade 8 informative standards?",
      choices: [
        "It adds a disconnected new detail at the end instead of synthesizing how the explained acoustic systems work together.",
        "It uses exact architectural wording ('carpeted aisle', 'fire safety codes') reserved strictly for persuasive essays.",
        "It copies the opening title of the acoustics explainer word for word inside the closing paragraph's final line.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each informative-conclusion draft excerpt to the quality rating it demonstrates.",
      pairs: [
        ["Draws exterior isolation, diffusers, and air ducts into one integrated acoustic principle", "Strong category synthesis"],
        ["Copies the introduction's preview list word for word after 'In conclusion,'", "Mechanical repetition"],
        ["Introduces an unexamined new subtopic about orchestra ticket pricing", "Off-scope tangent"],
        ["Swings suddenly into an opinion demanding higher municipal arts taxes", "Genre drift into argument"],
      ],
    },
    check: {
      prompt: "Look back at the three concert-hall categories. Which closing sentence best shows the broader significance that follows directly from the explained engineering?",
      choices: [
        "Therefore, thick concrete outer shells matter far more than wooden diffusers or slow-moving ventilation ducts.",
        "When exterior shielding, interior geometry, and quiet air systems align, the hall becomes part of the music.",
        "Now readers understand three memorable acoustic facts they can share with classmates at their next band concert.",
      ],
      correct: 1,
    },
    reteach:
      "To write a synthesizing informative conclusion instead of a flat recap, draw a triangle with your three body categories at the corners and ask: 'What single big idea sits in the center where all three corners meet?' Name each category briefly in fresh language to show how it interacts with the others, then state the unified takeaway that follows logically from that interaction—no new unexamined facts, no verbatim copy-paste of your thesis, and no sudden switch into persuasive preaching.",
    transfer: {
      setting: "Earth-science exhibit booklet",
      prompt: "You wrote a three-section explainer on wildfire-resilient forests covering prescribed low-intensity burns, diverse tree-age spacing, and stream-corridor moisture buffers. Which closing statement synthesizes all three categories?",
      choices: [
        "Prescribed low-intensity burns, varied tree-age spacing, and moist stream buffers are three forestry topics scientists study across western states.",
        "Because summer wildfires can grow frightening quickly, backcountry campers should always pack extra water jugs, compasses, and flashlights in July.",
        "Pairing prescribed burns with varied canopy spacing and moist riparian buffers sustains forests able to absorb seasonal heat without crown fires.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which conclusion best closes a multi-category informative piece on urban bicycle infrastructure covering protected lanes, intersection signal timing, and secure transit-hub parking?",
      choices: [
        "In conclusion, cities paint protected bike lanes, set leading bicycle signals, and bolt steel racks near train stations. Bicycles first grew popular during the nineteenth century.",
        "Protected lanes, leading junction signals, and weather-proof hub racks link road geometry, timing, and storage into one continuous cycling network.",
        "City councils that refuse to build protected lanes and covered bike lockers immediately ignore modern transit planning and deserve harsh criticism at the next election.",
      ],
      correct: 1,
      rubric: {
        what: "writing an informative concluding statement or section that follows from the text and synthesizes its separate categories into one supported takeaway",
        notYet: "Ends abruptly, copies the introductory list mechanically, or adds unrelated new details or persuasive opinions.",
        partly: "Summarizes each body category accurately in fresh words without fully articulating how they connect into one overarching takeaway.",
        yes: "Synthesizes the essay's categories into a cohesive, well-supported takeaway that follows organically from the explanation.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills)
  // =========================================================================

  "ccss.writing.8.w.3": {
    materials: "full-craft narrative checklist (Viewpoint, Event Arc, Technique, Sensory Precision, Reflective Close) and a realistic fiction excerpt",
    stimulus:
      "Student Narrative Excerpt — The Last Ferry from Mercer Island\n\"Ten minutes before the 9:15 horn, salt spray beaded on the brass handrail while I shifted my cello case from my sore right hand to my left. Across the slip, Jonah waved his orange ticket stub like a signal flag. 'If you drop that scroll on the ramp, Mr. Morales is putting you on triangle,' he called over the diesel thrum. I forced a grin, though my ribs still tightened from stumbling over the third movement during audition callbacks. Watching the ferry's amber running lights widen on the dark bay, I realized I had spent the whole evening rehearsing my mistake louder than I had ever played the piece itself.\"",
    teach:
      "Delivering a Grade 8 narrative with full command means running viewpoint, structured event sequence, craft techniques (dialogue, pacing, description, reflection), and precise sensory detail as one unified system. In the ferry excerpt, first-person viewpoint grounds the scene immediately in concrete time and setting ('Ten minutes before the 9:15 horn, salt spray beaded on the brass handrail'), Jonah's crisp line of dialogue injects character chemistry and hints at the backstory, and the narrator's closing reflection reframes the evening's setback without heavy-handed lecturing.",
    guided: {
      prompt: "How do the craft elements inside the Mercer Island ferry excerpt work together as one cohesive narrative?",
      choices: [
        "The passage catalogs evening ferry schedules and explains how marine diesel engines power heavy coastal vessels.",
        "Sensory setting details, character dialogue, and interior reflection unite to reveal both scene and inner shift.",
        "The narrator switches abruptly from first-person into third-person omniscient to report Mr. Morales's thoughts.",
      ],
      correct: 1,
      hint: "Trace how the brass handrail, Jonah's teasing line, and the final thought about rehearsing the mistake all serve the same emotional thread.",
    },
    practice: {
      prompt: "Suppose the writer expands the ferry excerpt into a full story by adding a middle scene aboard the boat. Which continuation maintains consistent viewpoint, purposeful pacing, and coherent event progression?",
      choices: [
        "Insert a three-paragraph historical profile of Puget Sound ferry routes built between 1951 and 1988 across King County.",
        "Jump suddenly into Jonah's viewpoint five years later as he enrolls in a marine-architecture seminar at college.",
        "Slow pacing on deck as the narrator replays the tricky measure silently across the fingerboard while talking with Jonah.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each line from the ferry narrative to the Grade 8 narrative craft element it executes.",
      pairs: [
        ["'salt spray beaded on the brass handrail'", "Precise sensory detail"],
        ["'If you drop that scroll on the ramp, Mr. Morales is putting you on triangle'", "Character-revealing dialogue"],
        ["'Ten minutes before the 9:15 horn'", "Context and temporal orientation"],
        ["'I had spent the whole evening rehearsing my mistake louder than I had ever played'", "Interior reflection"],
      ],
    },
    check: {
      prompt: "A classmate writes a realistic story where the plot rushes through five major scenes in six sentences ('We went to the dock, got on the boat, talked, docked, went home, and I learned a lesson'). Which global revision gives the narrative true Grade 8 craft?",
      choices: [
        "Slow down the pivotal scene using concrete sensory detail, purposeful dialogue, and genuine interior reflection.",
        "Add three extra stops—a bus depot, a bakery, and a public library—so even more plot events fit in six lines.",
        "Shift every past-tense action verb into future tense so the six-sentence summary feels more mysterious and grand.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a fully crafted Grade 8 narrative as an orchestra where four sections play the same score: (1) Orientation & Viewpoint—anchor readers immediately in who is narrating, where they stand, and what is at stake; (2) Structured Sequence—order events so each beat pushes naturally into the next; (3) Techniques in Balance—weave dialogue, paced action, sensory precision, and brief inner reflection; (4) Earned Closure—let the final insight emerge naturally from what happened on the page rather than slapping on a textbook moral.",
    transfer: {
      setting: "Literary magazine anthology",
      prompt: "You are submitting a short personal narrative about leading your first community theater lighting cue. Which drafting strategy produces a complete Grade 8 narrative?",
      choices: [
        "Draft a numbered outline of stagehouse fire rules followed by a full equipment table listing every spotlight wattage used backstage.",
        "Open in first person inside the dim booth, pace the missed cue with headset dialogue and slider details, and reflect on recovery.",
        "Recap the entire six-week rehearsal schedule in one brisk summary paragraph and finish with 'Always trust your own creative instincts.'",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short narrative opening-to-turn demonstrates full Grade 8 command of viewpoint, sensory specificity, dialogue, and reflective depth?",
      choices: [
        "Chalk dust clung to my sleeves as Coach tapped the board. 'Run when Elena's heel clears the line,' she murmured. Watching Elena square up on the damp track, I realized trust meant waiting instead of lunging.",
        "I went to track practice after school with my coach and my teammate Elena. Coach explained when I should start running the final relay leg. Light rain fell, I felt nervous, and I learned patience helps athletes.",
        "Track relays require four sprinters passing a hollow aluminum baton inside a twenty-meter exchange zone. Yesterday our squad warmed up for an hour, stretched beside the bleachers, and boarded the late activity bus.",
      ],
      correct: 0,
      rubric: {
        what: "writing a cohesive narrative that coordinates viewpoint, logical event sequence, dialogue, pacing, sensory detail, and reflection",
        notYet: "Recounts events as a flat chronological summary with minimal scene detail, shifting viewpoint, or no reflective arc.",
        partly: "Establishes a clear viewpoint and vivid scene details, while pacing or reflective development feels uneven.",
        yes: "Commands viewpoint, well-structured sequence, purposeful dialogue, pacing, sensory precision, and earned reflection as one seamless craft.",
      },
    },
  },

  "ccss.writing.8.w.3a": {
    materials: "narrative opening diagnostic cards (Hook, Context, Viewpoint, Character Intro, Event Momentum) and a scene draft",
    stimulus:
      "Student Narrative Opening Draft — Audition Call at 4:15\n\"By 4:12 p.m., the fluorescent hum inside Room 204 felt louder than the trumpet warm-ups leaking through the cinderblock wall. I smoothed the creased sheet music against my knee while Priya—already gripping two fresh reeds like lucky charms—mouthed the opening sixteenth-note run beside me. When the studio door clicked open and Mr. Vance read my name instead of hers first, the neat breathing plan I had rehearsed since Tuesday vanished.\"",
    teach:
      "A strong Grade 8 narrative opening does not waste three paragraphs clearing its throat with 'Hi, my name is Sam and today I am going to tell you about band auditions.' Instead, it hooks and orients the reader simultaneously: establishing concrete context (4:12 p.m. outside Room 204), locking in a distinct point of view (first-person nervous musician), introducing key characters cleanly through action (Priya holding reeds, Mr. Vance calling the unexpected name), and launching a natural, logical chain of events with immediate forward momentum.",
    guided: {
      prompt: "Which combination of narrative foundations does the 'Audition Call at 4:15' opening accomplish in just three sentences?",
      choices: [
        "It establishes setting context, first-person viewpoint, character action, and an inciting moment.",
        "It announces the final spring concert roster before introducing a single character or room setting.",
        "It summarizes brass-instrument acoustics while hiding the narrator's viewpoint for dramatic mystery.",
      ],
      correct: 0,
      hint: "Check each sentence for time/place, narrator perspective ('I'), other characters introduced in motion, and the spark that launches the plot.",
    },
    practice: {
      prompt: "A classmate drafts this flat opening: 'This story is about when my brother and I got caught in a sudden hailstorm while hiking near Pine Ridge. I am fourteen and he is twelve.' Which revision hooks and orients readers with stronger context, viewpoint, and momentum?",
      choices: [
        "Severe hailstorms develop when strong storm updrafts loft raindrops into freezing clouds; anyway, my brother Leo and I hiked Pine Ridge.",
        "Half a mile below Pine Ridge, slate clouds closed in and the first hailstone pinged off Leo's canteen before I could shout for his hood.",
        "My twelve-year-old brother Leo and I enjoyed weekend hikes together, so we packed granola bars, compasses, and rain jackets before leaving.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each opening sentence from a Grade 8 story draft to the orientation problem—or strength—it displays.",
      pairs: [
        ["'I will now tell you a story about a science fair disaster.'", "Announces the topic instead of entering the scene"],
        ["'Wait, who dropped the beaker?' shouted a voice in a room somewhere.", "Drops the reader in without context or clear viewpoint"],
        ["'Three minutes before judges reached Table 9, our clay volcano cracked down the seam.'", "Orients time, place, stakes, and logical momentum"],
        ["'We woke up, brushed our teeth, ate toast, packed binders, and rode the bus.'", "Clutters the start with unrelated morning routine"],
      ],
    },
    check: {
      prompt: "In the 'Audition Call at 4:15' opening, what logically unfolds next from Mr. Vance unexpectedly calling the narrator's name first?",
      choices: [
        "A three-page technical detour explaining how school fluorescent ceiling fixtures are wired.",
        "An unexplained time skip straight to a summer beach picnic without ever entering Room 204.",
        "Trading a startled glance with Priya, gathering the music, and stepping into the audition room.",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating or drafting a story opening, run a four-point launch check: (1) Context—can the reader picture *when* and *where* the scene opens within two lines? (2) Viewpoint—is the narrator's perspective ('I' or third-person limited 'she/he') unmistakable right away? (3) Characters—are key people introduced through concrete behavior rather than a dull bio sheet? (4) Momentum—does a concrete tension, choice, or shift propel the sequence forward naturally without warm-up chatter about waking up and eating breakfast?",
    transfer: {
      setting: "Creative writing workshop",
      prompt: "A peer wants to start a third-person limited story about Maya discovering a torn page inside a library atlas. Which opening launches viewpoint, context, and logical event flow cleanly?",
      choices: [
        "Under the mezzanine lamp, Maya opened the 1934 county atlas and froze: someone had razor-cut Mill Creek, leaving penciled coordinates in the margin.",
        "Maya is an energetic eighth grader who loves cartography and visits the town public library every Thursday afternoon to browse old county atlases.",
        "Public library archives house historic atlases in climate-controlled reading rooms so students and researchers can inspect shifting river basins safely.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which opening paragraph best demonstrates Grade 8 skill in orienting context and point of view while launching a natural, logical event sequence?",
      choices: [
        "Hi, my name is Jordan, and this realistic narrative explains how my neighbor Sam and I patched a leaking fiberglass kayak right before our Saturday paddle outing.",
        "Kayaks come in sit-on-top and sit-inside designs for river trips. First we drove down to the dock, next we unloaded paddles, ate bananas, and noticed a hull crack.",
        "At 6:40 a.m. on the misty cedar dock, Sam tapped a bow crack in our kayak. 'Tape holds twenty minutes,' he muttered, tossing me resin as the launch whistle sounded.",
      ],
      correct: 2,
      rubric: {
        what: "opening a narrative by engaging and orienting readers with context, clear point of view, character introduction, and logical momentum",
        notYet: "Starts with meta-commentary ('This story is about...'), irrelevant routine warm-up, or disorienting scenes lacking context or viewpoint.",
        partly: "Establishes setting and point of view clearly, yet delays forward momentum or introduces characters through flat biography.",
        yes: "Hooks and orients readers immediately with grounded context, steady point of view, active character introduction, and natural sequence launch.",
      },
    },
  },

  "ccss.writing.8.w.3b": {
    materials: "four-technique narrative toolkit cards (Dialogue, Pacing, Description, Reflection) and a workshop scene draft",
    stimulus:
      "Student Scene Draft — Fixing the Derailleur Before Dusk\n\"'Hold the frame steady—if the chain slips again we'll scrape the spokes,' Malik warned, squinting into the amber beam of my phone flashlight. I gripped the crossbar until my knuckles whitened while he turned the limit screw a quarter-click at a time. The chain hesitated on the third cog, clicked, and dropped cleanly into alignment. Standing beside the darkened greenway milepost, I noticed my shoulders finally unclench; five miles from home, I had been convinced every snag meant calling for a rescue, yet watching Malik trust a quarter-turn at a time made panic feel oddly optional.\"",
    teach:
      "In Grade 7, writers focus heavily on dialogue, pacing, and description; Grade 8 adds a vital fourth gear to that toolkit: reflection. Reflection is the brief, natural pause where a narrator or character thinks back on what just unfolded, revealing inner change and stakes. Watch how the bike-repair scene layers all four techniques: urgent dialogue sets the problem, slowed micro-pacing ('a quarter-click at a time. The chain hesitated ... clicked, and dropped') stretches suspense, grounded description paints the amber phone beam, and the closing reflection unpacks what the moment taught the narrator about staying calm.",
    guided: {
      prompt: "How does the final sentence of the bicycle scene use interior reflection to deepen the moment?",
      choices: [
        "It supplies a step-by-step repair manual explaining how rear bicycle derailleurs index across twelve gears.",
        "It pauses the bike repair to catalog five other scenic cycling greenways around the narrator's hometown.",
        "It pauses after the fix to connect Malik's steady quarter-turns to the narrator letting go of panic.",
      ],
      correct: 2,
      hint: "Look past the physical bike fix and notice what changes inside the narrator's mind at the darkened milepost.",
    },
    practice: {
      prompt: "A writer drafted dialogue and action for a tense chess match: \"'Check,' Nora whispered, sliding her rook across the eighth rank. My hand hovered over the king.\" Which addition weaves in authentic Grade 8 reflection without sounding preachy?",
      choices: [
        "For once, the hush around Table Four felt like room to think rather than a spotlight; rushing had cost me round one, and I would not repeat it.",
        "Tournament chess is an ancient strategic board game invented centuries ago that builds patience, spatial foresight, and polite sportsmanship.",
        "Nora smiled quietly because she believed she had trapped me, reminding every young player that keeping calm helps win difficult matches.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative craft line from a student's story draft to the specific technique it exemplifies.",
      pairs: [
        ["\"'Hold the frame steady—if the chain slips again we'll scrape the spokes.'\"", "Dialogue advancing stakes and character"],
        ["'The chain hesitated on the third cog, clicked, and dropped cleanly.'", "Slowed pacing stretching a decisive beat"],
        ["'squinting into the amber beam of my phone flashlight'", "Grounded visual description"],
        ["'watching Malik trust a quarter-turn made panic feel oddly optional'", "Interior reflection deepening meaning"],
      ],
    },
    check: {
      prompt: "Why does placing brief reflection *after* a concrete burst of dialogue and paced action work better than opening a scene with a long abstract lecture on feelings?",
      choices: [
        "Because readers struggle to follow first-person narratives unless spoken dialogue opens the very first sentence.",
        "Because experiencing concrete dialogue and action first earns the reflection, showing why the realization occurred.",
        "Because narrative reflection belongs solely in a story's closing paragraph and cannot fit inside middle scenes.",
      ],
      correct: 1,
    },
    reteach:
      "Think of Grade 8 narrative craft as a rhythm between outward cinema and inward lens. Dialogue, description, and pacing put the reader inside the physical room—hearing voices, seeing light and hands, feeling time speed up or slow down. Reflection briefly turns the lens inward so we see how the character interprets what just happened. Keep reflections concise and tied to a concrete trigger from the scene ('watching Malik trust a quarter-turn') rather than drifting into vague clichés ('and that day I learned teamwork').",
    transfer: {
      setting: "Memoir revision conference",
      prompt: "During a peer conference on a memoir about burning the first batch of empanadas before a family dinner, your partner has lively kitchen dialogue and sensory detail but zero reflection. Which inserted beat best adds Grade 8 reflection?",
      choices: [
        "Flaky empanada pastry requires cold diced butter rubbed lightly into sifted flour and chilled thirty minutes before rolling.",
        "'Hand me fresh parchment paper and the spare sheet!' Abuela called out, lifting the smoking pan briskly from the oven rack.",
        "Scraping charred crust into the bin, I caught Abuela's calm nod and realized staying beside her mattered more than a flawless tray.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which short scene best combines dialogue, controlled pacing, concrete description, and earned reflection?",
      choices: [
        "We worked on our debate rebuttal all afternoon in the media center. 'Read paragraph two aloud again,' Devon said. Editing felt tiring, and later I reflected that solid preparation is the key to middle-school success.",
        "'Cut paragraph three—it hides your quote,' Devon said, tapping his pencil. As the clock ticked twice, I drew one red slash and realized trimming my own favorite lines hurt less once the clearer case emerged.",
        "Devon and I sat at a scratched oak table beneath humming library bulbs. Manilla folders, blue pens, highlighters, and trimmed index cards lined the table while seventh graders read quietly along the window bench.",
      ],
      correct: 1,
      rubric: {
        what: "developing characters, experiences, and events through balanced dialogue, pacing, sensory description, and interior reflection",
        notYet: "Relies purely on plot summary or isolated dialogue with no controlled pacing or character reflection.",
        partly: "Uses dialogue and description effectively while keeping reflection brief, generic, or detached from the scene's events.",
        yes: "Integrates purposeful dialogue, varied pacing, concrete description, and grounded character reflection so scenes deepen emotional meaning.",
      },
    },
  },

  "ccss.writing.8.w.3c": {
    materials: "narrative-transition map (Sequence, Time-Frame Shift, Setting Shift, Causal/Emotional Link) and a dual-timeline memoir draft",
    stimulus:
      "Student Dual-Timeline Narrative Draft — Two Summers at the Boathouse\n(1) Last July, the weathered cedar rafters smelled of dry pine resin as Grandfather guided my hands along the wooden oarlock. (2) Three months after that afternoon, winter storms tore two loose planks from the north gable. (3) Standing on the same pier this June with a fresh box of galvanized nails, I felt the grain beneath my palm echo his steady grip. (4) Because he had insisted I learn to square a corner before touching a saw, my first replacement board locked flush against the beam without a single gap.",
    teach:
      "In Grade 8 narratives, transitions do far more than tick off a grocery-list timeline ('First', 'Next', 'Then', 'Finally'). Varied transition words, phrases, and clauses accomplish three sophisticated jobs at once: guiding sequence cleanly, signaling jumps across time frames or settings without losing the reader, and revealing *how* earlier experiences bear directly on later events. Notice how the boathouse narrative bridges a full year in four smooth moves—using temporal markers ('Last July', 'Three months after that afternoon', 'Standing on the same pier this June') and a causal clause ('Because he had insisted...') that ties past mentoring directly to present mastery.",
    guided: {
      prompt: "In the boathouse narrative, what specific narrative job does the opening clause of sentence 4 ('Because he had insisted I learn to square a corner before touching a saw,') perform?",
      choices: [
        "It shifts the narrative suddenly into a new weekday setting inside a neighborhood lumber yard.",
        "It establishes a causal link between Grandfather's prior lesson and the narrator's present skill.",
        "It marks a routine physical step that happened just five seconds after sentence 3 on the pier.",
      ],
      correct: 1,
      hint: "Look at the word 'Because'—it links an experience from last summer to an outcome happening this June.",
    },
    practice: {
      prompt: "A writer wants to pivot from a tense hallway scene after math class back to a memory from sixth grade that explains the narrator's anxiety, without confusing the reader. Which transition signals the time-frame shift AND clarifies the relationship between both events?",
      choices: [
        "Next, sixth grade had taken place in a smaller brick wing with painted green lockers near the cafeteria doors.",
        "Suddenly I remembered sixth grade without warning, and then a second later I was standing back in eighth grade.",
        "The scrape of folding chairs pulled me back two winters to showcase night, when a dropped card sparked my stage dread.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative transition phrase or clause to the structural relationship it conveys.",
      pairs: [
        ["'Three months after that afternoon, winter storms tore loose two planks'", "Signals a forward leap in time frame"],
        ["'Across town inside the quiet archive basement, Maya unfolded the blueprint'", "Signals a shift in physical setting"],
        ["'Because he had insisted I square a corner first, the board locked flush'", "Shows how an earlier event causes a later outcome"],
        ["'Moment by moment, as the stage lights rose, the rehearsal chatter died'", "Conveys tight scene-level sequence"],
      ],
    },
    check: {
      prompt: "Read this clunky draft transition between two paragraphs: 'Then we finished painting the banner. Then the parade started the next morning on Main Street. Then my cousin saw our float.' Which revision best removes mechanical 'Then' repetition while clarifying time, setting, and connection?",
      choices: [
        "Hours after the tempera dried in the garage, morning sun lit Main Street, and the instant we turned the corner my cousin spotted our heron.",
        "First we finished painting the huge blue banner in the garage. Second the Saturday parade began on Main Street. Third my cousin saw our float.",
        "We finished painting the blue banner on Friday evening, also the parade opened along Main Street, and finally my cousin noticed our painted float.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever your story shifts time, moves to a new room, or flashes back to an earlier memory, hand the reader a clear anchor in the first clause of the new paragraph. Ask two questions: 'Where and when are we now?' and 'How does this moment connect to the scene right before it?' Instead of leaning on 'Then' or 'Later', use grounded time/place anchors ('By the following Tuesday at the dock'), sensory bridges ('The sharp smell of turpentine carried me back to...'), and causal clauses ('Still stinging from that remark, I...') so every event visibly bears on the next.",
    transfer: {
      setting: "Historical fiction anthology",
      prompt: "You are revising a story where a young apprentice in 1895 switches from a noisy printing shop at noon to her quiet attic room after midnight, still thinking about a misspelled headline she spotted earlier. Which transition handles both the time/setting shift and the event link?",
      choices: [
        "Next, it was midnight upstairs in her quiet attic bedroom and she sat on the edge of the mattress thinking about many daily chores.",
        "After midnight in her drafty attic, the reversed headline from noon still nagged her—prompting her to sketch the fix by candlelight.",
        "Meanwhile, nineteenth-century printing presses relied on heavy handset lead blocks that inked damp rag paper one folio at a time.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which two-sentence bridge best demonstrates Grade 8 narrative transition craft by signaling a time/setting shift and showing how the two moments connect?",
      choices: [
        "Six weeks after that muddy practice on the gravel lot, the varnished gym floor felt effortless because those rough drills had steadied my footwork.",
        "Then six full weeks went by during autumn. Then our squad played inside the varnished school gymnasium, and my footwork felt noticeably steadier.",
        "Six weeks later brought cold November weather. Inside the school gymnasium, the freshly varnished maple floor gleamed between two rows of wooden bleachers.",
      ],
      correct: 0,
      rubric: {
        what: "using varied transition words, phrases, and clauses to convey sequence, signal time or setting shifts, and clarify relationships among events",
        notYet: "Relies on repetitive 'then/next' connectors or jumps across time and settings without orienting the reader.",
        partly: "Signals basic chronological shifts clearly while rarely showing causal or thematic connections between scenes.",
        yes: "Weaves varied temporal, spatial, and causal transitions smoothly so shifts in time or setting stay clear and events visibly connect.",
      },
    },
  },

  "ccss.writing.8.w.3d": {
    materials: "sensory-precision revision grid (Vague -> Tactile/Auditory/Visual/Olfactory + Exact Verb) and a greenhouse scene draft",
    stimulus:
      "Student Narrative Draft — Night Shift at the Greenhouse\nScene 1 (Revised): \"Warm cedar mist fogged my glasses as the glasshouse latch clanked shut behind me. Along the galvanized benches, rosemary needles released a resinous bite each time my sleeve brushed the clay pots, and overhead the sodium lamps buzzed softly against December sleet.\"\nScene 2 (Unrevised Draft): \"Later I walked over to the back area where the nice orchids were sitting. The temperature dial looked bad, so I fixed the heater thing really carefully and waited until the big room felt okay again.\"",
    teach:
      "Sensory precision is not an ornament sprinkled onto paragraph one and forgotten by page two—in Grade 8, strong narrative writers hold exact wording, telling details, and sensory language steady through *every* scene. Compare Scene 1 and Scene 2 of the greenhouse draft. Scene 1 grounds the reader immediately through fogged glasses, a clanking latch, resinous rosemary, and buzzing sodium lamps against sleet. Scene 2 collapses into generic placeholders ('back area', 'nice orchids', 'looked bad', 'heater thing', 'felt okay'), turning a high-stakes frost rescue blurry right when tension rises.",
    guided: {
      prompt: "Which revision of Scene 2 holds the same sensory precision and exact verb craft established in Scene 1?",
      choices: [
        "Beside the pale moth orchids, frost rimed the glass as the brass dial dipped to forty; I bled the radiator valve until steam hissed through the fins.",
        "Later I walked over to the super cool orchid bench in the back aisle. The broken temperature dial looked really bad, so I worked on the heater until it felt cozy.",
        "Tropical moth orchids require sustained indoor air temperatures above fifty-five degrees Fahrenheit to prevent root shock during severe northern winter snaps.",
      ],
      correct: 0,
      hint: "Look for specific nouns ('misting aisle', 'brass thermostat needle', 'cast-iron radiator valve'), exact action verbs ('rimed', 'sag', 'bled', 'hissed'), and tactile/auditory detail.",
    },
    practice: {
      prompt: "In Scene 1, why is 'the glasshouse latch clanked shut' stronger narrative craft than 'the greenhouse door closed loudly'?",
      choices: [
        "Because adverbs ending in -ly are considered outdated grammar errors across realistic fiction.",
        "Because 'clanked' packs exact metal sound and weight into one vivid verb without extra clutter.",
        "Because 'glasshouse' contains older roots than 'greenhouse' and makes the scene sound historic.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each blurry draft sentence from a student narrative to the revision that delivers relevant descriptive and sensory precision.",
      pairs: [
        ["'The soup smelled good on the stove.'", "'Roasted garlic and toasted cumin drifted from the simmering copper pot.'"],
        ["'She walked across the noisy gym floor.'", "'Her canvas sneakers squeaked sharp arcs across the lacquered maple court.'"],
        ["'The old book felt rough in my hands.'", "'Frayed linen binding and brittle deckle-edged pages rasped against my thumbs.'"],
        ["'Rain hit the car window really hard.'", "'Wind-driven sleet rattled like gravel across the windshield glass.'"],
      ],
    },
    check: {
      prompt: "A writer trying to add sensory detail writes: 'The gigantic, huge, massive, colossal, enormous oak tree stood gracefully and majestically beside the tiny, little, miniature creek.' What craft principle does this sentence violate?",
      choices: [
        "Stories set in outdoor landscapes should rely strictly on smell and sound rather than visual scale.",
        "Sensory description belongs inside spoken character dialogue rather than third-person narrative lines.",
        "Precision relies on one exact noun and telling detail rather than stacking redundant adjectives.",
      ],
      correct: 2,
    },
    reteach:
      "When sustaining sensory craft across an entire story, inspect your middle and ending scenes—not just your opening paragraph—because writers often run out of descriptive fuel halfway through a draft. Underline three vague spots in Scene 2 or 3 (phrases like 'walked over', 'looked bad', 'felt okay'). Replace each vague verb with an exact action verb ('crept', 'sagged', 'hissed') and anchor the moment in two senses that matter to the scene's tension—never random adjectives, only telling details the character would actually notice right then.",
    transfer: {
      setting: "Outdoor adventure story",
      prompt: "Revise this blurry ending beat from a kayaking narrative so it sustains sensory precision: 'At the end of the trip, the river got calm and the sun went down nicely while we pulled the boat onto the dirt.'",
      choices: [
        "As current smoothed to dark glass by the gravel bar, amber dusk slid over the willows and our keel hissed onto wet shale.",
        "At the end of our really wonderful paddle trip, the very calm river looked super pretty under a nice sunset by the mud bank.",
        "Finally, our afternoon kayaking excursion concluded safely at 7:15 p.m. when both paddlers stepped onto the muddy riverbank.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which two-beat narrative excerpt sustains precise words, telling descriptive details, and purposeful sensory language across both beats?",
      choices: [
        "Smoke curled from the kiln vent, smelling faintly of damp stoneware and pine ash as I lifted the damper. Later I checked the nice mugs inside, picked my good favorite one, and walked home happy.",
        "The pottery studio contained an electric kiln, heavy wooden shelves, canvas aprons, buckets, and trimming tools. First we opened the warm brick door, next we checked the mugs, and finally we carried them out.",
        "Stoneware heat and pine ash drifted from the kiln vent as I eased back the damper. Inside the brick chamber, cobalt glaze still ticked softly across the ridged stoneware handle I had reshaped three times.",
      ],
      correct: 2,
      rubric: {
        what: "sustaining precise wording, relevant descriptive details, and purposeful sensory language across every scene of a narrative",
        notYet: "Relies on vague generalities ('nice', 'bad', 'went') or stacks redundant adjectives instead of exact nouns and verbs.",
        partly: "Includes vivid sensory craft in the opening scene while fading into generic wording in middle or closing scenes.",
        yes: "Maintains sharp, relevant sensory details and exact verbs consistently from opening beat through closing resolution.",
      },
    },
  },

  "ccss.writing.8.w.3e": {
    materials: "narrative-ending comparison cards (Abrupt Cutoff / Cliché Moral / Earned Reflective Close) and a vignette draft",
    stimulus:
      "Student Narrative Summary — Returning the Borrowed Compass\nEvents: Eighth-grader Tessa secretly borrowed her grandfather's brass surveyor compass for an orienteering field test after forgetting hers at home, cracked its beveled glass rim on a granite ledge, tried to hide the chip inside a velvet box, and finally confessed at his workbench after realizing the scratch bothered her more than his disappointment ever could. Rather than scolding her, Grandfather showed her an older dent on the brass casing from 1978 and handed her fine jeweler's polish.",
    teach:
      "A Grade 8 narrative conclusion must do two connected things: follow naturally from the specific events already narrated, AND reflect on what that experience came to mean for the narrator. Avoid the two most common ending traps—an abrupt plot stop ('Then we polished the compass and ate dinner') or a detached fortune-cookie slogan ('And that is why honesty is always the best policy'). Look how Tessa's story earns its close when the physical object—the dented brass compass—carries her new understanding of imperfection and trust.",
    guided: {
      prompt: "Based on Tessa's story summary, which concluding paragraph best follows from the narrated events and reflects on their meaning?",
      choices: [
        "Then Grandfather and I finished polishing the brass rim before Mom called us upstairs for baked ziti and garlic bread. The end.",
        "Honesty is truly the best policy for every middle-school student, and you should never borrow anyone's tools without asking first.",
        "Buffing the bevel beside his 1978 dent, I saw the compass wasn't meant for velvet—admitting the crack let me carry his trust honestly.",
      ],
      correct: 2,
      hint: "Choose the ending that stays anchored in the specific brass compass and 1978 dent while revealing what Tessa came to understand.",
    },
    practice: {
      prompt: "Why does ending Tessa's story with 'And that is why everyone should always tell the truth to their grandparents' feel weaker than an image-grounded reflective close?",
      choices: [
        "Because a generic moral preaches from outside the scene instead of letting Tessa's realization grow from the compass.",
        "Because realistic narrative endings are expected to avoid mentioning family ties or personal ethical growth altogether.",
        "Because a single closing sentence can never carry enough emotional weight to conclude a Grade 8 narrative vignette.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each candidate ending for a coming-of-age vignette by the concluding move it actually makes.",
      pairs: [
        ["Links a returning concrete image to the narrator's changed perspective", "Earned reflective conclusion"],
        ["Stops immediately after the final physical action with zero interior resonance", "Abrupt plot cutoff"],
        ["Addresses the reader directly with a generic proverb ('Never give up!')", "Tacked-on cliché moral"],
        ["Resolves the conflict magically with an unforeshadowed twist ('It was all a dream')", "Disconnected shortcut ending"],
      ],
    },
    check: {
      prompt: "Suppose a narrator spent an entire memoir struggling to learn American Sign Language phrases to welcome a deaf cousin at a summer reunion. Which closing line follows from and reflects on that exact journey?",
      choices: [
        "American Sign Language features complete visual grammar and regional syntax that linguists have documented thoroughly since the nineteenth century.",
        "When Eli smiled at my clumsy fingerspelling and slowed my wrist on 'cousin', I saw real welcome meant showing up ready to listen in his language.",
        "After the family picnic wrapped up, we loaded our overnight bags into the trunk, merged onto the highway, and pulled into our driveway by nine.",
      ],
      correct: 1,
    },
    reteach:
      "When drafting a reflective narrative ending, resist the urge to summarize the plot or deliver a sermon. Instead, try the 'Echo + Insight' technique: bring back one small, concrete detail from earlier in the story—the compass dent, the cello case, the chalk dust—and let the narrator observe how that same detail looks different *now* after everything that happened. When readers see the narrator's changed angle on a familiar image, the meaning lands naturally and memorably.",
    transfer: {
      setting: "Personal essay portfolio",
      prompt: "You wrote a personal narrative about restoring your neighbor's rusted backyard greenhouse over six chilly Saturdays, initially doing it only for service hours until you began tracking sprouting seedlings on your own. Which ending follows from and reflects on that arc?",
      choices: [
        "In conclusion, community service hours are a rewarding graduation goal that every eighth grader should complete early during spring semester.",
        "By Saturday six, all forty glass panes were caulked tight, the rusted door hinges were oiled, and my advisor signed off on my volunteer card.",
        "My service card had been full since week four, yet kneeling beside the misted trays on Saturday six, I saw duty had quietly turned into care.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which concluding excerpt best fulfills Grade 8 narrative closure by following directly from the narrated events and reflecting honestly on their significance?",
      choices: [
        "As the velvet curtain dropped, the auditorium cheered loudly, our cast bowed twice, and I hung my costume backstage before walking to the car.",
        "Folding my cue script after the missed entrance we improvised past, I saw stage fright hadn't vanished—yet a stumble no longer meant defeat.",
        "Therefore, middle-school theater builds priceless teamwork and bravery, so every student who feels shy on stage should audition next semester.",
      ],
      correct: 1,
      rubric: {
        what: "crafting a narrative conclusion that follows organically from the narrated events and reflects meaningfully on what the experience came to signify",
        notYet: "Cuts off abruptly after the last event, relies on a generic moral cliché, or introduces an unforeshadowed twist.",
        partly: "Connects logically to the closing event with a brief statement of learning that remains somewhat general.",
        yes: "Delivers an earned, image-grounded conclusion that grows directly from the story's events and articulates a nuanced personal reflection.",
      },
    },
  },

  // =========================================================================
  // PRODUCTION, REVISION, PUBLISHING & ROUTINE WRITING (4 skills — w.4 in Chunk 3)
  // =========================================================================

  "ccss.writing.8.w.4": {
    materials: "Task-Purpose-Audience (TPA) alignment matrix and three rain-garden communication briefs",
    stimulus:
      "Student Communication Task — Schoolyard Rain-Garden Project\nAudience A (City Stormwater Grant Committee): Needs cost-per-square-foot runoff data, maintenance budget, and formal proposal structure.\nAudience B (Incoming Sixth-Grade Eco-Club Members): Needs inviting, accessible orientation explaining how to plant native sedges and read soil-moisture probes.\nAudience C (Regional Science-Fair Judges): Needs hypothesis, controlled infiltration measurements, error analysis, and objective scientific register.",
    teach:
      "Clear, coherent writing never follows one rigid template—it adapts development, organization, and style deliberately to fit the exact task, purpose, and audience. Look at the rain-garden project: the same eighth-grade student writing about the exact same garden must build three completely different pieces. The grant committee expects budget headings, municipal runoff metrics, and formal persuasive precision; sixth-grade newcomers need clear step-by-step club guidance without intimidating jargon; science-fair judges expect controlled methodology, data analysis, and neutral scientific tone.",
    guided: {
      prompt: "Which opening sentence best fits the task, purpose, and audience for Audience A (the City Stormwater Grant Committee)?",
      choices: [
        "Hey sixth graders! Grab your work gloves after homeroom and help dig out our awesome new rain garden behind the gym!",
        "Converting 1,200 square feet of turf into a native rain garden will capture 14,000 gallons per storm at $640 over five years.",
        "Our controlled science hypothesis predicted sandy loam would absorb simulated rainfall faster than compacted clay across ten runs.",
      ],
      correct: 1,
      hint: "Match the opening to what grant reviewers evaluate: measurable stormwater impact, project scale, and realistic budget figures in formal style.",
    },
    practice: {
      prompt: "A student accidentally submits this paragraph to Audience B (incoming sixth-grade eco-club volunteers): 'Participants shall execute hydraulic-retention stratigraphy while auditing evapotranspiration baselines.' What adjustment aligns development and style to the real audience?",
      choices: [
        "Leave every formal hydrology phrase intact and attach four footnotes referencing university drainage studies.",
        "Remove every explanation of how rain gardens filter water and list only the snack rotation for club afternoons.",
        "Rewrite in clear, welcoming prose showing how gravel, sandy soil, and native grasses soak up roof runoff.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing piece about the rain-garden project to its aligned organization and stylistic profile.",
      pairs: [
        ["Grant proposal to municipal stormwater commissioners", "Problem-solution headings, budget table, formal persuasive tone"],
        ["Welcome handbook for new sixth-grade club members", "Numbered getting-started steps, defined terms, encouraging clarity"],
        ["Abstract for regional science-fair judges", "Hypothesis-method-results-conclusion arc, objective data register"],
        ["Reflective article for the school literary magazine", "Narrative scene openings, sensory detail, personal insight"],
      ],
    },
    check: {
      prompt: "While drafting the science-fair report for Audience C, a student inserts a passionate paragraph urging judges to vote for green city budgets in November. Why does this paragraph disrupt coherence for the task?",
      choices: [
        "A science-fair report centers on objective inquiry and data, so electoral campaigning clashes with the task.",
        "Regional science-fair judges enforce a hard page rule limiting student reports to two short summary paragraphs.",
        "Judges prefer persuasive civic commentary tucked strictly inside the equipment list rather than the analysis.",
      ],
      correct: 0,
    },
    reteach:
      "Before typing a single paragraph on any assignment, lock in your TPA compass in thirty seconds of planning: **Task** (What form am I producing—proposal, lab report, guide, editorial, narrative?), **Purpose** (Am I explaining, arguing, instructing, or reflecting?), and **Audience** (What does this reader already know, care about, and expect in tone and layout?). Whenever a draft feels unfocused or awkward, compare your paragraphs against those three coordinates—coherence snaps into place the moment development, organization, and style all point to the same TPA target.",
    transfer: {
      setting: "Community health campaign",
      prompt: "You must explain concussion-return protocols to two audiences: (1) parent coaches needing a clear sideline checklist, and (2) middle-school athletes reading a locker-room poster. Which choice reflects strong TPA alignment?",
      choices: [
        "Distribute the exact same twelve-page neurology journal article filled with dense clinical abbreviations to both groups.",
        "Write an emotional rhyming ballad for volunteer sideline coaches and a multi-page legal liability contract for the locker room.",
        "Give coaches a step-by-step medical return checklist, and give athletes a scannable poster highlighting warning signs.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which pairing demonstrates clear, coherent alignment among task, purpose, organization, and style for a Grade 8 writer?",
      choices: [
        "Task: Principal's proposal for an after-school robotics open lab; Organization: Need, safety supervision plan, equipment budget; Style: Formal, concise, evidence-backed.",
        "Task: Principal's proposal for an after-school robotics open lab; Organization: Chronological narrative about your favorite robot movie; Style: Casual slang and exclamation marks.",
        "Task: Step-by-step robotics safety card for seventh graders; Organization: Dense unheaded wall of text debating global manufacturing policy; Style: Abstract legal prose.",
      ],
      correct: 0,
      rubric: {
        what: "producing clear, coherent writing whose development, organization, and style purposefully match the task, purpose, and audience",
        notYet: "Uses a one-size-fits-all structure and tone regardless of who is reading or what the writing task requires.",
        partly: "Matches general topic and tone to the audience, with an organizational or stylistic mismatch in one section.",
        yes: "Tailors content depth, structural layout, and stylistic register precisely to the task, purpose, and intended audience.",
      },
    },
  },

  "ccss.writing.8.w.5": {
    materials: "revision-vs-editing checklist (Plan / Revise / Rewrite / Try a New Approach / Edit) and a two-draft oral-history log",
    stimulus:
      "Student Peer-Review Log — Neighborhood Oral History Profile (Mr. Kenji Sato, Watchmaker)\nDraft 1 Structure: Four paragraphs listing Mr. Sato's birth year, high school, street address, and five brand names of watches he repairs, ending with 'He is very nice.'\nPeer Feedback: \"Your audience for the neighborhood archive wants to understand why mechanical watch repair still matters today. Right now Draft 1 reads like a dry encyclopedia timeline—what if you tried a new approach opening inside his ticking workshop?\"\nDraft 2 Revision Plan: Open on a 1954 pocket watch ticking back to life under Mr. Sato's loupe; reorganize around two thematic lenses—craft preservation and neighborhood memory—before final copy-editing.",
    teach:
      "At Grade 8, strengthening writing means knowing the difference between surface editing (fixing commas and spelling) and genuine revision—including stepping back to rewrite or try a brand-new approach when a draft misses its purpose and audience. Look at the oral-history log: Draft 1 had few spelling mistakes, yet fixing commas would never save a dry biographical list written for a human-interest neighborhood archive. By listening to peer feedback, rethinking the opening angle, and reorganizing around theme rather than bare chronology, the writer transforms the piece before polishing sentence mechanics at the end.",
    guided: {
      prompt: "In the oral-history review log, why does switching from a chronological fact list to a scene-anchored thematic profile represent true Grade 8 revision rather than surface editing?",
      choices: [
        "It rethinks the opening angle and structure so the draft fits its archive purpose and audience.",
        "It corrects two misspelled neighborhood street names and inserts one missing comma in sentence three.",
        "It enlarges the document typeface and adds decorative page borders without changing any paragraphs.",
      ],
      correct: 0,
      hint: "Separate big-picture structural choices (angle, focus, organization for audience) from final line-level mechanics.",
    },
    practice: {
      prompt: "After a teacher notes that your persuasive essay on school lunch gardens buries its strongest local cost data inside paragraph four and never explains why the school board should care, which revision step addresses the feedback first?",
      choices: [
        "Run spell-check twice across all pages and swap three common verbs for longer synonyms in paragraph one.",
        "Reorganize the outline so local cost data leads an early reason tied to board priorities, then adjust transitions.",
        "Cut the local cost figures completely from paragraph four so the lower half of the essay feels much lighter.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each writer action during the Grade 8 writing process to the exact stage it belongs to.",
      pairs: [
        ["Mapping purpose, audience expectations, and core categories before drafting", "Planning"],
        ["Cutting a tangential anecdote and reordering paragraphs for stronger focus", "Revising"],
        ["Scrapping a stiff timeline opening to rebuild around a central scene", "Trying a new approach"],
        ["Correcting comma placement, verb shifts, and homophone spellings on the final pass", "Editing"],
      ],
    },
    check: {
      prompt: "A classmate asks for peer feedback on an argument draft. Which peer comment best helps the writer strengthen purpose and audience alignment rather than offering vague praise?",
      choices: [
        "Great essay overall—I enjoyed reading every paragraph and thought your tutoring topic sounded very interesting!",
        "You misspelled 'separate' inside line six, so once you fix that typo your whole draft is completely finished.",
        "Your claim is clear, yet parents will ask who staffs tutoring—adding a brief staffing section would answer them.",
      ],
      correct: 2,
    },
    reteach:
      "Avoid the classic proofreading trap of polishing sentences you actually need to cut or reorganize. Work from the outside in across three clear layers: Layer 1 (Architecture & Approach)—does the whole angle fit your purpose and audience, or should you try a fresher structure? Layer 2 (Development & Coherence)—are claims, scenes, or explanations fully supported and ordered logically? Layer 3 (Editing)—only after the structure stands solid do you tune verb shifts, punctuation, and spelling. Peer and adult readers help most at Layers 1 and 2.",
    transfer: {
      setting: "School literary magazine edit",
      prompt: "A writer submits an informative essay on historic neon signs written as a dull list of bulb chemicals, and the magazine editor notes readers want to know why neighborhoods fight to preserve vintage signs. Which move applies W.8.5 effectively?",
      choices: [
        "Try a new angle framing glass-bending craft inside neighborhood landmark preservation, then edit prose for flow.",
        "Leave the chemical table untouched and sprinkle three exclamation points through the closing to raise energy.",
        "Sort the bulb chemical names into neat alphabetical order and send the exact same structure back to the editor.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which revision sequence best demonstrates a Grade 8 writer using planning, peer feedback, global revision, and final editing effectively?",
      choices: [
        "Draft straight through without notes, run spell-check immediately, skip peer questions about missing proof, and submit the first version.",
        "Plan around audience questions, start drafting, polish every comma on page one before writing page two, and submit without rereading.",
        "Plan for audience, finish a full draft, use peer feedback to reorganize weak sections or try a new angle, then run a conventions edit.",
      ],
      correct: 2,
      rubric: {
        what: "developing and strengthening writing through purposeful planning, global revision, trying a new approach when needed, and focused editing for purpose and audience",
        notYet: "Limits revision to fixing surface typos or makes minimal edits that leave purpose and audience gaps unresolved.",
        partly: "Applies helpful peer or adult edits to individual sentences while hesitating to restructure weak sections or rethink an ineffective angle.",
        yes: "Uses planning, substantive global revision, willingness to try a new approach, and disciplined final editing to sharpen purpose and audience impact.",
      },
    },
  },

  "ccss.writing.8.w.6": {
    materials: "digital-publishing layout guide (Anchor Headings, Embedded Tables/Charts, Suggestion Mode, Version History) and a collaborative magazine brief",
    stimulus:
      "Student Digital Publication Brief — Interactive Guide to Local Pollinator Corridors\nGoal: Three eighth-grade co-authors are publishing an online guide on the school journalism site explaining how street-side native plantings connect fragmented park habitats.\nPlanned Digital Features:\n(1) Clickable table of contents linking three parallel sections: Native Plant Matrix, Seasonal Bloom Timeline, and Neighborhood Site Map.\n(2) Embedded sortable chart pairing native plant species with bloom months and bee/butterfly visitors.\n(3) Shared cloud document using suggestion mode, tagged margin questions, and named version snapshots during co-authoring.",
    teach:
      "Using technology to publish in Grade 8 is far more than typing a paper into a word processor—it means using digital architecture to make relationships among ideas *visibly clear* and collaborating cleanly with peers. Look at the pollinator-corridor guide: clickable section headings mirror the conceptual hierarchy, a sortable species-by-season table lets readers compare bloom overlaps immediately without wading through walls of text, and shared cloud tools (suggestion mode, targeted comment threads, and version history) let three co-authors merge revisions transparently without overwriting one another's work.",
    guided: {
      prompt: "In the digital pollinator guide, how does embedding a sortable table pairing plant species with bloom months and pollinator visitors fulfill Grade 8 digital-publishing standards?",
      choices: [
        "It eliminates the need for any written science explanation or cited botany references on the webpage.",
        "It fills empty screen space with bright animated graphics so school visitors click additional tabs.",
        "It displays multi-factor links among plants, seasons, and pollinators cleanly for instant comparison.",
      ],
      correct: 2,
      hint: "Focus on how digital tables and linked layouts display relationships between data points more efficiently than dense prose alone.",
    },
    practice: {
      prompt: "While co-authoring the online guide in a shared document, Maya notices an outdated statistic in Devon's section on milkweed corridors. Which collaborative digital practice protects teamwork and document accuracy?",
      choices: [
        "Use suggestion mode to propose the updated figure with a source link in a margin comment tagging Devon.",
        "Delete Devon's whole paragraph silently overnight without leaving an explanation or checking his notes.",
        "Email an offline attachment named 'FINAL_v2.docx' so teammates end up editing separate conflicting files.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each digital publishing or collaboration tool to the exact writing-and-communication problem it solves.",
      pairs: [
        ["Clickable anchor headings linked from an opening summary", "Lets readers navigate hierarchical relationships across sections"],
        ["Embedded side-by-side comparison table with clear headers", "Displays cross-category patterns efficiently without clutter"],
        ["Suggestion mode and resolved comment threads", "Tracks collaborative feedback transparently without erasing drafts"],
        ["Named version history snapshots", "Preserves earlier drafts so co-authors can safely test structural rewrites"],
      ],
    },
    check: {
      prompt: "A team pastes four uncaptioned links and three mismatched neon fonts into their online guide, burying their main map below ten paragraphs of unformatted text. Why does this digital layout undercut publication quality?",
      choices: [
        "Because web articles should drop section headings entirely and stick to plain single-block paragraphs.",
        "Because visual clutter, broken hierarchy, and unlabeled links hide how the ideas actually connect.",
        "Because digital guides succeed only when every technical word links outward to an online encyclopedia.",
      ],
      correct: 1,
    },
    reteach:
      "When moving a draft from private notes to digital publication, think like an information designer and a responsible teammate. First, ask which structural tools reveal how your ideas connect—clear H2/H3 heading levels, concise callout boxes, captioned comparison tables, or purposeful hyperlinks to primary sources. Second, collaborate cleanly inside one shared workspace using suggestion mode, polite specific comments, and clear version milestones so every contributor's voice stays coherent on the finished page.",
    transfer: {
      setting: "District civics web showcase",
      prompt: "Two classmates are publishing a digital explainer comparing three local watershed cleanups from 2019, 2022, and 2025. Which publishing design best displays the relationships among their evidence and supports clean collaboration?",
      choices: [
        "Build two unshared slide decks with clashing color themes and attach raw uncaptioned spreadsheets at the end.",
        "Paste all three cleanup years into one unbroken 900-word block of prose without headings, hyperlinks, or charts.",
        "Co-edit in one shared doc with suggestion mode, add parallel year headings, and embed a labeled trend chart.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which publishing workflow best demonstrates Grade 8 mastery of using technology to display idea connections and collaborate effectively?",
      choices: [
        "Draft alone in separate offline files until midnight, paste sections together with mismatched headings, and skip captions or source links.",
        "Co-author in a shared workspace using comments and version checkpoints, publishing with clear headings, source links, and a captioned chart.",
        "Decorate an unrevised rough draft with animated page banners, five unrelated clip-art icons, and raw unlabeled web URLs inside sentences.",
      ],
      correct: 1,
      rubric: {
        what: "using digital tools to produce and publish writing that clearly displays relationships among ideas while collaborating productively with peers",
        notYet: "Publishes flat walls of text or cluttered layouts with unlabeled links, or edits over collaborators' work without transparent feedback.",
        partly: "Uses basic digital formatting and shared comments cleanly, with visuals or hyperlinks only loosely connected to core relationships.",
        yes: "Leverages structured digital layouts, captioned charts or links, and transparent collaborative workflows to illuminate conceptual connections.",
      },
    },
  },

  "ccss.writing.8.w.10": {
    materials: "disciplinary writing-schedule planner (Extended Multi-Week Project vs. Short Single-Sitting Piece) and three Grade 8 assignment briefs",
    stimulus:
      "Student Semester Writing Planner — Owning Extended and Short-Sitting Tasks\nTask 1 (History — 3 Weeks): Six-page primary-source research paper on the 1913 regional rail strike; requires library inquiry, thesis drafting, peer workshop, and two revision rounds.\nTask 2 (Science — Single Class Sitting): Concise two-paragraph claim-evidence-reasoning synthesis interpreting today's pendulum-length data table.\nTask 3 (English — Two Days): Structured literary response comparing unreliable narration across two short-story excerpts.",
    teach:
      "In Grade 8, writing routinely across subjects means owning your schedule end to end—calibrating your planning, scope, and revision depth to fit the actual time frame rather than treating every task the same way. A three-week history research paper demands backward milestones (inquiry, source notes, outline, full draft, global revision, citation check) so you leave real room for reflection. By contrast, a single-sitting science synthesis succeeds through calm, disciplined scoping: spend a few focused minutes reading the data table, map your claim and two key measurements, draft clearly, and save the final few minutes for a precision check.",
    guided: {
      prompt: "Comparing Task 1 (three-week history paper) and Task 2 (single-sitting science synthesis), how should an eighth grader adapt their writing workflow across those two time frames?",
      choices: [
        "Run the exact same ten-step multi-draft workflow on both pieces even when the short science synthesis stops halfway.",
        "Schedule phased research and revision milestones for Task 1, while sizing a concise plan-draft-check loop for Task 2.",
        "Skip outlining altogether on both pieces so every class minute goes directly into typing continuous prose paragraphs.",
      ],
      correct: 1,
      hint: "Notice how owning your schedule means matching the number of planning and revision passes to the length and demands of each task.",
    },
    practice: {
      prompt: "When mapping a realistic three-week schedule for Task 1 (the 1913 rail-strike research paper), which milestone sequence protects genuine time for reflection and structural revision?",
      choices: [
        "Days 1–18: collect unorganized website links; Day 19: draft all six pages overnight; Day 20: submit without rereading.",
        "Week 1: polish final margin widths and bibliography spacing; Week 2: write closing; Week 3: inspect primary sources.",
        "Week 1: gather cited primary notes; Week 2: outline and draft fully; Week 3: peer conference, revise, and edit citations.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Grade 8 discipline-specific writing task to the planning and revision cadence that fits its time frame and purpose.",
      pairs: [
        ["Single-sitting science lab data synthesis", "Brief data scan, concise CER outline, focused draft, quick clarity check"],
        ["Three-week social studies primary-source paper", "Phased source inquiry, structured outline, full draft, multi-pass revision"],
        ["Two-day English comparative response", "Day 1 textual annotation and draft; Day 2 fresh-eyes revision and quote check"],
        ["Ongoing weekly civics reflection journal", "Short routine entries building raw observations for later extended essays"],
      ],
    },
    check: {
      prompt: "During a two-day literary response (Task 3), a student finishes a complete rough draft on Day 1 with ten minutes left in class. What is the strongest way to use Day 2 before submitting?",
      choices: [
        "Reread Day 1 with fresh eyes to verify quotes support the claim, tighten transitions, and polish conventions.",
        "Discard the entire Day 1 draft and pick two unrelated stories so Day 2 involves more typing from scratch.",
        "Hand in the rough Day 1 draft immediately at the opening bell and leave Day 2's revision time completely unused.",
      ],
      correct: 0,
    },
    reteach:
      "Owning your writing schedule starts the moment an assignment lands on your desk. Check three facts first: the discipline (science, history, ELA, civics), the scope, and the time frame. For an extended project, work backward from the due date so drafting finishes *before* the final stretch—leaving calm space to step away, reflect, and revise deeply. For a single-sitting piece, never panic and never skip planning: a three-bullet scratch outline keeps your focus steady and guarantees you reserve closing minutes to verify evidence and clarity.",
    transfer: {
      setting: "Interdisciplinary project week",
      prompt: "This week you owe a single-sitting geography map analysis on Tuesday AND a two-week engineering design report due twelve days later. How do you manage both writing tasks reliably?",
      choices: [
        "Spend Tuesday morning researching the engineering report and turn in the geography map analysis unfinished without label checks.",
        "Ignore the engineering design report until the evening before Day 12 so your attention stays on only one subject per week.",
        "Finish Tuesday's geography analysis with a crisp plan-draft-check pass, and pace engineering research and revision across Days 1–12.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which self-management habit best demonstrates Grade 8 mastery of routine writing across extended and shorter time frames?",
      choices: [
        "Calibrating planning, scope, and revision depth to each task—phasing multi-week projects while keeping single-sitting checks focused.",
        "Drafting every disciplinary assignment from memory in one sitting whether it is a brief science response or a six-page history paper.",
        "Devoting 90% of every writing window to formatting page covers and fonts while squeezing drafting and editing into the last minutes.",
      ],
      correct: 0,
      rubric: {
        what: "planning, sustaining, and completing routine writing across both extended multi-pass projects and shorter single-sitting discipline-specific tasks",
        notYet: "Starts drafts without calibrating scope to the time frame, postpones extended work until the deadline, or skips checking short responses.",
        partly: "Completes shorter single-sitting tasks smoothly while struggling to pace research and revision milestones on multi-week projects.",
        yes: "Owns writing schedules independently across subjects, pacing multi-week research/revision cycles and disciplined single-sitting responses reliably.",
      },
    },
  },

  // =========================================================================
  // RESEARCH & TEXT-BASED EVIDENCE (5 skills)
  // =========================================================================

  "ccss.writing.8.w.7": {
    materials: "inquiry-question narrowing ladder (Broad -> Focused -> Follow-Up Avenues), multi-source synthesis log, and a student inquiry journal",
    stimulus:
      "Student Inquiry Journal — Permeable Pavements and Urban Flooding\nInitial Broad Topic: 'Flooding in cities'\nSelf-Generated Focused Question: 'How effectively do permeable asphalt and interlocking concrete pavers reduce storm-drain flooding on residential streets in mid-sized Great Lakes cities?'\nSources Consulted: (1) Municipal Public Works Stormwater Report (Grand Rapids, 2024), (2) Civil Engineering Cold-Climate Maintenance Study, (3) Local Neighborhood Association Drainage Survey.\nEmerging Finding: Permeable pavers absorbed 78% of moderate spring storms, yet clogged with winter road sand within three years unless vacuum-swept twice annually.",
    teach:
      "Grade 8 research begins with ownership: posing a sharp, focused question yourself instead of copying an encyclopedia headline like 'Flooding in cities'. A strong inquiry question is specific enough to investigate across several complementary sources—engineering studies, municipal reports, and local surveys—yet open enough that evidence reveals surprises. Even better, real research does not end at one answer: notice how the winter-sand clogging finding immediately surfaces rich, focused follow-up questions ('What annual vacuum-sweeping budget do cold-climate cities need?' or 'Do salt alternatives prevent pore clogging?') that open multiple avenues of exploration.",
    guided: {
      prompt: "Why is the student's revised question ('How effectively do permeable asphalt and interlocking concrete pavers reduce storm-drain flooding on residential streets in mid-sized Great Lakes cities?') much stronger than 'Flooding in cities'?",
      choices: [
        "It narrows materials, street setting, and climate so multiple sources can be compared directly.",
        "It can be settled with a single yes-or-no lookup without consulting engineering or city data.",
        "It omits concrete surface materials so the researcher can broaden into deserts or ocean tides.",
      ],
      correct: 0,
      hint: "Check how specific variables—pavement types, residential streets, mid-sized Great Lakes cities—make the question researchable across sources.",
    },
    practice: {
      prompt: "Look at the emerging finding in the inquiry journal: permeable pavers absorb 78% of moderate storms but clog with winter sand unless vacuum-swept twice a year. Which follow-up question best extends this inquiry along a focused new avenue?",
      choices: [
        "Which ancient Roman governor supervised construction of the earliest cobblestone military highway?",
        "How do twice-yearly vacuum-sweeping costs compare with storm-drain flood repairs over ten years?",
        "Why do cold continental air masses produce heavy lake-effect snowstorms during January rather than July?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each candidate research question about urban infrastructure by whether it is Too Broad, Too Narrow (Single Fact), or Focused & Researchable.",
      pairs: [
        ["'Tell me everything about weather and sidewalks.'", "Too broad to investigate cleanly"],
        ["'How many inches of rain fell in Toledo on April 4, 2024?'", "Too narrow (single lookup fact)"],
        ["'How do bioswales compare with permeable pavers for filtering heavy-metal runoff along school bus loops?'", "Focused and researchable across sources"],
        ["'Which cold-climate de-icing methods preserve porous pavement drainage over a ten-year cycle?'", "Focused and researchable across sources"],
      ],
    },
    check: {
      prompt: "Why does the student's inquiry journal pair a municipal public-works report, a civil-engineering maintenance study, and a neighborhood drainage survey rather than relying on one single website?",
      choices: [
        "Because Grade 8 research rubrics score bibliographies strictly by counting how many long URLs appear.",
        "Because informal neighborhood polls always outweigh engineering test data in municipal infrastructure reviews.",
        "Because varied source types cross-check technical performance against maintenance limits and resident impact.",
      ],
      correct: 2,
    },
    reteach:
      "Shape your own research question using the 'Goldilocks Lens'. If a question yields ten million unfocused hits ('urban flooding'), narrow it by naming a concrete mechanism, group, or place. If it can be answered in five seconds by one lookup ('When was asphalt patented?'), open it up with 'How', 'Why', or 'To what extent' so you must weigh multiple sources. Finally, keep a 'Next Questions' box in your notes—whenever a source reveals a trade-off, bottleneck, or surprise, turn that gap into two sharp follow-up questions.",
    transfer: {
      setting: "Community science fair",
      prompt: "A student starts with the broad topic 'school cafeterias and food waste' and discovers from two district reports that recess scheduled *after* lunch produces 24% more uneaten fruit than recess scheduled *before* lunch. Which self-generated follow-up question opens a focused new avenue of exploration?",
      choices: [
        "How does scheduling recess before lunch affect plate waste and afternoon class transitions across grades?",
        "Which tropical fruit trees grow wild across equatorial rainforests in South America and Southeast Asia?",
        "How many crates of local orchard apples did our county school district purchase during October last year?",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which inquiry log excerpt best demonstrates Grade 8 mastery of posing a focused self-generated question, consulting multiple sources, and generating related follow-up questions?",
      choices: [
        "Question: 'What are city trees?' Sources: One general encyclopedia entry copied verbatim. Next question: 'How tall is the tallest redwood tree ever measured in California?'",
        "Question: 'Why do students like park shade?' Sources: Casual chats with two close classmates at lunch. Next question: 'Which neighborhood playground installed the newest metal swings?'",
        "Question: 'How do native street trees survive winter road salt?' Sources: City forestry data, soil-salinity study, and arborist interview. Next: 'Do raised curbs outperform gravel trenches?'",
      ],
      correct: 2,
      rubric: {
        what: "conducting a short research project around a focused self-generated question using multiple sources and surfacing related follow-up questions",
        notYet: "Uses an overly broad or single-fact question, relies on one source, and generates no relevant follow-up avenues.",
        partly: "Poses a clear research question backed by two or three sources, with follow-up questions that remain vague or tangential.",
        yes: "Generates a sharp, focused inquiry question, synthesizes multiple complementary sources, and formulates targeted follow-up questions that extend exploration.",
      },
    },
  },

  "ccss.writing.8.w.8": {
    materials: "research-pipeline checklist (Search Terms -> Credibility Audit -> Quote/Paraphrase Integrity -> Standard Citation) and research note cards",
    stimulus:
      "Student Research Note Card — Lithium-Ion Battery Recycling\nOriginal Source Excerpt (Dr. Elena Kovacs, National Materials Recovery Institute, 2025, p. 14): \"Hydrometallurgical leaching recovers up to 95% of battery-grade cobalt and nickel at lower furnace temperatures than traditional smelting, sharply reducing facility emissions.\"\nCandidate Search Queries:\n(Q1) 'batteries trash stuff'\n(Q2) '\"lithium-ion battery recycling\" hydrometallurgical recovery rate site:.gov OR site:.edu'\nCandidate Paraphrase A: 'Hydrometallurgical leaching gets back up to 95% of battery-grade cobalt and nickel at lower furnace temperatures than old smelting, sharply cutting facility emissions.' (No citation)\nCandidate Paraphrase B: 'According to Kovacs, liquid chemical extraction can reclaim roughly 95% of reusable cobalt and nickel while running cooler and emitting less pollution than conventional smelting (14).'",
    teach:
      "Running a clean, cited Grade 8 research pipeline requires precision at every handoff from search bar to bibliography. First, craft targeted search terms using exact phrases and domain filters (like Q2 rather than vague Q1) to surface accurate, authoritative print and digital sources. Second, verify each source's authority, date, and independence before taking notes. Third, move ideas into your prose cleanly—either inside exact quotation marks or as a genuine paraphrase written in your own sentence structure with credit—never 'patchwriting' like Paraphrase A, which merely swaps three synonyms and omits the citation.",
    guided: {
      prompt: "Why does Candidate Paraphrase A count as plagiarism ('patchwriting') even though the writer swapped a few words from Dr. Kovacs's sentence?",
      choices: [
        "Because scientific research essays forbid paraphrasing and allow only verbatim quotations in every section.",
        "Because Candidate Paraphrase A trims two technical syllables from Dr. Kovacs's original published sentence.",
        "Because it keeps the source's sentence structure and exact phrases while omitting any credit to Dr. Kovacs.",
      ],
      correct: 2,
      hint: "Check both structural copying and whether the writer credited Dr. Kovacs at all.",
    },
    practice: {
      prompt: "Compare Candidate Search Query Q1 ('batteries trash stuff') with Q2 ('\"lithium-ion battery recycling\" hydrometallurgical recovery rate site:.gov OR site:.edu'). What advantage does Q2 give a Grade 8 researcher?",
      choices: [
        "Quoted phrases, exact keywords, and .gov/.edu filters target authoritative studies while screening out ads.",
        "Longer search strings automatically guarantee that every returned webpage contains unbiased, peer-reviewed data.",
        "Placing quotation marks around keywords restricts digital search engines strictly to books printed before 2000.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each step in the research pipeline to the practice that protects accuracy, credibility, and academic integrity.",
      pairs: [
        ["Refining search terms with quoted key phrases and domain terms", "Effective digital search strategy"],
        ["Checking author credentials, publication date, and funding disclosures", "Assessing source credibility and accuracy"],
        ["Restating a finding in fresh syntax plus author-page credit", "Ethical paraphrasing without plagiarism"],
        ["Listing author, title, publisher, year, and URL in consistent MLA order", "Following a standard citation format"],
      ],
    },
    check: {
      prompt: "Which MLA-style Works Cited entry follows standard citation formatting consistently for Dr. Kovacs's 2025 report?",
      choices: [
        "Dr. Elena Kovacs, online article about hydrometallurgical battery recycling, posted in 2025, found on Google Search.",
        "Kovacs, Elena. \"Advances in Hydrometallurgical Battery Recovery.\" National Materials Recovery Institute, 2025, nmri.gov/reports/battery-2025.",
        "National Materials Recovery Institute, page 14, \"Hydrometallurgical leaching recovers up to 95% of cobalt and nickel.\"",
      ],
      correct: 1,
    },
    reteach:
      "Prevent accidental plagiarism at the note-taking stage rather than trying to untangle it the night a paper is due. Keep three strict columns on every note card: (1) Exact Citation Details (author, title, publisher, year, page/URL), (2) Verbatim Words in Quotation Marks (only short, punchy phrasing worth quoting directly), and (3) Closed-Book Paraphrase—close the source tab, explain the concept in your own fresh phrasing and syntax, then reopen the source to verify factual accuracy and add your in-text credit.",
    transfer: {
      setting: "Social studies exhibition board",
      prompt: "While researching historical streetcar networks, you find two sites: (Site X) a university urban-history archive citing 1920 city transit ledgers, and (Site Y) an undated hobby blog with broken links and no author listed. How do you bring a key 1920 ridership figure onto your board cleanly?",
      choices: [
        "Copy Site Y's entire paragraph straight onto the board without quotation marks because casual blogs are informal.",
        "Blend 1920 numbers from Site X and Site Y together without naming either source so the board looks uncluttered.",
        "Verify the 1920 ledger figure in Site X, paraphrase or quote it accurately, and add an in-text and full citation.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which student note-to-draft pipeline demonstrates full Grade 8 mastery of search precision, credibility evaluation, plagiarism-free integration, and standard citation?",
      choices: [
        "Searches 'clean water', copies three sentences from the top sponsored commercial blog, swaps two adjectives, and pastes the homepage URL below.",
        "Refines domain search terms, vets a 2025 university study, embeds a quote or fresh paraphrase with author-page credit, and formats a Works Cited entry.",
        "Queries a school database, picks a credible 2025 water study, rewrites the finding accurately in fresh prose, and omits citations since no quote appears.",
      ],
      correct: 1,
      rubric: {
        what: "executing a clean research pipeline: targeted search terms, credibility/accuracy evaluation, plagiarism-free quoting or paraphrasing, and standard citations",
        notYet: "Relies on vague searches, accepts unvetted sources, patchwrites without credit, or omits standard citation elements.",
        partly: "Locates credible sources and cites direct quotations accurately while leaving paraphrases uncited or bibliography formatting inconsistent.",
        yes: "Refines search terms skillfully, vets source authority and accuracy, quotes or paraphrases cleanly without plagiarism, and formats standard citations accurately.",
      },
    },
  },

  "ccss.writing.8.w.9": {
    materials: "claim-evidence-analysis anchor chart (Claim -> Embedded Textual Proof -> Analytical Warrant) and a literary/informational evidence draft",
    stimulus:
      "Student Analytical Paragraph Draft — Theme in 'The Lighthouse Keeper's Ledger'\nSource Excerpt (from the story): \"Every Tuesday at low tide, Mara logged not only the kerosene gallons burned, but the exact feather count of storm-grounded terns she released from the lantern gallery—entries the harbor inspector called 'unnecessary sentiment,' though Mara underlined each tally in red ink.\"\nStudent Draft: \"In 'The Lighthouse Keeper's Ledger,' Mara treats careful record-keeping as an act of quiet moral stewardship rather than mere rule-following. Even after the harbor inspector dismisses her bird tallies as 'unnecessary sentiment,' Mara deliberately underlines each entry 'in red ink'—visually placing the rescued terns on equal footing with official fuel logs.\"",
    teach:
      "Drawing textual evidence in Grade 8 means letting the text itself prove your analytical, reflective, or research claim—rather than making a broad assertion and dropping an unexplained three-line quote next to it. Look closely at the student paragraph: the writer embeds two razor-sharp short quotations ('unnecessary sentiment' and 'in red ink') seamlessly into their own syntax, then immediately unpacks *how* that red-ink underlining proves Mara values living stewardship as highly as official machinery.",
    guided: {
      prompt: "What makes the student's use of textual evidence in the lighthouse paragraph especially effective?",
      choices: [
        "It reprints an entire lengthy page of the story untouched so readers can infer Mara's theme independently.",
        "It weaves concise exact quotes into the claim and explains how those lines prove Mara's values.",
        "It recaps the coastal plot briskly while avoiding quoting or citing specific wording from the excerpt.",
      ],
      correct: 1,
      hint: "Look at how brief the embedded quotes are and what the second half of the sentence after the dash does with them.",
    },
    practice: {
      prompt: "A classmate writes an informational analysis claim: 'The 1936 Dust Bowl report shows that deep-plowing native prairie grass accelerated topsoil loss.' Which evidence sentence best backs that claim using precise textual proof and analysis?",
      choices: [
        "Severe dust storms during the 1930s frightened plains families and buried barns, farm tractors, and porch steps under drifts of dark silt.",
        "The federal report mentions native prairie grass and farming repeatedly, proving that deep plowing triggered widespread problems across farms.",
        "The report notes steel plows 'severed six-foot root mats of buffalo grass,' showing why winds lifted exposed soil once that net vanished.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each evidence-integration move in a Grade 8 analytical draft to its craft quality.",
      pairs: [
        ["Embedding a three-word quotation inside your own sentence and explaining its impact", "Seamless, analyzed textual proof"],
        ["Dropping a standalone unintroduced quote between two sentences with no commentary", "Unanchored 'quote bomb'"],
        ["Citing a specific line or statistic that directly verifies the exact claim stated", "Targeted, relevant evidence"],
        ["Making a sweeping claim about character motives with zero reference to the text", "Unsupported assertion"],
      ],
    },
    check: {
      prompt: "Suppose a student wants to reflect on how an author builds tension in an informational essay about deep-cave mapping. Which evidence choice anchors that reflection directly in the text?",
      choices: [
        "The author builds suspense by pairing a 'single headlamp beam' against 'four hundred yards of unmapped siphon.'",
        "I personally find narrow underground caves frightening and would never volunteer to crawl through flooded stone.",
        "The narrative essay on deep-cave mapping flowed cleanly and kept me eager to read from start to finish.",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Claim -> Precision Quote -> Warrant' blueprint whenever you write about a literary or informational text. First, state a specific analytical claim. Second, pull only the *exact* words, detail, or line that carries the proof—a targeted four-to-ten-word phrase embedded smoothly inside your own grammar usually hits harder than a huge block quote. Third, add a warrant sentence answering 'So what? How do these exact words prove my claim?' Without the warrant, evidence sits mute; with it, the evidence argues for you.",
    transfer: {
      setting: "History document-based essay",
      prompt: "In an essay analyzing a 1848 Seneca Falls convention letter, you claim the author appeals to shared constitutional ideals to win over hesitant readers. Which sentence anchors that claim in textual evidence?",
      choices: [
        "The 1848 convention letter drew on famous themes from American history so New York readers would consider its message thoughtfully.",
        "Many nineteenth-century historians recognize the Seneca Falls gathering as a landmark turning point in American constitutional debate.",
        "Echoing 'inalienable rights' and measuring laws against 'the nation's founding premise,' the author frames reform as fulfilling shared ideals.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which analytical response best demonstrates drawing targeted evidence from a text to prove a claim clearly?",
      choices: [
        "Though colleagues called Marie Tharp's ridge map 'mere conjecture,' she 're-plotted six sonar profiles by hand' until overlapping quakes verified the rift—proving quiet rigor.",
        "In the biography of oceanographer Marie Tharp, she was a determined scientist who kept working even when skeptics doubted her Atlantic maps, teaching readers to persevere.",
        "\"Marie Tharp worked at Lamont Geological Observatory in 1952.\" This standalone quotation from the biography shows she was an American mapmaker working in New York.",
      ],
      correct: 0,
      rubric: {
        what: "drawing accurate, well-selected textual evidence from literary or informational texts and analyzing how it substantiates a claim",
        notYet: "Makes unsupported assertions, relies on vague plot summary, or inserts unintroduced quotes without analytical commentary.",
        partly: "Cites relevant textual details accurately while offering only brief or repetitive explanation of how the evidence proves the claim.",
        yes: "Embeds precise literary or informational evidence seamlessly and delivers clear analysis proving exactly how the text supports the claim.",
      },
    },
  },

  "ccss.writing.8.w.9a": {
    materials: "myth-to-modern comparison matrix (Archetype / Plot Pattern / Theme -> How Rendered New) and a paired literary excerpt",
    stimulus:
      "Paired Literary Excerpts — Traditional Myth and Modern Fiction\nTraditional Source (Daedalus and Icarus): Master inventor Daedalus crafts wings of feathers and wax to escape King Minos's island labyrinth, warning his son Icarus not to fly too low toward ocean spray or too high toward the melting sun; exhilarated by flight, Icarus climbs too high and falls.\nModern Fiction Excerpt ('The Glass Labyrinth'): \"Chief engineer Nadia built the solar-sail skiff to carry her daughter Lin past the orbital mining blockade. 'Keep the titanium foil angled twenty degrees off the flare stream,' Nadia ordered over comms. Yet when Lin saw the outer supply drones stalling in darkness, she tilted the wing straight into the blinding solar flare—not for thrill, but to bounce enough reflected charge back to restart the stranded fleet before her own sail blistered.\"",
    teach:
      "Applying Grade 8 literature reading standards in your writing (W.8.9a / RL.8.9) means doing more than spotting an Easter egg—it means analyzing *how* a modern story draws on traditional themes, event patterns, or character types AND explaining with textual evidence how the modern author renders that older material new. Compare 'The Glass Labyrinth' with the Icarus myth: both feature an inventor-parent crafting flight gear to escape confinement, a strict altitude/angle warning, and a child defying the warning toward solar heat. Yet the modern author transforms the core motive and theme—replacing Icarus's reckless pride with Lin's deliberate self-sacrifice to rescue stranded crews.",
    guided: {
      prompt: "In an analytical paragraph comparing 'The Glass Labyrinth' to the Daedalus and Icarus myth, which claim best captures both what the modern story borrows AND how it renders the myth new?",
      choices: [
        "Mirroring the inventor-parent escape craft and solar warning, 'The Glass Labyrinth' recasts Icarus's reckless pride as Lin's rescue sacrifice.",
        "'The Glass Labyrinth' duplicates the Daedalus and Icarus myth unchanged because both excerpts unfold around orbital mines and titanium sails.",
        "'The Glass Labyrinth' shares zero structural ties with Greek myth because Nadia works as an orbital engineer and Lin is a teenage daughter.",
      ],
      correct: 0,
      hint: "Strong RL.8.9/W.8.9a writing identifies the shared pattern first, then pinpoints the exact twist that gives the modern work fresh meaning.",
    },
    practice: {
      prompt: "Which pair of textual details from the stimulus best supports an essay paragraph proving that the modern author intentionally reshapes Icarus's reckless flaw?",
      choices: [
        "Pointing out that King Minos and chief engineer Nadia both appear during the opening sentence of their respective passages.",
        "Observing that stitched bird feathers and thin titanium sail foil both act as lightweight flight gear for escaping confinement.",
        "Contrasting 'exhilarated by flight, Icarus climbs too high' with Lin tilting into the flare 'not for thrill, but to ... restart the stranded fleet.'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each literary element in 'The Glass Labyrinth' to whether it echoes the traditional myth or renders the material new.",
      pairs: [
        ["Engineer parent designing wings/sails to escape a blockade", "Echoes the Daedalus character type and escape pattern"],
        ["Strict safety boundary warning against solar heat", "Echoes the traditional plot pattern of warning and limit"],
        ["Tilting into the flare to recharge stranded rescue drones", "Renders the hubris theme new as deliberate solidarity"],
        ["Replacing wax-and-feathers labyrinth with an orbital mining blockade", "Renders the setting new in contemporary science fiction"],
      ],
    },
    check: {
      prompt: "A student writes: 'The modern story is related to Icarus because Lin flies close to the sun just like Icarus did. Both stories are pretty cool.' What analytical piece is missing for Grade 8 literature writing?",
      choices: [
        "A chronological historical timeline listing ancient Greek sculptors, architects, and tragic playwrights.",
        "Textual evidence and analysis showing *how* the modern story reshapes the mythic pattern into a new theme.",
        "A catalog of ten unrelated classical myths that feature island kings, wooden vessels, or bright suns.",
      ],
      correct: 1,
    },
    reteach:
      "When writing a literature analysis connecting a modern text to a myth, folktale, or traditional story, structure your body paragraph around a crisp two-part pivot: **Anchor the Inheritance -> Analyze the Transformation**. First, cite concrete evidence showing the exact archetype, plot beat, or theme inherited from the older tale. Second, use a sharp contrast marker ('Yet where the traditional myth...', 'However, by shifting...') and cite textual proof explaining *why* the modern twist changes the story's meaning for today's readers.",
    transfer: {
      setting: "Literary essay on folklore",
      prompt: "A modern middle-grade novel reimagines the traditional trickster-hare folktale by casting a clever eighth-grade student who outwits a dishonest landlord—not to keep gold for herself, but to secure heat for every tenant on her floor. Which thesis sentence best fulfills Grade 8 literary-analysis writing?",
      choices: [
        "Drawing on the trickster archetype who outwits power through wit, the novel renders the tale new by aiming cleverness at shared tenant protection.",
        "The contemporary novel features a sharp, quick-thinking protagonist just like old trickster-hare folktales, proving readers still enjoy classic plots.",
        "Traditional trickster folktales typically unfold among forest animals in rural valleys, whereas this modern novel occurs inside a winter apartment block.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which literary analysis excerpt best applies Grade 8 reading standards for literature by proving with evidence how a modern story draws on and transforms a traditional tale?",
      choices: [
        "Both 'The Glass Labyrinth' and the Icarus myth feature older parents issuing flight warnings to young people who disobey them anyway, demonstrating that teenagers have stayed stubborn across centuries.",
        "The author of 'The Glass Labyrinth' shifts the adventure into deep space with titanium foil sails and stalling mining drones, creating a fast-paced science-fiction tale starring a brave girl named Lin.",
        "Echoing Daedalus's escape wings and warning ('angled twenty degrees off the flare'), 'The Glass Labyrinth' sets up an Icarus fall—yet Lin enters the flare 'not for thrill, but to ... restart the stranded fleet,' recasting hubris as courage.",
      ],
      correct: 2,
      rubric: {
        what: "writing an evidence-backed literary analysis showing how a modern work draws on traditional myths, patterns, or archetypes and renders them new",
        notYet: "Lists surface similarities between two texts without textual evidence or without analyzing how the modern version transforms the material.",
        partly: "Identifies shared archetypes or plot beats with textual citations while only briefly noting how the modern author reshapes meaning.",
        yes: "Uses targeted evidence from both texts to trace traditional patterns or archetypes and analyze precisely how the modern work renders them new.",
      },
    },
  },

  "ccss.writing.8.w.9b": {
    materials: "nonfiction argument-audit sheet (Claim / Soundness of Reasoning / Relevance & Sufficiency / Irrelevant Evidence Flag) and an editorial excerpt",
    stimulus:
      "Literary Nonfiction Excerpt for Critique — 'Why Every Suburb Must Bury Its Power Lines'\n(1) Severe ice storms knocked out overhead neighborhood power lines in Maple County four times between 2021 and 2025, leaving 12,000 homes dark for an average of thirty-eight hours per storm (County Utility Report, 2025). (2) Burying residential distribution cables in neighboring Oakridge cut weather-related outages by 82% over five winters, though installation averaged $1.4 million per mile. (3) Furthermore, utility poles look dreary next to spring cherry blossoms, and my uncle once tripped over a loose curb brick while admiring a cardinal near a pole. (4) Therefore, any council member who hesitates over burial costs obviously wants residents to freeze in the dark.",
    teach:
      "Applying Grade 8 literary nonfiction reading standards in your writing (W.8.9b / RI.8.8) requires stepping into the critic's chair: delineating an author's claim, testing whether the reasoning is sound and the evidence is relevant and sufficient, and explicitly flagging *irrelevant evidence* or logical leaps. Look at the Maple County editorial: sentences 1 and 2 supply genuinely relevant outage statistics and cost context—even if five winters in one town may not prove *every* suburb can afford $1.4 million per mile. Sentence 3 injects glaringly irrelevant personal clutter (cherry blossoms and an uncle tripping on a curb brick), and sentence 4 commits an unsound straw-man leap accusing hesitant officials of wanting residents to freeze.",
    guided: {
      prompt: "In a written critique evaluating the Maple County editorial, which sentence should you flag as introducing irrelevant evidence that does not support a municipal infrastructure claim?",
      choices: [
        "Sentence 1, because county utility outage logs spanning 2021 to 2025 are far too recent for policy review.",
        "Sentence 3, because cherry blossoms and an uncle tripping on a brick have no bearing on grid reliability.",
        "Sentence 2, because mentioning Oakridge's $1.4 million per mile price weakens the writer's preferred side.",
      ],
      correct: 1,
      hint: "Look for details that distract emotionally or anecdotally without measuring power-line reliability, safety, or municipal feasibility.",
    },
    practice: {
      prompt: "Beyond flagging irrelevant evidence, a Grade 8 critique also evaluates whether the remaining reasoning is sound and sufficient. Which analytical statement accurately evaluates sentences 2 and 4?",
      choices: [
        "Oakridge's 82% drop is relevant, yet demanding 'every suburb' bury cables glosses over $1.4M/mile costs, and sentence 4 turns into a straw-man attack.",
        "Sentence 4 establishes cleanly that cautious council members oppose neighborhood safety since 12,000 county households lost electricity during ice storms.",
        "Because Oakridge recorded an 82% outage decline across five winters, zero additional budget or soil evidence is needed for any suburb nationwide.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each line from the Maple County editorial to the exact evaluation label a Grade 8 nonfiction critic should assign in writing.",
      pairs: [
        ["'12,000 homes dark for an average of thirty-eight hours per storm (County Utility Report, 2025)'", "Relevant, verifiable evidence"],
        ["'my uncle once tripped over a loose curb brick while admiring a cardinal'", "Irrelevant anecdotal distraction"],
        ["'any council member who hesitates obviously wants residents to freeze'", "Unsound logical leap (straw-man attack)"],
        ["'every suburb must bury lines' based on one town while glossing over $1.4M/mile", "Insufficient support for a sweeping claim"],
      ],
    },
    check: {
      prompt: "A student critiques a nonfiction article claiming that four-day school weeks improve teen mental health. The article cites one rural district's stress survey AND spends a full paragraph praising the principal's award-winning chili recipe. Which critique sentence best fulfills W.8.9b?",
      choices: [
        "I genuinely enjoyed reading about the principal's chili recipe because personal kitchen details make education reporting warm and engaging.",
        "The author cites a real rural survey on student stress, which conclusively proves four-day schedules will improve mental health nationwide.",
        "While the rural survey offers relevant preliminary evidence, one district cannot prove a national claim, and the chili paragraph is irrelevant.",
      ],
      correct: 2,
    },
    reteach:
      "When writing an evaluation of a nonfiction argument, separate *whether you agree with the topic* from *whether the author's case actually holds up*. Run a four-check audit in your paragraph: (1) State the author's exact claim accurately; (2) Credit whatever evidence is genuinely relevant and credible; (3) Test sufficiency—does the data match the scale of the claim, or did the writer overreach? (4) Call out irrelevant anecdotes, off-topic tangents, and unsound leaps explicitly by quoting the distracting line and explaining why it proves nothing about the claim.",
    transfer: {
      setting: "Media literacy review",
      prompt: "You are writing a nonfiction evaluation of an op-ed arguing that public libraries should eliminate late fines. The op-ed cites a municipal audit showing book returns rose 15% after fine removal, then adds that 'bookstores smell like cinnamon lattes and printed pages feel nostalgic.' Which analytical sentence calls out the irrelevant evidence cleanly?",
      choices: [
        "Because book returns climbed 15% after fines ended, every image in the op-ed—including bookstore aromas—functions as fiscal proof.",
        "While the 15% return rise is relevant circulation evidence, the remark about cinnamon-scented bookstores is nostalgic fluff.",
        "Public libraries should definitely abolish late fees immediately because young patrons dislike paying coins for overdue novels.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which written nonfiction critique best demonstrates Grade 8 skill in delineating claims, judging reasoning soundness and sufficiency, and flagging irrelevant evidence?",
      choices: [
        "The Maple County editorial argues that burying neighborhood power lines is smart. I strongly agree with the writer because winter storm outages ruin study evenings and chill our whole house.",
        "County outage logs and Oakridge's 82% drop offer relevant support, yet demanding 'every suburb' pay $1.4M/mile lacks sufficiency, sentence 3 adds irrelevant clutter, and sentence 4 makes an unsound attack.",
        "The Maple County editorial is completely unusable because sentence 3 mentions cherry blossoms and a loose brick, which proves the official county outage figures in sentences 1 and 2 must be fabricated.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating a literary nonfiction argument in writing by delineating claims, assessing soundness and sufficiency of reasoning/evidence, and flagging irrelevant evidence",
        notYet: "Agrees or disagrees with the topic emotionally without testing reasoning soundness, evidence sufficiency, or identifying irrelevant details.",
        partly: "Identifies the author's claim and flags one weak or irrelevant detail, while skipping evaluation of overall sufficiency or soundness.",
        yes: "Delineates the argument accurately, weighs relevant evidence against scope and sufficiency, and explicitly calls out irrelevant evidence and unsound leaps with textual proof.",
      },
    },
  },
};
