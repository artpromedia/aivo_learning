/**
 * Wave 3 Grade 6 Writing skill lessons (`writing-g6`).
 *
 * Covers all 39 Grade 6 writing skills across sentence construction and
 * standard English conventions, argument writing, informative/explanatory
 * writing, narrative craft, production/revision/digital publishing/stamina,
 * and multi-source research and text-based analysis. Every lesson delivers
 * a full 7-phase instructional arc grounded in authentic middle-school drafts
 * or source excerpts (`stimulus`), self-paced access, honest digital
 * recognition checks (R12), and observable writing rubrics.
 */

export const lessons = {
  // =========================================================================
  // SENTENCE CONSTRUCTION & CONVENTIONS (12 skills)
  // =========================================================================

  "ccss.writing.6.l.1": {
    materials: "three-lens Pronoun Audit card (Case | Antecedent | Person & Number) and a robotics-club build log excerpt",
    stimulus:
      "Student Robotics Build Log — Rover Chassis Test\nDraft Excerpt: \"Me and Devon wired the ultrasonic sensor onto the rover frame before third period. Coach Ramirez asked Devon and I to inspect the wheel axle next. Whenever a builder tightens a loose bracket, you should double-check the battery lead too. We placed the wrench beside the charging dock, and it started blinking amber.\"",
    teach:
      "Strong middle-school writing keeps every pronoun pulling its full grammatical weight across three simultaneous checks: proper case (subjective vs. objective vs. possessive), a steady person and number, and an unmistakable antecedent. Inspect the robotics build log to see all three slips operating in one short paragraph. First, 'Me and Devon' puts an objective pronoun in the subject slot, and 'asked Devon and I' puts a subjective pronoun in the object slot; the clean fixes are 'Devon and I wired...' and 'asked Devon and me'. Second, 'Whenever a builder... you should' jumps abruptly from third person to second person instead of holding steady ('builders... they should'). Third, 'it started blinking amber' leaves readers guessing whether 'it' refers to the wrench or the charging dock—naming 'the charging dock' removes all doubt.",
    guided: {
      prompt: "Look closely at the robotics build log excerpt. Which revised version repairs BOTH the pronoun-case error in sentence 1 and the person shift in sentence 3?",
      choices: [
        "Devon and I wired the ultrasonic sensor onto the rover frame, and whenever builders tighten a loose bracket, they should double-check the battery lead too.",
        "Devon and me wired the ultrasonic sensor onto the rover frame, and whenever a builder tightens a loose bracket, you should double-check the battery lead too.",
        "Myself and Devon wired the ultrasonic sensor onto the rover frame, and whenever a builder tightens a loose bracket, we should double-check the battery lead too.",
      ],
      correct: 0,
      hint: "Test the first sentence without 'Devon and' ('I wired' vs. 'me wired'), then check that the third sentence stays in third person instead of drifting to 'you' or 'we'.",
    },
    practice: {
      prompt: "Read the last sentence of the build log: 'We placed the wrench beside the charging dock, and it started blinking amber.' Which edit fixes the pronoun reference while keeping standard grammar intact?",
      choices: [
        "We placed the wrench beside the charging dock, and they started blinking amber right away.",
        "We placed the wrench beside the charging dock, and this started blinking amber on the table.",
        "We placed the wrench beside the charging dock, and the dock's indicator light started blinking amber.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each pronoun slip from a sixth-grade lab report to the specific grammar rule it violates.",
      pairs: [
        ["The judge congratulated Samira and I after the demonstration.", "Pronoun case (object position needs 'me')"],
        ["If a student skips safety goggles, you cannot use the soldering iron.", "Pronoun person shift (third person drifts to second)"],
        ["Leo handed Mateo the circuit diagram after he labeled the switch.", "Vague antecedent (unclear who 'he' names)"],
        ["Every robotics squad brought their own spare motors to the gym.", "Pronoun number mismatch ('every squad' is singular)"],
      ],
    },
    check: {
      prompt: "A sixth grader revises the second sentence of the build log to read: 'Coach Ramirez asked Devon and me to inspect the wheel axle, and he also handed us a torque chart.' Which evaluation of this revision is accurate?",
      choices: [
        "The sentence still needs 'Devon and I' after 'asked' because 'I' always sounds more formal after a person's name.",
        "Every pronoun fits its grammatical role and owner: 'me' and 'us' are objective objects, and 'he' clearly refers to Coach Ramirez.",
        "The pronoun 'us' creates a person shift because Coach Ramirez is named in the third person.",
      ],
      correct: 1,
    },
    reteach:
      "When proofreading a draft for pronouns, run three focused passes rather than skimming once and hoping mistakes jump out. On Pass 1 (Job Check), cover the paired noun in any compound phrase like 'Devon and I/me' so your ear hears whether the verb needs a doer ('I') or a receiver ('me'). On Pass 2 (Team Check), underline every person pronoun ('builders... they') to make sure the draft never wanders into 'you' mid-sentence. On Pass 3 (Arrow Check), draw an arrow from each 'it', 'this', 'he', 'she', or 'they' back to one unmistakable noun—if your arrow can point to two nouns, replace the pronoun with the exact noun.",
    transfer: {
      setting: "School newspaper sports recap",
      prompt: "An editor flags this draft recap: 'Her and Maya blocked the final corner kick, and when a defender stays focused, you keep the goal safe.' Which published revision fixes every pronoun issue cleanly?",
      choices: [
        "She and Maya blocked the final corner kick, and when defenders stay focused, they keep the goal safe.",
        "Maya and her blocked the final corner kick, and when a defender stays focused, they keep the goal safe.",
        "Maya and myself blocked the final corner kick, and when a defender stays focused, you keep the goal safe.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect these three paragraphs drafted for a middle-school Maker Faire guide. Which paragraph keeps pronoun case, antecedent clarity, and person/number completely consistent?",
      choices: [
        "Tariq and me arranged the 3D-printed gears beside the voltage meter before it tipped over. Whenever a visitor asks about the circuit, you can press the green button.",
        "The curator invited Tariq and I to explain the gear train, which impressed our parents. Because each student built their model from scratch, we felt proud.",
        "Tariq and I arranged the 3D-printed gears beside the voltage meter, and the meter flashed green. When visitors ask about the circuit, they can test the demo switch while the host guides them.",
      ],
      correct: 2,
      rubric: {
        what: "writing and revising passages with accurate pronoun case, clear antecedents, and consistent person and number",
        notYet: "Leaves multiple pronoun-case slips, ambiguous references, or person/number shifts unedited across a short draft.",
        partly: "Corrects obvious case or shift errors in isolated sentences, yet leaves one vague antecedent or compound-object pronoun slip in the passage.",
        yes: "Consistently maintains standard pronoun case, unambiguous antecedents, and steady person and number throughout multi-sentence writing.",
      },
    },
  },

  "ccss.writing.6.l.1a": {
    materials: "Pronoun Case Grid (Subjective | Objective | Possessive) and a school-garden grant email draft",
    stimulus:
      "Student Council Email Draft — Courtyard Pollinator Beds\n\"Ms. Alvarez invited Priya and I to present the courtyard budget to the principal. Priya and me drew a scale diagram showing where the rainwater barrel belongs. Between you and I, the courtyard looks much brighter once its beds bloom. The eighth graders offered us their spare cedar planks, and the compost bin beside the shed is ours.\"",
    teach:
      "Every personal pronoun carries a case that announces its exact job in a clause: subjective pronouns (I, you, he, she, it, we, they) perform the action as subjects; objective pronouns (me, you, him, her, it, us, them) receive the action of a verb or follow a preposition like 'to', 'for', 'with', or 'between'; possessive pronouns (my/mine, your/yours, his, her/hers, its, our/ours, their/theirs) show ownership—and never take an apostrophe! Notice how the garden email trips on two compound phrases and a prepositional phrase: drop 'Priya and' to hear 'invited me' (object) and 'I drew' (subject), and remember that 'between' is a preposition requiring objective case ('Between you and me'). Meanwhile, 'its beds', 'their spare cedar planks', and 'ours' show spotless possessive case.",
    guided: {
      prompt: "Using the compound-removal test on the courtyard email draft, which pair of edits corrects sentences 1 and 2 accurately?",
      choices: [
        "Keep 'invited Priya and I' because it follows a verb, and change sentence 2 to 'Me and Priya drew'",
        "Change sentence 1 to 'invited Priya and me' (object of 'invited') and sentence 2 to 'Priya and I drew' (subject of 'drew')",
        "Change sentence 1 to 'invited Priya and myself' and sentence 2 to 'Priya and my drew'",
      ],
      correct: 1,
      hint: "Temporarily remove 'Priya and' from each sentence: would you say 'Ms. Alvarez invited I' or 'Ms. Alvarez invited me'? 'Me drew' or 'I drew'?",
    },
    practice: {
      prompt: "Look at sentence 3 of the courtyard email: 'Between you and I, the courtyard looks much brighter once its beds bloom.' Which adjustment fixes the case error without breaking the correct possessive?",
      choices: [
        "Change 'Between you and I' to 'Between you and me', and leave 'its beds' unchanged without an apostrophe.",
        "Keep 'Between you and I' untouched, and change 'its beds' to 'it's beds' to show ownership.",
        "Change 'Between you and I' to 'Between yourself and I', and change 'its' to 'their'.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each underlined pronoun role from the courtyard project into its exact grammatical case.",
      pairs: [
        ["'She' sketched the drip-irrigation layout for the committee.", "Subjective case (performs the verb)"],
        ["The hardware store donated mulch to 'them' and our club.", "Objective case (object of preposition 'to')"],
        ["Every tomato cage along the south fence is 'ours'.", "Possessive case (shows ownership without an apostrophe)"],
        ["Principal Brooks congratulated 'him' on the seed budget.", "Objective case (direct object of verb)"],
      ],
    },
    check: {
      prompt: "Which sentence uses subjective, objective, and possessive pronoun cases cleanly with zero apostrophe or case errors?",
      choices: [
        "Him and Zoe loaded the wheelbarrows while Ms. Alvarez handed our's tools to they.",
        "Zoe and me loaded the wheelbarrows before the rain soaked it's wooden handles.",
        "He and Zoe loaded the wheelbarrows, and Ms. Alvarez thanked him and her for guarding its cedar frame.",
      ],
      correct: 2,
    },
    reteach:
      "Think of pronoun case as three job badges at a community theater: the Doer badge (subjective: I, we, she, he, they), the Receiver badge (objective: me, us, her, him, them), and the Owner badge (possessive: my/mine, our/ours, her/hers, his, its, their/theirs). Whenever two people share a slot—like 'Priya and ___' or 'for Leo and ___'—hide the first name with your thumb. Your ear immediately knows 'for me' beats 'for I' and 'we planned' beats 'us planned'. And guard possessive pronouns from stray apostrophes: 'its' means belonging to it, while 'it's' always expands to 'it is' or 'it has'.",
    transfer: {
      setting: "Science museum field trip note",
      prompt: "You are writing a thank-you note after a planetarium visit: 'The astronomer guided Jonah and ___ through the dome, and ___ later showed the class ___ star chart.' Which trio of pronouns fits every slot accurately?",
      choices: [
        "I / him / its",
        "me / he / his",
        "me / him / he's",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate submits this draft blurb for the school yearbook: 'Coach Lin picked Marcus and I as captains, so us and the squad painted the banner until it's edges dried. Those trophies in the front case are our's.' Which fully corrected version demonstrates Grade 6 command of pronoun case?",
      choices: [
        "Coach Lin picked Marcus and me as captains, so we and the squad painted the banner until its edges dried. Those trophies in the front case are ours.",
        "Coach Lin picked Marcus and I as captains, so we and the squad painted the banner until it's edges dried. Those trophies in the front case are ours.",
        "Coach Lin picked Marcus and me as captains, so us and the squad painted the banner until its edges dried. Those trophies in the front case are our's.",
      ],
      correct: 0,
      rubric: {
        what: "selecting accurate subjective, objective, and possessive pronoun cases across simple, compound, and prepositional structures",
        notYet: "Confuses subjective and objective forms in compound phrases or inserts apostrophes into possessive pronouns like 'its' and 'ours'.",
        partly: "Uses accurate pronoun case in single-pronoun clauses, with occasional slips in compound objects, prepositional phrases, or 'its' vs. 'it's'.",
        yes: "Accurately selects subjective, objective, and possessive pronouns in simple and compound slots and avoids apostrophe errors on possessives.",
      },
    },
  },

  "ccss.writing.6.l.1b": {
    materials: "Intensive Pronoun Deletion-Test Strip and a middle-school stagecraft profile draft",
    stimulus:
      "Middle-School Drama Club Profile — Behind the Curtain\n\"Our sixth-grade stagecraft crew designed the cardboard castle ourselves without hiring outside builders. During dress rehearsal, the director herself climbed the stepladder to aim the amber spotlight. Even the lead actor adjusted the trapdoor latch himself before opening night. Later, a visitor emailed Clara and myself to compliment the painted stonework.\"",
    teach:
      "Intensive pronouns—myself, yourself, himself, herself, itself, ourselves, yourselves, and themselves—add deliberate spotlight emphasis to a noun or pronoun already named in the sentence. Run the Deletion Test to prove a '-self' word is truly intensive: in 'the director herself climbed the stepladder', removing 'herself' leaves 'the director climbed the stepladder' completely intact! Notice why the final sentence of the stagecraft profile misfires: 'emailed Clara and myself' tries to use 'myself' as an object instead of the simple objective pronoun 'me', and there is no 'I' earlier in the sentence for 'myself' to emphasize. Also stay alert for nonstandard spellings—standard English always uses 'himself' and 'themselves', never 'hisself' or 'theirselves'.",
    guided: {
      prompt: "Apply the Deletion Test to the stagecraft profile draft. Which sentence uses a '-self' pronoun INCORRECTLY as a substitute for a regular objective pronoun?",
      choices: [
        "Our sixth-grade stagecraft crew designed the cardboard castle ourselves without hiring outside builders.",
        "During dress rehearsal, the director herself climbed the stepladder to aim the amber spotlight.",
        "Later, a visitor emailed Clara and myself to compliment the painted stonework.",
      ],
      correct: 2,
      hint: "Check which sentence breaks if you delete the '-self' word, or has no matching subject pronoun ('I') for 'myself' to intensify.",
    },
    practice: {
      prompt: "A writer wants to emphasize that the paint-mixing machine—not a student—stopped mid-cycle. Which sentence adds a standard intensive pronoun cleanly?",
      choices: [
        "The paint mixer stopped itselfs before the blue gallon spilled over.",
        "The paint mixer itself shut down automatically when the lid clicked open.",
        "The paint mixer shut down automatically when myself lifted the lid.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each sentence by how the '-self' pronoun functions—or whether it needs replacement with a standard personal pronoun.",
      pairs: [
        ["The principal himself helped stack the folding chairs after the show.", "Valid intensive pronoun (emphasizes 'principal')"],
        ["Keiko taped the frayed extension cord herself.", "Valid intensive pronoun (emphasizes 'Keiko')"],
        ["Please hand the extra cue sheets to Malik and myself.", "Misused '-self' (replace with objective 'me')"],
        ["The sixth graders built the wooden flats by theirselves.", "Nonstandard form (replace with 'themselves')"],
      ],
    },
    check: {
      prompt: "How can you tell the difference between an INTENSIVE pronoun and a REFLEXIVE pronoun in 'Elena taught herself carpentry' versus 'Elena built the bench herself'?",
      choices: [
        "Removing 'herself' leaves 'Elena built the bench' intact (intensive), whereas removing it from 'Elena taught herself carpentry' breaks the object (reflexive).",
        "Intensive pronouns always appear before the main verb in formal sentences, whereas reflexive pronouns must sit immediately after a comma or conjunction.",
        "Reflexive pronouns always take the plural ending '-selves' for groups, whereas intensive pronouns strictly take the singular ending '-self' for one speaker.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine an intensive pronoun as an acoustic microphone placed right beside a speaker—the speaker still has to stand on stage first! You can say 'I mixed the plaster myself' or 'The choreographer herself approved the lighting' because 'I' and 'choreographer' are already on stage; take the microphone away, and the sentence still stands cleanly. Never hand the solo stage to 'myself' as a fancy replacement for 'I' or 'me' ('Jordan and myself painted' -> 'Jordan and I painted'; 'thanked Jordan and myself' -> 'thanked Jordan and me'). And double-check the two spelling traps: always 'himself' (from him) and 'themselves' (from them).",
    transfer: {
      setting: "Community bake-sale thank-you post",
      prompt: "You want to stress that the middle-school student council organized every table without adult help, while inviting volunteers to email you or Leo. Which sentence uses intensive and personal pronouns accurately?",
      choices: [
        "The student council arranged the bake-sale tables theirselves, so please contact Leo or myself with questions.",
        "Myself and the student council arranged the bake-sale tables ourselves, so please contact Leo or I with questions.",
        "The student council members arranged the bake-sale tables themselves, so please contact Leo or me with questions.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three sentences written for a sixth-grade engineering reflection. Which sentence demonstrates accurate, purposeful use of an intensive pronoun?",
      choices: [
        "Our lab partner and myself calibrated the wind-tunnel sensor before lunch.",
        "The lead engineer herself reviewed our cardboard bridge blueprint and praised the diagonal bracing.",
        "When the dowel snapped, Carlos repaired the wooden truss hisself during advisory.",
      ],
      correct: 1,
      rubric: {
        what: "using standard intensive pronouns accurately for emphasis while avoiding nonstandard forms or 'myself' substitutions",
        notYet: "Substitutes 'myself' for 'I' or 'me', uses nonstandard forms like 'hisself'/'theirselves', or omits a matching antecedent.",
        partly: "Uses a standard intensive pronoun in a modeled frame, yet occasionally leaves a compound 'myself' slip or confuses reflexive and intensive jobs.",
        yes: "Deploys standard intensive pronouns purposefully to emphasize clear antecedents, passes the deletion test, and uses subjective/objective pronouns where needed.",
      },
    },
  },

  "ccss.writing.6.l.1c": {
    materials: "Person-and-Number Consistency Tracker (1st / 2nd / 3rd | Singular / Plural) and an orchestra handbook draft",
    stimulus:
      "Middle-School Orchestra Handbook — Concert Etiquette Draft\n\"When a string player enters the auditorium before a concert, you should carry the instrument case vertically through narrow aisles. Every violinist must tune their strings quietly once the oboe sounds an A. Musicians check the conductor's baton closely because we need to begin the opening chord together.\"",
    teach:
      "Readers lose their footing when a writer's pronouns switch teams mid-paragraph—drifting in PERSON (from third-person 'a string player' to second-person 'you', or from 'musicians' to first-person 'we') or clashing in NUMBER (pairing singular 'every violinist' with plural 'their' in strict formal convention when pluralizing the noun avoids any friction). Look at the orchestra handbook draft: sentence 1 starts with third-person 'a string player' and abruptly jumps to 'you'; sentence 3 begins with third-person 'Musicians' and shifts into 'we'. One of the cleanest middle-school revision moves is pluralizing general nouns ('When string players enter... they should...', 'Violinists must tune their strings...') so both person and number stay locked on one track from start to finish.",
    guided: {
      prompt: "Look at sentence 1 of the orchestra handbook draft: 'When a string player enters the auditorium before a concert, you should carry the instrument case vertically.' Which revision eliminates the inappropriate shift cleanly?",
      choices: [
        "When string players enter the auditorium before a concert, they should carry their instrument cases vertically through narrow aisles.",
        "When a string player enters the auditorium before a concert, we should carry your instrument case vertically through narrow aisles.",
        "When string players enter the auditorium before a concert, you should carry one's instrument case vertically through narrow aisles.",
      ],
      correct: 0,
      hint: "Keep the entire sentence in third person—matching 'string players' with 'they' and 'their' instead of jumping to 'you' or 'we'.",
    },
    practice: {
      prompt: "Examine sentence 3 of the handbook: 'Musicians check the conductor's baton closely because we need to begin the opening chord together.' How should the editor fix the shift in person?",
      choices: [
        "Change 'conductor's baton' to 'your baton' so first, second, and third person each appear once.",
        "Keep 'Musicians' and 'we' paired together because orchestras rehearse and perform as a unified team.",
        "Change 'we' to 'they' ('because they need to begin') so the entire sentence stays consistently in third person.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each inconsistent draft sentence to the exact kind of pronoun shift it contains.",
      pairs: [
        ["If a hiker loses the trail blazes, you should stay put and blow a whistle.", "Third person to second person shift"],
        ["Students packed headlamps because we planned an evening bat count.", "Third person to first person shift"],
        ["Each tent has zippered mesh vents so they block mosquitoes at dusk.", "Singular noun to plural pronoun shift"],
        ["When one reviews lab notes carefully, you catch calculation slips early.", "Indefinite third person ('one') to second person ('you') shift"],
      ],
    },
    check: {
      prompt: "A student wants to rewrite 'Every camper must hang their food bag high on a branch before sunset' to make formal singular-plural agreement smooth without clunky wording. Which edit works best?",
      choices: [
        "Every camper must hang your food bag high on a branch before sunset.",
        "Campers must hang their food bags high on a branch before sunset.",
        "Every campers must hang its food bag high on a branch before sunset.",
      ],
      correct: 1,
    },
    reteach:
      "Think of pronoun consistency as keeping every jersey on the same roster throughout a game. Before editing, pick your roster voice: either third-person plural ('Campers... they... their'), third-person singular ('The camper... she or he...'), or direct second-person instructions ('When you enter... you should...'). Never cross-stitch two rosters in one sentence! Highlight every subject noun in yellow and every pronoun in blue; if yellow says 'a musician' (third person, one) and blue suddenly says 'you' (second person) or 'we' (first person), change the blue jersey—or make the yellow noun plural—so the whole team matches.",
    transfer: {
      setting: "Outdoor club trail pamphlet",
      prompt: "You are revising a safety blurb for sixth-grade day hikers: 'When a beginner climbs a steep switchback, you should pause for water every twenty minutes. Each group carries a whistle so they can signal Rangers if fog rolls in.' Which edited version fixes BOTH shifts?",
      choices: [
        "When beginners climb a steep switchback, they should pause for water every twenty minutes. Each group carries a whistle so it can signal rangers if fog rolls in.",
        "When a beginner climbs a steep switchback, we should pause for water every twenty minutes. Each group carries a whistle so they can signal rangers if fog rolls in.",
        "When beginners climb a steep switchback, you should pause for water every twenty minutes. Groups carry a whistle so it can signal rangers if fog rolls in.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review these three versions of a middle-school library checkout guide. Which version maintains completely consistent pronoun person and number across all sentences?",
      choices: [
        "When a borrower checks out a graphic novel, you get fourteen days to read it. Every patron must scan their card at the kiosk before we leave.",
        "When borrowers check out a graphic novel, they get fourteen days to read it. Every patron scans a library card at the kiosk so you avoid overdue alerts.",
        "When borrowers check out a graphic novel, they have fourteen days to read it. Patrons scan their library cards at the kiosk so they receive an email reminder before the due date.",
      ],
      correct: 2,
      rubric: {
        what: "recognizing and correcting inappropriate shifts in pronoun person and number across sentences",
        notYet: "Shifts repeatedly between third-person nouns and 'you' or 'we', or pairs singular collective/indefinite subjects with mismatched plural pronouns.",
        partly: "Maintains steady person within single clauses, with an occasional drift to 'you' or a singular-to-plural mismatch across longer explanations.",
        yes: "Holds one consistent person and matching pronoun number across multi-sentence drafts, pluralizing smoothly when appropriate.",
      },
    },
  },

  "ccss.writing.6.l.1d": {
    materials: "Antecedent Arrow-Test Highlighter Sheet and a school-cafeteria news article draft",
    stimulus:
      "School Newspaper Draft — Cafeteria Composting Pilot\n\"When Nora showed Beatriz the new compost scale, she noticed the display was stuck at zero. The custodial crew moved the green bins beside the dish trays, and they smelled faintly of orange peels. Last week the cafeteria switched from foam cartons to washable plates and launched a food-share table, which surprised several sixth graders. At town hall they said schools produce less landfill trash after composting begins.\"",
    teach:
      "A pronoun works only when readers can trace it back to ONE crystal-clear antecedent noun without pausing to guess. Look at four classic vague-pronoun traps inside the composting article: (1) Ambiguous two-noun reference ('When Nora showed Beatriz... she noticed'—who noticed, Nora or Beatriz?); (2) Ambiguous plural 'they' ('bins beside the dish trays, and they smelled'—the bins or the trays?); (3) Broad-reference 'which' ('switched plates and launched a food-share table, which surprised'—which specific change surprised students?); and (4) Unanchored 'they' ('At town hall they said'—who exactly spoke?). Middle-school editors eliminate every vague pronoun by repeating the exact noun, pairing 'this' with a summary noun ('this shift'), or naming the real speaker ('city waste officials').",
    guided: {
      prompt: "Look at sentence 1 of the composting draft: 'When Nora showed Beatriz the new compost scale, she noticed the display was stuck at zero.' Which revision removes the ambiguous pronoun completely?",
      choices: [
        "When Nora showed Beatriz the new compost scale, she quickly realized that it was stuck at zero.",
        "As Nora showed Beatriz the new compost scale, Beatriz noticed the display was stuck at zero.",
        "When they looked at the new compost scale together, she noticed the display was stuck at zero.",
      ],
      correct: 1,
      hint: "Replace the ambiguous 'she' with the specific student's name so only one person can be the one who noticed.",
    },
    practice: {
      prompt: "Read sentence 4 of the draft: 'At town hall they said schools produce less landfill trash after composting begins.' Why is 'they' vague here, and which rewrite fixes it best?",
      choices: [
        "No speaker was named before 'they'; replace it with a concrete subject such as 'city sanitation officials announced'.",
        "The pronoun 'they' should be singular 'it' because 'town hall' names one municipal building addressing the crowd.",
        "Insert a comma after 'town hall' so readers automatically recognize that 'they' refers to cafeteria lunch staff.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each vague-pronoun sentence to the exact editing fix that makes its reference unmistakable.",
      pairs: [
        ["Devon bumped the beaker into the microscope before it cracked.", "Name the exact cracked object ('before the beaker cracked')"],
        ["They claim middle schools need wider bike racks along Oak Street.", "Replace unanchored 'they' with the real source ('Neighborhood parents claim...')"],
        ["Our team skipped practice and forgot the scorebook, which frustrated Coach Lee.", "Add a summary noun ('a pair of lapses that frustrated Coach Lee')"],
        ["After Hannah emailed Sofia about the debate brief, she printed two copies.", "Replace ambiguous 'she' with the specific speaker ('Hannah printed...')"],
      ],
    },
    check: {
      prompt: "Inspect sentence 3 of the composting draft: 'Last week the cafeteria switched from foam cartons to washable plates and launched a food-share table, which surprised several sixth graders.' Which revision removes the broad-reference vagueness?",
      choices: [
        "Last week the cafeteria switched from foam cartons to washable plates and launched a food-share table, and it surprised several sixth graders.",
        "Last week the cafeteria switched from foam cartons to washable plates and launched a food-share table; this surprised several sixth graders.",
        "Last week the cafeteria switched from foam cartons to washable plates and launched a food-share table, and the new food-share table surprised several sixth graders.",
      ],
      correct: 2,
    },
    reteach:
      "Test every 'he', 'she', 'it', 'they', 'this', and 'which' with the Cold-Reader Test: pretend a reader just landed on that single sentence with zero background knowledge. Ask, 'What exact single noun does this pronoun point to?' If TWO nouns compete ('the wrench beside the dock, and it...'), if a WHOLE clause sits behind a bare 'this' or 'which', or if NO noun exists at all ('On the website they wrote...'), you have caught a vague pronoun. Fix it in five seconds by swapping the blurry pronoun for the exact noun or by attaching a sharp label right after 'this'—such as 'this policy', 'this delay', or 'this experiment'.",
    transfer: {
      setting: "Science lab conclusion",
      prompt: "A lab partner writes: 'We heated the saltwater solution in a glass flask until crystals formed, and it stayed warm for ten minutes. On the science channel they say evaporation speeds up in dry air.' Which edit clears up both vague pronouns?",
      choices: [
        "We heated the saltwater solution in a glass flask until crystals formed, and this stayed warm for ten minutes. They say on the channel that evaporation speeds up in dry air.",
        "We heated the saltwater solution in a glass flask until crystals formed, and the glass flask stayed warm for ten minutes. Meteorologists on the science program explain that evaporation speeds up in dry air.",
        "We heated the saltwater solution in a glass flask until crystals formed, and they stayed warm for ten minutes. Someone on television says it speeds up in dry air.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine these three revisions of a sixth-grade book-club report. Which version leaves zero vague or ambiguous pronoun references?",
      choices: [
        "When Mateo asked Priya to check the chapter timeline, Mateo discovered a missing date. Because the mystery novel skips backward twice, that tangled timeline confused our entire group.",
        "When Mateo asked Priya to check the chapter timeline, he or she discovered a missing date. Because the mystery novel skips backward twice, it confused our entire group.",
        "When Mateo asked Priya to check the chapter timeline, they told him a date was missing. The author skips backward twice, which confused everyone in the room.",
      ],
      correct: 0,
      rubric: {
        what: "identifying vague, ambiguous, or unanchored pronouns and revising sentences for unmistakable reference",
        notYet: "Leaves pronouns with two competing antecedents, bare 'this'/'which' references, or unanchored 'they' intact in drafts.",
        partly: "Clarifies obvious two-person 'he'/'she' ambiguities, yet misses broad-reference 'this'/'which' or unanchored 'they' in context.",
        yes: "Consistently spots ambiguous, broad-reference, and unanchored pronouns and replaces or restructures them so every reference is clear.",
      },
    },
  },

  "ccss.writing.6.l.1e": {
    materials: "Register & Usage Strategy Card (Audience Check | Read-Aloud Ear Check | Substitution Test | Peer Conference) and paired civic drafts",
    stimulus:
      "Text Message to a Friend (Casual Register):\n\"Yo, me and Luis ain't seen no working streetlights by the skate ramp all month, and them potholes gonna wreck somebody's wheels.\"\n\nDraft Letter to the Town Parks Board (Needs Conventional Standard English):\n\"Dear Parks Board Members, Me and Luis haven't seen no working streetlights near the skate ramp since October. Them deep potholes along the entrance path is dangerous for scooters and wheelchairs alike.\"",
    teach:
      "Skilled middle-school communicators recognize that human language is rich with regional, cultural, and casual varieties—and none of those varieties make a speaker less smart. However, standard English follows shared grammatical conventions expected in formal essays, civic proposals, and workplace writing. Compare the two texts: in a text message to a close friend, casual dialect builds warmth and speed; in a formal letter to the Town Parks Board, departures from conventional English—such as 'Me and Luis', the double negative 'haven't seen no', demonstrative 'Them potholes', and subject-verb mismatch 'potholes... is'—can distract decision-makers from an urgent safety issue. Writers monitor their own usage by reading drafts aloud, running subject-verb and case checks, and using peer feedback to translate ideas into crisp conventional English without losing their authentic conviction.",
    guided: {
      prompt: "Look at the draft letter to the Town Parks Board. Which revision translates every departure from conventional English into polished standard English while keeping the writer's urgent safety message intact?",
      choices: [
        "Dear Parks Board Members, Myself and Luis haven't seen no working streetlights near the skate ramp since October, and those deep potholes along the entrance path is risky for riders.",
        "Dear Parks Board Members, Since October, me and Luis haven't saw any working streetlights near the skate ramp, so please repair them deep potholes along the entrance path right away.",
        "Dear Parks Board Members, Luis and I have not seen working streetlights near the skate ramp since October, and the deep potholes along the path are hazardous for scooters and wheelchairs.",
      ],
      correct: 2,
      hint: "Look for the version that fixes all four conventional issues: compound subject case ('Luis and I'), double negative ('have not seen any'), demonstrative adjective ('the' or 'those'), and plural verb agreement ('potholes... are').",
    },
    practice: {
      prompt: "A sixth grader notices that their spoken storytelling dialect naturally uses 'we was waiting' and 'didn't hear nothing', which sometimes slips into formal science summaries. Which self-monitoring strategy best improves their conventional English without erasing their home voice?",
      choices: [
        "Avoid informal conversation with family and neighbors altogether so only formal textbook phrasing stays familiar.",
        "Maintain a brief personal checklist of casual-to-formal patterns and run a focused read-aloud check on formal drafts.",
        "Rewrite every science report without past-tense verbs or negative statements so tricky verb forms never appear.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each departure from standard English in a formal draft to the concrete editing strategy that repairs it cleanly.",
      pairs: [
        ["'The committee don't have no spare helmets.'", "Eliminate the double negative and match singular verb ('does not have any')"],
        ["'Them brass plaques on the memorial was faded.'", "Replace 'them' with 'those' and match plural verb ('were faded')"],
        ["'Where is the scissors and glue sticks at?'", "Match plural verb and cut trailing 'at' ('Where are the scissors and glue sticks?')"],
        ["'Between you and I, the lab scale broke real bad.'", "Apply objective case and adverb form ('Between you and me... badly')"],
      ],
    },
    check: {
      prompt: "Why does Grade 6 language standard L.6.1e ask writers to RECOGNIZE variations from standard English in both their own and others' language rather than labeling nonstandard dialects 'broken'?",
      choices: [
        "Casual and regional varieties fit their own social settings, and spotting how they differ lets writers adapt smoothly for formal audiences.",
        "Standard English has no consistent agreement rules for verbs, pronouns, or negation across formal school and workplace writing.",
        "Formal proposals submitted to school boards and civic agencies are expected to imitate casual text-message phrasing closely.",
      ],
      correct: 0,
    },
    reteach:
      "Think of language register like choosing gear for two different outings: sneakers belong at the skate park, while formal dress shoes fit an awards stage—neither pair is 'bad', yet wearing the right pair for the setting helps you succeed. When switching a draft into conventional standard English, run a four-spot check: (1) Single-negation check ('haven't any' or 'have no', never 'haven't no'); (2) Subject-verb lock ('those potholes are', 'she does not'); (3) Demonstrative check ('those books', never 'them books'); and (4) Read-aloud audience test—imagine reading the letter before the city council or principal and smoothing any phrasing that sounds overly casual.",
    transfer: {
      setting: "Student council budget speech",
      prompt: "During rehearsal for a school-board presentation, a teammate drafts: 'Our robotics club don't got no storage cabinet, so them battery chargers sits on a wobbly cart.' Which conventional revision prepares the line for the board meeting?",
      choices: [
        "Our robotics club doesn't got no storage cabinet, so those battery chargers sits on a wobbly cart.",
        "Our robotics club don't have a storage cabinet, so them battery chargers sit on a wobbly cart.",
        "Our robotics club does not have a storage cabinet, so those battery chargers sit on a wobbly cart.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A peer asks for help polishing this formal paragraph for a local museum essay contest: 'Me and my cousin seen the cedar canoe exhibit last Saturday, and there wasn't nobody who didn't admire how careful the carvers shaped the bow.' Which revision brings the whole sentence into smooth conventional English?",
      choices: [
        "My cousin and I seen the cedar canoe exhibit last Saturday, and there wasn't anyone who didn't admire how careful the carvers shaped the bow.",
        "My cousin and I saw the cedar canoe exhibit last Saturday, and everyone admired how carefully the carvers shaped the bow.",
        "Me and my cousin saw the cedar canoe exhibit last Saturday, and nobody didn't admire how carefully the carvers shaped the bow.",
      ],
      correct: 1,
      rubric: {
        what: "recognizing variations from standard English in drafts and applying targeted strategies to revise into conventional English for formal contexts",
        notYet: "Leaves frequent nonstandard usage—such as double negatives, subject-verb mismatches, or casual dialect forms—unrevised in formal writing.",
        partly: "Revises some casual forms when prompted, yet overlooks subtle usage slips such as adjective-for-adverb phrasing or past-participle verbs.",
        yes: "Independently spots departures from conventional English in own and peer drafts and applies clear editing strategies to fit formal audiences.",
      },
    },
  },

  "ccss.writing.6.l.2": {
    materials: "Publication Mechanics Checklist (Capitalization | Paired Nonrestrictive Punctuation | Verified Spelling) and a literary magazine proof",
    stimulus:
      "Literary Magazine Galley Proof — Author Spotlight\n\"Sixth grader elena morales—whose poem about the pacific northwest coast won honorable mention, began writing nature journals last september. Her essay titled 'Tidepool Shadows' describes how sea anemones survive low tide on olympic peninsula beaches without loosing moisture. Every tuesday afternoon, Elena meets with the harbor middle school writers' guild to edit manuscripts.\"",
    teach:
      "Publication-ready mechanics tie three Grade 6 conventions into one disciplined final pass: standard capitalization, cleanly paired punctuation around extra (nonrestrictive) clauses, and verified spelling. Examine the literary magazine galley proof closely. First, proper nouns—people ('Elena Morales'), specific geographic regions ('Pacific Northwest', 'Olympic Peninsula'), calendar names ('September', 'Tuesday'), and official school/club names ('Harbor Middle School Writers' Guild')—require capital letters. Second, nonrestrictive interruptions must open and close with MATCHING marks: '—whose poem... won honorable mention,' mixes an em dash at the start with a comma at the end! Third, homophone slips hide from basic spellcheckers: 'loosing' means untying, whereas 'losing' means failing to keep.",
    guided: {
      prompt: "Look at sentence 1 of the magazine proof: 'Sixth grader elena morales—whose poem about the pacific northwest coast won honorable mention, began writing nature journals last september.' Which edit fixes every capitalization and punctuation issue cleanly?",
      choices: [
        "Sixth grader Elena Morales—whose poem about the Pacific Northwest coast won honorable mention—began writing nature journals last September.",
        "Sixth Grader Elena Morales—whose poem about the pacific northwest coast won honorable mention, began writing Nature Journals last September.",
        "Sixth grader Elena Morales, whose poem about the Pacific Northwest Coast won Honorable Mention—began writing nature journals last september.",
      ],
      correct: 0,
      hint: "Pair matching em dashes around the extra clause and capitalize proper names, the specific region 'Pacific Northwest', and the month 'September'—without capitalizing common nouns like 'nature journals'.",
    },
    practice: {
      prompt: "Inspect sentence 2 of the galley proof: \"Her essay titled 'Tidepool Shadows' describes how sea anemones survive low tide on olympic peninsula beaches without loosing moisture.\" Which correction catches BOTH remaining mechanical errors?",
      choices: [
        "Capitalize 'Sea Anemones' and change 'survive' to 'servive'.",
        "Keep 'olympic peninsula' lowercase because 'beaches' follows it, and change 'without' to 'with out'.",
        "Capitalize 'Olympic Peninsula' as a proper geographic name and replace the homophone 'loosing' with 'losing'.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mechanical defect from a student publication proof to the exact proofreading category it belongs to.",
      pairs: [
        ["'harbor middle school' left in all lowercase", "Proper-noun capitalization"],
        ["'Dr. Kim (our neighborhood marine biologist, spoke at noon.'", "Unmatched parenthetical punctuation"],
        ["'The tidepool critters didn't loose their grip.'", "Homophone spelling verification"],
        ["'We hiked north along the cascades in october.'", "Geographic name and month capitalization"],
      ],
    },
    check: {
      prompt: "Why did an automated spellchecker miss 'loosing moisture' and 'olympic peninsula' in the student's magazine proof?",
      choices: [
        "Automated spellcheckers scan only the opening paragraph and skip sentences near the middle of a longer draft.",
        "'Loosing' is a valid dictionary word, and catching homophones or lowercase proper nouns requires human meaning checks.",
        "Automated spellcheckers automatically turn off whenever quotation marks surround an essay title in the same line.",
      ],
      correct: 1,
    },
    reteach:
      "Never rely on a red squiggly line alone to declare a draft publication-ready—run a three-sweep copy-editor's pass. Sweep 1 (Capitals): scan every person, place, month, day, language, and official organization name, while keeping general terms like 'nature journals' or 'autumn' lowercase. Sweep 2 (Matching Fences): check every comma pair, parenthesis pair, and em-dash pair around extra information to ensure the opening mark matches the closing mark. Sweep 3 (Meaning-Aware Spelling): pause on notorious sound-alikes—'losing/loosing', 'their/there/they're', 'its/it's', 'affect/effect'—and verify each word matches the sentence's actual meaning.",
    transfer: {
      setting: "Museum exhibit plaque proof",
      prompt: "Before printing a hallway plaque for the school history showcase, you proofread: 'In august 1920, the nineteenth amendment—ratified after decades of marches, secured women's voting rights across the united states, though many citizens still faced local barriers.' Which corrected plaque text is publication-ready?",
      choices: [
        "In August 1920, the Nineteenth Amendment—ratified after decades of marches—secured women's voting rights across the United States, though many citizens still faced local barriers.",
        "In August 1920, the nineteenth amendment, ratified after decades of marches—secured Women's Voting Rights across the United States, though many Citizens still faced local barriers.",
        "In august 1920, the Nineteenth Amendment (ratified after decades of marches, secured women's voting rights across the united states, though many citizens still faced local barriers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three final proofs for a sixth-grade science blog. Which proof meets publication standards for capitalization, nonrestrictive punctuation, and spelling?",
      choices: [
        "Last wednesday, our astronomy group—led by ms. Okafor, photographed jupiter's moons from oak ridge park without loosing focus.",
        "Last Wednesday, our Astronomy Group (led by Ms. Okafor—photographed Jupiter's Moons from Oak Ridge Park without losing focus.",
        "Last Wednesday, our astronomy group—led by Ms. Okafor—photographed Jupiter's moons from Oak Ridge Park without losing focus.",
      ],
      correct: 2,
      rubric: {
        what: "polishing capitalization, paired punctuation of extra elements, and meaning-verified spelling to publication readiness",
        notYet: "Submits drafts with uncapitalized proper nouns, mismatched punctuation pairs, or unchecked homophone and spelling errors.",
        partly: "Corrects most obvious capitalization and spellcheck flags, yet misses mismatched parenthetical marks or real-word homophone slips.",
        yes: "Consistently delivers publication-ready mechanics across capitalization, paired nonrestrictive punctuation, and verified spelling.",
      },
    },
  },

  "ccss.writing.6.l.2a": {
    materials: "Three-Fence Punctuation Selector Card (Commas = Smooth | Parentheses = Quiet Aside | Dashes = Spotlight) and a Mars rover feature draft",
    stimulus:
      "Student Science Feature — Ingenuity on Mars\n\"The small rotorcraft Ingenuity (weighing barely four pounds on Earth) completed seventy-two flights across Jezero Crater. Its carbon-fiber blades—spinning at over 2,500 revolutions per minute—generated enough lift in Mars's paper-thin atmosphere. Engineers who analyzed every telemetry log discovered a surprise: the helicopter outlasted its original five-flight test plan by nearly three years. The final flight, which ended with a damaged blade tip in January 2024, turned Ingenuity into a permanent weather outpost.\"",
    teach:
      "A nonrestrictive (or parenthetical) element adds helpful extra information to a sentence that can be lifted out without changing WHICH person or thing the sentence identifies. In Grade 6, writers set off nonrestrictive elements with one of three matched punctuation fences—and each fence carries a distinct volume knob: COMMAS keep the tone smooth and neutral (', which ended with a damaged blade tip in January 2024,'), PARENTHESES tuck a quiet technical aside or figure out of the main flow ('(weighing barely four pounds on Earth)'), and EM DASHES spotlight a vivid interruption with high emphasis ('—spinning at over 2,500 revolutions per minute—'). Just as important: NEVER fence off a RESTRICTIVE clause that is essential to identify the noun! In 'Engineers who analyzed every telemetry log discovered a surprise', removing 'who analyzed every telemetry log' changes which engineers we mean, so no commas belong there.",
    guided: {
      prompt: "Look at the sentence in the Mars rover feature: 'Engineers who analyzed every telemetry log discovered a surprise.' Why did the writer deliberately leave commas OUT around 'who analyzed every telemetry log'?",
      choices: [
        "Because 'who' clauses are never allowed to take commas anywhere in English writing.",
        "Because the clause is restrictive—it identifies which specific engineers discovered the surprise rather than adding removable extra information.",
        "Because the sentence already has a colon later, and English allows only one punctuation mark per sentence.",
      ],
      correct: 1,
      hint: "Ask yourself: if you delete 'who analyzed every telemetry log', does the sentence still point to the same specific subgroup of engineers, or does its meaning shift?",
    },
    practice: {
      prompt: "A writer wants to tuck a quiet unit conversion ('roughly 1.8 kilograms') inside 'The four-pound rotorcraft carried a tiny solar panel above its blades' without interrupting the dramatic flow. Which punctuated version chooses the best fence?",
      choices: [
        "The four-pound rotorcraft (roughly 1.8 kilograms) carried a tiny solar panel above its blades.",
        "The four-pound rotorcraft (roughly 1.8 kilograms, carried a tiny solar panel above its blades.",
        "The four-pound rotorcraft roughly 1.8 kilograms carried a tiny solar panel above its blades.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each punctuated sentence about space exploration to the exact job its punctuation performs.",
      pairs: [
        ["The Perseverance rover, which landed in February 2021, collects rock cores.", "Paired commas for a neutral nonrestrictive clause"],
        ["Mars has an average surface temperature (-80°F) far colder than Antarctica.", "Parentheses for a quiet supplementary measurement"],
        ["One dust storm—raging across the entire planet for weeks—blocked sunlight.", "Paired em dashes for dramatic emphasis"],
        ["Missions that carry nuclear generators keep running through Martian dust storms.", "No commas because the 'that' clause is restrictive"],
      ],
    },
    check: {
      prompt: "Spot the punctuation error in this draft sentence: 'Oceanographer Sylvia Earle, who led the first all-female underwater habitat mission in 1970 earned the nickname Her Deepness.' What is missing?",
      choices: [
        "A second comma right after 'Oceanographer' before 'Sylvia Earle'.",
        "Parentheses around 'Her Deepness' instead of the opening comma.",
        "A closing comma right after '1970' so the nonrestrictive clause is fenced off on both sides.",
      ],
      correct: 2,
    },
    reteach:
      "Picture nonrestrictive punctuation as a pair of bookends holding an extra detail cleanly apart from the main sentence. Step 1: Run the Lift-Out Test—cover the middle phrase with your fingers. If the core sentence still identifies the exact same person or thing ('Sylvia Earle earned the nickname Her Deepness'), you NEED two matching bookends on both sides. If lifting it out muddles who or what you mean ('Students who finish lab cleanup early...' -> 'Students...'), it is essential (restrictive), so use ZERO bookends. Step 2: Pick the volume—commas for everyday flow, parentheses for quiet footnotes/numbers, or paired dashes when you want the reader's eyes to snap straight to that interruption.",
    transfer: {
      setting: "Biography report on Ada Lovelace",
      prompt: "You want to spotlight a surprising historical contrast inside a report on Ada Lovelace: 'Ada Lovelace ___ born over a century before electronic computers existed ___ wrote the first published algorithm for a mechanical engine.' Which matched punctuation pair creates strong emphasis cleanly?",
      choices: [
        "Ada Lovelace, born over a century before electronic computers existed—wrote the first published algorithm for a mechanical engine.",
        "Ada Lovelace—born over a century before electronic computers existed—wrote the first published algorithm for a mechanical engine.",
        "Ada Lovelace born over a century before electronic computers existed, wrote the first published algorithm for a mechanical engine.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three sentences from sixth-grade nature reports. Which sentence punctuates BOTH a nonrestrictive element and a restrictive clause accurately?",
      choices: [
        "The peregrine falcon—one of the world's most agile diving birds—nests on skyscrapers that mimic rocky cliffs.",
        "The peregrine falcon, one of the world's most agile diving birds nests on skyscrapers, that mimic rocky cliffs.",
        "The peregrine falcon (one of the world's most agile diving birds—nests on skyscrapers that mimic rocky cliffs.",
      ],
      correct: 0,
      rubric: {
        what: "setting off nonrestrictive and parenthetical elements with matched commas, parentheses, or dashes while leaving restrictive clauses unpunctuated",
        notYet: "Omits one side of a nonrestrictive pair, mixes mismatched marks, or puts commas around essential restrictive clauses.",
        partly: "Uses paired commas around simple appositives, yet struggles to choose parentheses or dashes purposefully or mispunctuates restrictive 'that'/'who' clauses.",
        yes: "Reliably fences nonrestrictive elements with matched commas, parentheses, or dashes matched to rhetorical emphasis and leaves restrictive clauses open.",
      },
    },
  },

  "ccss.writing.6.l.2b": {
    materials: "Grade 6 Morpheme & Homophone Proofreading Card (Roots | Affixes | Sound-Alikes | Dictionary Check) and an astronomy club newsletter",
    stimulus:
      "Astronomy Club Newsletter Draft — Autumn Meteor Shower\n\"Our school principal reminded the commitee to reserve a seperate grassy field far from gymnasium floodlights. Bright parking-lot glare can seriously effect how many Perseid streaks remain visable overhead. Please keep your tripod completely stationery on the tripod mat, and bring an extra fleece jacket because late-night gusts occur occasionaly along the ridge.\"",
    teach:
      "Making accurate spelling your default in Grade 6 combines three habits: unpacking morphemes and root families, separating academic homophones by part of speech and meaning, and verifying stubborn words in a dictionary before publication. Scan the astronomy newsletter for five classic middle-school traps: 'commitee' drops the second 't' ('commit' + '-tee' = 'committee'); 'seperate' hides the root 'par' ('separate' has 'a rat' inside); 'effect' is used as a verb where 'affect' (action verb = influence) belongs; 'visable' uses '-able' instead of Latin-root '-ible' ('vis-' + '-ible' = 'visible', matching 'vision'); 'stationery' (paper with an 'e' for envelope) replaces 'stationary' (standing still with an 'a' for 'at rest'); and 'occasionaly' drops the doubled 'l' ('occasional' + '-ly' = 'occasionally').",
    guided: {
      prompt: "Look at sentences 2 and 3 of the astronomy newsletter: 'glare can seriously effect how many Perseid streaks remain visable' and 'keep your tripod completely stationery'. Which corrected trio repairs all three errors?",
      choices: [
        "affect / visable / stationery",
        "effect / visible / stationary",
        "affect / visible / stationary",
      ],
      correct: 2,
      hint: "Remember: 'affect' is usually the verb (Action), 'visible' pairs with 'vision' ('-ible'), and 'stationary' means standing still ('a' for 'at rest').",
    },
    practice: {
      prompt: "Why does 'occasionally' have two 'l's and 'committee' have two 'm's, two 't's, and two 'e's?",
      choices: [
        "English spelling rules require every academic word longer than eight letters to double at least two consonants.",
        "Adding '-ly' to 'occasional' keeps both 'l's, and 'commit' doubles its final 't' before adding '-tee'.",
        "Greek and Latin science words automatically double their middle consonants whenever two vowels stand nearby.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each frequently misspelled Grade 6 word to the memory anchor or morpheme rule that guarantees the right spelling.",
      pairs: [
        ["'separate' (not 'seperate')", "Keep the 'a' after 'p' (from Latin 'separare')"],
        ["'accommodate' (two c's, two m's)", "Prefix 'ac-' + 'com-' + root 'modate'"],
        ["'principle' vs. 'principal'", "'Principle' = rule; 'principal' = main or school leader"],
        ["'independent' (ends in '-ent')", "Matches word-family noun 'independence'"],
      ],
    },
    check: {
      prompt: "Read these three sentences drafted for a middle-school student council memo. Which sentence spells every single academic word and homophone accurately?",
      choices: [
        "Our student council will recommend a separate budget to accommodate every science club's privilege of borrowing telescopes.",
        "Our student counsel will reccomend a seperate budget to accomodate every science club's privilage of borrowing telescopes.",
        "Our student council will recommend a seperate budget to accommodate every science club's priviledge of borrowing telescopes.",
      ],
      correct: 0,
    },
    reteach:
      "Spellcheckers catch obvious typos, yet middle-school writers reach near-zero spelling errors by layering a quick two-minute personal check on top. First, scan for sound-alikes that spellcheck ignores—pair 'affect' (verb) vs. 'effect' (noun), 'principal' (leader/main) vs. 'principle' (rule), 'stationary' (still) vs. 'stationery' (paper), and 'council' (elected group) vs. 'counsel' (advice). Second, split long words at their seams: 're-' + 'commend' = 'recommend' (one c, two m's), 'un-' + 'necessary' = 'unnecessary' (two n's), 'final' + '-ly' = 'finally' (two l's). Whenever even one vowel feels fuzzy, verify it in a dictionary and add it to your personal four-word trouble list so it never trips you twice.",
    transfer: {
      setting: "Debate club evidence packet",
      prompt: "You are proofreading a partner's debate heading and caption: 'Core Principal: Clean solar transit will positively affect neighborhood air quality and remains financially acessible.' Which edit fixes the two remaining spelling errors?",
      choices: [
        "Change 'affect' to 'effect' and respell 'neighborhood' as 'nieghborhood'.",
        "Keep 'Principal' unchanged and respell 'acessible' as 'accessable'.",
        "Change 'Principal' to 'Principle' and respell 'acessible' as 'accessible'.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate submits four tricky words in a history summary: 'perseverence', 'enviroment', 'reccomend', and 'seperate'. Which list corrects all four spellings accurately?",
      choices: [
        "perseverence / environment / recommend / separate",
        "perseverance / environment / recommend / separate",
        "perseverance / enviroment / reccommend / separate",
      ],
      correct: 1,
      rubric: {
        what: "spelling Grade 6 academic, affixed, and homophone words accurately through morpheme knowledge and reference verification",
        notYet: "Leaves recurring affix, root, or academic-homophone errors unchecked throughout drafted work.",
        partly: "Spells common grade-level words reliably, with occasional slips on doubled consonants, '-ible'/'-able', or meaning-dependent homophones.",
        yes: "Consistently spells Grade 6 vocabulary, affixes, and homophones accurately by applying morpheme rules, careful proofreading, and dictionary checks.",
      },
    },
  },

  "ccss.writing.6.l.3": {
    materials: "Unified Style-Lens Matrix (Sentence Rhythm + Voice & Tone -> Reader Effect) and a dark-sky lighting brochure draft",
    stimulus:
      "Environmental Club Brochure — Protecting Night Skies\nVersion 1 (Uneven Craft): \"Bright streetlamps shine up into the sky. They waste electricity. They confuse migrating birds. They ruin stargazing too. Honestly, blasting giant floodlights straight into space is super goofy and totally messes up owls' bedtime routines.\"\n\nVersion 2 (Unified Craft): \"Unshielded streetlamps cast wasted glare upward instead of onto sidewalks, disorienting nocturnal songbirds and erasing faint constellations. By installing downward-aimed shields, our town can keep crosswalks brightly lit while restoring dark skies for wildlife and stargazers alike. Clear safety and starlight can share the same street.\"",
    teach:
      "Language knowledge becomes real writer's craft when sentence structure and tone pull in the exact same direction. Compare Version 1 and Version 2 of the dark-sky brochure. Version 1 undercuts its own civic message twice: first, four choppy subject-verb sentences drone in one monotonous beat ('Bright streetlamps... They waste... They confuse... They ruin...'); second, the final sentence crashes into jokey slang ('super goofy', 'owls' bedtime routines') that clashes with a town-wide environmental brochure. Version 2 blends BOTH levers of L.6.3 seamlessly: it combines causes into a flowing complex opening, uses a crisp participial phrase ('By installing downward-aimed shields, ...'), lands on a memorable eight-word closing sentence for impact, and holds one respectful, solution-focused civic tone throughout.",
    guided: {
      prompt: "Compare Version 1 and Version 2 of the dark-sky brochure. How do Version 2's sentence patterns and tone work together to achieve one clear rhetorical effect?",
      choices: [
        "Version 2 pairs varied clauses and a crisp closing sentence with a steady civic tone that persuades townspeople constructively.",
        "Version 2 repeats short five-word sentences with casual jokes so townspeople remember the brochure's humorous voice effortlessly.",
        "Version 2 removes technical details about songbirds and crosswalks so the brochure reads like a brief neighborhood announcement.",
      ],
      correct: 0,
      hint: "Look at how Version 2 upgrades BOTH sentence length/openers AND consistent formal word choice to fit a town-wide brochure.",
    },
    practice: {
      prompt: "A sixth grader is writing an orientation welcome sheet for incoming fifth graders visiting middle school. Which combined style choice fits that specific audience and purpose best?",
      choices: [
        "Use dense legal jargon and thirty-word passive sentences so visitors feel intimidated by hallway rules.",
        "Write exclusively in three-word fragments and loud internet slang so the handout reads like a group chat.",
        "Blend warm, encouraging phrasing with varied clear sentences—mixing helpful explanations with short, memorable tips visitors can easily recall.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each middle-school writing purpose to the combined sentence-variety and tone approach that serves it best.",
      pairs: [
        ["Town-council brochure on downward-shielded streetlamps", "Varied explanatory clauses + steady, solution-minded formal tone"],
        ["Suspenseful short story set during a harbor thunderstorm", "Long sensory build-up + sudden short sentences in a tense voice"],
        ["Peer lab-safety poster for sixth-grade chemistry stations", "Clear parallel action lines + direct, supportive instructional tone"],
        ["Literary essay analyzing a novel's central conflict", "Text-linked complex sentences + objective, analytical academic tone"],
      ],
    },
    check: {
      prompt: "A writer revises a choppy, overly casual passage about neighborhood tree planting by fixing every slang phrase into formal wording, yet leaves seven straight sentences starting with 'Trees can...'. What language craft element still needs attention?",
      choices: [
        "The tone is still too informal because the word 'trees' appears more than once.",
        "Sentence variety still stalls the passage—combining ideas and varying sentence openers will let the formal tone flow smoothly.",
        "Nothing else is needed because formal vocabulary alone guarantees engaging middle-school style.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine your writing as an orchestra section: sentence patterns are the rhythm, and tone is the key signature. Even when every note is grammatically legal, a single flat beat or a sudden jokey honk breaks the listener's concentration. Before finalizing any middle-school piece, run a two-question craft check aloud: (1) 'Do my sentences breathe—mixing longer connected ideas with deliberate shorter lines rather than repeating one opener?' and (2) 'Does every phrase match the exact voice my audience expects from first word to last?' When rhythm and voice reinforce each other, readers trust your ideas effortlessly.",
    transfer: {
      setting: "School botanical-garden plaque",
      prompt: "You are revising a draft plaque for a school butterfly garden: 'Milkweed grows tall. Monarch caterpillars eat milkweed leaves. The leaves taste super nasty to hungry birds, which is kinda hilarious.' Which revision aligns BOTH sentence variety and steady tone for visitors?",
      choices: [
        "Milkweed grows tall and nourishes monarch caterpillars, whose leaf diet produces bitter compounds that deter hungry birds naturally.",
        "Milkweed grows tall. Caterpillars munch milkweed leaves. Birds find the leaves gross and fly off.",
        "Whereas tall milkweed sustains monarch caterpillars, the leaves are totally yucky for backyard birds.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three drafts for a middle-school museum guide about ancient sundials. Which paragraph weaves varied sentence patterns and a unified informative voice into one seamless effect?",
      choices: [
        "Ancient builders carved stone sundials. Sundials tracked shadows. Shadows moved across numbered lines. Honestly, staring at a rock to see if you're late for lunch sounds wild today.",
        "Ancient builders carved stone sundials. These stone sundials tracked daily sunlight. Moving shadows crossed carved numerals. People consulted those numerals to organize market hours.",
        "By tracking how a bronze pointer's shadow swept across carved stone numerals, ancient engineers turned steady sunlight into a reliable public clock. Although clouds could pause its reading, the sundial anchored daily market schedules for centuries.",
      ],
      correct: 2,
      rubric: {
        what: "combining varied sentence structures and consistent tone purposefully to fit a piece's audience and effect",
        notYet: "Relies on repetitive sentence templates or mixes jarring tone shifts that undercut the writing's purpose.",
        partly: "Improves either sentence variety or consistent tone in isolation, while leaving the other dimension uneven across the paragraph.",
        yes: "Integrates varied sentence patterns and a cohesive, audience-matched tone smoothly from beginning to end to achieve one unified effect.",
      },
    },
  },

  "ccss.writing.6.l.3a": {
    materials: "Sentence-Pattern Blueprint Deck (Simple Punch | Compound Link | Subordinating Opener | Participial Lead) and a sea-turtle rescue draft",
    stimulus:
      "Monotonous First Draft — Midnight Sea-Turtle Hatchling Watch\n\"We walked onto the dark beach at midnight. We turned off our white flashlights. We saw tiny tracks crossing the wet sand. A baby loggerhead crawled toward a streetlight. Volunteer Maya gently redirected the hatchling toward the surf. The turtle reached a foaming wave. The turtle vanished into the Atlantic.\"",
    teach:
      "When every sentence follows the exact same Subject-Verb-Object mold of seven to ten words, even an unforgettable midnight rescue sounds mechanical. In Grade 6, strong writers vary sentence patterns on purpose—not just to look fancy, but to sharpen cause-and-effect relationships and control pacing. Look how restructuring the hatchling draft wakes the scene up: open with a prepositional or participial phrase ('Switching off our white flashlights at midnight, we stepped onto the dark beach...'), link cause and contrast with a subordinating clause ('When a baby loggerhead veered toward a bright streetlamp, volunteer Maya gently guided it back toward the surf'), and save a crisp short sentence for the dramatic finale ('One wave later, it vanished.'). Variety gives readers clear meaning AND unforgettable rhythm.",
    guided: {
      prompt: "Look at sentences 1–3 of the hatchling draft ('We walked onto the dark beach at midnight. We turned off our white flashlights. We saw tiny tracks crossing the wet sand.'). Which revision breaks the repetitive 'We + verb' opener while sharpening the sequence of actions?",
      choices: [
        "We walked onto the dark beach at midnight, and we turned off our white flashlights, and we saw tiny tracks crossing the wet sand.",
        "After switching off our white flashlights at midnight, we stepped onto the dark beach and spotted tiny tracks crisscrossing the wet sand.",
        "Midnight beach walking happened next. White flashlights clicked off. Tiny sand tracks appeared.",
      ],
      correct: 1,
      hint: "Combine the three choppy 'We...' lines using a time-linking opening phrase so the reader moves smoothly from turning off lights to noticing the tracks.",
    },
    practice: {
      prompt: "Why does saving one short, five-word sentence ('One wave later, it vanished.') RIGHT AFTER two longer descriptive sentences strengthen a paragraph's style?",
      choices: [
        "The sudden shift in length spotlights the decisive moment, creating vivid contrast that long sentences alone would blur.",
        "Short sentences are required at the end of every paragraph by middle-school grammar rules.",
        "Five-word sentences eliminate the need for punctuation or vivid verbs in the rest of the paragraph.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each revised sentence from a nature feature to the sentence-variety technique it demonstrates.",
      pairs: [
        ["Although storm clouds hid the moon, surf foam lit the shoreline.", "Subordinating clause opener showing contrast"],
        ["Flipping sand behind its tiny flippers, the hatchling angled downhill.", "Participial phrase opener adding live motion"],
        ["Every lantern stayed dark.", "Deliberate short simple sentence for dramatic focus"],
        ["Patrols guard the dunes all summer, yet coastal porch lights still pose risks.", "Compound sentence linking two balanced ideas with 'yet'"],
      ],
    },
    check: {
      prompt: "A classmate tries to fix a monotonous paragraph by chaining six clauses together with 'and then' into one 64-word run-on sentence. Why does that revision fall short of L.6.3a?",
      choices: [
        "Standard middle-school prose prohibits using the coordinating conjunction 'and' more than once inside any paragraph.",
        "Subordinating clauses and participial openers belong strictly in formal science essays rather than narrative feature articles.",
        "True variety balances lengths and clause structures purposefully, pairing connected ideas with crisp standalone sentences.",
      ],
      correct: 2,
    },
    reteach:
      "Diagnose flat rhythm in thirty seconds with the First-Word & Word-Count Scan. Circle the opening two words of every sentence in your paragraph and write each sentence's word count in the margin. If four lines in a row start with 'We...' or 'The...' and every number reads '8, 7, 9, 8, 7', your reader's attention is gliding on cruise control. Pick two adjacent sentences that share a cause or timing link and join them with a subordinator ('Because', 'While', 'Before') or an '-ing' opener ('Crouching near the tide line, ...'); then leave one sharp, punchy sentence standing solo so the rhythm rises and falls like real speech.",
    transfer: {
      setting: "School robotics competition recap",
      prompt: "Revise this choppy draft excerpt for the school newsletter: 'The final buzzer sounded. Our robot arm grabbed the foam cube. The arm lifted the cube onto the top shelf. The crowd cheered loudly.' Which revision achieves strong sentence variety and clarity?",
      choices: [
        "The buzzer sounded. The arm grabbed. The arm lifted. The crowd cheered loudly right away.",
        "Just before the final buzzer sounded, our robot arm gripped the foam cube and hoisted it onto the top shelf. The gymnasium erupted.",
        "The final buzzer sounded and our robot arm grabbed the foam cube and the arm lifted the cube onto the top shelf and the crowd cheered.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three versions of a sixth-grade historical scene about the 1903 Wright Flyer. Which passage varies sentence openers, clause structures, and lengths most effectively?",
      choices: [
        "Bracing against a freezing December wind at Kitty Hawk, Orville eased the lever forward while Wilbur sprinted beside the wingtip. The wooden frame shuddered, lifted clear of the rail, and hovered above the sand. Twelve seconds changed aviation forever.",
        "Orville gripped the lever at Kitty Hawk. Wilbur ran beside the wingtip. The wooden frame shook in the wind. It lifted off the track. It flew for twelve seconds. Aviation changed forever.",
        "At Kitty Hawk, Orville braced against wind, and Wilbur ran beside the wingtip, and the wooden frame shook, and it lifted off the rail, and it hovered above sand, and twelve seconds changed aviation.",
      ],
      correct: 0,
      rubric: {
        what: "varying sentence openers, clause combinations, and lengths to clarify relationships, hold interest, and sharpen style",
        notYet: "Repeats uniform subject-verb sentence openings and flat lengths, or strings clauses into uncontrolled run-ons.",
        partly: "Combines a few choppy sentences with basic conjunctions, yet repeats similar openers or misses strategic length contrast.",
        yes: "Purposefully mixes complex clauses, varied openers, compound links, and crisp short sentences to clarify meaning and energize style.",
      },
    },
  },

  "ccss.writing.6.l.3b": {
    materials: "Tone-Thermometer Audit Strip (Objective/Formal | Reflective | Conversational) and a Silk Road exhibit label draft",
    stimulus:
      "Museum Exhibit Label Draft — Caravanserais Along the Silk Road\n\"Between the tenth and sixteenth centuries, roadside inns known as caravanserais sheltered merchant caravans roughly one day's journey apart across Central Asia. Thick stone walls protected pack camels, silk bolts, and spice sacks from bandits and freezing steppe winds. Basically, these ancient rest stops were like mega-cool medieval truck stops where traders hung out and swapped wild gossip over tea. Inside the central courtyard, travelers also exchanged astronomical charts, medical recipes, and papermaking techniques.\"",
    teach:
      "Consistent style and tone tell readers they are listening to one steady, trustworthy writer from the opening title to the final period. Examine the Silk Road exhibit label: sentences 1, 2, and 4 establish a crisp, museum-grade historical voice ('sheltered merchant caravans', 'exchanged astronomical charts'). Then sentence 3 drops through a trapdoor with 'Basically', 'mega-cool', 'hung out', and 'wild gossip'—jarring the reader out of the exhibit! Holding one voice does NOT mean every piece must be stiff; a humorous diary can stay light and playful all the way through, while a formal history label or analytical essay stays measured and precise. The rule is consistency: choose the tone that fits your purpose, then guard every sentence against sudden voice whiplash.",
    guided: {
      prompt: "Look at sentence 3 of the Silk Road exhibit label ('Basically, these ancient rest stops were like mega-cool medieval truck stops where traders hung out and swapped wild gossip over tea.'). Which rewrite restores the label's consistent museum tone while keeping the helpful comparison?",
      choices: [
        "Honestly, these awesome ancient rest stops were pretty much like medieval highway lounges where merchants chilled with tea.",
        "Seriously though, traders totally loved stopping at caravanserais because the tea was fire and the gossip was epic.",
        "These fortified waystations functioned as early trade hubs, giving weary merchants a secure place to share tea and current route news.",
      ],
      correct: 2,
      hint: "Choose the version that matches the measured historical register of sentences 1, 2, and 4 without casual slang.",
    },
    practice: {
      prompt: "A student writes a thoughtful, understated personal narrative about restoring a grandfather's old bicycle, then inserts this line in paragraph 3: 'The rusted brake cable was literally the worst disaster in human history and totally destroyed my vibe!' Why does that line weaken the piece?",
      choices: [
        "Because personal narratives are not allowed to mention mechanical repairs or bicycles.",
        "Because the exaggerated slangy melodrama clashes abruptly with the narrative's thoughtful, grounded voice.",
        "Because every paragraph in a narrative must end with an exclamation mark to show emotion.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each out-of-place sentence to the voice clash it creates inside its surrounding draft.",
      pairs: [
        ["'Basically, tectonic plates just vibe until they smash together.' (in a geology report)", "Casual slang intruding into a formal scientific tone"],
        ["'Pursuant to municipal ordinance 4B, kindly pass the pepperoni.' (in a friendly comic skit)", "Stiff legal jargon intruding into a lighthearted dialogue"],
        ["'This minor typo proves the author was completely clueless!' (in an objective book review)", "Harsh personal jab breaking a fair, analytical tone"],
        ["'OMG, the Roman aqueduct carried water for miles!!!' (in a history museum brochure)", "Text-message abbreviation and exclamation burst breaking exhibit register"],
      ],
    },
    check: {
      prompt: "Which revision of a formal book-review sentence maintains an even, respectful analytical voice?",
      choices: [
        "Although the novel's opening chapters move slowly, the patient setup makes the final courtroom scene far more suspenseful.",
        "The opening chapters are a total snoozefest, yet the courtroom ending is actually super lit.",
        "The opening chapters bore readers to tears, and whoever edited them really dropped the ball before the good part.",
      ],
      correct: 0,
    },
    reteach:
      "Check tone consistency with the One-Narrator Read-Aloud. Read your draft out loud imagining one documentary narrator—or one consistent character—speaking every word into a studio microphone. The instant your voice feels forced to switch from calm museum curator to excited text-message friend (or from warm storyteller to robotic textbook), underline that exact phrase! Swap out the outlier words ('basically', 'mega-cool', 'totally wrecked', 'kinda') for vocabulary that lives on the same rung of the tone ladder as the sentences before and after it.",
    transfer: {
      setting: "National park wildlife brochure",
      prompt: "Read this draft paragraph for a canyon visitor brochure: 'Bighorn sheep navigate sheer sandstone ledges with split hooves whose spongy pads grip steep rock. Watching them scale cliffs is straight-up insane and makes hikers look super clumsy. Visitors should observe herds from at least one hundred yards away using binoculars.' Which edit heals the tone break in sentence 2?",
      choices: [
        "Watching them scale cliffs is low-key wild and makes human hikers look pretty awkward.",
        "Watching them scale cliffs is literally unbelievable and blows every tourist's mind!!!",
        "Their remarkable agility allows them to climb near-vertical slopes that remain inaccessible to human hikers.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three short paragraphs drafted for a middle-school science magazine on honeybee waggle dances. Which paragraph maintains one steady, engaging informative voice from start to finish?",
      choices: [
        "When a scout honeybee returns from a clover field, it performs a figure-eight waggle dance across the vertical comb. Seriously, bees are basically tiny GPS geniuses showing off their sick dance moves! By angling its body relative to gravity, the scout signals the flowers' direction from the sun.",
        "When a scout honeybee returns from a clover field, it performs a figure-eight waggle dance across the vertical comb. By angling its path relative to gravity, the scout signals the blossoms' direction from the sun, while the buzz duration indicates distance. Hive mates follow these precise cues straight to the nectar source.",
        "When a scout honeybee returns from a clover field, it performs a figure-eight waggle dance across the vertical comb. Pursuant to apian behavioral statutes, nectar acquisition is hereinafter communicated. Hive mates zoom out and grab the sweet stuff.",
      ],
      correct: 1,
      rubric: {
        what: "maintaining one consistent style and tone suited to audience and purpose throughout a piece of writing",
        notYet: "Drifts unpredictably between formal phrasing, casual slang, hyperbole, or stiff jargon within the same piece.",
        partly: "Establishes an appropriate tone in the opening sentences, yet allows one or two slangy asides or tonal spikes to break consistency.",
        yes: "Sustains one cohesive, audience-appropriate style and tone seamlessly across every sentence of the piece.",
      },
    },
  },

  // =========================================================================
  // ARGUMENT WRITING (6 skills)
  // =========================================================================

  "ccss.writing.6.w.1": {
    materials: "Five-Part Argument Architecture Map (Claim | Logical Order | Credible Evidence | Linking Clauses | Formal Voice & Earned Conclusion) and a student civic editorial",
    stimulus:
      "Student Civic Editorial — Protected Bike Lanes Around Oakridge Middle School\n\"Oakridge Middle School should partner with the city transportation office to install curb-protected bike lanes along Cedar Avenue before autumn. First, safety data supports separation from car traffic: a 2024 municipal traffic audit recorded fourteen near-misses involving student cyclists along Cedar Avenue's unpainted shoulder, whereas neighboring Maplewood saw a 62 percent drop in bike-car incidents after adding concrete dividers. Second, safer corridors reduce morning drop-off congestion; consequently, bus lanes clear earlier and idling exhaust near classroom windows declines. Because protected lanes shield student riders while easing neighborhood traffic, the school board should place this joint proposal on next month's capital agenda.\"",
    teach:
      "A complete Grade 6 argument does far more than announce a personal preference—it locks five disciplined elements into one cohesive case. Look closely at the Cedar Avenue editorial: (1) it stakes a clear, debatable policy CLAIM in sentence 1; (2) it arranges two distinct REASONS in a deliberate order (student safety first, then community traffic benefits); (3) it backs those reasons with relevant, CREDIBLE evidence from a municipal traffic audit rather than anonymous rumors; (4) it wires claims to reasons explicitly through linking words ('First', 'whereas', 'consequently', 'Because'); and (5) it maintains a FORMAL civic voice from opening line to an EARNED CONCLUSION that grows straight out of the evidence already proven.",
    guided: {
      prompt: "Examine the Cedar Avenue editorial as a complete Grade 6 argument. Which evaluation accurately identifies how all five parts of the argument work together?",
      choices: [
        "It pairs a clear policy claim with logically ordered reasons, municipal audit evidence, explicit cause-effect links, a formal tone, and a conclusion that flows from its proof.",
        "It succeeds primarily because it includes dramatic personal insults directed at car drivers who idle near school entrances.",
        "It leaves out any claim so readers can vote on whether they prefer riding bicycles or walking to Cedar Avenue.",
      ],
      correct: 0,
      hint: "Trace all five parts in the stimulus: debatable claim, ordered reasons, credible audit evidence, linking clauses, formal style, and earned conclusion.",
    },
    practice: {
      prompt: "Suppose a classmate drafts an argument for adding a school-wide compost station by writing: 'Composting rocks! Our cafeteria makes tons of trash, and a random TikTok said banana peels are great. Anyway, we should also repaint the gym bleachers.' Which single diagnosis pinpoints why this draft fails to hold together as a Grade 6 argument?",
      choices: [
        "The draft mentions cafeteria food items like banana peels, which rarely fit formal middle-school essays.",
        "The draft packs its opinion into three short sentences instead of expanding across five equal paragraphs.",
        "The draft mixes casual slang, an unverified social-media claim, missing links, and an off-topic ending.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each excerpt from the Cedar Avenue editorial to the exact architectural role it fulfills in a Grade 6 argument.",
      pairs: [
        ["'Oakridge Middle School should partner with the city... to install curb-protected bike lanes'", "Debatable central claim"],
        ["'a 2024 municipal traffic audit recorded fourteen near-misses'", "Relevant evidence from a credible source"],
        ["'consequently, bus lanes clear earlier and idling exhaust... declines'", "Linking phrasing connecting reason to outcome"],
        ["'Because protected lanes shield student riders while easing traffic, the board should...'", "Concluding section earned by the preceding case"],
      ],
    },
    check: {
      prompt: "During peer review of a complete Grade 6 argument advocating for a later school start time, you find a strong claim, credible pediatric sleep statistics, formal style, and a crisp conclusion—yet the writer jumps randomly between bus costs, sleep science, bus costs again, and homework load. Which revision priority fixes the missing structural pillar?",
      choices: [
        "Replace the pediatric sleep statistics with vivid personal stories about noisy morning alarm clocks.",
        "Group related reasons and evidence into logically sequenced sections linked by clear transition clauses.",
        "Cut the concluding paragraph so the argument finishes abruptly right after the final bus-cost number.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a complete Grade 6 argument as a suspension bridge rather than a pile of bricks. The claim is the roadway destination; the organized reasons are the twin towers; credible evidence forms the steel cables bearing the weight; transition clauses bolt each cable to the roadway; formal style keeps the engineering steady; and the conclusion lands traffic cleanly on the far shore. Before submitting any full argument, check all five spans in order—if even one span drops out (such as credible sourcing or a logical conclusion), repair that exact span before polishing word choice.",
    transfer: {
      setting: "City youth-advisory brief",
      prompt: "You are reviewing three mini-arguments urging the public library to lend portable Wi-Fi hotspots to middle-school families. Which mini-argument holds every Grade 6 argument element together?",
      choices: [
        "Public libraries should launch a hotspot lending program to strengthen homework equity. A 2025 county survey found 18 percent of local middle-school households lack broadband; consequently, students miss cloud tasks. Funding thirty loaners is a practical step toward fair access.",
        "Libraries totally need free Wi-Fi boxes because my friend's router died during math class last Tuesday and everybody knows online assignments get super stressful when screens freeze up. Also, libraries really ought to buy softer beanbag chairs and comic racks for the teen study corner.",
        "Public libraries lend hardcover books, digital audiobooks, magazine issues, and local museum passes to neighborhood cardholders every single week. Some local households own desktop computers in home offices while other families borrow school laptops during evening study hours.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect these three short arguments addressing whether middle schools should offer a daily twenty-minute outdoor break. Which piece demonstrates complete Grade 6 argumentative discipline?",
      choices: [
        "Middle schools should keep sixth graders indoors all day because outdoor breaks are totally pointless and my older cousin insists tiled hallways stay way cleaner than grassy courtyards. Furthermore, district officials should lower the cost of algebra workbooks and repaint gym bleachers next fall.",
        "Many sixth graders enjoy talking with friends outside on shaded picnic benches right after finishing lunch in the cafeteria. Spring sunshine feels warm across northern valleys, and middle-school courtyards frequently include brick walkways, bicycle racks, and young maple trees near the entrance.",
        "Middle schools should schedule a daily twenty-minute outdoor break because brief physical resets sharpen afternoon focus. A university study reported higher math attention after structured recess; furthermore, students return calmer and more collaborative. A short break is a practical boost for learning.",
      ],
      correct: 2,
      rubric: {
        what: "writing a cohesive Grade 6 argument integrating a clear claim, ordered reasons, credible evidence, explicit links, formal voice, and an earned conclusion",
        notYet: "States an unsupported opinion, relies on casual or unverified anecdotes, scatters unrelated points, or ends abruptly without tying back to the claim.",
        partly: "Presents a debatable claim and relevant evidence in a mostly formal voice, with uneven organization, thin claim-reason wiring, or a repetitive ending.",
        yes: "Integrates a clear claim, logically sequenced reasons, credible evidence, explicit linking clauses, consistent formal style, and a conclusion that follows logically.",
      },
    },
  },

  "ccss.writing.6.w.1a": {
    materials: "Claim-vs.-Fact Litmus Card and an Argument Outline Blueprint (Claim -> Reason 1 + Evidence -> Reason 2 + Evidence)",
    stimulus:
      "Student Debate Planning Board — Washable Cafeteria Trays\nCandidate Openers:\n- Opener A: \"Our school cafeteria uses foam lunch trays every weekday.\"\n- Opener B: \"In this essay I am going to talk about lunch trays and cafeteria garbage.\"\n- Opener C: \"Lincoln Middle School should replace single-use foam trays with durable washable trays to cut landfill waste and lower five-year supply costs.\"\n\nUnordered Note Cards:\n1. District purchasing records show washable trays pay for themselves within fourteen months.\n2. Currently, 640 foam trays enter the dumpster daily—over 115,000 trays per school year.\n3. Long-term budget savings can fund fresh salad-bar produce.\n4. Foam does not biodegrade and breaks into lightweight litter around playground drains.",
    teach:
      "Every persuasive case stands or falls in its opening blueprint: you must stake a CLEAR, DEBATABLE CLAIM and arrange your reasons and evidence in a sequence a reader can follow without backtracking. Compare the three candidate openers on the planning board: Opener A merely states an undisputed fact; Opener B announces a vague topic without taking a stand; only Opener C stakes a sharp, debatable claim AND previews the exact two pillars of the case (environmental waste reduction + five-year cost savings). Next, look at the four scrambled note cards: grouping cards 2 and 4 under Pillar 1 (Environmental Impact) and cards 1 and 3 under Pillar 2 (Financial Savings) creates a crisp, logical progression that matches the exact order promised by the claim!",
    guided: {
      prompt: "Compare Candidate Openers A, B, and C on the debate planning board. Why is Opener C the strongest Grade 6 claim introduction?",
      choices: [
        "Opener C avoids taking sides so readers who like foam trays will not disagree.",
        "Opener C states a specific, debatable proposal and clearly maps the two main reasons the essay will develop.",
        "Opener C announces 'In this essay I am going to talk about' to warn readers what subject comes next.",
      ],
      correct: 1,
      hint: "A strong claim takes a debatable stand ('should replace...') rather than stating an obvious fact or simply announcing a topic.",
    },
    practice: {
      prompt: "Look at the four unordered note cards on the planning board. Which outline order arranges those cards cleanly to mirror Opener C's promise (landfill waste first, then five-year supply costs)?",
      choices: [
        "Section 1 (Landfill Waste): Cards 2 and 4 -> Section 2 (Long-Term Costs): Cards 1 and 3",
        "Section 1 (Budget): Cards 2 and 3 -> Section 2 (Cafeteria Menu): Cards 1 and 4",
        "Section 1 (History of Foam): Card 3 alone -> Section 2 (Random Facts): Cards 1, 2, and 4 mixed together",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each opening sentence from sixth-grade argument drafts by whether it is a debatable claim, a plain fact, or a vague topic announcement.",
      pairs: [
        ["Middle schools should expand intramural sports so every student can join without tryout cuts.", "Debatable claim with a clear focus"],
        ["Our district operates three middle schools across the county.", "Undisputed fact (not an argument claim)"],
        ["This paper will discuss school sports and afternoon activities.", "Topic announcement (takes no position)"],
        ["Extending bus routes to 4:45 p.m. is essential so students without parent rides can attend after-school clubs.", "Debatable claim with a clear focus"],
      ],
    },
    check: {
      prompt: "A writer's claim states: 'Our town should build a shaded pedestrian bridge over Highway 9 because it protects student walkers and links two neighborhood parks.' In the body, the writer puts two sentences about park trails, switches to highway safety, then jumps back to park benches, then adds one last highway statistic. What organizational revision does this draft need?",
      choices: [
        "Remove the opening claim entirely so the body paragraphs remain free to move across topics in any order.",
        "Introduce three additional sections about downtown parking meters so the essay reaches a higher word count.",
        "Group all student-safety proof into one section and all park-connection proof into a second matching section.",
      ],
      correct: 2,
    },
    reteach:
      "Use the Two-Question Blueprint Test before writing a single body paragraph. Question 1 (Is it debatable?): Could a thoughtful classmate argue the other side? 'Foam trays exist' fails that test; 'Lincoln Middle School should replace foam trays with washable trays' passes immediately. Question 2 (Do my buckets match my promise?): Sort every research card into labeled reason buckets—such as Bucket A: Waste Reduction, Bucket B: Five-Year Budget—and arrange them in the exact order previewed in your opening claim. When every piece of evidence sits inside the right bucket, your reader glides straight through your logic.",
    transfer: {
      setting: "School board youth testimony",
      prompt: "You want to persuade your principal to open a peer-tutoring study hall during advisory. Which opening statement introduces a sharp claim AND sets up a clear organizational roadmap?",
      choices: [
        "Advisory runs for twenty-five minutes every Tuesday and Thursday across all sixth-grade homeroom classrooms in our district.",
        "Oak Middle School should turn one weekly advisory into a peer-tutoring lounge to strengthen math confidence and build leadership.",
        "In this testimony today, I am going to talk about math homework, weekly advisory schedules, and a few ideas related to peer tutoring.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review these three outline plans for an argument supporting student-run repair cafés at school. Which plan pairs a strong, debatable claim with clean, logical organization?",
      choices: [
        "Claim: Harbor Middle School should host monthly repair cafés to build STEM troubleshooting skills and cut campus e-waste. Body 1: Hands-on learning (tool safety + mentor data). Body 2: Waste reduction (local landfill tonnage + repaired devices).",
        "Claim: Families and students own broken headphones, zippers, backpacks, and calculators every semester across town. Body 1: Early history of pocket calculators. Body 2: A landfill statistic mixed with complaints about cafeteria lunch lines.",
        "Claim: This essay is going to discuss fixing broken gadgets and backpacks at middle school this year. Body 1: A story about my cousin fixing a bike chain last summer. Body 2: Why throwing electronics away bothers me and why science lab is fun.",
      ],
      correct: 0,
      rubric: {
        what: "introducing a clear, debatable claim and organizing supporting reasons and evidence in a logical, reader-friendly sequence",
        notYet: "Opens with an undisputed fact or vague topic statement and scatters evidence across paragraphs without clear grouping.",
        partly: "States a recognizable claim, yet groups two distinct reasons unevenly or breaks the sequence promised in the introduction.",
        yes: "Introduces a sharp, debatable claim and structures all reasons and evidence into clearly sequenced, cohesive sections.",
      },
    },
  },

  "ccss.writing.6.w.1b": {
    materials: "Source-Credibility & Relevance Filter Card (Who published it? | What proof backs it? | Does it directly support this reason?) and a rainwater cistern evidence packet",
    stimulus:
      "Claim: Middle-school campuses in drought-prone regions should install rooftop rainwater cisterns to irrigate athletic fields.\n\nCandidate Evidence Cards:\n- Card 1 (U.S. Environmental Protection Agency WaterSense Report, 2024): A 10,000-gallon school catchment cistern can supply up to 45 percent of spring turf irrigation needs, cutting municipal potable water use during peak dry months.\n- Card 2 (Anonymous comment on LawnForum99): \"My uncle says rainwater tanks look ugly and probably breed giant mosquitoes everywhere.\"\n- Card 3 (Sponsored ad from AquaMega Tanks Inc.): \"Our super-deluxe cisterns are the absolute greatest tanks ever invented—order three today for 10% off!\"\n- Card 4 (State Agriculture Almanac, 2023): \"Most commercial strawberries in coastal valleys are harvested between April and July.\"",
    teach:
      "A claim is only as persuasive as the evidence holding it up. In Grade 6, supporting a claim means passing EVERY candidate fact through a two-stage gate: CREDIBILITY (Does the source come from qualified experts, public agencies, peer-reviewed research, or verified journalism rather than anonymous forums or sales ads?) and RELEVANCE (Does this exact fact prove THIS specific claim and show accurate understanding of the topic?). Inspect the four rainwater cistern cards: Card 2 is an unverified anonymous rumor; Card 3 is a biased sales pitch pushing a discount; Card 4 comes from a respectable almanac yet has nothing to do with irrigating school athletic fields! Only Card 1 clears BOTH gates—an authoritative public-agency report delivering concrete data directly supporting rooftop rainwater catchment.",
    guided: {
      prompt: "Evaluate the four candidate evidence cards for the rainwater-cistern claim. Which card passes BOTH the credibility test and the relevance test?",
      choices: [
        "Card 3, because a commercial tank company naturally has direct experience building and selling large school cisterns.",
        "Card 4, because the State Agriculture Almanac is an established print reference published by experienced regional editors.",
        "Card 1, because the EPA report is an authoritative public source offering concrete irrigation savings tied to the claim.",
      ],
      correct: 2,
      hint: "Check both gates: eliminate anonymous comments, sales promotions, and accurate facts that belong to a completely different topic.",
    },
    practice: {
      prompt: "A classmate argues that Card 4 ('Most commercial strawberries are harvested between April and July') should stay in the rainwater cistern essay 'because it comes from a credible almanac and mentions farming.' What key standard of W.6.1b is the classmate overlooking?",
      choices: [
        "Credible agricultural references are rarely appropriate when a formal essay mentions specific harvest months.",
        "Even a trustworthy source fails as evidence when its detail is off-topic and does not support the writer's claim.",
        "Published print almanacs are generally less reliable for current essays than anonymous online gardening forums.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each potential piece of evidence for a school-garden argument into the exact judgment a Grade 6 editor should make.",
      pairs: [
        ["County agricultural extension study measuring 30% higher vegetable intake after garden labs", "Credible and directly relevant evidence"],
        ["An unsigned social-media post claiming 'school gardens never grow anything'", "Not credible (anonymous, unsupported claim)"],
        ["A seed company's promotional banner promising 'Miracle Beans Overnight!'", "Not credible (commercial sales bias)"],
        ["A verified NASA chart tracking rainfall totals on Jupiter's moons", "Credible source, yet irrelevant to the school-garden claim"],
      ],
    },
    check: {
      prompt: "Why does including a specific, accurately explained figure from the EPA WaterSense report—rather than merely writing 'rainwater helps the earth'—also demonstrate that the writer genuinely understands the topic?",
      choices: [
        "Explaining how a 10,000-gallon cistern offsets 45 percent of irrigation shows real grasp of water conservation beyond vague slogans.",
        "Including any percentage symbol inside a formal sentence automatically persuades skeptical readers without needing further explanation.",
        "Sixth-grade researchers are expected to quote every public agency's complete mission statement before citing one statistic.",
      ],
      correct: 0,
    },
    reteach:
      "Guard your argument paragraphs with the Two-Key Lock: Key 1 is TRUST (Who wrote this? What data or credentials back them? Are they trying to sell me something?), and Key 2 is FIT (Does this fact prove the exact reason in my topic sentence?). If a source is trustworthy yet off-topic, leave it in your notes for another project. If a quote sounds exciting yet comes from an anonymous screen name or paid advertisement, drop it immediately. Two rock-solid, accurately explained facts from credible sources out-argue ten flimsy quotes every single time.",
    transfer: {
      setting: "City parks committee letter",
      prompt: "You are writing an argument claiming that neighborhood parks should plant native prairie grasses instead of high-water turf lawns. Which piece of evidence best strengthens your claim?",
      choices: [
        "An anonymous blog comment by 'GrassHater88' insisting that mowing green turf lawns wastes everyone's Saturday mornings.",
        "A botanical-garden brochure detailing how rare tropical orchids thrive inside climate-controlled glass conservatories.",
        "A state conservation report documenting that deep-rooted native grasses cut summer watering by 60 percent and curb runoff.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate these three body paragraphs written to support the claim that middle-school libraries should stock more audiobooks. Which paragraph supports the claim with credible, relevant evidence and accurate topic understanding?",
      choices: [
        "Libraries should definitely stock more audiobooks because my older neighbor listened to a detective tape during a long family highway trip last July and laughed through every chapter. In addition, traditional hardcover mystery novels rely on thick paper manufactured from pine pulp, which takes up plenty of room on wooden library shelves.",
        "Expanding audiobooks directly broadens reading access for diverse learners. An American Library Association youth-literacy brief reports that pairing narration with print helps developing readers decode complex vocabulary while keeping pace with grade-level novels, inviting more sixth graders into independent reading.",
        "Audiobooks are totally unbeatable according to a promotional flyer from SuperAudioStore.com, which sells annual youth memberships for $14.99 a month and promises instant vocabulary genius to every subscriber who signs up before Friday night using their online coupon banner.",
      ],
      correct: 1,
      rubric: {
        what: "supporting claims with clear reasons and relevant evidence drawn from credible sources while demonstrating accurate topic understanding",
        notYet: "Backs claims with vague opinions, anonymous anecdotes, sales promotions, or off-topic facts that do not support the reason.",
        partly: "Cites at least one trustworthy source, yet leaves one irrelevant fact in the paragraph or barely explains how the evidence proves the claim.",
        yes: "Consistently selects credible, directly relevant evidence and explains accurately how it substantiates each reason and the central claim.",
      },
    },
  },

  "ccss.writing.6.w.1c": {
    materials: "Claim-Reason Connector Chart (Cause/Result | Evidence Bridge | Contrast/Counter-Angle | Reinforcement) and a midday reading-lounge argument draft",
    stimulus:
      "Draft Argument Paragraph — Quiet Midday Reading Lounge\nVersion A (Unwired): \"Oak Creek Middle School should reserve Room 112 as a quiet reading lounge during lunch. Cafeterias reach high decibel levels every day. Some students feel overstimulated before afternoon classes. A 2024 school-climate survey found that 41 percent of sixth graders wanted a calm midday space. Some teachers worry about lunch supervision. Parent volunteers and rotating honor-society mentors can staff the room.\"\n\nVersion B (Wired): \"Oak Creek Middle School should reserve Room 112 as a quiet reading lounge during lunch because crowded cafeterias often reach exhausting noise levels that leave sensitive learners overstimulated before fifth period. Supporting this concern, a 2024 school-climate survey found that 41 percent of sixth graders wanted a calm midday space. Although some teachers understandably worry about supervision logistics, rotating parent volunteers and eighth-grade library mentors can staff the room reliably; consequently, students gain a restorative option without adding faculty duties.\"",
    teach:
      "Even smart facts feel like disconnected puzzle pieces until you wire them together with explicit linking words, phrases, and clauses. Compare Version A and Version B of the reading-lounge paragraph: both versions contain the exact same facts, yet Version A forces the reader to guess how sentence 2 connects to sentence 1 or why sentence 5 suddenly mentions worried teachers! Version B makes every logical wire visible: 'because' links the claim directly to its first reason; 'Supporting this concern,' bridges straight into the survey evidence; 'Although some teachers understandably worry...' signals a fair counter-consideration before pivoting to a solution; and '; consequently,' snaps the whole chain cleanly back to the payoff. Choosing the right connector turns a list of sentences into genuine reasoning.",
    guided: {
      prompt: "Look at Version B of the reading-lounge draft. Which phrase makes the exact logical relationship clear between the supervision concern and the volunteer-mentor solution?",
      choices: [
        "'Although some teachers understandably worry about supervision logistics,' signaling a fair concern before the solution.",
        "'Cafeterias reach high decibel levels every day,' introducing an isolated acoustic fact from lunchroom monitors.",
        "'Room 112 as a quiet reading lounge,' identifying the specific hallway room proposed for midday reading.",
      ],
      correct: 0,
      hint: "Find the subordinating clause that introduces a contrasting worry and links it directly to the practical answer that follows.",
    },
    practice: {
      prompt: "Read these two sentences from an argument favoring later bus departures for robotics club: 'Currently, the last school bus leaves at 3:15 p.m. ___ students without family carpools cannot stay for 4:00 p.m. build sessions.' Which connector signals the true logical relationship between these two ideas?",
      choices: [
        "For example,",
        "In contrast,",
        "As a result,",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each linking word, phrase, or clause to the exact argumentative relationship it clarifies between claims, reasons, and evidence.",
      pairs: [
        ["'This attendance data demonstrates that...'", "Interprets how evidence proves the reason"],
        ["'Although critics point out upfront costs,...'", "Concedes a counter-angle before answering it"],
        ["'Consequently, afternoon focus improves...'", "Signals a logical result or effect"],
        ["'Furthermore, community mentors expand...'", "Adds a reinforcing second line of reasoning"],
      ],
    },
    check: {
      prompt: "A sixth grader replaces every transition in an argument essay with 'Also' ('Also, noise is high. Also, 41% want quiet. Also, teachers worry. Also, volunteers can help.'). Why does repeating 'Also' weaken W.6.1c?",
      choices: [
        "'Also' is treated as informal slang and is discouraged in middle-school essays.",
        "'Also' only stacks items in a list—it hides cause, proof, contrast, and outcome.",
        "Formal arguments work best without any transition words opening sentences.",
      ],
      correct: 1,
    },
    reteach:
      "Think of linking words and clauses as road signs between your claim, your reasons, and your proof. Stop between every two sentences of your argument and ask: 'What is sentence 2 DOING to sentence 1?' If it explains WHY, use 'because' or 'since'. If it proves the point with data, use 'For instance,' or 'Confirming this pattern,'. If it answers a doubt, use 'Although...' or 'While some argue...'. If it states the outcome, use 'Therefore,' or 'Consequently,'. Swap out bland 'Also' and 'And then' fillers for exact relationship signs, and your logic lights up instantly.",
    transfer: {
      setting: "School newspaper editorial",
      prompt: "A writer connects a piece of evidence to their claim about adding hydration stations: 'Older drinking fountains dispense lukewarm water slowly, ___ many students skip drinking water between classes. ___ installing filtered bottle-filling stations encourages healthy hydration throughout the day.' Which pair of connectors makes the claim-reason wiring crisp?",
      choices: [
        "so that / Therefore,",
        "however / On the other hand,",
        "meanwhile / For example,",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three versions of an argument paragraph supporting student-led science demonstrations for younger grades. Which version uses words, phrases, and clauses most effectively to clarify the links among claim, reason, and evidence?",
      choices: [
        "Sixth graders should host science demos for third graders during spring term. Explaining an experiment deepens mastery for student leaders. Our teachers piloted this model last April across three classrooms. Lab quiz scores rose by 12 percent afterward. Some people think planning uses class time. Weekly advisory periods provide twenty open minutes.",
        "Sixth graders should host science demos for third graders during spring term. Also, explaining an experiment aloud deepens personal mastery. Also, last spring's pilot group raised its lab quiz average by 12 percent. Also, some teachers think prep takes class time. Also, weekly advisory periods already provide twenty open minutes for both grades.",
        "Sixth graders should host science demos for third graders because teaching aloud deepens a presenter's own grasp. Confirming this effect, last spring's pilot group raised its quiz average by 12 percent. Although prep takes brief effort, using advisory periods protects core science time while benefiting both grades.",
      ],
      correct: 2,
      rubric: {
        what: "using precise words, phrases, and clauses to clarify explicit logical relationships among claims, reasons, counter-angles, and evidence",
        notYet: "Lists claims and facts back-to-back with no connectors, or repeats generic 'also'/'and' links that blur logical relationships.",
        partly: "Uses basic cause or addition words like 'because' and 'furthermore', yet leaves evidence jumps or counter-considerations loosely connected.",
        yes: "Deploys varied, accurate words, phrases, and clauses to make cause, evidence interpretation, contrast, and consequence unmistakable.",
      },
    },
  },

  "ccss.writing.6.w.1d": {
    materials: "Formal-Voice Revision Checklist (Objective Stance | Precise Vocabulary | Zero Slang/Filler | Measured Punctuation) and a school-board library letter",
    stimulus:
      "Draft Letter to the District School Board — Extended Library Hours\n\"Hey board members! So, I totally think our middle-school library should stay open till 5:00 p.m. on Tuesdays and Thursdays, duh! Right now it closes at 3:10, which is super lame for kids who don't have printers at home. You guys probably don't realize how crazy stressful it gets trying to finish research slides when your Wi-Fi glitches out!! Let's be real—keeping the doors open two extra hours is a no-brainer.\"",
    teach:
      "Establishing and maintaining a formal argumentative style earns instant credibility with adult decision-makers, contest judges, and academic readers. Look at how the draft letter to the school board undermines a strong, practical idea: conversational openings ('Hey board members!', 'So,', 'Let's be real'), slang ('totally', 'duh!', 'super lame', 'no-brainer'), direct second-person finger-pointing ('You guys probably don't realize'), and exclamation clusters ('!!') make the writer sound impatient rather than authoritative. Notice how formal style upgrades the exact same argument without sounding stiff: use a respectful salutation ('Dear School Board Members,'), replace 'I totally think' with a direct third-person claim, choose precise vocabulary ('limits access' instead of 'super lame'), and rely on calm, measured punctuation.",
    guided: {
      prompt: "Look at the opening two sentences of the draft library letter ('Hey board members! So, I totally think our middle-school library should stay open till 5:00 p.m. on Tuesdays and Thursdays, duh!'). Which revision establishes an effective formal Grade 6 arguing voice?",
      choices: [
        "Yo Board Members, I honestly believe our library really needs to stay open late on Tuesdays and Thursdays, okay?",
        "Dear School Board Members, Extending middle-school library hours until 5:00 p.m. on Tuesdays and Thursdays would provide vital academic support for students.",
        "To Whom It May Maybe Concern, Libraries are awesome hangouts and I personally feel closing at 3:10 is super unfair!",
      ],
      correct: 1,
      hint: "Look for a respectful salutation, a direct claim stated without 'I totally think' or slang, and calm period punctuation.",
    },
    practice: {
      prompt: "How should the writer revise 'Right now it closes at 3:10, which is super lame for kids who don't have printers at home' to uphold formal argumentative style?",
      choices: [
        "Closing at 3:10 p.m. currently creates a barrier for students who rely on school printers and quiet workspaces to complete research assignments.",
        "Closing at 3:10 p.m. is honestly pretty awful for kids who are stuck without printers at their houses.",
        "Right now it shuts down at 3:10, which makes zero sense if you don't own a home printer!",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each informal habit spotted in sixth-grade argument drafts to its crisp formal-style replacement.",
      pairs: [
        ["'I totally think uniforms are super annoying.'", "State the claim directly in objective third person"],
        ["'You guys need to wake up and fix the crosswalk!!'", "Address stakeholders respectfully with calm punctuation"],
        ["'Keeping the lab open is a total no-brainer.'", "Replace slang idiom with concrete reasoning ('a cost-effective solution')"],
        ["'So, anyway, here's why recycling rocks:'", "Cut chatty filler and open with a clear thesis transition"],
      ],
    },
    check: {
      prompt: "A classmate worries that writing in a formal style means sounding 'boring, robotic, and full of ten-syllable words nobody understands.' Which explanation corrects that misconception accurately?",
      choices: [
        "Formal argumentative prose requires weaving at least three specialized Latin legal terms into each paragraph.",
        "Formal argumentative style forbids citing local student concerns, survey figures, or neighborhood examples.",
        "Formal style means clear, respectful, objective wording—sharp verbs persuade far better than slang or jargon.",
      ],
      correct: 2,
    },
    reteach:
      "Run the Four-Filter Formal Scan before handing in any Grade 6 argument. Filter 1 (Cut 'I think/believe' crutches): turn 'I believe schools should...' into the stronger, cleaner 'Schools should...'. Filter 2 (Swap slang & contractions overload): upgrade 'super lame', 'kids', 'stuff', and 'tons of' to 'ineffective', 'students', 'materials', and 'substantial'. Filter 3 (Replace 'you guys' finger-pointing): speak to 'readers', 'community members', or 'committee members'. Filter 4 (Calm the punctuation): trade '!!' and all-caps shouting for exact facts—calm confidence always sounds more convincing than volume.",
    transfer: {
      setting: "Principal proposal memo",
      prompt: "You are revising a classmate's closing sentence in a proposal for healthier vending-machine snacks: 'Basically, swapping out sugary soda for trail mix and fruit cups is gonna be way better for everybody's energy, trust me!' Which revision keeps the formal style consistent?",
      choices: [
        "Honestly, trading sugary soda for trail mix and fruit cups will totally boost everybody's afternoon energy, no cap.",
        "Replacing sugary drinks with trail mix and fruit cups will support steadier student energy through afternoon classes.",
        "So yeah, I personally guess switching vending machines to fruit cups and nuts is kinda smarter for afternoon focus!",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three versions of a formal argument excerpt advocating for a middle-school chess club. Which excerpt maintains an authentic, respectful Grade 6 formal voice throughout?",
      choices: [
        "Launching an after-school chess club offers sixth graders a low-cost way to build strategic planning and patient problem-solving. Because starter sets cost under fifteen dollars per board, the program fits a modest budget.",
        "Hey everyone, starting a chess club after school is honestly super cool because chess makes your brain crazy sharp and tournament boards are dirt cheap at fifteen bucks—trust me, you guys will totally love it!",
        "I personally feel like starting a chess club would be kinda fun for sixth graders, and let's be real, fifteen bucks per board isn't much cash anyway so the school should definitely just buy them right now!",
      ],
      correct: 0,
      rubric: {
        what: "establishing and sustaining a clear, objective, respectful formal argumentative voice free of slang and conversational fillers",
        notYet: "Uses pervasive slang, chatty openers, exclamation clusters, or direct casual address ('you guys') throughout the argument.",
        partly: "Maintains formal phrasing in the claim and evidence, yet slips into casual idioms, 'I totally think' hedging, or conversational asides elsewhere.",
        yes: "Consistently sustains an objective, precise, respectful formal arguing style suited to academic and civic audiences.",
      },
    },
  },

  "ccss.writing.6.w.1e": {
    materials: "Earned-Conclusion Checklist (Synthesize Claim Freshly | Echo Proven Reasons | Forward Implication | Zero New Unproved Facts) and a library makerspace essay",
    stimulus:
      "Body Summary of Student Argument Essay — Public Library Makerspaces\n- Claim: Our public library should convert its unused basement storage room into a youth makerspace stocked with sewing machines, microcontrollers, and hand tools.\n- Proven Reason 1: Circulation records from three neighboring towns show youth library visits jumped 38 percent within one year of opening makerspaces.\n- Proven Reason 2: Local hardware businesses pledged donated workbenches and volunteer repair coaches, keeping tax costs minimal.\n\nDraft Conclusions to Evaluate:\n- Ending X: \"In conclusion, our public library should convert its unused basement storage room into a youth makerspace. Also, libraries should start lending out kayaks and mountain bikes because outdoor gear is expensive.\"\n- Ending Y: \"That's all I have to say about makerspaces. Thanks for reading my essay!\"\n- Ending Z: \"Transforming an idle storage room into a community-supported makerspace turns local generosity into hands-on learning. Because neighboring libraries have already documented surging youth attendance at low public cost, approving this space is a practical investment that will keep our library vibrant for the next generation of young builders.\"",
    teach:
      "A strong concluding section earns its final mic-drop by growing directly out of the case you just proved—never by pasting your introduction word-for-word, waving goodbye ('Thanks for reading!'), or smuggling in brand-new, unproven claims at the buzzer. Compare the three endings on the makerspace brief: Ending X copies the opening sentence mechanically and then sabotages unity by suddenly pitching kayaks and mountain bikes with zero prior evidence! Ending Y drops out of formal voice with a generic sign-off. Only Ending Z meets W.6.1e: it synthesizes the core claim in fresh wording, weaves BOTH already-proven pillars (surging youth visits + community-donated low cost) into one cohesive takeaway, and leaves decision-makers with a compelling forward implication.",
    guided: {
      prompt: "Compare Endings X, Y, and Z for the public library makerspace essay. Why does Ending Z fulfill W.6.1e while Endings X and Y fall short?",
      choices: [
        "Ending Z introduces an engaging brand-new proposal about lending kayaks so readers stay surprised on the final line.",
        "Ending Z repeats the opening thesis sentence word for word and signs off with a warm thank-you note to the committee.",
        "Ending Z freshly synthesizes the claim and both proven pillars—youth visits and low cost—into an earned closing step.",
      ],
      correct: 2,
      hint: "Check which ending stays 100% loyal to the two proven reasons without adding unproved ideas or dropping into a chatty sign-off.",
    },
    practice: {
      prompt: "Why is dropping a brand-new statistic or a new unrelated proposal (like lending kayaks) into the concluding paragraph a serious argumentative flaw?",
      choices: [
        "Grade 6 essay conclusions are restricted to a single short sentence summarizing one number.",
        "A conclusion must follow logically from proven body points—new unproven claims break unity.",
        "Municipal libraries are legally prohibited from storing outdoor recreational gear in basements.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each concluding sentence draft to the specific concluding mistake—or strength—it demonstrates.",
      pairs: [
        ["'That is why I wrote this paper, and I hope you enjoyed it.'", "Chatty sign-off that breaks formal argumentative closure"],
        ["'Our school should buy solar panels; moreover, cafeteria pizza needs more cheese.'", "Introduces an unrelated, unproved claim at the very end"],
        ["'By pairing documented energy savings with student STEM monitoring, rooftop solar pays dividends for both our budget and our science classes.'", "Freshly synthesizes proven reasons into an earned takeaway"],
        ["'Our public library should convert its unused basement storage room into a youth makerspace stocked with sewing machines, microcontrollers, and hand tools.'", "Word-for-word copy-paste of the introduction without synthesis"],
      ],
    },
    check: {
      prompt: "An argument essay proved two reasons why middle-schoolers benefit from learning basic bicycle maintenance in shop class: (1) it reinforces mechanical problem-solving, and (2) it helps families save money on commuter repairs. Which concluding sentence follows most logically from those exact two reasons?",
      choices: [
        "Teaching sixth graders brake and tire repair unites mechanical reasoning with family savings, making bike shop a high-value elective.",
        "In addition to bicycle repair, shop teachers should add pottery wheels and French pastry classes because students enjoy creative labs.",
        "In summary, middle schools should definitely teach basic bicycle maintenance in shop class for the two reasons mentioned earlier.",
      ],
      correct: 0,
    },
    reteach:
      "Treat your concluding section like a closing statement in a courtroom: you cannot call a surprise witness who never testified, and you should not just read your opening script aloud a second time. Build every Grade 6 argument ending in three quick moves: Move 1 (Echo in Fresh Words)—restate the heart of your claim without copying sentence 1 verbatim. Move 2 (Pull the Threads Together)—remind readers in one crisp clause how your proven reasons reinforce each other. Move 3 (Zoom Forward)—show the concrete result or next step that follows naturally if your audience accepts the case.",
    transfer: {
      setting: "City transit youth hearing",
      prompt: "Your speech proved that free student bus passes (1) cut morning tardiness by 22 percent in a neighboring district and (2) ease car congestion outside middle schools. Which closing statement earns the strongest ending from that evidence?",
      choices: [
        "That concludes everything I researched about city bus passes and school tardiness—thank you so much for listening today!",
        "Free student bus passes are helpful, and the city council should also construct a brand-new indoor swimming pool near Eastside Park.",
        "When one modest transit pass improves attendance and eases school traffic, funding youth fares benefits students and commuters alike.",
      ],
      correct: 2,
    },
    show: {
      prompt: "An argument essay established that starting a school-wide book-swap shelf (1) gives every student free summer reading choices and (2) keeps outgrown novels circulating instead of collecting dust. Which concluding section follows logically from the argument presented?",
      choices: [
        "In summary, our school should launch a hallway book-swap shelf before summer break begins. Furthermore, the district should purchase forty brand-new laptops and three laser cutters for the robotics lab before next semester starts.",
        "Turning one hallway bookcase into a student-run swap shelf puts free summer books in every hand while keeping outgrown novels circulating. Because it costs nothing to sustain, launching the exchange before June is an easy, high-impact win.",
        "Those are my two main reasons why starting a book swap at our middle school would be super cool for everybody in sixth grade, so thank you for reading my paper and please think about books before summer starts!",
      ],
      correct: 1,
      rubric: {
        what: "writing a concluding statement or section that follows logically from the argument's claims and proven evidence",
        notYet: "Ends abruptly, copies the opening sentence verbatim, uses a casual sign-off, or introduces brand-new unrelated claims.",
        partly: "Restates the claim in a formal tone, yet summarizes only one reason loosely or misses a meaningful closing implication.",
        yes: "Synthesizes the claim and proven reasons in fresh wording and closes with a logical implication or call to action earned by the case.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE / EXPLANATORY WRITING (7 skills)
  // =========================================================================

  "ccss.writing.6.w.2": {
    materials: "Five-Tool Evidence Palette (Facts | Definitions | Concrete Details | Quotations | Examples) and a bioluminescence science article draft",
    stimulus:
      "Informative Draft — Bioluminescence in the Midnight Zone\nVersion 1 (Thin Overview): \"Deep ocean creatures live where sunlight never reaches. Many of them glow in the dark using chemicals in their bodies. This glowing helps them hunt food and stay safe from bigger fish. Scientists think deep-sea light is really important for ocean habitats.\"\n\nVersion 2 (Developed with Varied Evidence): \"Below 1,000 meters—a lightless ocean layer known as the midnight zone—roughly three-quarters of marine species produce their own light through bioluminescence, a chemical reaction in which an enzyme called luciferase oxidizes a light-emitting molecule called luciferin. Rather than generating heat like a light bulb, this 'cold light' serves concrete survival functions. For example, the deep-sea anglerfish dangles a glowing bacterial lure inches above its jaws to draw small crustaceans within reach, while the vampire squid ejects a cloud of sparkling mucus to startle pursuing predators. As marine biologist Dr. Edith Widder explains, 'In the open ocean where there are no trees or rocks to hide behind, light becomes both camouflage and language.'\"",
    teach:
      "Objective W.6.2b challenges sixth-grade informative writers to move far beyond thin generalizations by building out every explanation with five concrete development tools: verified FACTS ('roughly three-quarters of marine species'), clear DEFINITIONS ('bioluminescence, a chemical reaction in which...'), CONCRETE DETAILS (a glowing bacterial lure inches above its jaws), relevant EXAMPLES (anglerfish and vampire squid), and authoritative QUOTATIONS (Dr. Edith Widder's insight). Compare Version 1 and Version 2 on deep-sea life: Version 1 tells readers 'glowing helps them hunt and stay safe' without showing HOW; Version 2 proves every single claim with layered facts, technical definitions, vivid concrete examples, and an expert quote that sharpens understanding.",
    guided: {
      prompt: "Examine Version 2 of the bioluminescence article. How does the writer build out the general point that 'glowing helps deep-sea animals hunt and stay safe'?",
      choices: [
        "By combining two concrete marine examples, an exact definition of bioluminescence, and a specialist quotation.",
        "By bolding and repeating the phrase 'really important for ocean habitats' across the opening and closing lines.",
        "By inviting readers to compare the dark ocean trench with the ceiling lamp inside their own bedroom at night.",
      ],
      correct: 0,
      hint: "Look inside Version 2 for specific marine species, the inline definition of 'bioluminescence', and Dr. Widder's direct quote.",
    },
    practice: {
      prompt: "A writer drafting an informative report on geothermal heat pumps writes: 'Geothermal systems heat buildings using underground warmth.' Which addition best develops that sentence using a concrete detail and an inline definition?",
      choices: [
        "Underground dirt feels nice and cozy during snowy months, and many schools appreciate lowering winter utility bills every year.",
        "Geothermal heat pumps are impressive modern machines built by creative heating engineers who wanted cleaner classroom furnaces.",
        "Circulating fluid through buried loops—pipes laid six to ten feet deep at a steady 55°F—transfers earth warmth indoors.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sentence from Version 2 of the bioluminescence piece to the exact informative development tool (W.6.2b) it uses.",
      pairs: [
        ["'a chemical reaction in which an enzyme called luciferase oxidizes luciferin'", "Definition clarifying a key scientific concept"],
        ["'roughly three-quarters of marine species below 1,000 meters produce light'", "Verified quantitative fact"],
        ["'the vampire squid ejects a cloud of sparkling mucus to startle predators'", "Concrete example showing a mechanism in action"],
        ["'As Dr. Edith Widder explains, \"light becomes both camouflage and language.\"'", "Authoritative expert quotation"],
      ],
    },
    check: {
      prompt: "When selecting quotations and examples for an informative paragraph about how suspension bridges handle wind, which standard should guide your choice?",
      choices: [
        "Pick the longest quotation available even if it mostly describes bridge toll fees rather than wind engineering.",
        "Choose facts, definitions, details, examples, and brief quotes that directly clarify the exact concept being explained—never filler trivia.",
        "Use only quotations so the paragraph contains none of the writer's own explanatory sentences.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever an informative paragraph feels thin or obvious, pull out the Five-Tool Builder's Belt: (1) Fact—can you add a verified measurement, date, or proportion? (2) Definition—will a sixth grader need a key term unpacked right inside the sentence? (3) Concrete Detail—what exact physical part, texture, or process happens? (4) Example—which real species, landmark, or invention shows this principle live? (5) Quotation—does an expert's crisp line illuminate the big idea better than a paraphrase? Aim to weave at least three of those five tools into every core body section.",
    transfer: {
      setting: "Museum botany audio guide",
      prompt: "You are fleshing out a thin museum caption that currently reads: 'Mangrove trees survive in salty coastal water.' Which revision develops the explanation most effectively with relevant facts, a definition, and concrete detail?",
      choices: [
        "Mangroves thrive in brackish water—mixed seawater and river runoff—using root membranes that block up to 90 percent of salt while waxy leaves shed leftover crystals.",
        "Mangrove trees are very special tropical coastal plants that grow near warm sandy beaches and look noticeably unusual to visiting nature tourists during summer boat rides.",
        "Mangrove trees grow near the ocean shore, and many coastal counties nearby also maintain busy fishing harbors, long wooden boardwalks, and historic white lighthouse towers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three informative paragraphs explaining how echolocation works in bats. Which paragraph best fulfills W.6.2b by weaving relevant facts, definitions, concrete details, and an expert quotation?",
      choices: [
        "Bats fly through dark trees at night and rarely bump into branches because they send out very high noises that bounce right back to their ears. Scientists study wild bats inside caves every summer and regularly remark that their nighttime flying skills are truly astonishing to observe up close.",
        "Bats are warm-blooded mammals with thin leathery wings, and several limestone caverns in central Texas shelter millions of free-tailed bats across warm summer months. Thousands of visitors gather beside downtown concrete bridges each evening at sunset to watch dark ribbons of bats spiral into the twilight sky.",
        "Bats navigate pitch-dark woods through echolocation—emitting high-frequency pulses and reading the returning echoes. Clicking up to two hundred times per second, a little brown bat maps a moth smaller than a dime. As ecologist Dr. Hannah ter Hofstede notes, 'Each echo paints a three-dimensional map in pure sound.'",
      ],
      correct: 2,
      rubric: {
        what: "developing an informative topic thoroughly with relevant facts, definitions, concrete details, quotations, and examples",
        notYet: "Relies on broad, general statements with minimal facts, undefined technical terms, or unrelated trivia.",
        partly: "Includes two or three relevant facts or examples, yet misses definitions for unfamiliar terms or drops in an unexplained quotation.",
        yes: "Builds out the explanation thoroughly using tightly relevant facts, clear inline definitions, concrete details, examples, and well-integrated quotations.",
      },
    },
  },

  "ccss.writing.6.w.2.whole-piece": {
    materials: "Complete Explanatory Rubric Map (Strategy | Analyzed Content | Transitions | Discipline Terms | Formal Tone | Earned Closing) and a Roman concrete article",
    stimulus:
      "Student STEM/History Feature — Why Roman Seawater Concrete Outlasts Modern Piers\n\"[Introduction & Thesis] While modern steel-reinforced concrete piers often crack within fifty years of saltwater exposure, ancient Roman harbors built two millennia ago still withstand Mediterranean waves. This durability stems from two deliberate chemical choices: volcanic ash mortar and quicklime mixing.\n[Section 1: Volcanic Ash Reaction] Roman engineers blended lime with pozzolana—fine volcanic ash quarried near Naples—to form a mineral binder. When seawater seeps into microscopic pores, it triggers a reaction that crystallizes interlocking aluminum tobermorite fibers; consequently, ocean waves actually reinforce the stone over decades.\n[Section 2: Self-Healing Lime Clasts] Furthermore, recent MIT materials analysis revealed tiny white calcium pockets called lime clasts embedded throughout Roman walls. Whenever hairline cracks open, incoming water dissolves those clasts into calcium-rich fluid that recrystallizes and seals the gap automatically.\n[Conclusion] By pairing reactive volcanic ash with self-sealing lime pockets, ancient builders engineered a marine material that strengthens with age. Today, civil engineers studying these mineral reactions aim to design longer-lasting coastal seawalls with lower carbon emissions.\"",
    teach:
      "Delivering a complete Grade 6 informative piece (W.6.2) requires orchestrating every craft element into a single, seamless explanation. Trace how the Roman concrete article succeeds whole: (1) it introduces the phenomenon clearly and organizes the body around a tight CAUSE-AND-EFFECT strategy with scannable section headings; (2) it selects and analyzes relevant evidence (pozzolana chemistry + MIT lime-clast findings) rather than dumping random Roman trivia; (3) it wires concepts smoothly with exact transitions ('While', 'consequently', 'Furthermore', 'Whenever'); (4) it speaks the field's authentic vocabulary ('pozzolana', 'mineral binder', 'crystallizes', 'lime clasts') while defining each term in context; (5) it maintains a steady, objective formal tone; and (6) it closes with a conclusion earned straight from the science explained.",
    guided: {
      prompt: "Examine the complete Roman concrete article. Which statement accurately describes how the piece unites its organizing strategy, content analysis, vocabulary, tone, and conclusion?",
      choices: [
        "It tells a first-person travel story about visiting Italian ruins to persuade cities to replace steel harbor bridges.",
        "It uses cause-and-effect headings, analyzes two mineral reactions with defined terms, holds formal tone, and closes smoothly.",
        "It copies general encyclopedia timelines about Roman emperors while leaving key geological terms like 'pozzolana' undefined.",
      ],
      correct: 1,
      hint: "Trace all six pillars across the four sections: cause-and-effect headings, analyzed evidence, transitions, defined technical terms, formal register, and earned conclusion.",
    },
    practice: {
      prompt: "A sixth grader submits a full informative draft on how suspension bridges work. Its introduction, headings, vocabulary, and facts are strong—yet paragraph 2 explains wind resistance, paragraph 3 switches to a jokey aside about 'super wobbly ropes', and the final paragraph stops right after listing cable lengths with zero closing synthesis. Which two W.6.2 whole-piece pillars need revision?",
      choices: [
        "Consistent formal tone (removing the jokey aside) and an earned concluding section that synthesizes the explanation.",
        "Replacing the headings with fictional dialogue and deleting every engineering term.",
        "Shortening the introduction to one word and adding personal opinions about favorite bridges.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each passage element from the Roman concrete article to the Grade 6 informative standard pillar it satisfies.",
      pairs: [
        ["Headings 'Volcanic Ash Reaction' and 'Self-Healing Lime Clasts'", "Clear organizing structure with formatting cues"],
        ["'pozzolana—fine volcanic ash quarried near Naples'", "Domain vocabulary defined accurately in context"],
        ["'; consequently, ocean waves actually reinforce the stone'", "Transition clarifying a cause-and-effect link"],
        ["'By pairing reactive volcanic ash with self-sealing pockets, ancient builders...'", "Conclusion following logically from the explanation"],
      ],
    },
    check: {
      prompt: "Why does W.6.2 emphasize 'selecting, organizing, and ANALYZING relevant content' rather than merely listing every interesting fact a student finds about a topic?",
      choices: [
        "Informative middle-school essays are strictly limited to summarizing facts from only two print books.",
        "Short bulleted lists of unrelated facts usually produce fewer spelling slips than connected paragraphs.",
        "Strong informative prose filters clutter, groups facts by a clear strategy, and explains how they connect.",
      ],
      correct: 2,
    },
    reteach:
      "Check a finished Grade 6 informative piece from 30,000 feet using the Whole-Piece Six-Point Flight Check: (1) Strategy—does one organizing frame (cause-effect, compare-contrast, classification, or definition) govern the whole piece? (2) Content Selection—does every fact explain the thesis rather than wandering into unrelated trivia? (3) Transitions—do readers see how Section 2 builds on Section 1? (4) Discipline Voice—are field terms accurate and clear? (5) Formal Tone—does one steady teaching voice hold throughout? (6) Earned Ending—does the final paragraph pull the explanation together cleanly? When all six lights glow green, the piece flies whole.",
    transfer: {
      setting: "School science symposium handout",
      prompt: "You are selecting which completed sixth-grade draft on urban tree canopies is ready to print as a model symposium handout. Which summary describes a whole informative piece meeting every W.6.2 criterion?",
      choices: [
        "An alphabetical catalog listing fifteen local shade trees from ash to willow, inserting smiley emojis beside leaf facts, and ending abruptly right after 'Oak trees drop acorns in October.'",
        "A cause-and-effect piece with clear headings, defined terms like 'evapotranspiration', smooth links, steady formal tone, and a closing connecting cooling and runoff control to urban resilience.",
        "A passionate editorial urging city councilors to demolish downtown parking decks immediately, backed solely by the student's personal memories of walking along hot pavement after soccer practice.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read these three short complete informative pieces explaining how vaccines train the immune system. Which complete piece best fulfills W.6.2 from introduction to conclusion?",
      choices: [
        "Vaccines protect communities by rehearsing immune defenses before real pathogens arrive. First, a vaccine introduces a harmless antigen blueprint rather than live disease. In response, white blood cells build antibodies and memory cells; consequently, later exposure triggers rapid defense. Turning safe exposure into lasting biological memory protects both individuals and communities.",
        "Vaccines are honestly super cool shots that nurses give you at the clinic! First, you roll up your sleeve and get a tiny bright bandage on your arm. Also, microscopic germs are totally gross and make everybody stay home from school watching cartoons. In conclusion, getting a quick vaccine shot at the doctor's office is really not as scary as people think!",
        "Louis Pasteur conducted microbiology experiments in nineteenth-century France. White blood cells circulate continuously inside human arteries and veins. Neighborhood clinics store labeled glass vials inside temperature-monitored refrigerators behind the nurse's desk, and nurses log batch dates on paper clipboards every weekday morning.",
      ],
      correct: 0,
      rubric: {
        what: "producing a complete, cohesive informative piece uniting clear organization, analyzed content, transitions, domain terms, formal style, and a grounded conclusion",
        notYet: "Presents scattered facts without an organizing strategy, drops out of formal voice, omits transitions, or ends without a logical closing synthesis.",
        partly: "Covers accurate content with a recognizable structure, yet leaves gaps in transitions, domain-term precision, tone steadiness, or concluding synthesis.",
        yes: "Integrates a fitting organizing strategy, well-analyzed relevant evidence, precise transitions, domain vocabulary, steady formal style, and an earned conclusion across one complete piece.",
      },
    },
  },

  "ccss.writing.6.w.2a": {
    materials: "Four-Strategy Organizing Deck (Definition | Classification | Compare-Contrast | Cause-Effect) + Formatting Toolkit (Headings | Tables | Diagrams)",
    stimulus:
      "Earth-Science Writing Assignment Prompts:\n- Topic 1: Explain the three major categories of rock (igneous, sedimentary, metamorphic) and the properties that sort rocks into each group.\n- Topic 2: Explain how P-waves and S-waves from an earthquake are similar in origin yet different in travel speed and the layers of Earth they can cross.\n- Topic 3: Explain how clearing mangrove forests along tropical coastlines leads to heightened storm-surge flooding and shoreline erosion.\n- Topic 4: Explain what 'albedo' means in climate science, unpacking its core properties and real-world surface values.",
    teach:
      "Smart informative writers never force every topic into the same cookie-cutter outline—they pick the organizing strategy that fits the topic's natural logic AND add formatting (headings, tables, labeled diagrams) wherever visual structure helps readers grasp dense ideas quickly. Look at the four Earth-science topics: sorting rocks into igneous, sedimentary, and metamorphic groups begs for CLASSIFICATION (plus a quick three-column trait table); putting P-waves and S-waves side by side demands COMPARE AND CONTRAST; tracing how mangrove loss triggers flooding calls for CAUSE AND EFFECT; and unpacking a specialized scientific concept like 'albedo' calls for EXTENDED DEFINITION. Matching your opening preview, body blueprint, and headings to the right strategy gives readers an instant mental map.",
    guided: {
      prompt: "Match Topic 1 (the three major categories of rock) and Topic 3 (how clearing mangroves leads to storm-surge flooding) to their ideal informative organizing strategies.",
      choices: [
        "Topic 1 -> Narrative Flashback; Topic 3 -> Alphabetical Glossary",
        "Topic 1 -> Cause and Effect; Topic 3 -> Extended Definition",
        "Topic 1 -> Classification; Topic 3 -> Cause and Effect",
      ],
      correct: 2,
      hint: "Sorting items into distinct groups is classification; tracing how one action triggers downstream results is cause and effect.",
    },
    practice: {
      prompt: "For Topic 2 (comparing seismic P-waves and S-waves across speed, motion, and which Earth layers they pass through), which visual formatting element would MOST genuinely aid reader comprehension alongside the paragraphs?",
      choices: [
        "A decorative cartoon illustration of a smiling planet wearing sunglasses beside the margin.",
        "A comparison table showing Wave Motion, Speed, and Liquid-Core Travel for P- and S-waves.",
        "Formatting every alternate sentence in bright neon yellow italics with no section headings.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each Grade 6 informative topic with the single organizing strategy (W.6.2a) that structures its ideas most cleanly.",
      pairs: [
        ["Explaining how volcanic ash, lava viscosity, and gas pressure trigger explosive eruptions", "Cause and effect"],
        ["Explaining the four distinct branches of local county government and each branch's role", "Classification"],
        ["Examining shared principles and key differences between ancient Athens and the Roman Republic", "Comparison and contrast"],
        ["Unpacking what 'biodiversity' means, what it includes, and what it does not mean", "Extended definition"],
      ],
    },
    check: {
      prompt: "Look at this introduction for Topic 2: 'Earthquakes generate two main seismic body waves—primary (P) waves and secondary (S) waves—that originate at the same fault rupture yet behave very differently as they travel through Earth's interior.' Why is this an effective W.6.2a opening?",
      choices: [
        "It introduces the topic clearly and signals a compare-and-contrast structure examining shared origins alongside behavioral differences.",
        "It conceals the two wave categories until the closing section so readers experience suspense like a short mystery story.",
        "It catalogs dozens of specialized geological terms in alphabetical order without indicating how the body sections connect.",
      ],
      correct: 0,
    },
    reteach:
      "Before drafting an informative piece, ask your topic one sorting question: 'What is the main mental job my reader needs to do?' If the reader needs to unpack ONE big concept, choose DEFINITION. If the reader needs to sort items into clean types, choose CLASSIFICATION. If the reader needs to weigh two things side by side, choose COMPARE AND CONTRAST. If the reader needs to trace why something happens and what results follow, choose CAUSE AND EFFECT. Then match your subheadings and any table or labeled chart directly to that exact blueprint so format and prose reinforce one another.",
    transfer: {
      setting: "Middle-school health showcase poster",
      prompt: "You are organizing a digital informational guide explaining three types of renewable electricity used in your state (utility solar arrays, onshore wind turbines, and run-of-river hydro plants), detailing how each group works and its ideal geography. Which structural plan best fits W.6.2a?",
      choices: [
        "Write one uninterrupted 400-word block of prose jumping back and forth among wind blades, coal history, and hydro dams without section headings.",
        "Draft the entire exhibit guide as a playful fictional conversation between a passing rain cloud and a spinning hilltop wind turbine.",
        "Use a classification layout with an overview, three parallel category headings, and a table comparing source, terrain, and peak season.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three planning outlines for an informative report explaining how urbanization increases local flash flooding. Which plan selects the right organizing strategy, preview, and helpful graphic?",
      choices: [
        "Strategy: Alphabetical glossary of weather terms ('Asphalt', 'Culvert', 'Drain', 'Rain', 'Stream') arranged under decorative fonts and paired with an unlabeled snapshot of gray clouds.",
        "Strategy: Cause and effect—Intro previews how concrete alters runoff -> Headings on Soil Absorption vs. Storm-Drain Peaks -> Graphic: Labeled cross-section of forest soil vs. asphalt.",
        "Strategy: Extended definition of the noun 'municipality' followed by three narrative paragraphs comparing suburban baseball parks with high-elevation mountain ski resorts in winter.",
      ],
      correct: 1,
      rubric: {
        what: "introducing an informative topic clearly, selecting a fitting organizational strategy, and integrating purposeful headings or graphics",
        notYet: "Presents information in one unstructured block or applies an organizing pattern and decorative visuals that do not fit the topic.",
        partly: "Introduces the topic and uses basic headings, yet mixes organizing patterns mid-draft or adds graphics that do not clarify key concepts.",
        yes: "Matches topic introduction, body organization (definition, classification, compare-contrast, or cause-effect), headings, and visuals cleanly to enhance reader understanding.",
      },
    },
  },

  "ccss.writing.6.w.2c": {
    materials: "Concept-Link Transition Matrix (Contrast | Cause-Effect | Addition/Elaboration | Classification/Example | Sequence) and an architecture comparison draft",
    stimulus:
      "Informative Comparison Draft — Passive Solar Design vs. Mechanical Air Conditioning\n\"Both passive solar buildings and mechanical air-conditioning systems aim to keep indoor rooms comfortable across shifting seasons. [Slot 1], they achieve temperature control through sharply different methods. Mechanical cooling relies on electric compressors and refrigerant coils that actively pump indoor heat outside; [Slot 2], passive solar architecture uses south-facing windows, thick thermal-mass stone floors, and deep roof overhangs to block high summer sun while capturing low winter rays naturally. [Slot 3] passive structures draw minimal electricity, they dramatically lower monthly utility demand. [Slot 4], passive designs work best in sunny climates with clear architectural orientation, whereas mechanical units can retrofit almost any existing apartment building.\"",
    teach:
      "Informative transitions are not decorative filler—they act like precision gears telling the reader the EXACT relationship between one concept and the next. Look at the four open slots in the architecture article: Slot 1 pivots from a similarity ('Both... aim') to a difference ('sharply different methods'), so a CONTRAST transition like 'However,' fits cleanly. Slot 2 sets passive design directly opposite mechanical cooling, calling for 'by contrast,' or 'on the other hand,'. Slot 3 shows a CAUSE yielding an effect ('minimal electricity' -> 'lower utility demand'), needing 'Because' or 'Since'. Slot 4 adds an important limiting condition or trade-off ('Nonetheless,' or 'Even so,'). Picking exact conceptual transitions prevents readers from losing the thread in dense nonfiction.",
    guided: {
      prompt: "Look closely at Slot 1 and Slot 3 in the passive-solar comparison draft. Which pair of transitions signals the exact relationships between the connected ideas?",
      choices: [
        "Slot 1: 'However,' / Slot 3: 'Because'",
        "Slot 1: 'For example,' / Slot 3: 'Meanwhile,'",
        "Slot 1: 'Therefore,' / Slot 3: 'In contrast,'",
      ],
      correct: 0,
      hint: "In Slot 1, sentence 1 states what BOTH systems share and sentence 2 states how they DIFFER; in Slot 3, minimal electricity CAUSES lower monthly demand.",
    },
    practice: {
      prompt: "Which transition fits Slot 2 cleanly ('Mechanical cooling relies on electric compressors...; [Slot 2], passive solar architecture uses south-facing windows and stone floors...')?",
      choices: [
        "consequently",
        "for instance",
        "by contrast",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each informative transition word or phrase to the exact conceptual relationship it announces to the reader.",
      pairs: [
        ["'Specifically,' / 'To illustrate,'", "Narrows from a general concept to a concrete instance"],
        ["'As a consequence,' / 'Accordingly,'", "Links a mechanism or cause to its measurable result"],
        ["'Conversely,' / 'Whereas'", "Highlights an opposite pattern between two concepts"],
        ["'In addition,' / 'Moreover,'", "Layers a second reinforcing concept onto the first"],
      ],
    },
    check: {
      prompt: "Read this sentence from a student's climate draft: 'Desert night temperatures plunge sharply; for example, dry air holds very little insulating water vapor.' Why does 'for example' mislead the reader here, and what should replace it?",
      choices: [
        "'For example' is incorrect solely because semicolons cannot precede two-word phrases in formal science reports.",
        "The second clause gives the CAUSE of cold nights rather than an instance—replacing it with 'because' fixes the link.",
        "Replacing 'for example' with 'similarly' clarifies that desert temperature and air moisture are identical quantities.",
      ],
      correct: 1,
    },
    reteach:
      "Never grab a transition just because it sounds academic—test its logical direction like a street arrow! Ask what the two neighboring sentences are doing together: going in the SAME direction? ('Furthermore', 'Similarly'). Making a U-TURN into contrast? ('However', 'Conversely', 'Whereas'). Pointing from CAUSE to RESULT? ('Consequently', 'Therefore'). Zooming IN to one example? ('Specifically', 'For instance'). Read the joined sentences aloud; if the arrow points opposite to the meaning, swap the transition immediately until the logic snaps cleanly into place.",
    transfer: {
      setting: "Social studies museum panel",
      prompt: "Complete this museum panel explaining ancient Mesopotamian writing: 'Early clay tokens tracked grain sacks and sheep herds; ___ scribes pressed wedge-shaped cuneiform marks into wet clay tablets to record full laws and poems. ___ cuneiform evolved from simple accounting into literature, historians can reconstruct daily life in Sumer.' Which pair of transitions fits both relationships accurately?",
      choices: [
        "eventually, / Because",
        "however, / In contrast,",
        "for instance, / Although",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three explanatory paragraphs comparing deciduous and evergreen trees. Which paragraph uses fitting transitions to make every conceptual relationship crystal clear?",
      choices: [
        "Deciduous trees drop broad leaves in autumn. Consequently, evergreen pines keep waxy needles all year across cold northern woods. For example, thin broad leaves lose water fast during freezing gusts. Meanwhile, resin-coated pine needles cut winter moisture loss and stay ready for spring.",
        "Deciduous trees drop broad leaves in autumn, and evergreen pines keep waxy needles all year across northern woods. Also, thin broad leaves freeze when soil turns solid. Also, resin-coated needles resist winter water loss. Also, both survival strategies help forest trees conserve scarce energy.",
        "Deciduous trees shed broad leaves before winter; conversely, evergreen conifers keep waxy needles year-round. Because thin leaves lose water rapidly in frozen soil, shedding them conserves moisture. Similarly, resin-coated pine needles limit evaporation, letting evergreens resume photosynthesis during warm winter spells.",
      ],
      correct: 2,
      rubric: {
        what: "choosing accurate, varied transitions to clarify cause-effect, contrast, similarity, elaboration, and sequence among informative concepts",
        notYet: "Omits transitions between concepts, repeats generic 'also'/'and' chains, or inserts mismatched transitions that distort meaning.",
        partly: "Uses straightforward transitions like 'first' and 'however' accurately, yet slips on finer conceptual links such as 'consequently' vs. 'for instance'.",
        yes: "Consistently deploys precise, varied transitions that make every relationship among concepts unmistakable and smooth.",
      },
    },
  },

  "ccss.writing.6.w.2d": {
    materials: "Everyday-to-Discipline Vocabulary Upgrade Table (Vague Word -> Precise Field Term + Inline Gloss) and a plate-tectonics draft",
    stimulus:
      "Science Draft — How Ocean Trenches Form\nVersion 1 (Vague Everyday Wording): \"Big pieces of the Earth's shell bump into each other underwater. The heavier piece goes down underneath the lighter piece and melts a bunch of stuff deep down. That hot melted stuff pushes upward and makes a line of fiery mountains along the edge of the land.\"\n\nVersion 2 (Precise Discipline Language): \"Along convergent plate boundaries, dense oceanic crust slides beneath lighter continental crust in a process called subduction. As the descending slab sinks into the upper mantle, trapped water lowers the melting point of surrounding rock, generating buoyant magma. Rising through fractures in the overlying crust, this magma feeds coastal volcanic arcs such as the Cascade Range.\"",
    teach:
      "Every academic discipline—geology, civics, music theory, ecology, computing—has exact terms built to carry clear meaning in fewer words. Compare Version 1 and Version 2 on ocean trenches: 'big pieces of Earth's shell', 'goes down underneath', 'a bunch of stuff', and 'fiery mountains' leave middle-school science readers with fuzzy images. Version 2 speaks geology's real language—'convergent plate boundaries', 'dense oceanic crust', 'subduction', 'upper mantle', 'buoyant magma', and 'volcanic arcs'—while keeping the prose crystal clear by unpacking 'subduction' right in the sentence! Notice the sweet spot of W.6.2d: trade empty fillers ('stuff', 'things', 'good', 'moves around') for exact verbs and subject-area nouns, AND give unfamiliar technical terms a brief context clue so readers learn the vocabulary effortlessly.",
    guided: {
      prompt: "Compare Version 1 and Version 2 of the ocean-trench explanation. Why does Version 2's vocabulary make the science explanation far stronger than Version 1?",
      choices: [
        "Version 2 piles up obscure Latin geological jargon without offering any clues about what the terms mean.",
        "Version 2 trades vague words like 'melted stuff' for exact terms ('subduction', 'magma') defined in context.",
        "Version 2 strips out technical earth-science processes so younger readers never encounter unfamiliar words.",
      ],
      correct: 1,
      hint: "Notice how Version 2 upgrades vague everyday words into true geology terms while still explaining what 'subduction' does right inside the sentence.",
    },
    practice: {
      prompt: "A student drafting a civics explanation writes: 'The town leaders took a vote to change the paper that says what the town rules are.' Which revision replaces the vague wording with precise Grade 6 civics vocabulary?",
      choices: [
        "The city council voted to amend the municipal charter governing local ordinances.",
        "The important town people made a big choice about the official rule sheet.",
        "The town folks picked yes on switching around some stuff in the rulebook.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each vague everyday phrase from a sixth-grade draft to the precise subject-area phrasing that clarifies its meaning.",
      pairs: [
        ["'water moving through a plant cell's skin' (biology)", "'osmosis across a semipermeable cell membrane'"],
        ["'money a store keeps after paying all its bills' (economics)", "'net profit after operating expenses'"],
        ["'a curve that changes a melody's loudness slowly' (music)", "'a gradual crescendo across four measures'"],
        ["'rock worn down and carried off by wind or streams' (earth science)", "'weathering and sediment erosion'"],
      ],
    },
    check: {
      prompt: "A writer wants to use the biology term 'transpiration' in a sixth-grade report on redwood forests. Which sentence uses the domain term accurately AND ensures readers grasp its meaning cleanly?",
      choices: [
        "Tall redwood trees in California do transpiration all summer long, which is a technical plant-science word.",
        "Coastal redwoods carry lots of tall leafy branches and transpiration things near the tops of their wide trunks.",
        "Through transpiration—water vapor evaporating from tiny leaf pores—redwoods pull moisture high into the canopy.",
      ],
      correct: 2,
    },
    reteach:
      "Upgrade hazy prose with the Vague-Word Hunt. Scan your informative draft and circle every empty placeholder noun ('stuff', 'things', 'area', 'parts') and flat general verb ('goes', 'makes', 'does', 'gets'). Right beside each circle, ask: 'What would a real scientist, historian, engineer, or economist call this exact object or action?' Swap 'water goes up into clouds' for 'surface water evaporates and condenses'; swap 'the king got rid of the rule' for 'the monarch repealed the decree'. Whenever a discipline term is newly introduced to your audience, tuck a five-word gloss right beside it between dashes or commas.",
    transfer: {
      setting: "Aquarium ecosystem display",
      prompt: "You are revising a draft aquarium sign: 'Coral reefs lose their bright color when warm ocean water makes tiny plant helpers leave the coral bodies.' Which upgrade uses accurate marine-biology language clearly?",
      choices: [
        "Coral stuff looks really white when super hot water pushes out the little green roommates.",
        "Coral bleaching occurs when elevated ocean temperatures cause corals to expel the symbiotic algae living within their tissues.",
        "Coral reefs undergo chromatic depigmentation due to thermic marine fluxes impacting endosymbiotic dinoflagellate populations.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three informative sentences explaining how a lever multiplies force in physics. Which sentence demonstrates precise Grade 6 domain language without slipping into vague placeholders or unreadable jargon?",
      choices: [
        "Positioning the fulcrum closer to the load lets a modest downward effort force along the longer lever arm lift a much heavier object.",
        "Putting the balance point near the heavy thing makes pushing down on the stick lift stuff way easier.",
        "Altering the positional locus of the pivotal axis relative to resistive mass optimizes torque proportionality.",
      ],
      correct: 0,
      rubric: {
        what: "explaining informative topics with precise verbs and accurate subject-area vocabulary clarified smoothly for readers",
        notYet: "Relies on vague placeholders ('stuff', 'things', 'moves around') or misuses technical vocabulary without accurate meaning.",
        partly: "Uses several accurate domain nouns, yet leaves vague verbs nearby or drops technical terms in without helpful context cues.",
        yes: "Consistently deploys precise verbs and authentic discipline-specific vocabulary clarified cleanly in context to sharpen explanation.",
      },
    },
  },

  "ccss.writing.6.w.2e": {
    materials: "Objective-Voice Revision Strip (Third-Person Focus | Neutral Evidence Language | Zero Slang/Bias) and an encyclopedia draft on Braille",
    stimulus:
      "Student Encyclopedia Entry Draft — Louis Braille's Tactile Code\n\"In 1824, fifteen-year-old Louis Braille—blinded in a childhood workshop accident—devised a six-dot raised tactile alphabet while studying at the Royal Institute for Blind Youth in Paris. Honestly, it's mind-blowing that a teenager invented something way cooler than the clumsy raised-print books adults were forcing students to read back then! Each Braille cell arranges up to six embossed dots in a two-by-three grid, allowing readers to recognize letters, numbers, and musical notation smoothly beneath one fingertip. If you ask me, Louis Braille deserves way more credit in history class than people usually give him.\"",
    teach:
      "An informative writer acts as a reliable guide rather than a cheerleader or a stand-up comic: setting up and keeping a formal teaching voice lets the facts shine without personal bias or casual detours. Examine the encyclopedia entry on Louis Braille: sentences 1 and 3 sound crisp, informative, and encyclopedic ('devised a six-dot raised tactile alphabet', 'arranges up to six embossed dots in a two-by-three grid'). Sentences 2 and 4 break that formal teaching voice by slipping into chatty first- and second-person commentary ('Honestly, it's mind-blowing', 'way cooler', 'If you ask me', 'deserves way more credit'). Notice that you can still convey the remarkable impact of Braille's achievement formally—by citing concrete historical significance ('compact enough to read beneath a single fingertip', 'adopted worldwide') rather than editorializing.",
    guided: {
      prompt: "Look at sentence 2 of the Braille encyclopedia draft ('Honestly, it's mind-blowing that a teenager invented something way cooler than the clumsy raised-print books adults were forcing students to read back then!'). Which revision restores formal informative style while keeping the key historical contrast?",
      choices: [
        "Seriously though, a teen totally outsmarted adult teachers who were stuck using giant awkward raised-letter books!",
        "You have to admit that fifteen-year-old Louis made something much neater than the old books in Paris.",
        "Although only fifteen, Braille created a compact dot code that proved far faster to read and write than the bulky embossed-letter books then in use.",
      ],
      correct: 2,
      hint: "Remove 'Honestly', 'mind-blowing', 'way cooler', and the exclamation mark; state the historical contrast in calm, third-person wording.",
    },
    practice: {
      prompt: "How should the writer revise sentence 4 ('If you ask me, Louis Braille deserves way more credit in history class than people usually give him.') so the encyclopedia entry closes in a formal, objective informative voice?",
      choices: [
        "I personally believe every middle school should celebrate Louis Braille's birthday with a giant assembly.",
        "Over the following century, Braille's six-dot system expanded worldwide, transforming literacy access for blind readers in dozens of languages.",
        "Basically, nobody gives Louis Braille enough props even though his invention is super helpful today.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each sentence from sixth-grade informational reports into whether it holds a formal informative style or drifts into casual/opinionated tone.",
      pairs: [
        ["'Gutenberg's movable metal type reduced book-production costs across fifteenth-century Europe.'", "Maintains formal, objective informative style"],
        ["'Let's be honest, copying manuscripts by hand sounds like total torture!'", "Drifts into casual commentary and exclamation"],
        ["'By combining oil-based ink with a modified wine press, printers produced uniform pages consistently.'", "Maintains formal, objective informative style"],
        ["'If you ask me, medieval scribes were way too patient for their own good.'", "Drifts into first/second-person opinion aside"],
      ],
    },
    check: {
      prompt: "Why does maintaining a formal, objective style matter especially in informative writing (W.6.2e) compared to a personal blog post?",
      choices: [
        "Informative readers expect clear, unbiased facts delivered in one trustworthy voice rather than personal judgments or slang.",
        "Informative essays are barred from explaining surprising breakthroughs achieved by teenage inventors or field scientists.",
        "Formal academic writing requires exclusively passive verb phrasing and avoids naming specific historical individuals.",
      ],
      correct: 0,
    },
    reteach:
      "Give every informative draft the Encyclopedia Test before you finalize it: imagine your paragraph printed inside a trusted reference book or museum guide. Scan for three telltale tone leaks: (1) Chatty intros ('Honestly,', 'So basically,', 'Guess what?'); (2) Direct 'I/you' opinions ('If you ask me,', 'You won't believe how cool...'); and (3) Slang intensifiers ('super', 'totally', 'way cooler', 'kind of weird'). Replace every leak with calm, third-person phrasing anchored in verifiable fact—the real wonder of your topic speaks louder when your voice stays composed.",
    transfer: {
      setting: "National history museum brochure",
      prompt: "Proofread this draft caption about ancient Egyptian papyrus: 'Workers sliced marsh reeds into thin strips, overlapped them at right angles, and pressed the damp mat flat. Pretty wild how sturdy swamp grass turned out, right? Dried sheets were then glued into scrolls.' Which edit fixes sentence 2 cleanly?",
      choices: [
        "Isn't it totally crazy how plain river grass dried into smooth sheets without falling apart?!",
        "Honestly, I think reed paper turned out way more impressive than heavy Mesopotamian clay tablets.",
        "Natural plant sap bonded the crossed fibers as they dried, forming a smooth, durable writing sheet.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three short informative excerpts explaining how carrier pigeons navigated during historical dispatches. Which excerpt sustains a formal teaching voice from first word to last?",
      choices: [
        "Homing pigeons are honestly nature's coolest feathered mail trucks! Researchers discovered they track sun angles and read Earth's magnetic field, which is super neat if you stop to think about how old-time reporters actually used birds before phones existed!",
        "Homing pigeons orient over hundreds of miles using sun position, low-frequency atmospheric sound, and sensitivity to Earth's magnetic field. Because of this reliable navigation, nineteenth-century news agencies used trained pigeons to relay dispatches rapidly across coastlines.",
        "Wait till you hear how homing pigeons find their lofts—they basically carry built-in compasses inside their beaks, and honestly, nineteenth-century newsrooms loved strapping tiny folded messages onto their legs before telegraph cables reached every coast!",
      ],
      correct: 1,
      rubric: {
        what: "establishing and maintaining an objective, third-person formal teaching style across an informative piece",
        notYet: "Inserts chatty asides, slang, first/second-person commentary, or emotional exclamations throughout informative paragraphs.",
        partly: "Writes mostly in formal informative prose, yet slips into one or two conversational phrases or opinionated adjectives.",
        yes: "Consistently sustains an even, objective, formal informative voice suited to academic and reference writing.",
      },
    },
  },

  "ccss.writing.6.w.2f": {
    materials: "Informative Closing Lens Card (Synthesize Main Explanation | Clarify Broader Significance | Stay Objective | Zero New Unexplained Topics) and a coral-nursery report",
    stimulus:
      "Body Summary of Informative Report — Underwater Coral Restoration Nurseries\n- Central Explanation: Marine scientists propagate heat-tolerant coral fragments on suspended underwater 'trees' to speed reef recovery.\n- Section 1 (Micro-Fragmentation): Cutting healthy donor colonies into fingernail-sized pieces triggers rapid tissue growth—up to twenty-five times faster than natural reef expansion.\n- Section 2 (Outplanting): Once fragments mature after six to nine months, divers epoxy them onto degraded reef skeletons, where neighboring colonies fuse back into protective wave-breaking habitat.\n\nCandidate Concluding Sections:\n- Ending 1: \"That is how coral nurseries work. Also, sea turtles eat jellyfish and sometimes mistake floating plastic bags for food.\"\n- Ending 2: \"By accelerating tissue growth through micro-fragmentation and anchoring resilient colonies back onto damaged reefs, underwater nurseries give struggling ecosystems a measurable head start. As ocean temperatures continue shifting, these restoration techniques offer coastal scientists a practical blueprint for preserving both marine biodiversity and shoreline storm protection.\"\n- Ending 3: \"Everyone should definitely donate money to save coral reefs right now because scuba diving is the best vacation activity ever!\"",
    teach:
      "An informative ending (W.6.2f) differs sharply from both an abrupt stop and a sudden persuasive pitch: it must FOLLOW DIRECTLY from the explanation you just delivered, pulling its core mechanisms together and clarifying why that knowledge matters in the bigger picture. Compare the three endings on coral nurseries: Ending 1 stops flat and then wanders off into an unexplained trivia fact about sea turtles and plastic bags; Ending 3 hijacks an objective science report to preach about donations and scuba vacations! Ending 2 nails W.6.2f: it synthesizes BOTH explained stages (micro-fragmentation + outplanting resilient colonies) in fresh wording and zooms out objectively to their broader ecological significance (biodiversity and shoreline protection).",
    guided: {
      prompt: "Compare Endings 1, 2, and 3 for the coral-nursery informative report. Why does Ending 2 follow most logically from the preceding explanation?",
      choices: [
        "Ending 2 synthesizes micro-fragmentation and outplanting and notes their objective ecological value without drift.",
        "Ending 2 adds fresh marine trivia about sea turtles and plastic litter so the closing feels longer and livelier.",
        "Ending 2 urges readers to donate right away and highlights scuba diving as a memorable summer vacation sport.",
      ],
      correct: 0,
      hint: "Look for the closing that synthesizes what Sections 1 and 2 actually explained while preserving the report's objective scientific voice.",
    },
    practice: {
      prompt: "Why does Ending 3 ('Everyone should definitely donate money... because scuba diving is the best vacation activity ever!') break the concluding rule for an INFORMATIVE piece?",
      choices: [
        "Informative science conclusions are prohibited from mentioning coastal reefs, storms, or ocean wildlife.",
        "Standard informative conclusions must copy the report's title and opening line verbatim in the final slot.",
        "It abandons objective explanation to add an unsupported persuasive plea and personal opinion off-topic.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each closing sentence for a sixth-grade informative essay on solar eclipses by how effectively it follows from the explanation.",
      pairs: [
        ["'When the moon's orbital plane aligns cleanly between Earth and the sun, solar geometry produces both dramatic daytime darkness and rare views of the solar corona.'", "Synthesizes the explained mechanism and its scientific value"],
        ["'That concludes my essay about solar eclipses. I hope you learned a lot!'", "Generic sign-off adding zero conceptual closure"],
        ["'Solar eclipses are cool, and astronauts also plan to build lunar habitats by 2035.'", "Tacks on an unrelated new topic in the final sentence"],
        ["'People who forget eclipse glasses are silly and should stay indoors all afternoon.'", "Slips into personal lecturing instead of objective closure"],
      ],
    },
    check: {
      prompt: "An informative essay explained two ways medieval guilds shaped European towns: (1) setting quality and apprenticeship standards for craftspeople, and (2) funding public hospitals and festivals. Which concluding sentence grows most cleanly out of that explanation?",
      choices: [
        "Medieval guilds operated across France and Germany, and armored knights also competed in jousting tournaments nearby.",
        "By regulating apprenticeships while supporting civic care, guilds acted as both economic engines and community anchors.",
        "In summary, medieval trade guilds did two genuinely notable things inside growing European cities many centuries ago.",
      ],
      correct: 1,
    },
    reteach:
      "Close every informative piece with the Gather-and-Zoom formula—never with 'That's all' or a sudden sales pitch. Step 1 (Gather): sweep the main pieces of your explanation into one crisp sentence using fresh phrasing ('By combining micro-fragmentation with diver outplanting...'). Step 2 (Zoom Out): answer the reader's quiet question, 'So why does understanding this topic matter?'—sticking strictly to objective significance grounded in your facts (how scientists use it, how it shaped history, or how the mechanism affects larger systems). Check that zero brand-new unexplained facts snuck in at the end.",
    transfer: {
      setting: "School engineering exhibit wall",
      prompt: "Your exhibit explanation detailed how modern seismic base-isolators use layered rubber-and-steel bearings to absorb earthquake sway and protect hospital columns. Which closing caption follows logically from that explanation?",
      choices: [
        "By separating a frame from violent ground motion, base-isolation bearings help vital hospitals stay operational after quakes.",
        "Base isolators combine steel plates with rubber pads, and San Francisco also runs famous cable cars up steep downtown hills.",
        "Every coastal mayor must immediately vote to replace concrete sidewalks everywhere because major earthquakes are terrifying!",
      ],
      correct: 0,
    },
    show: {
      prompt: "An informative report explained how composting transforms cafeteria food scraps into nutrient-rich humus through (1) balancing carbon-rich browns with nitrogen-rich greens and (2) aerating piles so aerobic microbes thrive. Which concluding section best satisfies W.6.2f?",
      choices: [
        "In conclusion, composting mixes browns, greens, and microbes inside outdoor bins. Meanwhile, recycling crushed aluminum cans in industrial plants also saves substantial mining electricity and keeps scrap metal out of county landfills.",
        "Those are the main steps of school composting, and honestly I think every sixth grader should love gardening because homegrown summer tomatoes taste way fresher than supermarket produce bought in plastic clamshell trays!",
        "Balancing dry carbon matter, food scraps, and airflow turns cafeteria waste into living humus. Through this biological cycle, school composting cuts landfill volume while returning rich nutrients straight to campus beds.",
      ],
      correct: 2,
      rubric: {
        what: "writing an informative concluding statement or section that synthesizes the preceding explanation and clarifies its objective significance",
        notYet: "Ends abruptly after the last detail, uses a generic sign-off, introduces unrelated facts, or shifts unexpectedly into personal opinion.",
        partly: "Restates the main topic formally, yet leaves out a key strand of the explanation or offers little concluding insight.",
        yes: "Synthesizes the full explanation freshly in an objective voice and closes with a grounded implication that follows naturally from the presented facts.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (5 skills)
  // =========================================================================

  "ccss.writing.6.w.3": {
    materials: "Storyteller's Five-Part Arc Board (Hook & Context | Character-Driven Conflict | Signaled Time/Setting Shifts | Relevant Sensory Craft | Earned Resolution) and a realistic-fiction draft",
    stimulus:
      "Middle-School Realistic Fiction Excerpt — Blackout at Board Four\n\"When the community center lights snapped off mid-move, twelve-year-old Samira kept one fingertip resting gently on her wooden knight so the dark couldn't scatter the board. Across the folding table, her opponent—seventh-grade champion Eli—let out a quiet whistle. 'Don't move a millimeter,' Eli whispered, fumbling for his backpack flashlight. 'You're two moves from trapping my rook, and I'm not losing to a thunderstorm.' Ten minutes later, beneath a ring of steady camp lanterns set along the gymnasium bleachers, Samira finally lifted her knight. Her hands still shook from the sudden thunderclap, yet Eli's grin across the lantern-lit squares told her the real contest had never been about who seemed fearless—it was about staying calm when plans went dark.\"",
    teach:
      "A complete Grade 6 narrative weaves five structural crafts into a single, resonant story rather than reciting a dry list of events ('First I arrived, then the lights died, then I won'). Look at how 'Blackout at Board Four' holds together whole: (1) its opening line hooks readers in live action while orienting them immediately to character (Samira), setting (community center chess match), and crisis (sudden blackout); (2) dialogue and pacing reveal character personality (Eli's competitive honesty and Samira's steady focus) alongside the plot; (3) the transition phrase 'Ten minutes later, beneath a ring of steady camp lanterns...' signals the shift in time and lighting effortlessly; (4) relevant sensory details (resting fingertip on wood, shaking hands, lantern-lit squares) deepen mood without clutter; and (5) the closing reflection grows organically out of Samira's lived experience.",
    guided: {
      prompt: "Analyze 'Blackout at Board Four' as a complete Grade 6 narrative. Which statement best explains how its structural elements unite into one cohesive story?",
      choices: [
        "It succeeds mainly by summarizing every chess opening and move from turn one to turn forty in exact order without dialogue.",
        "It blends an action hook, character dialogue, a clear time shift, focused sensory detail, and a reflective resolution.",
        "It ends abruptly on a lighthearted joke about cafeteria snacks so readers forget about the storm outside the gym.",
      ],
      correct: 1,
      hint: "Look across the whole excerpt for five working pieces: opening hook + orientation, dialogue revealing character, time/setting shift, focused sensory details, and reflective resolution.",
    },
    practice: {
      prompt: "A sixth grader writes a narrative about forgetting their trumpet mouthpiece before a regional band concert: the opening hook and concert-hall setting are vivid, and the transitions between hallway and stage are clear—yet the writer skips the decisive conversation with the band director by writing 'Then I solved it somehow and we played great. The end.' Which two narrative pillars need development?",
      choices: [
        "Developing the central conflict through character dialogue and pacing—plus crafting an earned reflective resolution.",
        "Removing the concert-hall opening description and rewriting the middle as a bulleted checklist of brass-instrument measurements.",
        "Expanding the first paragraph with two extra pages describing what the narrator ate for breakfast two Tuesdays earlier.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each story excerpt from 'Blackout at Board Four' to the core Grade 6 narrative craft element it fulfills.",
      pairs: [
        ["'When the community center lights snapped off mid-move, twelve-year-old Samira...'", "Hook and reader orientation (context, character, inciting moment)"],
        ["'\"You're two moves from trapping my rook, and I'm not losing to a thunderstorm.\"'", "Dialogue revealing character traits and tension"],
        ["'Ten minutes later, beneath a ring of steady camp lanterns...'", "Transition signaling a shift in time and physical setting"],
        ["'the real contest had never been about who seemed fearless—it was about staying calm'", "Earned resolution reflecting on the narrative's meaning"],
      ],
    },
    check: {
      prompt: "Why does a Grade 6 narrative ending ('The lantern-lit squares told her the real contest was staying calm when plans went dark') read stronger than 'Then I went home and ate dinner and went to sleep'?",
      choices: [
        "Middle-school short stories are discouraged from mentioning everyday meals or evening bedtime routines anywhere.",
        "Every polished narrative resolution must conclude with an exclamation point and a dramatic unresolved cliffhanger.",
        "An earned resolution grows out of the conflict and reveals how the experience shifted the character's outlook.",
      ],
      correct: 2,
    },
    reteach:
      "Map any complete Grade 6 story onto five stepping-stones before revising: Stone 1 (Hook + Map)—drop readers into an intriguing moment while grounding who, where, and what is at stake. Stone 2 (Rising Action with Soul)—slow down key turns with dialogue and internal reaction so characters feel real. Stone 3 (Signposted Shifts)—mark every jump in hour or room clearly. Stone 4 (Purposeful Detail)—keep sensory strokes that sharpen tension or mood. Stone 5 (Earned Landing)—let the closing echo how the conflict changed the narrator, rather than tacking on a routine trip home.",
    transfer: {
      setting: "School literary anthology submission",
      prompt: "As a student editor for the sixth-grade literary magazine, you must pick the strongest short-story draft about a neighborhood bake-off. Which draft demonstrates complete Grade 6 narrative architecture?",
      choices: [
        "A detailed procedural draft listing twelve baking steps for sourdough loaves from yeast activation and dough hydration to exact oven heat, complete with a metric conversion table yet zero characters, dialogue, or unfolding conflict.",
        "A story opening as salt ruins a berry glaze, revealing sibling traits through kitchen banter, marking clear half-hour shifts, layering sensory details, and ending with quiet pride over their improvised citrus glaze.",
        "A rambling draft that starts 'Hi, I am going to tell you a story about pies,' leaps randomly from Friday's baking tables back to last summer's beach trip without warning, and ends with 'And then I woke up—it was all a dream!'",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare these three short narrative drafts about learning to ride a tandem bicycle with a visually impaired cousin. Which draft weaves hook, character development, clear sequence shifts, purposeful sensory detail, and an earned resolution into one complete structure?",
      choices: [
        "Before our turn onto the boardwalk, my cousin Jordan tapped my shoulder. 'Call every curb three paces early,' Jordan grinned. 'You steer; I'll bring the horsepower.' Two blocks later, as gravel crunched beside the river bridge, I relaxed my grip on the brakes and matched Jordan's pedal rhythm. Coasting past the boathouse, I realized partnership meant trusting the cadence we built together.",
        "Last Saturday afternoon my cousin Jordan and I went outside to ride our family's blue tandem bicycle down by the river park. First we put on our helmets and adjusted both seats tightly. Next we wheeled the bicycle down the driveway onto the sidewalk. Then we pedaled past two wooden benches and saw three brown ducks near the reeds. Finally we rolled back into the garage and drank cold lemonade.",
        "Tandem bicycles are built with two aligned saddles, two connected sets of pedals, and a synchronized steel timing chain linking both cranksets along an extended frame. The front rider is traditionally called the captain and controls steering, shifting, and braking, while the rear rider is called the stoker and provides steady, balanced pedaling power up hills and across long boardwalk stretches.",
      ],
      correct: 0,
      rubric: {
        what: "structuring a complete narrative with an engaging hook and orientation, character-building techniques, signaled transitions, relevant details, and an earned resolution",
        notYet: "Recites a bare chronological list of events without character development, clear context, or a meaningful resolution.",
        partly: "Establishes a clear situation and event sequence, yet rushes pivotal character interactions or closes abruptly without reflection.",
        yes: "Weaves hook, orientation, character-driven pacing and dialogue, signaled time/setting transitions, relevant sensory craft, and an earned resolution into one cohesive narrative.",
      },
    },
  },

  "ccss.writing.6.w.3a": {
    materials: "Opening Orientation Checklist (Hook | Narrator/Characters | Setting & Context | Logical Event Sequence) and a lakeside mystery opening",
    stimulus:
      "Three Opening Drafts — The Boathouse Key\n- Opening A: \"Hi! My name is Tessa and I am eleven years old and I have brown hair and a yellow raincoat. This story is about the morning my brother and I found a strange key in a boathouse at Pine Lake.\"\n- Opening B: \"He dropped it. Then it splashed. We ran back before the fog cleared, and earlier we hadn't even seen the paddle missing, so nobody knew where the dock started.\"\n- Opening C: \"Fog hung waist-high over Pine Lake's weathered dock as my younger brother Owen knelt beside the bolted boathouse door, holding up a rusted brass key that definitely didn't belong to our family. Half an hour earlier, our only chore had been untying the leaky rowboat for Grandpa's dawn fishing trip. Now, hearing a faint scraping noise from inside the locked shed, Owen looked up at me with wide eyes.\"",
    teach:
      "A magnetic middle-school opening (W.6.3a) pulls off two jobs at once: it HOOKS curiosity immediately AND hands the reader a clear mental MAP—establishing who the narrator and characters are, where and when the scene unfolds, what situation is underway, and an event sequence that flows naturally and logically. Compare the three boathouse openings: Opening A stalls with a clunky textbook introduction ('Hi! My name is Tessa... This story is about...'); Opening B drops readers into chaotic action with zero map (who is 'he'? what splashed? why are events out of order?); Opening C hooks instantly with fog, a mysterious brass key, and a scraping sound inside a locked shed—while smoothly grounding narrator, brother Owen, Pine Lake setting, dawn fishing context, and crisp cause-and-effect order.",
    guided: {
      prompt: "Compare Openings A, B, and C for 'The Boathouse Key'. Why does Opening C succeed where Openings A and B both stumble?",
      choices: [
        "Opening C lists the narrator's exact age, hair color, and raincoat details neatly before any action starts.",
        "Opening C deliberately hides every detail about who the characters are or why they visited Pine Lake.",
        "Opening C hooks curiosity with a strange key and sound while orienting readers to characters, setting, and order.",
      ],
      correct: 2,
      hint: "Look for the opening that balances immediate intrigue (the hook) with clear who/where/when grounding and logical sequence (the map).",
    },
    practice: {
      prompt: "Read these four scrambled plot beats for the next scene of 'The Boathouse Key': (1) Owen slides the brass key into the padlock; (2) A startled river otter darts out from beneath an overturned canoe and splashes into the reeds; (3) Tessa peers cautiously through the crack in the shed door; (4) Both siblings burst out laughing and realize the 'intruder' had simply gotten trapped overnight. Which order unfolds naturally and logically?",
      choices: [
        "2 -> 4 -> 1 -> 3",
        "1 -> 3 -> 2 -> 4",
        "4 -> 1 -> 2 -> 3",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each narrative opening excerpt to the specific W.6.3a hook-and-orientation problem—or strength—it displays.",
      pairs: [
        ["'My name is Marcus and this narrative will tell you about my first robotics scrimmage.'", "Stiff announcement instead of a live scene hook"],
        ["'Suddenly it exploded and she yelled while they hid behind the red thing.'", "Disorienting action with missing context and unnamed characters"],
        ["'Three minutes before the scrimmage buzzer, our robot's left wheel rolled straight across the gym floor toward Judge Patel's shoes.'", "Immediate tension paired with clear time, place, and stakes"],
        ["'Before the bus arrived, we won the trophy, and then we got dressed at 6:00 a.m.'", "Scrambled event sequence that breaks natural cause and effect"],
      ],
    },
    check: {
      prompt: "A writer opens a historical story with: 'As dusk settled over the 1892 harbor warehouse, twelve-year-old apprentice Nadia clutched her lantern and checked the manifest one last time—three crates of tea were missing.' What exact orientation cues did the writer weave smoothly into that single sentence?",
      choices: [
        "Time (1892 dusk), place (harbor warehouse), character role (apprentice Nadia), and launching conflict (missing crates).",
        "Physical appearance traits like Nadia's height, eye color, and preferred variety of imported harbor tea.",
        "A preview summary revealing who took the cargo crates and how the warehouse mystery concludes in the final scene.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a narrative opening like the first ninety seconds of a great film: the camera never freezes on a blank slide reading 'Hello, this movie is about a lost key!' Instead, it opens right inside a living moment while giving the viewer four quiet orientation anchors—WHO is here, WHERE we are standing, WHEN this is happening, and WHAT question pulls us forward. Check your first paragraph with four colored underlines (Who, Where, When, Tension); then number your plot events 1-2-3-4 to be sure every action triggers the next naturally.",
    transfer: {
      setting: "Middle-school suspense workshop",
      prompt: "A classmate drafted this stiff opening for a realistic story about a snowstorm trapping the choir bus: 'Hello, I am Leo and this story is about a winter day when our bus got stuck in snow near Pine Ridge.' Which rewrite keeps the same facts while hooking and orienting readers cleanly?",
      choices: [
        "The bus got stuck fast. Everything outside turned pure white. Somebody near the rear seats shouted out loud while earlier we sang choir scales.",
        "My name is Leo, I sing baritone in sixth-grade choir, and today I will explain why sudden winter snowstorms create travel delays on mountain roads.",
        "When the choir bus tires spun on icy Pine Ridge, forty sixth graders fell silent as blowing snow buried the mile marker outside.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Evaluate these three story openings and sequences about discovering an unmarked time capsule beneath the middle-school courtyard pavers. Which passage best satisfies W.6.3a?",
      choices: [
        "Hi, my name is Priya and my science lab partner is Devon, who sits beside me in sixth-grade homeroom. In this story we dig up an old metal box together. We opened the sealed lid before we even borrowed a garden shovel, and yesterday afternoon Ms. Gomez asked our class to plant yellow bulbs along the brick walkway.",
        "While planting daffodil bulbs in the courtyard, my trowel struck hollow metal beneath the brick border. Devon leaned over as I brushed damp clay off a dented 1976 lunchbox sealed with faded tape. Before touching the latch, we called Ms. Gomez over from the greenhouse.",
        "Hollow metal clanked loudly underground. They grabbed it right away and shook it hard beside the doorway. Inside sat faded class photographs and silver coins, and later that same morning they walked into the middle-school courtyard carrying hand trowels to dig beside some garden bricks.",
      ],
      correct: 1,
      rubric: {
        what: "engaging and orienting readers with clear context, narrator/characters, and a naturally unfolding logical event sequence",
        notYet: "Opens with a formulaic 'This story is about...' announcement, omits essential setting/character context, or orders events confusingly.",
        partly: "Establishes a clear setting and logical sequence, yet relies on a flat summary opening that delays engaging the reader.",
        yes: "Hooks readers immediately in scene while naturally orienting them to context, narrator, characters, and a logical unfolding sequence.",
      },
    },
  },

  "ccss.writing.6.w.3b": {
    materials: "Three-Lever Character Craft Card (Dialogue | Intentional Pacing | Focused Description) and a cello-audition scene draft",
    stimulus:
      "Scene Comparison — Waiting Outside Room 108 for Chair Auditions\nDraft 1 (Plot Summary Only): \"I was really nervous outside the orchestra room before my cello audition. My friend Malik told me not to worry. Then Mr. Ochoa called my name. I played the tricky scale cleanly and felt relieved.\"\n\nDraft 2 (Developed Through Dialogue, Pacing & Description): \"Outside Room 108, I rubbed rosin onto my bow hair three times even though white dust already coated the frog. Across the bench, Malik tapped a silent triplet rhythm against his knee. 'You've nailed that B-flat shift every afternoon since Tuesday,' he murmured, nudging my cello case with his sneaker. 'Stop trying to intimidate the rosin.' When Mr. Ochoa finally eased the door open and nodded my way, the six steps to the music stand stretched out like a bridge over cold water. I drew one steady breath, felt the cedar rib warm against my chest, and let the opening note ring clean.\"",
    teach:
      "Plot tells readers WHAT happened; narrative technique (W.6.3b) makes readers feel WHO is living through it. Look at how Draft 2 brings the cello audition alive using three Grade 6 craft levers: (1) PURPOSEFUL DIALOGUE—Malik's teasing line ('Stop trying to intimidate the rosin') reveals his supportive humor AND exposes the narrator's hidden nerves without ever saying 'I was nervous'; (2) INTENTIONAL PACING—the writer slows the camera down to frame-by-frame motion at the high-stakes threshold ('the six steps to the music stand stretched out like a bridge over cold water') while skipping dull hallway transit; and (3) FOCUSED DESCRIPTION—over-rosining the bow and feeling the warm cedar cello rib show emotion through concrete physical action.",
    guided: {
      prompt: "Compare Draft 1 and Draft 2 of the cello audition. How does Draft 2 develop the narrator and Malik far more effectively than Draft 1?",
      choices: [
        "Draft 2 trades flat labels ('really nervous') for telling action, warm dialogue, and slowed-down doorway pacing.",
        "Draft 2 outlines the European history of stringed cellos and wooden bows from seventeenth-century Italy to today.",
        "Draft 2 skips straight past the hallway wait in one brief clause so readers move swiftly to the final applause.",
      ],
      correct: 0,
      hint: "Look closely at what over-rosining the bow, Malik's dry joke, and the stretched-out 'six steps' reveal about the characters' feelings and stakes.",
    },
    practice: {
      prompt: "A writer drafting a realistic story spends two whole pages detailing every sock and shoe the protagonist put on at 7:00 a.m., then zips past the dramatic confrontation with a teammate in one sentence ('We argued and made up'). Which pacing revision fixes this imbalance?",
      choices: [
        "Expand the morning dressing routine to four detailed pages and remove the teammate conflict from the plot.",
        "Replace every spoken line of dialogue in the story with a brief bulleted summary of who won the debate.",
        "Trim routine morning prep into one crisp line and slow down the confrontation with dialogue and reaction.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative craft sentence to the exact W.6.3b development technique it applies.",
      pairs: [
        ["'\"You left the map in the tent?\" Nina asked, her grin vanishing.'", "Dialogue revealing conflict and shifting mood"],
        ["'Three days of muddy hiking blurred into sore calves and wet wool.'", "Compressed pacing bridging routine time swiftly"],
        ["'My thumb hovered over the 'Send' button while the cursor blinked—once, twice, three times.'", "Slowed-down pacing stretching a decisive beat"],
        ["'Grandpa folded the creased recipe card along its tape-mended seam as if it were gold leaf.'", "Focused description revealing character care and history"],
      ],
    },
    check: {
      prompt: "When is dialogue genuinely developing a character (W.6.3b) rather than padding a page with empty chatter?",
      choices: [
        "Whenever characters exchange ten lines of 'Hi!' / 'How are you?' / 'Fine, how are you?' before anything happens.",
        "When spoken lines expose a character's voice, hidden worry, relationship dynamic, or turning decision while moving the scene forward.",
        "Whenever every line of dialogue uses the tag 'shouted angrily' or 'exclaimed loudly'.",
      ],
      correct: 1,
    },
    reteach:
      "Direct your narrative scene like a skilled movie director controlling a zoom lens. For routine bridges ('walking to the bus', 'waiting two days'), hit fast-forward—compress them into one clear sentence. The instant emotional tension rises (an audition doorway, a tough apology, a broken prototype), hit slow-motion: show what the character's hands are doing (description), let their exact spoken tone slip out (dialogue), and stretch the decisive five seconds so readers feel the stakes right beside them.",
    transfer: {
      setting: "Middle-school memoir revision",
      prompt: "You want to upgrade this flat summary sentence in a personal narrative: 'My older sister was frustrated when I accidentally cracked her sketchbook cover, but she still forgave me.' Which revision develops both characters through dialogue, pacing, and description?",
      choices: [
        "For five silent seconds, my sister stared at the crease across her blue sketchbook. I gripped the tape dispenser nervously until she exhaled and said, 'Ask before stacking encyclopedias on my desk—okay? Hand me the scissors.'",
        "My older sister got really frustrated and annoyed when she walked into her room and saw her cracked blue sketchbook cover on the desk. I felt terrible and immediately said I was sorry. She told me it was fine, and then we went downstairs to set the dinner table.",
        "'Hello,' said my sister as she walked through the door. 'Hi,' I said back softly. 'How was soccer practice today?' she asked cheerfully. 'Pretty good,' I replied, looking down at the carpet. 'Wait—I accidentally cracked your sketchbook cover earlier.'",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect these three revisions of a scene where a nervous sixth grader steps up to deliver a speech at a community meeting. Which passage best uses dialogue, pacing, and description to develop the character and moment?",
      choices: [
        "I walked slowly to the wooden podium at the front of the room feeling extremely scared about reading my notes aloud. My debate coach smiled from the front bench and told me not to worry. I gave my three-minute speech about adding trees to the neighborhood park, and afterward everyone in the folding chairs clapped politely.",
        "First I brushed my teeth upstairs at home, then I laced up my blue canvas sneakers carefully by the hallway mat, then I rode in the back seat of the car for fourteen minutes watching streetlights pass, then we parked near the municipal library steps, and later I walked inside and delivered my speech at the meeting.",
        "As the chair called my name, the folder in my damp palms felt twice as heavy. Beside me, Coach Vega leaned in: 'Talk to the back row like you're showing them our park map—not taking a test.' I stepped to the microphone, waited for the room's murmur to settle, and slid my first chart under the lamp.",
      ],
      correct: 2,
      rubric: {
        what: "developing narrative experiences, events, and characters through purposeful dialogue, controlled pacing, and focused descriptive action",
        notYet: "Summarizes events and emotions flatly ('I felt nervous') with little character-revealing dialogue, uneven pacing, or sparse action detail.",
        partly: "Includes occasional dialogue or physical description, yet rushes climactic moments or includes small-talk lines that do not reveal character.",
        yes: "Uses authentic dialogue, deliberate pacing shifts (compressing bridges and slowing key moments), and telling descriptive actions to bring characters and events vividly to life.",
      },
    },
  },

  "ccss.writing.6.w.3c": {
    materials: "Time-and-Setting Shift Signpost Strip (Sequence | Flashback | Flash-Forward | Simultaneous Location Switch) and a dual-timeline narrative draft",
    stimulus:
      "Dual-Timeline Narrative Draft — Watching the Moon Across Generations\n\"[Scene 1: Present Day] Standing beside the brass telescope on Maple Hill Observatory's terrace, I squinted at the bright sliver of the Sea of Tranquility. 'Your grandmother pointed at that exact crater,' Grandpa said softly.\n[Shift A — Missing Signpost] A black-and-white television flickered inside a humid Houston living room. Twelve-year-old Elena pressed her nose close to the glass screen as Walter Cronkite counted down the final seconds of Apollo 11.\n[Shift B — Missing Signpost] A cool autumn breeze rustled the observatory pine trees, pulling my gaze back from Grandpa's eyes to the eyepiece.\"",
    teach:
      "Stories rarely march forward like a metronome—skilled Grade 6 narrators leap across hours, jump into flashbacks decades earlier, or cut cleanly to another location. Without clear transition words, phrases, and clauses (W.6.3c), those leaps give readers sudden whiplash! Look at the moon-watching draft: jumping cold from Grandpa's terrace in the present straight into a 1969 Houston living room (Shift A), then snapping straight back to the pine trees (Shift B), leaves readers disoriented. Adding exact transition clauses—such as 'Fifty-five summers earlier, in a humid Houston living room...' at Shift A, and 'Returning to the brisk autumn night on Maple Hill...' at Shift B—lets readers cross decades and miles without stumbling once.",
    guided: {
      prompt: "Look at Shift A in the moon-watching draft (jumping from Grandpa's present-day observatory terrace into grandmother Elena's 1969 childhood). Which transition clause signals BOTH the time-frame jump and the setting shift most smoothly?",
      choices: [
        "Next, a glowing black-and-white television flickered steadily inside a small, humid Houston living room.",
        "Fifty-five July evenings earlier, in a humid Houston living room, a black-and-white television flickered.",
        "Also, a glowing black-and-white television flickered steadily inside a small, humid Houston living room.",
      ],
      correct: 1,
      hint: "Choose the transition phrase that explicitly alerts readers to BOTH how far back in time and where geographically the story just shifted.",
    },
    practice: {
      prompt: "Which transition best repairs Shift B, carrying readers smoothly out of the 1969 flashback and back onto Maple Hill's observatory terrace in the present?",
      choices: [
        "Decades later on Maple Hill, an autumn breeze drew me back from Grandpa's memory to the eyepiece.",
        "Then a cool autumn breeze blew across the dark hilltop and shook tall pine trees near a telescope.",
        "Meanwhile, on July 20, 1969, a cool autumn breeze rustled pine needles around the brass eyepiece.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each narrative transition phrase or clause to the exact time or setting shift it signals to the reader.",
      pairs: [
        ["'Three winters before our family moved north,...'", "Flashback into an earlier period"],
        ["'Across town at that very instant, inside the darkened gym,...'", "Simultaneous shift to a second setting"],
        ["'Once the downpour thinned to a steady drizzle an hour later,...'", "Forward time passage within the same setting"],
        ["'By the time autumn arrived and the brass plaque hung on the gate,...'", "Longer leap forward summarizing intervening months"],
      ],
    },
    check: {
      prompt: "A sixth grader writes an adventure story whose transitions read: 'Then we crossed the creek. Then it got dark. Then we climbed the ridge. Then we saw the cabin.' Why does this draft fall short of W.6.3c even though events are in chronological order?",
      choices: [
        "Chronological outdoor stories are discouraged from mentioning creeks, ridges, or woodland cabins.",
        "Grade 6 adventure narratives must insert at least one historical flashback inside every paragraph.",
        "Repeating bare 'Then' skips varied phrases and clauses showing timing, duration, and changing settings.",
      ],
      correct: 2,
    },
    reteach:
      "Treat narrative transitions like scene-change title cards woven straight into prose. Whenever your story's CLOCK jumps (ten minutes later, the previous summer, as soon as the bell faded) OR your CAMERA moves to a new place (downstairs in the woodshop, two blocks away at the bus stop), plant a concrete phrase or clause at the opening of the new sentence. Audit your draft by underlining every shift between scenes—if you see 'Then... Then... Next...' or a blank jump between two places, upgrade each signpost with an exact time/place phrase or subordinating clause ('Before the fog lifted...', 'Back on the dock...').",
    transfer: {
      setting: "Historical fiction workshop",
      prompt: "In a story set during the 1906 San Francisco earthquake, Scene 1 shows a bakery apprentice kneading dough at 5:00 a.m. Scene 2 cuts to her brother boarding an early ferry across the bay at the exact same moment. Which opening transition links Scene 2 seamlessly?",
      choices: [
        "Next week, her older brother walked steadily onto an early commuter ferry crossing the calm harbor bay.",
        "At that same pre-dawn hour, two miles east along the waterfront, her brother stepped onto the ferry.",
        "Finally, her older brother loved wooden boats and leaned against the damp deck railing watching gulls.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read these three short multi-scene narrative excerpts about preparing for a winter lantern parade. Which excerpt uses varied transition words, phrases, and clauses most effectively to signal both sequence and shifts in time and setting?",
      choices: [
        "For two snowy afternoons in the art room, our squad glued rice paper over willow frames. By Saturday dusk, as we carried the finished lanterns onto the riverwalk, candlelight glowed on blue snow. Meanwhile, across the footbridge, the brass ensemble struck up the march.",
        "We glued white rice paper onto willow frames in the art room during afternoon club. Then it was Saturday evening by the frozen riverwalk downtown. Then all the paper heron candles glowed softly. Then the middle-school brass ensemble started playing the opening march across the wooden footbridge.",
        "In the crowded school art room we glued delicate willow frames while snow fell steadily outside. Warm candlelight glowed brightly against blue drifts along the icy path. The brass ensemble marched steadily across the long footbridge while sticky white rice paper finished drying on our studio tables.",
      ],
      correct: 0,
      rubric: {
        what: "using varied transition words, phrases, and clauses to clarify event sequence and signal shifts in time frame or setting cleanly",
        notYet: "Jumps abruptly between times or locations without cues, or repeats monotonous 'then'/'next' markers throughout.",
        partly: "Uses basic chronological transitions within one scene, yet leaves flashbacks or location switches under-signaled.",
        yes: "Deploys varied transition words, phrases, and clauses naturally to guide readers smoothly through sequence, time leaps, and setting changes.",
      },
    },
  },

  "ccss.writing.6.w.3d": {
    materials: "Detail Relevance Sieve (Does this word/detail sharpen mood, character, or conflict? | Keep vs. Cut) and a desert dust-storm narrative draft",
    stimulus:
      "Personal Narrative Draft — Caught in a Sonoran Dust Storm\n\"As the afternoon horizon turned a bruised copper color, grit began stinging our cheeks along the canyon switchback. My uncle's hiking boots were size ten-and-a-half, bought on sale last April at an outlet mall near Phoenix that also sells camping stoves and turquoise keychains. Suddenly a wall of ochre dust swallowed the saguaro silhouettes ahead, dropping visibility to twenty paces while hot wind hissed through dry creosote branches. Pulling bandanas tight over our noses, we crouched behind a granite boulder whose rough shade smelled sharply of baked dust and rain-starved sage.\"",
    teach:
      "Vivid sensory writing is NOT about cramming adjectives into every square inch—it is about choosing PRECISE words and RELEVANT descriptive details that serve the story's mood, tension, or character, and ruthlessly cutting bright distractions! Examine the Sonoran dust-storm draft: 'bruised copper', 'grit stinging our cheeks', 'ochre dust swallowed the saguaro silhouettes', 'hissed through dry creosote', and 'baked dust and rain-starved sage' immerse readers straight into urgency and survival. Now spot the clutter in sentence 2: the boot shoe size, April outlet sale, camping stoves, and turquoise keychains may be concrete details, yet they completely hijack the suspense! Strong Grade 6 writers sharpen verbs and nouns ('stinging', 'swallowed', 'hissed') and keep ONLY sensory details that earn their place in the scene.",
    guided: {
      prompt: "Inspect sentence 2 of the Sonoran dust-storm draft (about the uncle's boot size and the Phoenix outlet mall). Why should a Grade 6 editor cut that sentence even though it contains specific details?",
      choices: [
        "Because hiking boots and retail stores are too ordinary to mention in any piece of fiction.",
        "Because the sentence lacks enough adjectives like 'shiny', 'bright', and 'extraordinary'.",
        "Because those shopping details are irrelevant to the rising storm danger and interrupt the scene's taut mood and urgency.",
      ],
      correct: 2,
      hint: "Ask the Relevance Question: does knowing where the boots went on sale in April deepen the storm conflict, or does it pull the reader straight out of the canyon?",
    },
    practice: {
      prompt: "Look at this vague draft line from a spooky attic scene: 'The really big old door made a loud bad sound when it moved in the dark room.' Which rewrite uses precise words and relevant sensory detail without piling on bloated filler?",
      choices: [
        "The extraordinarily gigantic, super-ancient wooden door created an unbelievably loud, terrifyingly horrible noise when it moved slowly inside the pitch-black shadowy attic room.",
        "Iron hinges groaned as the warped oak door swung inward, stirring a faint draft of cedar dust across the darkened attic.",
        "The door opened inside the upstairs storage room, which had twelve cardboard boxes stacked near an aluminum ladder purchased in 2018.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each descriptive choice from student narratives into whether it adds precise, relevant sensory craft or introduces distracting/vague wording.",
      pairs: [
        ["'Frost feathered the bus window, blurring streetlights into pale halos.' (quiet winter ride)", "Precise, mood-building sensory detail"],
        ["'My backpack had three zippered pockets and cost $29.99 online.' (mid-fire-drill evacuation)", "Irrelevant catalog detail breaking scene tension"],
        ["'The soup smelled really nice and tasted pretty good to everyone.' (family reunion scene)", "Vague, unspecific phrasing needing sharper sensory nouns"],
        ["'Copper chimes clattered against the porch rail as thunder rolled up the valley.' (approaching storm)", "Relevant auditory detail heightening anticipation"],
      ],
    },
    check: {
      prompt: "What makes 'Iron hinges groaned as the warped oak door swung inward' stronger than 'The very old big wooden door made a really loud screechy noise when it opened'?",
      choices: [
        "One exact verb ('groaned') and concrete nouns deliver sharper sound and weight than stacked 'very'/'really' adverbs.",
        "Strings of adverbs like 'very' and 'really' violate formal standard English comma rules whenever they precede adjectives.",
        "Middle-school narrative style requires keeping action sentences under ten words whenever a character enters a dark room.",
      ],
      correct: 0,
    },
    reteach:
      "Run every descriptive sentence through two quick lenses: the Precision Lens and the Relevance Sieve. Through the Precision Lens, replace weak modifier piles ('very big loud storm') with a single concrete noun and exact verb ('gale rattling the shutters'). Through the Relevance Sieve, ask: 'Does this detail reveal character, advance the plot, or deepen the mood right now?' If a sparkling detail about a character's lunchbox or a store receipt slows down a storm rescue or championship free throw, save it for another story—restraint is what makes the kept sensory details glow.",
    transfer: {
      setting: "Creative-writing peer workshop",
      prompt: "A classmate's story describes a tense final minute of a neighborhood soccer tiebreaker: 'Rain pelted my forehead as mud sucked at my cleats along the penalty arc. The stadium lights were manufactured by a company in Ohio that also builds airport runway beacons. Across the chalk line, the goalkeeper shifted her weight onto her toes.' Which editorial advice best applies W.6.3d?",
      choices: [
        "Cut the muddy cleats and goalkeeper's stance so the paragraph highlights the Ohio lighting factory's aviation history.",
        "Insert five vivid adverbs such as 'extremely', 'fiercely', and 'unbelievably' directly ahead of 'pelted' and 'shifted'.",
        "Cut the Ohio lighting detour and keep the crisp sensory cues—pelting rain, mud, and stance—that heighten match tension.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three versions of a narrative moment describing a sixth grader stepping onto a lakeside wooden pier right before dawn. Which version selects precise words and strictly relevant sensory details?",
      choices: [
        "The very cool early morning was super pretty and really quiet near the nice brown dock by the big cold water while some birds made sounds.",
        "Damp cedar planks creaked beneath my sneakers as silver mist curled off the still cove. Farther down the shoreline, a lone loon's tremolo echoed once and faded into the pines.",
        "I stepped onto the cedar pier, which measured twenty-four feet long by six feet wide and used galvanized carriage bolts available at local lumberyards, while mist hovered over the cove.",
      ],
      correct: 1,
      rubric: {
        what: "conveying narrative moments with precise verbs/nouns and relevant sensory details while cutting distracting clutter",
        notYet: "Relies on vague general adjectives ('nice', 'very big') or piles in irrelevant catalog facts that disrupt mood and action.",
        partly: "Includes several vivid sensory phrases, yet leaves a few wordy intensifiers or off-focus descriptive detours unedited.",
        yes: "Consistently selects sharp verbs, exact nouns, and strictly relevant sensory details that deepen mood, setting, and conflict.",
      },
    },
  },

  // =========================================================================
  // PRODUCTION, REVISION, PUBLISHING & STAMINA (4 skills)
  // =========================================================================

  "ccss.writing.6.w.4": {
    materials: "TAP Alignment Triangle (Task | Audience | Purpose -> Development + Organization + Style) and three community-garden writing briefs",
    stimulus:
      "One Topic (Riverside Community Garden) — Three Distinct Writing Briefs:\n- Brief 1 (City Parks Grant Application): Purpose = secure $1,500 for raised cedar beds; Audience = municipal finance reviewers.\n- Brief 2 (Neighborhood Bulletin-Board Flyer): Purpose = recruit Saturday cleanup volunteers; Audience = busy local families walking past the grocery store.\n- Brief 3 (School Magazine Personal Column): Purpose = reflect on how tending squash plants shifted the writer's patience; Audience = middle-school peers.\n\nDraft Excerpt Under Review:\n\"Section 2 — Projected Budget & Maintenance Plan: Funds will cover twelve untreated cedar frames ($960), organic compost delivery ($340), and lockable hose timers ($200). Weekly watering schedules will be maintained by three rotating parent-student teams, ensuring zero added municipal labor costs.\"",
    teach:
      "Clear, coherent writing (W.6.4) happens when three core levers—DEVELOPMENT (what details you choose), ORGANIZATION (how you lay them out), and STYLE (how your voice sounds)—all lock cleanly onto your Task, Audience, and Purpose (TAP). Examine the draft excerpt about cedar frames, itemized dollar totals, and zero added municipal labor costs: its budget development, numbered section organization, and crisp fiscal style match Brief 1 (the City Parks Grant Application) like a custom key! Put that exact same budget paragraph onto a grocery-store volunteer flyer (Brief 2), and busy neighbors walk right past; put it inside a personal magazine reflection (Brief 3), and peers wonder where the story went. Checking TAP alignment BEFORE drafting prevents off-target work.",
    guided: {
      prompt: "Look at the stimulus draft excerpt ('Section 2 — Projected Budget & Maintenance Plan...'). Which of the three Riverside Community Garden briefs does its development, organization, and style align with, and why?",
      choices: [
        "Brief 1 (City Parks Grant), because itemized costs, formal headings, and objective fiscal tone fit municipal reviewers.",
        "Brief 2 (Neighborhood Flyer), because busy grocery shoppers need itemized lumber invoices before volunteering on Saturday.",
        "Brief 3 (School Magazine Column), because personal reflections rely on formal accounting tables instead of narrative scenes.",
      ],
      correct: 0,
      hint: "Match the excerpt's three clues—dollar breakdowns (development), section heading (organization), and formal fiscal tone (style)—to the audience that needs those exact features.",
    },
    practice: {
      prompt: "Now suppose you are writing Brief 2 (the Neighborhood Bulletin-Board Flyer to recruit Saturday cleanup volunteers). Which combination of development, organization, and style fits THAT audience and purpose?",
      choices: [
        "Five dense single-spaced paragraphs tracing the ancient agricultural history of vegetable beds with formal academic footnotes.",
        "A reflective first-person diary monologue describing a rainy afternoon without mentioning the date, address, or start time.",
        "An inviting headline, scannable bullets (Date, Time, Location, Tools), and warm phrasing passersby absorb at a glance.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each middle-school writing task and audience to the exact alignment of development, organization, and style it calls for.",
      pairs: [
        ["Lab procedure card for sixth-grade science partners", "Safety details + numbered sequential steps + crisp imperative voice"],
        ["Editorial urging the town council to add a crosswalk", "Traffic data + claim-reason-conclusion flow + respectful civic formality"],
        ["Personal memoir column for the school literary magazine", "Lived sensory scene + narrative arc + reflective first-person voice"],
        ["Museum wall caption for visiting families", "Key historical facts + brief two-part chunking + clear accessible formal voice"],
      ],
    },
    check: {
      prompt: "A student writes a detailed, well-organized, formal science report explaining how bicycle gears work—when the assignment prompt actually asked for an argument persuading the principal to install covered bike racks. Why does the submission fall short of W.6.4 despite strong grammar?",
      choices: [
        "Detailed middle-school science reports about bicycle gears generally require at least ten labeled diagrams to qualify.",
        "Its explanatory content and purpose miss the assigned persuasive task and decision-maker audience completely.",
        "Formal grammar and technical terms should be avoided whenever students submit written requests to a school principal.",
      ],
      correct: 1,
    },
    reteach:
      "Before typing word one, draw a quick three-corner TAP Triangle at the top of your scratch sheet: T = Task (report, flyer, argument, narrative?), A = Audience (council, peers, younger kids, neighbors?), P = Purpose (inform, persuade, recruit, reflect?). Underneath, write one matching decision for each craft pillar: Development ('What proof or details does THIS audience need?'), Organization ('Headings, bullets, narrative arc, or claim-reasons?'), and Style ('Formal civic, warm welcoming, or reflective story?'). Whenever all three pillars echo your TAP triangle, coherence locks right in.",
    transfer: {
      setting: "Middle-school orientation packet",
      prompt: "The principal asks you to draft a one-page welcome guide helping nervous incoming fifth graders navigate locker combinations, lunch lines, and club sign-ups. Which draft plan shows the strongest W.6.4 alignment?",
      choices: [
        "Reassuring voice organized under three clear question headings ('Lockers', 'Lunch', 'Clubs') with practical tips and a map.",
        "Stern disciplinary language copying district legal policy statutes in unbroken ten-point columns without any section headers.",
        "A lively science-fiction adventure story set on Mars that skips middle-school lockers, cafeteria lines, and afternoon clubs.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare these three short drafts all written for the SAME assignment: a concise safety notice reminding middle-school art students how to store ceramic clay so projects do not crack overnight. Which draft makes development, organization, and style agree completely with the task, purpose, and audience?",
      choices: [
        "Potters have shaped earthen clay since Neolithic settlements across Mesopotamia and Anatolia. Mineral composition varies widely by river basin, and ceramic kiln vitrification typically occurs above 1,800 degrees Fahrenheit in modern art studios.",
        "Last Thursday afternoon I left my pinch-pot clay mug sitting uncovered on the back counter while chatting with table partners and oh no, by Friday morning it looked like a dry desert canyon—seriously heartbreaking after two whole days of sculpting!",
        "Keep Clay Crack-Free Overnight: (1) Mist the surface lightly with water; (2) Wrap the piece in a damp paper towel; (3) Seal it inside a labeled plastic bag with your name and period before setting it on the drying shelf.",
      ],
      correct: 2,
      rubric: {
        what: "aligning content development, organizational format, and voice/style coherently to match task, purpose, and audience",
        notYet: "Writes in a mismatched genre, omits details the target audience requires, or uses an organization and tone ill-suited to the task.",
        partly: "Matches the general topic and audience, yet uses an uneven format or voice that only partially fits the stated purpose.",
        yes: "Consistently harmonizes content development, structure, and tone to serve the exact task, purpose, and audience with clarity.",
      },
    },
  },

  "ccss.writing.6.w.5": {
    materials: "Two-Stage Revision-vs.-Editing Compass (Global Revision: Ideas/Structure/New Approach | Surface Editing: Grammar/Punctuation/Spelling) and peer conference notes",
    stimulus:
      "Peer & Teacher Revision Conference Log — Youth Coding Workshop Draft\nStudent's Original Draft Plan: Opened with three long paragraphs listing the inventor of the first vacuum-tube computer in 1945, then squeezed a single two-sentence pitch at the very end asking the library to host a Saturday Scratch-and-Python club for middle-schoolers.\n\nConference Feedback Notes:\n- Peer Partner (Devon): \"I didn't even realize you were proposing a Saturday coding club until the last two lines! Your evidence about 28 classmates signing the interest sheet is super strong—move that right up front.\"\n- Teacher (Ms. Patel): \"Consider trying a fresh structural approach: cut the 1945 computer history detour, open directly with student demand, and save comma/spelling polish for your second pass.\"",
    teach:
      "Real writers never confuse polishing commas with genuine REVISION. Grade 6 standard W.6.5 asks you to drive a full, recursive writing cycle—planning, globally revising, rewriting, or even trying a fresh approach when a draft's angle stalls, and saving surface editing for after the big architecture works! Look at the conference log on the coding-workshop proposal: fixing two misspelled words inside three off-topic paragraphs about 1945 vacuum tubes would leave the proposal broken. Taking Devon's and Ms. Patel's guidance seriously means executing a bold GLOBAL REVISION first—cutting the irrelevant history detour, trying a fresh opening anchored in student demand (28 classmates on the interest sheet), reorganizing the body around club logistics, and ONLY THEN running a clean surface-editing pass for mechanics.",
    guided: {
      prompt: "Based on Devon's and Ms. Patel's conference notes, which next move best demonstrates purposeful Grade 6 revision rather than premature surface editing?",
      choices: [
        "Run spellcheck on the three paragraphs about 1945 vacuum-tube computers, fix two stray commas, and turn the draft in as written.",
        "Cut the 1945 detour, open with the club pitch and 28-student tally, expand club logistics, and polish mechanics afterward.",
        "Remove the 28-student interest tally from the closing paragraph because Devon suggested moving it during peer workshop.",
      ],
      correct: 1,
      hint: "Distinguish big-picture restructuring (global revision / trying a new approach) from cosmetic typo fixes.",
    },
    practice: {
      prompt: "After a first draft of an informative report feels flat and confusing, why is 'trying a new approach' (such as changing from chronological story order to a clear cause-and-effect layout) a sign of a strong sixth-grade writer rather than wasted work?",
      choices: [
        "Recognizing when a structure fights its purpose and rebuilding around a sharper blueprint yields clearer writing.",
        "Starting a draft over automatically earns higher rubric marks even when the new version still confuses readers.",
        "Grade 6 revision rules prohibit reusing any well-written sentences or verified facts from an initial rough draft.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each writer's action into the exact stage of the Grade 6 writing and revision cycle (W.6.5) it represents.",
      pairs: [
        ["Sketching a two-pillar claim outline and sorting note cards before drafting", "Planning"],
        ["Cutting an off-topic opening and reordering paragraphs to spotlight key evidence", "Global revision (or trying a new approach)"],
        ["Checking paired nonrestrictive commas, pronoun case, and homophone spelling", "Surface editing and proofreading"],
        ["Asking a peer where an explanation felt unclear and weighing concrete changes", "Incorporating peer/adult guidance thoughtfully"],
      ],
    },
    check: {
      prompt: "During a peer workshop, your partner writes one vague comment on your essay: 'Looks cool, good job!' How can you actively drive your own revision cycle rather than stopping there?",
      choices: [
        "Assume zero improvements are needed and skip rereading the essay before uploading the final document to class.",
        "Abandon the draft and write a brand-new essay on an unrelated topic without revisiting the assigned rubric.",
        "Ask your partner two focused questions—like 'Where did my argument feel thin?'—to gather actionable revision advice.",
      ],
      correct: 2,
    },
    reteach:
      "Run your revision cycle in the right order with the ARMS-then-CUPS workflow. First, focus on big-picture ARMS (Add missing proof, Remove off-topic detours, Move buried ideas into logical order, Substitute sharper angles or a whole new approach if the draft stalls). Ask a peer or teacher targeted questions about clarity and persuasion while the clay is still soft! Only AFTER the ideas and structure stand firm do you switch to CUPS (Capitalization, Usage, Punctuation, Spelling) so you never waste ten minutes proofreading a paragraph you later cut.",
    transfer: {
      setting: "History essay revision conference",
      prompt: "Your sixth-grade history teacher notes that your essay on the transcontinental railroad has accurate dates and clean spelling, yet reads like a dry timeline that never answers the prompt's actual question ('How did the railroad reshape western towns?'). What is your strongest W.6.5 revision move?",
      choices: [
        "Switch the body font to an eye-catching display typeface and add a decorative railroad border while keeping every sentence intact.",
        "Reframe the draft around the prompt's cause-and-effect question—regrouping facts on trade, towns, and Plains nations—then re-edit.",
        "Proofread every capital letter, comma, and historical date one final time so zero mechanical typos remain inside the timeline.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three revision logs kept by sixth graders working on an argumentative letter about school composting. Which student genuinely drove a full Grade 6 revision cycle?",
      choices: [
        "Student A outlined two pillars, acted on peer advice to move a buried cost statistic up front, strengthened the closing, and finished with a focused pronoun and comma edit.",
        "Student B skipped outlining, drafted one version straight through in twenty minutes, clicked autocorrect on three red spelling lines, and ignored both peer and teacher structural notes.",
        "Student C deleted an entire workable rough draft every afternoon without planning, checking the rubric, or seeking peer advice, leaving only two unfinished sentences by Friday.",
      ],
      correct: 0,
      rubric: {
        what: "planning, revising globally, rewriting or trying a new approach with targeted peer/adult guidance, and editing mechanics in sequence",
        notYet: "Treats revision solely as fixing a few typos or ignores substantive structural feedback from peers and adults.",
        partly: "Makes localized sentence edits and addresses one surface suggestion, yet hesitates to reorganize paragraphs or rethink an ineffective angle.",
        yes: "Actively guides a full planning-revision-editing cycle, weighing peer and adult input to make meaningful structural or conceptual improvements before polishing mechanics.",
      },
    },
  },

  "ccss.writing.6.w.6": {
    materials: "Digital Publishing & Collaboration Workflow Card (Keyboard/Accessible Input Stamina | Heading Styles | Suggestion Mode & Comment Threads | Alt Text & Privacy Check) and a shared class zine doc",
    stimulus:
      "Shared Cloud Document Excerpt — Grade 6 Local-History Digital Zine (3.2 Pages)\nDocument Header: `Harbor_Canal_History_FINAL_v3_TeamB` | Formatted with Heading 1 title, Heading 2 section headers, and an archival bridge photo with alt text.\n\nActive Comment Thread on Page 2:\n- Co-Author Maya (Suggestion Mode): Replaced 'it fell down' with 'the wooden swing-bridge collapsed during the 1912 spring freshet' | Comment: \"Added the exact year and event from the museum archive—does this flow cleanly into your paragraph 3?\"\n- Co-Author Leo (Reply): \"Yes—accepted your edit and updated my paragraph 3 opener so it references the 1912 rebuild instead of repeating the date.\"\n- Teacher Note: \"Great collaborative rhythm and clean three-page drafting stamina across both keyboard and voice-to-text input. Remember to check photo attribution and set sharing to 'School Domain View Only' before publishing.\"",
    teach:
      "Standard W.6.6 asks middle-schoolers to harness digital writing tools like a real editorial newsroom—producing extended drafts (working steadily toward three or more pages in one focused sitting using touch typing, voice-to-text, or accessible input tools at a sustainable pace), collaborating thoughtfully online, and publishing responsibly. Look inside Team B's cloud zine: rather than overwriting a partner's prose silently or emailing five conflicting file copies, Maya uses Suggestion Mode and explains her archival upgrade in a comment thread; Leo reviews, accepts, and harmonizes the next paragraph! Meanwhile, built-in Heading styles, image alt text, source attribution, and privacy settings turn a raw file into an accessible, web-ready publication.",
    guided: {
      prompt: "Examine Team B's shared cloud document workflow. Why is Maya's use of Suggestion Mode plus a brief explanatory comment superior to silently deleting Leo's sentences?",
      choices: [
        "Suggestion Mode automatically expands a two-page draft into a four-page layout when shared across multiple school laptops.",
        "Silent text edits vanish permanently from cloud document storage ten minutes after a second student logs into the file.",
        "Suggestion Mode keeps version transparency, explains the rationale, and lets co-authors review and integrate edits together.",
      ],
      correct: 2,
      hint: "Think about how Suggestion Mode and comment replies protect teamwork, clarity, and shared ownership in a multi-author document.",
    },
    practice: {
      prompt: "A sixth grader using a laptop or accessible dictation setup needs to draft a three-page investigative article in one extended workshop session without burning out or losing focus. Which digital drafting workflow best supports steady multi-page stamina?",
      choices: [
        "Pause after every two typed lines to adjust decorative fonts, colored drop-shadows, and clip-art page borders for ten minutes.",
        "Draft steadily from a split-screen outline using keyboard or accessible voice/switch tools, saving layout and links for a final pass.",
        "Copy two complete pages from an online history encyclopedia so only one original concluding paragraph needs keyboard input.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each digital publishing or collaboration feature to the real writing problem it solves for Grade 6 teams.",
      pairs: [
        ["Cloud Version History", "Lets writers restore an earlier paragraph if an experimental cut goes wrong"],
        ["Built-in Heading 1 / Heading 2 Styles", "Creates consistent visual hierarchy and screen-reader navigation automatically"],
        ["Alternative Text (Alt Text) on Embedded Photos", "Ensures visually impaired readers access the meaning of charts and archival images"],
        ["Suggestion Mode + Resolved Comment Threads", "Tracks proposed peer edits transparently while keeping a clear decision record"],
      ],
    },
    check: {
      prompt: "Before clicking 'Publish' to share a sixth-grade digital history feature on the school website, which final check ensures responsible, ethical online publishing?",
      choices: [
        "Verifying photo credits, alt text, clean links, school privacy rules for student names, and teacher sign-off.",
        "Switching document permissions to 'Anyone on the Public Internet Can Edit' so outside visitors can rewrite paragraphs.",
        "Removing every source hyperlink and archival credit line so the webpage loads shorter on smartphone browsers.",
      ],
      correct: 0,
    },
    reteach:
      "Treat multi-page digital writing and publishing like running a calm studio workflow in four clear steps. Step 1 (Draft Steadily): open a clean cloud doc beside your outline and use your strongest input method—touch typing, speech-to-text, or switch access—to flow through three full pages before fussing with colors or fonts. Step 2 (Collaborate Transparently): propose peer changes in Suggestion Mode with polite, concrete comments instead of silent overwrites. Step 3 (Format for Access): apply real Heading styles, descriptive links, and alt text for every graphic. Step 4 (Safety & Credit Gate): confirm image permissions, clean citations, and adult-approved sharing settings before publishing.",
    transfer: {
      setting: "Inter-school climate anthology",
      prompt: "Your three-person team is co-publishing a three-page digital feature on watershed restoration with a partner middle school. One teammate accidentally pasted raw URLs across the page, left two graphs without alt text, and overwrote your conclusion without asking. Which collaborative response applies W.6.6 best?",
      choices: [
        "Delete the teammate's entire middle section in frustration and remove editing permissions from the partner school right away.",
        "Publish the shared article immediately with raw links and blank alt-text fields so nobody feels awkward during class review.",
        "Check Version History to compare endings, propose a blend in Suggestion Mode, format clean hyperlinks, and add graph alt text.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare these three student digital-production workflows for a three-page Grade 6 science magazine issue. Which workflow meets every standard of W.6.6?",
      choices: [
        "Drafted one half-page paragraph in plain text, pasted two pages straight from a science blog, emailed four conflicting file copies, and shared the link publicly without adult review.",
        "Drafted three cohesive pages in a shared doc using steady keyboard/accessible input, applied Heading styles and alt text, exchanged Suggestion Mode edits, and verified safe publishing settings.",
        "Typed three solid pages in all-caps comic font without paragraph breaks or headings, disabled comments so partners could not respond, and omitted credits for four downloaded archival photos.",
      ],
      correct: 1,
      rubric: {
        what: "using keyboarding or accessible digital tools to produce extended multi-page writing, collaborate transparently online, and publish cleanly and safely",
        notYet: "Produces minimal original text digitally, overwrites partner work silently, or publishes without accessible formatting, credits, or privacy checks.",
        partly: "Produces a multi-page cloud draft and shares access, yet leaves accessibility formatting incomplete or engages minimally with peer suggestions.",
        yes: "Demonstrates steady multi-page digital drafting command, collaborates constructively via comments and suggestion tools, applies accessible formatting, and follows safe publishing practices.",
      },
    },
  },

  "ccss.writing.6.w.10": {
    materials: "Two-Track Writer's Workload Planner (Extended Multi-Week Project Arc vs. Focused Single-Sitting Response Plan) and a Grade 6 syllabus excerpt",
    stimulus:
      "Sixth-Grade Writing Syllabus — Two Concurrent Assignments\n- Assignment A (Extended Time Frame — 3 Weeks): A multi-source social-studies research essay examining how ancient aqueduct systems shaped Roman public health, requiring source vetting, outline conference, full rough draft, peer revision, and final bibliography.\n- Assignment B (Shorter Time Frame — Single Class Sitting): A focused two-paragraph science lab reflection analyzing why Trial 3's thermal insulation kept warm water 6°C hotter than Trial 1, citing data from today's table.\n\nStudent's Two-Week Planning Log:\n- Week 1 Mon–Wed: Vet 4 aqueduct sources & log paraphrased notes; Thu: Draft 2-paragraph lab reflection during science period using quick 3-minute outline -> draft -> data-check routine; Fri: Outline Roman aqueduct essay.\n- Week 2: Draft aqueduct body sections steadily (one section per session); Peer conference Thursday.\n- Week 3: Global revision, bibliography verification, and final publication polish.",
    teach:
      "Sustaining a middle-school writer's workload (W.6.10) means flexing your workflow intelligently between TWO completely different writing rhythms—without panicking on short tasks OR procrastinating on long ones! Look closely at the syllabus and planning log: Assignment A (extended multi-week research) demands broken-down milestones across research, outlining, drafting, reflection, and multi-round revision so big projects never pile up on the final evening. Assignment B (a single-sitting lab reflection) calls for a streamlined, focused routine—briefly outlining your claim and exact data points, drafting cleanly, and reserving a calm final check for accuracy and conventions. Mastering BOTH rhythms lets you deliver discipline-strong writing across science, history, and ELA all year long.",
    guided: {
      prompt: "Look at the student's Two-Week Planning Log in the stimulus. Why does this workload strategy effectively handle BOTH Assignment A (3-week research essay) and Assignment B (single-sitting lab reflection)?",
      choices: [
        "It scales each workflow to its time frame—pacing multi-week milestones while using a compact plan-draft-check routine in class.",
        "It postpones every stage of the three-week aqueduct essay until the final evening so both tasks finish inside one identical sitting.",
        "It drops planning and data checks entirely on the science lab reflection because single-sitting tasks require no proofreading.",
      ],
      correct: 0,
      hint: "Notice how the planner adapts depth and checkpoints to the length of each assignment rather than treating a three-week inquiry and a one-period reflection identically.",
    },
    practice: {
      prompt: "During a single-sitting history reflection asking you to analyze a short primary-source diary entry by the end of class, which writing habit best protects quality without sacrificing focus?",
      choices: [
        "Spend most of the period hunting through the school library for ten extra history books before drafting line one.",
        "Skim past the diary details and type general textbook memories immediately so the page looks full before the bell.",
        "Annotate two key quotes, jot a quick three-bullet plan, draft a focused response, and save a brief clarity check.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each Grade 6 writing practice into whether it belongs primarily to an extended multi-week workflow, a focused single-sitting workflow, or BOTH routinely.",
      pairs: [
        ["Multi-source credibility vetting, annotated notes, and two full revision conferences", "Extended multi-week writing workflow"],
        ["Quick three-bullet plan -> focused draft -> brief clarity and evidence check", "Single-sitting writing workflow"],
        ["Aligning tone, vocabulary, and evidence to the specific discipline and audience", "Both extended and single-sitting workflows"],
        ["Breaking drafting across steady daily section goals with reflection pauses between passes", "Extended multi-week writing workflow"],
      ],
    },
    check: {
      prompt: "Why does Grade 6 writing stamina emphasize writing ROUTINELY across varied disciplines (science reflections, history analyses, literary responses, civic arguments) rather than writing only one big ELA essay per semester?",
      choices: [
        "Routine cross-subject writing is assigned primarily to fill unused notebook pages before semester grades close.",
        "Steady practice across long and short tasks builds fluency, flexible planning, and discipline-specific writing skill.",
        "Frequent short classroom reflections completely replace the need to practice multi-week research and revision.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Grade 6 writer's workload like training for both neighborhood hikes and multi-day backpacking trips—you pack differently for each, yet you never leave your compass behind! For a MULTI-WEEK project, plot four calm milestones backward from the due date: (1) Research & Notes, (2) Blueprint & Draft, (3) Peer/Teacher Global Revision, (4) Citations & Polish. For a SINGLE-SITTING assignment, run the 15-70-15 split: spend roughly the first stretch planning your point and textual proof, the middle stretch drafting cleanly, and the closing stretch checking clarity, exact terms, and conventions.",
    transfer: {
      setting: "Advisory academic-planning check-in",
      prompt: "In advisory, you see two upcoming deadlines: (1) a two-week Earth-science report on coastal erosion due in ten school days, and (2) an in-class ELA paragraph analyzing a poem's metaphor tomorrow. Which plan keeps both pieces moving smoothly?",
      choices: [
        "Pace research, drafting, and revision blocks across Days 1–9 for the erosion report while preparing a compact annotate-draft-check routine for tomorrow's poem.",
        "Set the coastal erosion report aside untouched until Day 9 evening, and spend tomorrow's entire ELA class looking up coastal erosion photos on your laptop instead.",
        "Combine both prompts into one hybrid paper blending shoreline cliff erosion facts into the poem's imagery so you submit a single document to both teachers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Evaluate these three middle-school writers' monthly habits. Which writer best embodies standard W.6.10 across extended and shorter time frames?",
      choices: [
        "Writer 1 builds thoughtful drafts on multi-week essays only when adults schedule every line, yet freezes whenever asked to complete a focused one-period science reflection.",
        "Writer 2 writes crisp daily journal responses reliably on schedule, yet submits unrevised first drafts on three-week history reports without using built-in research or revision days.",
        "Writer 3 paces multi-week essays through inquiry, drafting, and revision checkpoints while using a compact plan-draft-check routine for single-sitting tasks across subjects.",
      ],
      correct: 2,
      rubric: {
        what: "sustaining consistent, adaptable writing workflows across extended research-and-revision projects and shorter single-sitting discipline tasks",
        notYet: "Leaves extended projects unpaced until the final moment or turns in unplanned, unchecked single-sitting responses.",
        partly: "Manages either extended milestones or short single-sitting writing steadily, yet struggles to adapt planning and revision habits across both rhythms.",
        yes: "Maintains dependable, self-paced writing stamina across both multi-week research/revision projects and focused single-sitting tasks for varied disciplines and audiences.",
      },
    },
  },

  // =========================================================================
  // RESEARCH & TEXT-BASED EVIDENCE (5 skills)
  // =========================================================================

  "ccss.writing.6.w.7": {
    materials: "Inquiry Steering Log (Initial Question -> Early Source Findings -> Refocused Question -> Targeted Multi-Source Search) and a coastal kelp-farming research dossier",
    stimulus:
      "Student Research Steering Log — Coastal Kelp Aquaculture\n- Initial Question (Too Broad): \"What is happening in the ocean?\"\n- First Search Result: Over 40 million webpages covering whales, shipping, coral, tides, and kelp—far too sprawling for a three-page Grade 6 inquiry.\n- Narrowed Question v2: \"How do coastal kelp farms help marine ecosystems and local fishing towns?\"\n- Surprise Finding in Source 1 (Maine Sea Grant Report) & Source 2 (Interview with Kelp Farmer Samira Chen): Kelp farms require zero freshwater, zero fertilizer, and absorb excess dissolved nitrogen and carbon right in winter off-seasons when lobster boats sit idle.\n- Refocused Inquiry Pivot: Because Sources 1 and 2 raised an unexpected winter-jobs angle, the student added a targeted search for Source 3 (NOAA Aquaculture Economic Brief) to check off-season income figures alongside water-quality data.",
    teach:
      "Middle-school research (W.6.7) is an active investigation guided by a sharp question—not a passive copy-paste marathon! Notice how the student's Inquiry Steering Log demonstrates three essential research moves: (1) Narrowing a sprawling topic ('What is happening in the ocean?') into a focused, answerable question ('How do coastal kelp farms help marine ecosystems and local fishing towns?'); (2) Drawing from SEVERAL complementary sources (a university Sea Grant report, a grower interview, and a federal NOAA economic brief) so ecological and economic angles reinforce each other; and (3) REFOCUSING the search when early sources uncover a promising lead (adding off-season winter fishing income once Sources 1 and 2 revealed that link). Letting real evidence steer your next question turns a short project into genuine discovery.",
    guided: {
      prompt: "Look at the student's Inquiry Steering Log on coastal kelp aquaculture. Why did the student refocus the search after reading Sources 1 and 2 instead of stopping right there?",
      choices: [
        "The student grew bored with ocean seaweed and decided to pivot the entire report toward freshwater trout fishing.",
        "Sources 1 and 2 uncovered an off-season winter income angle, prompting a targeted search for NOAA economic data.",
        "Middle-school research standards require switching questions whenever an early article mentions a winter season.",
      ],
      correct: 1,
      hint: "Look at the 'Refocused Inquiry Pivot' line: what new angle appeared in Sources 1 and 2 that sent the researcher looking for Source 3?",
    },
    practice: {
      prompt: "A sixth grader starts a short research project with the question: 'Tell me everything about space.' Why will that question stall their multi-source inquiry, and which revised question steers a focused Grade 6 search?",
      choices: [
        "It is too broad for focused inquiry; narrow it to 'How do reusable boosters cut launch costs and affect orbital debris?'",
        "It is far too narrow to locate multiple sources; broaden it to 'What mysteries exist across the entire universe?'",
        "It works best unchanged because typing one broad word returns the highest possible count of web results to browse.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research bottleneck encountered during a Grade 6 short inquiry project to the smartest W.6.7 steering adjustment.",
      pairs: [
        ["Search query 'ancient Egypt' pulls thousands of unrelated articles", "Narrow to one answerable question (e.g., 'How did Nile flood calendars guide grain taxes?')"],
        ["First two sources agree on biological benefits yet lack real budget numbers", "Refocus next search specifically on municipal or agency financial reports"],
        ["A yes/no question ('Do solar panels work?') ends the inquiry in one sentence", "Rewrite into a 'how' or 'why' question inviting multi-source explanation"],
        ["Three sources all repeat the same basic encyclopedia definition", "Seek diverse source types (field study, primary interview, agency dataset)"],
      ],
    },
    check: {
      prompt: "Midway through researching 'How did the 1930s Dust Bowl affect Kansas schools?', a student reads a primary-source letter noting that dust storms forced rural districts to tape wet bedsheets over classroom windows and cancel bus routes. Which refocused follow-up query uses that clue productively?",
      choices: [
        "Search 'highest cotton thread counts for modern pillowcases' because wet bedsheets appeared inside the primary letter.",
        "Leave Kansas school history behind completely and pivot the research notes toward contemporary Gulf hurricane radar maps.",
        "Search Kansas historical archives and 1935 newspapers for rural school attendance logs and dust-storm closures.",
      ],
      correct: 2,
    },
    reteach:
      "Steer every short research project like a compass bearing in three moves: (1) Aim Narrow & Open—trade huge encyclopedia blobs ('oceans') and dead-end yes/no queries ('Is kelp green?') for a sharp 'How...' or 'Why...' question you can genuinely answer across three to five sources. (2) Triangulate—pull different kinds of sources (science data, firsthand voice, historical/economic context) rather than three copies of the same summary. (3) Pivot on Evidence—after your first two sources, pause and ask: 'What surprising detail or gap just showed up?' Adjust your next search terms to chase that exact clue.",
    transfer: {
      setting: "Social studies civics inquiry",
      prompt: "Your team begins investigating 'How do cities reduce traffic fatalities near middle schools?' Source 1 (an engineering brief) highlights raised pedestrian crosswalks, while Source 2 (a parent survey) reveals that poor winter streetlighting at 7:30 a.m. is the top local worry. How should your team refocus its search for Source 3?",
      choices: [
        "Discard Source 2 from the folder because dark winter streetlighting was absent from your original brainstorm list.",
        "Search municipal safety studies testing how upgraded crosswalk lighting and raised intersections cut morning collisions.",
        "Search general automobile assembly-line histories from 1910 to 1950 to add background pages to the shared binder.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Evaluate these three research plans for a short Grade 6 inquiry on urban pollinator corridors. Which plan best demonstrates question-driven multi-source searching and thoughtful refocusing?",
      choices: [
        "Asks 'How do wildflower highway medians aid urban bumblebees?'; combines an entomology paper, DOT mowing costs, and a park botanist interview; then adds a search on winter stem nesting after the botanist flags fall mowing risks.",
        "Starts with the wide phrase 'All about garden insects'; gathers three short paragraphs from a single children's encyclopedia website without refining keywords, checking competing viewpoints, or adding a second source.",
        "Starts with the closed question 'Are bumblebees yellow and fuzzy?'; copies four nearly identical dictionary entries defining the word 'pollen' from different tabs and halts searching once one typed page looks full.",
      ],
      correct: 0,
      rubric: {
        what: "conducting a focused multi-source short research project and refocusing inquiry questions logically as evidence emerges",
        notYet: "Uses an overly broad or dead-end question, relies on a single source, or ignores emerging clues that call for sharper searching.",
        partly: "Frames a workable research question across two or more sources, yet misses chances to refocus follow-up searches around gaps or new findings.",
        yes: "Steers a focused multi-source inquiry with an open, answerable question, synthesizes diverse sources, and purposefully refocuses searches as evidence unfolds.",
      },
    },
  },

  "ccss.writing.6.w.8": {
    materials: "CRAAP-Light Credibility Card (Authority | Evidence | Purpose/Bias | Currency) + Ethical Borrowing Checklist (Quote vs. Paraphrase + Basic Citation) and a microplastics dossier",
    stimulus:
      "Four-Source Dossier — Microplastics in Freshwater Rivers\n- Source A (Dr. R. Alvarez, Great Lakes Hydrology Institute, *Freshwater Journal*, 2024, p. 112): \"Sampling across twelve tributary rivers revealed an average of 4.8 synthetic textile fibers per liter downstream of laundry discharge zones, suggesting washing-machine lint filters could sharply curb river fiber loads.\"\n- Source B (PureDrop Bottled Water Co. Promo Blog, undated): \"Tap rivers are full of scary micro-junk—switch exclusively to PureDrop Plastic-Free Glass Cases today (use code RIVER20)!\"\n- Source C (Viral video by @RiverMysteryGuy, 2025): \"Someone told me plastic fibers literally turn fish invisible at night—share this right now!\"\n\nStudent Paraphrase Attempts of Source A:\n- Attempt 1: Sampling across twelve tributary rivers showed an average of 4.8 synthetic textile fibers per liter downstream of laundry discharge zones, suggesting washing-machine lint filters could sharply cut river fiber loads.\n- Attempt 2: Researchers testing a dozen feeder rivers measured nearly five synthetic clothing fibers in every liter below laundry runoff areas, pointing to washing-machine lint traps as a practical way to limit river fiber pollution (Alvarez, *Freshwater Journal*, 2024, p. 112).",
    teach:
      "Grade 6 standard W.6.8 combines two critical research ethics skills: VETTING source credibility before trusting a single fact, and BORROWING information honestly without plagiarism while providing basic bibliographic credit. First, vet the microplastics dossier: Source B is a sponsored sales pitch pushing coupon code RIVER20; Source C is an unverified viral rumor; only Source A comes from a named hydrologist publishing peer-reviewed sampling data in a 2024 journal. Second, inspect the two paraphrase attempts: Attempt 1 swaps only two words ('revealed'->'showed', 'curb'->'cut') while keeping Dr. Alvarez's exact sentence skeleton and omitting any credit—that is 'patchwriting', a form of plagiarism! Attempt 2 genuinely restructures the ideas in fresh language AND attaches clean basic bibliographic credit (author, publication, year, page).",
    guided: {
      prompt: "Compare Attempt 1 and Attempt 2 in the microplastics dossier. Why does Attempt 2 avoid plagiarism while Attempt 1 does not?",
      choices: [
        "Attempt 1 is shorter than Source A, whereas Attempt 2 inserts descriptive adjectives while keeping Dr. Alvarez's syntax.",
        "Attempt 2 adjusts Dr. Alvarez's hydrology conclusion so the river numbers match PureDrop Bottled Water Co.'s promo post.",
        "Attempt 2 restructures the findings in fresh wording and cites author, journal, year, and page; Attempt 1 swaps two words uncredited.",
      ],
      correct: 2,
      hint: "Look closely at BOTH sentence structure originality (beyond swapping two synonyms) AND whether bibliographic credit is provided.",
    },
    practice: {
      prompt: "Why should a Grade 6 researcher reject Source B (PureDrop Bottled Water Co. Promo Blog) when gathering scientific data on freshwater microplastics?",
      choices: [
        "Online websites and digital publications are generally banned from middle-school hydrology research.",
        "It is a sales pitch with a coupon code, lacks verifiable methods or credentials, and shows commercial bias.",
        "Heavy returnable glass beverage cases cost noticeably more to transport than lightweight aluminum cans.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each student note-taking or source-vetting move by whether it upholds ethical, credible research (W.6.8) or creates a credibility/plagiarism risk.",
      pairs: [
        ["Placing exact borrowed wording in quotation marks with author, title, and year", "Ethical direct quoting with basic citation"],
        ["Keeping a source's sentence structure intact while changing three verbs via thesaurus", "Patchwriting (plagiarism risk even with a few swapped words)"],
        ["Checking who funded a health webpage and whether cited studies actually exist", "Sound source-credibility vetting"],
        ["Paraphrasing an expert's conclusion in your own words without naming the source anywhere", "Missing attribution (borrowed ideas still require credit)"],
      ],
    },
    check: {
      prompt: "Which basic bibliographic entry gives a Grade 6 reader the essential facts needed to locate Source A?",
      choices: [
        "Alvarez, R. \"Microplastics in Great Lakes Tributaries.\" *Freshwater Journal*, 2024, p. 112.",
        "Website I found on Tuesday afternoon using a search engine about rivers.",
        "Dr. Alvarez's cool science paragraph (page something).",
      ],
      correct: 0,
    },
    reteach:
      "Follow two golden rules whenever research moves from a source onto your page. Rule 1 (Vet Before You Take): ask four fast checks on every print or web source—WHO wrote/published it? WHAT verifiable evidence backs it? WHY did they publish it (inform vs. sell/clickbait)? WHEN was it published? Rule 2 (Look Away to Paraphrase, Always Credit): read the credible paragraph, close or cover the tab, explain the takeaway in your own natural voice, then peek back ONLY to verify technical accuracy—and log the author, title, publisher/site, date, and page/URL immediately. Remember: paraphrased ideas STILL belong to the original researcher and ALWAYS earn a citation!",
    transfer: {
      setting: "Science fair background paper",
      prompt: "You read this line in *Botany Today* (2025, p. 18) by Dr. Kenji Sato: 'Urban street trees intercept up to 30 percent of moderate summer rainfall on leaves and bark before droplets strike pavement.' Which note borrows this fact honestly?",
      choices: [
        "Urban street trees intercept up to 30 percent of moderate summer rainfall on leaves and bark before droplets strike asphalt streets.",
        "According to a gardening webpage I skimmed last week online, neighborhood trees absorb virtually every heavy summer storm effortlessly.",
        "Dr. Kenji Sato notes that street trees catch nearly a third of moderate summer rain on foliage and bark (*Botany Today*, 2025, p. 18).",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three Grade 6 research drafts incorporating a statistic from a 2024 U.S. Geological Survey report by M. Lin titled *Urban Aquifer Recharge* (p. 9). Which draft demonstrates BOTH strong credibility awareness and honest, plagiarism-free borrowing?",
      choices: [
        "An anonymous commenter on CityPavingChat insists porous concrete never lets rainwater soak underground during storms, which sounded confident enough to quote inside my background section without tracking down the webpage URL or author's credentials.",
        "Permeable pavers let runoff soak through crushed stone into soil; hydrologist M. Lin reports that porous alleys cut local street ponding in half (*Urban Aquifer Recharge*, USGS, 2024, p. 9).",
        "Neighborhoods retrofitted with porous alleys saw localized street ponding drop by half because permeable sidewalk pavers let rain filter through crushed stone layers into underground soil instead of flooding neighborhood drains. (No source cited.)",
      ],
      correct: 1,
      rubric: {
        what: "vetting print and digital sources for credibility, quoting or paraphrasing accurately without plagiarism, and providing basic bibliographic citations",
        notYet: "Cites biased ads or anonymous rumors, copies source syntax verbatim or via patchwriting, or omits bibliographic credit for borrowed ideas.",
        partly: "Selects mostly credible sources and attempts paraphrasing, yet slips into close wording overlap or leaves incomplete bibliographic details.",
        yes: "Consistently vets source authority and purpose, integrates authentic paraphrases and accurate quotations without plagiarism, and supplies clear basic bibliographic credit.",
      },
    },
  },

  "ccss.writing.6.w.9": {
    materials: "Claim -> Embedded Text Evidence -> Analytical Bridge Organizer (ICE: Introduce | Cite | Explain) and paired lighthouse texts",
    stimulus:
      "Paired Texts — Coastal Lighthouse Keepers\n- Literary Excerpt (from short story *Lantern on Gull Rock*): \"Three times before midnight, twelve-year-old Nora climbed the ninety-two iron steps to trim the smoking kerosene wick, her knuckles raw from salt draft. 'If the beam falters for even one minute,' she reminded her younger brother, 'the coal schooner won't clear the outer shoal.'\"\n- Informational Excerpt (from *Keepers of the Coast*, Maritime Historical Society, 2023): \"Before electric automation in the 1960s, lighthouse families maintained relentless overnight watches—hauling heavy five-gallon oil cans up spiral towers and scraping winter frost from Fresnel glass lenses so passing vessels could verify hazardous reefs.\"",
    teach:
      "Drawing evidence from literary or informational texts to support analysis, reflection, and research (W.6.9) requires more than dropping a loose quote into a paragraph like a stranded island. Strong sixth-grade text analysts follow the three-step ICE Bridge: (1) INTRODUCE the source context smoothly; (2) CITE a tight, relevant phrase or accurate paraphrase—not a whole copy-pasted page; and (3) EXPLAIN explicitly how that exact detail proves your analytical claim! Look at how paired evidence from *Lantern on Gull Rock* and *Keepers of the Coast* works together: pairing Nora's three midnight climbs up ninety-two iron steps with the historical record of families hauling five-gallon oil cans overnight proves that the story's physical tension reflects documented historical hardship.",
    guided: {
      prompt: "Look at the paired lighthouse excerpts. Which analytical sentence best weaves textual evidence into a claim using the Introduce-Cite-Explain bridge?",
      choices: [
        "Both texts show relentless physical duty: Nora climbs 'ninety-two iron steps' with raw knuckles, mirroring historical keepers hauling 'five-gallon oil cans' to guide ships past reefs.",
        "Lighthouse keepers worked super hard in old coastal towers. 'Before electric automation in the 1960s, lighthouse families maintained relentless overnight watches.' Tall stone lighthouses stand beside rocky bays.",
        "Nora enjoyed climbing steep iron steps at midnight because trimming smoking kerosene wicks gave her younger brother something interesting to watch inside the tower room.",
      ],
      correct: 0,
      hint: "Look for the option that integrates short, exact phrases cleanly into the writer's own sentence AND explicitly explains what both details prove together.",
    },
    practice: {
      prompt: "A sixth grader writes this analytical paragraph about *Lantern on Gull Rock*: 'Nora is a deeply responsible character. \"Three times before midnight, twelve-year-old Nora climbed the ninety-two iron steps to trim the smoking kerosene wick.\" That quote proves my point.' What key part of W.6.9 text-evidence writing is weak here?",
      choices: [
        "The student should replace the story's quotation with an invented storm scene that never appears in *Lantern on Gull Rock*.",
        "The student should delete the claim about Nora's character completely so the copied quotation stands alone as the paragraph.",
        "The quote lacks lead-in framing, and 'That quote proves my point' skips explaining how her repeated climbs show responsibility.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of a sixth-grade text-based analytical paragraph to its exact role in supporting analysis with evidence.",
      pairs: [
        ["'Nora places mariners' safety ahead of her own physical comfort.'", "Focused analytical claim"],
        ["'As she tells her brother while tending the lamp, \"the coal schooner won't clear the outer shoal.\"'", "Smoothly embedded, relevant textual citation"],
        ["'Her urgency shows she understands a single lapse could wreck an entire crew, motivating her repeated midnight climbs.'", "Analytical explanation connecting evidence back to claim"],
        ["'The lighthouse stood on a rocky point near the coast.'", "Unanalyzed plot fact that needs a claim link to count as proof"],
      ],
    },
    check: {
      prompt: "When choosing between quoting an entire seven-line passage versus embedding two sharp four-word phrases inside your own analytical sentence, why do middle-school editors usually favor tight embedded snippets?",
      choices: [
        "Standard writing handbooks strictly forbid direct quotations longer than five consecutive words in essays.",
        "Tight embedded snippets spotlight the exact proving words while keeping the writer's own analysis leading.",
        "Embedding brief phrases inside your sentence removes the need to name which text or author you cited.",
      ],
      correct: 1,
    },
    reteach:
      "Never let a quote stand alone in an analytical paragraph—always build an ICE Bridge around every piece of textual evidence. I = Introduce (name the speaker, text, or context right before the borrowed detail). C = Cite (select the crispest exact words or accurate paraphrase that targets your point—trim away extra fluff). E = Explain (write one or two original sentences unpacking WHY those specific words prove your claim—and banish empty filler like 'This quote shows I am right'). When your explanation unpacks the text's exact words, your analysis shines.",
    transfer: {
      setting: "Social studies document-based paragraph",
      prompt: "You are writing a reflection on a 1936 Dust Bowl farmer's letter stating: 'We swept two dustpans of red grit off the kitchen table before dawn, yet we planted winter wheat again at noon.' Which response draws on this text most effectively to support an analytical claim about resilience?",
      choices: [
        "The letter captures stubborn resilience: after sweeping 'two dustpans of red grit' at dawn, the family still 'planted winter wheat' at noon, refusing to surrender.",
        "Plains farmers in 1936 were remarkably resilient people. 'We swept two dustpans of red grit off the kitchen table before dawn, yet we planted winter wheat again at noon.' This proves it.",
        "The rural farmer lived inside a modest wooden farmhouse with a kitchen table, swept dust with a household broom, and owned sacks of winter wheat seed in 1936.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect these three analytical responses citing *Keepers of the Coast* (Maritime Historical Society, 2023) to explain how technology transformed maritime safety after the 1960s. Which response best meets W.6.9?",
      choices: [
        "Technology changed coastal lighthouses dramatically in the 1960s. 'Before electric automation in the 1960s, lighthouse families maintained relentless overnight watches.' That quote proves automation made every harbor completely different right away.",
        "Historic brick lighthouses used sparkling Fresnel glass lenses and tall iron spiral stairs that coastal visitors still enjoy photographing and touring on sunny July afternoons along rocky New England headlands and quiet island parks.",
        "Electric automation in the 1960s shifted coastal safety from exhausting manual watches to steady automated beacons. As *Keepers of the Coast* notes, earlier keepers endured 'relentless overnight watches' hauling oil cans and scraping frost—labor modern beacons replaced while guarding reefs.",
      ],
      correct: 2,
      rubric: {
        what: "drawing relevant textual evidence from literary or informational texts, integrating it smoothly, and explaining explicitly how it supports analysis or reflection",
        notYet: "Makes unsupported claims, summarizes plot without analysis, or drops unframed quotations with generic 'this proves my point' endings.",
        partly: "Selects relevant textual evidence and introduces the source, yet gives only brief or surface-level explanation of how the detail supports the claim.",
        yes: "Selects tight, relevant literary or informational evidence, embeds citations smoothly, and articulates insightful analysis linking the text directly to the claim.",
      },
    },
  },

  "ccss.writing.6.w.9a": {
    materials: "Cross-Genre Literary Lens Matrix (Theme | Form/Genre Craft: Poem Imagery/Lineation vs. Drama Dialogue/Stage Directions | Shared vs. Distinct Effect) and paired literary texts",
    stimulus:
      "Paired Literary Texts on Facing Uncertainty:\n- Poem Excerpt — \"Harbor Fog\":\n  \"Gray wool wraps the pilings tight,\n  hiding channel, bell, and shore;\n  still the compass needle trembles north—\n  one thin iron promise\n  through the unmapped dark.\"\n\n- Drama Scene Excerpt — *The Ferryman's Lantern*:\n  [SOUND: Slow foghorn echoes twice. MIRA grips the wooden rail as the ferry idles.]\n  MIRA: \"We can't even see the breakwater buoys, Captain. Shouldn't we turn back to the slip?\"\n  CAPTAIN DALE (tapping the brass binnacle steadily): \"Fog hides the skyline, Mira, not the chart. Keep your eyes on the bearing and count the buoy bells with me—one step at a time.\"",
    teach:
      "Standard W.6.9a invites you to bring Grade 6 Reading Literature analytical lenses straight into your own writing—especially comparing and contrasting how TWO DIFFERENT LITERARY FORMS OR GENRES (such as a lyric poem and a short drama scene) approach a similar theme! Look at 'Harbor Fog' and *The Ferryman's Lantern*: both texts explore the shared theme that steady guidance helps people move forward through uncertainty. Yet their GENRE TOOLS create totally different reading experiences! The poem relies on compressed metaphor ('Gray wool wraps the pilings', 'one thin iron promise') and tight line breaks to evoke quiet inward reflection, whereas the drama uses stage directions ('[SOUND: Slow foghorn echoes twice]', 'tapping the brass binnacle') and live spoken dialogue between anxious Mira and calm Captain Dale to dramatize courage as mentorship in action.",
    guided: {
      prompt: "Apply a Grade 6 cross-genre literary lens to 'Harbor Fog' and *The Ferryman's Lantern*. Which comparative thesis captures BOTH their shared theme and how their genres treat it differently?",
      choices: [
        "Both texts describe coastal water and gray fog, so the poem and the drama rely on identical sound effects, stage cues, and spoken character exchanges.",
        "Both texts explore steady guidance amid uncertainty: 'Harbor Fog' builds quiet trust via metaphor, while *The Ferryman's Lantern* stages mentorship through dialogue and sound cues.",
        "'Harbor Fog' uses rhyming prose paragraphs describing gray sheep wool along wooden docks, whereas *The Ferryman's Lantern* warns passengers against winter ferry crossings.",
      ],
      correct: 1,
      hint: "Name the shared theme first, then contrast each genre's specific craft tools (metaphor/lineation in poetry vs. dialogue/stage directions in drama).",
    },
    practice: {
      prompt: "When writing an analytical paragraph about *The Ferryman's Lantern*, which piece of textual evidence highlights a specifically DRAMATIC craft element (one unavailable in an unperformed essay) to show how the playwright builds tension?",
      choices: [
        "The sound cue '[SOUND: Slow foghorn echoes twice]' and stage action ('tapping the brass binnacle') contrast Mira's nerves with Dale's poise.",
        "The capitalized title *The Ferryman's Lantern* uses three distinct English words printed in italics above the opening scene.",
        "Captain Dale replies to Mira's worried question in two crisp declarative sentences ending with standard periods rather than question marks.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each literary writing observation to the exact Grade 6 Reading Literature lens (RL.6.1–RL.6.9) being applied in writing.",
      pairs: [
        ["Tracing how a key setback in Chapter 4 pushes a cautious protagonist toward a bold choice in Chapter 9", "Plot episode & character change analysis (RL.6.3)"],
        ["Analyzing why calling a compass needle 'one thin iron promise' shifts mood from dread to resolve", "Figurative language & tone analysis (RL.6.4)"],
        ["Comparing how a lyric poem and a one-act play each develop the theme of courage in fog", "Cross-genre thematic comparison (RL.6.9)"],
        ["Explaining how a first-person narrator's limited view hides another character's true motive until the finale", "Point-of-view development analysis (RL.6.6)"],
      ],
    },
    check: {
      prompt: "A student writes a response comparing a historical novel and a narrative poem about the Underground Railroad, spending all three paragraphs retelling the plot of each text without once mentioning theme, figurative language, or genre structure. What must the writer shift to satisfy W.6.9a?",
      choices: [
        "Add more detailed plot recaps covering every supporting character's travel route, meals, and winter clothing.",
        "Copy the full text of the poem and opening novel chapter at the top so readers can compare both pieces alone.",
        "Shift from retelling to analysis—comparing how narrative scenes versus poetic imagery and rhythm shape the shared theme.",
      ],
      correct: 2,
    },
    reteach:
      "Writing with Grade 6 literary lenses (W.6.9a) means never stopping at 'what happened'—always ask 'HOW did the author's literary choices build meaning?' Keep a three-word lens formula in mind for comparing genres: SAME THEME -> DIFFERENT CRAFT -> DISTINCT EFFECT. For example: 'Both works share the theme of calm resolve (SAME THEME). The poet builds it through the metaphor of an \"iron promise\" (CRAFT 1), while the playwright stages a mentor calming a worried deckhand via dialogue and foghorn cues (CRAFT 2). Consequently, the poem feels solitary and meditative, whereas the scene feels communal and urgent (DISTINCT EFFECT).'",
    transfer: {
      setting: "Grade 6 literature seminar essay",
      prompt: "You are comparing a short realistic story about a student saving a stray dog in winter and a poem written from the dog's perspective ('Through Cracked Sidewalk Ice'). Which analytical statement best applies W.6.9a?",
      choices: [
        "Both winter pieces feature a cold stray dog in a neighborhood; in the story the sixth grader brings out a wool blanket, and in the poem the dog trots down a snowy street.",
        "Both works examine empathy for vulnerable animals: the story uses third-person dialogue to show civic care, while the poem's first-person imagery immerses readers in canine vulnerability.",
        "Free-verse poems are usually shorter than realistic short stories, which makes 'Through Cracked Sidewalk Ice' simpler to annotate and finish during a single homeroom period.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect these three literary paragraphs comparing 'Harbor Fog' and *The Ferryman's Lantern*. Which paragraph best applies Grade 6 Reading Literature standards in writing (W.6.9a)?",
      choices: [
        "Both 'Harbor Fog' and *The Ferryman's Lantern* depict steady tools guiding travelers through darkness, yet each genre shapes that theme differently. The poem distills inward faith into one metaphor—'one thin iron promise'—for solitary reflection. The drama instead externalizes tension through foghorn cues and Mira's doubt, letting Captain Dale's calm advice ('count the buoy bells') frame courage as shared mentorship.",
        "In the poem 'Harbor Fog' thick gray fog wraps tightly around wooden harbor pilings while a small compass needle points steadily toward north in the dark. In *The Ferryman's Lantern* young Mira asks Captain Dale whether the boat should turn back toward the slip because the buoys are hidden, and Captain Dale tells her to watch the chart and listen carefully to buoy bells. Both pieces take place near coastal boats.",
        "I personally enjoyed reading *The Ferryman's Lantern* far more than 'Harbor Fog' because short plays include realistic spoken lines and lively character names, whereas dense poetry feels harder to follow on the first read. Mira seems like a thoughtful teenager who asks smart questions about fog safety, and Captain Dale sounds like an experienced sailor anyone would enjoy riding with on a summer ferry trip.",
      ],
      correct: 0,
      rubric: {
        what: "applying Grade 6 literary reading standards—such as analyzing cross-genre craft, figurative language, point of view, and character development—in analytical writing backed by textual details",
        notYet: "Retells plot surface events or shares personal taste ('I liked the play') without analyzing literary craft or genre differences.",
        partly: "Identifies a shared theme or one literary device with a citation, yet only partially compares how distinct genre techniques shape reader meaning.",
        yes: "Consistently writes insightful literary analysis comparing genre craft, figurative language, structure, or point of view with well-chosen textual evidence.",
      },
    },
  },

  "ccss.writing.6.w.9b": {
    materials: "Nonfiction Argument-Audit Matrix (Author's Claim | Supporting Reasons & Evidence | Supported vs. Unsupported Verdict) and a literary nonfiction speech excerpt",
    stimulus:
      "Literary Nonfiction Excerpt — \"Night Shift for Pollinators\" (Civic Essay by Naturalist M. Osei)\n\"(1) Suburban towns should replace bright dusk-to-dawn park floodlights with motion-activated warm-amber fixtures to protect nocturnal moth pollinators. (2) A three-year field study in England found that trees illuminated by bright white LEDs experienced 62 percent fewer nocturnal moth visits—and measurably lower wildflower seed sets—than dark control meadows nearby. (3) Furthermore, switching to shielded amber motion sensors cuts municipal electricity bills by up to 40 percent, according to regional utility audits. (4) Clearly, every single homeowner who keeps a porch light on after sunset simply does not care about nature at all, and dark neighborhoods will automatically double local property values within six months.\"",
    teach:
      "Standard W.6.9b puts your Grade 6 Reading Informational Text lenses to work on the page—especially tracing and evaluating an author's argument and specific claims in literary nonfiction, distinguishing claims backed by solid reasons and evidence from claims that are NOT! Audit M. Osei's essay sentence by sentence: Claims in sentences 1–3 stand on firm ground—the author supports the policy proposal with a concrete three-year British field study (62 percent drop in nocturnal moth visits and lower seed sets) PLUS regional utility audits documenting 40 percent energy savings. Now inspect sentence 4: accusing every homeowner with a porch light of 'not caring about nature' is an unfair, unsupported generalization, and promising that dark neighborhoods 'will automatically double local property values within six months' offers ZERO economic data! Strong nonfiction analysis praises where proof holds AND flags exactly where claims outrun their evidence.",
    guided: {
      prompt: "Evaluate M. Osei's essay using a Grade 6 nonfiction argument-audit lens (RI.6.8 -> W.6.9b). Which written assessment accurately distinguishes Osei's supported claims from unsupported claims?",
      choices: [
        "Every claim across Osei's essay remains completely unproven because civic nature essays never rely on measurable field data or audits.",
        "All four sentences in Osei's essay are equally verified because citing one British field study proves the six-month property prediction too.",
        "Osei backs ecological and energy claims with a field study and utility audits, yet gives zero proof for homeowner motives or doubling home values.",
      ],
      correct: 2,
      hint: "Separate sentences 2–3 (concrete field study + utility audit data) from sentence 4 (mind-reading generalization + unbacked real-estate prediction).",
    },
    practice: {
      prompt: "Suppose a student is drafting an analytical paragraph evaluating sentence 4 of Osei's essay. Which analytical sentence evaluates that weakness in an objective, text-grounded Grade 6 voice?",
      choices: [
        "Osei sounds unfair and completely mistaken about outdoor porch bulbs because my grandparents keep a front light on for safe evening steps.",
        "While Osei's moth data is solid, claiming dark streets 'double property values' lacks data, and judging homeowners' motives hurts credibility.",
        "Sentence 4 serves as the strongest closing line in the piece because promising higher neighborhood home values excites local voters instantly.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each analytical writing move on literary nonfiction to the exact Grade 6 informational-reading standard (RI.6.1–RI.6.9) it applies.",
      pairs: [
        ["Separating Osei's audit-backed savings claim from the unproven property-value boast", "Tracing and evaluating argument claims and evidence (RI.6.8)"],
        ["Explaining how opening with a vivid night-meadow anecdote hooks readers before introducing statistics", "Analyzing how a section fits structure and develops ideas (RI.6.5)"],
        ["Identifying that the author's tone shifts from scientific urgency to sarcastic accusation in sentence 4", "Determining author's point of view and purpose through word choice (RI.6.6)"],
        ["Comparing how two different journalists present the same dark-sky town ordinance", "Comparing two authors' presentations of the same event or issue (RI.6.9)"],
      ],
    },
    check: {
      prompt: "Why does a strong W.6.9b evaluation examine BOTH what an author supports convincingly AND where specific claims lack proof—rather than simply agreeing or disagreeing with the author's topic?",
      choices: [
        "Rigorous nonfiction analysis audits the evidence behind each claim separately from the reader's personal stance.",
        "Middle-school literary-nonfiction rubrics require students to disagree with every published essay they evaluate.",
        "An essay containing even one verified scientific statistic automatically validates every remaining claim in the piece.",
      ],
      correct: 0,
    },
    reteach:
      "When writing about literary nonfiction (speeches, essays, memoirs, journalism), put on your Evidence Auditor Glasses and build a two-column chart before drafting your response: Column 1 = Specific Claims Backed by Reasons & Evidence (note the exact data, study, or example cited), Column 2 = Specific Claims Missing Evidence (sweeping 'everybody/never' generalizations, mind-reading motives, or unbacked predictions). Then write your analysis transparently: credit the exact claims that earn reader trust, quote the exact unsupported claims that stretch beyond proof, and explain what evidence would be needed to verify them.",
    transfer: {
      setting: "Civics media-literacy critique",
      prompt: "You are writing a short nonfiction critique of a city-council speech advocating for free museum Sundays: the speaker cites a 2024 attendance ledger showing low-income family visits tripled during pilot free days, then adds, 'Any councilor opposing this measure obviously hates history, and free museums will eliminate all youth boredom citywide.' Which evaluation best applies W.6.9b?",
      choices: [
        "The speaker's entire council speech is persuasive from start to finish because opening neighborhood museums for free every Sunday supports local arts and family learning.",
        "The speaker presents zero verifiable numbers anywhere inside the testimony, so council members should reject the entire Sunday museum proposal without review.",
        "The 2024 ledger backs the access claim strongly, yet attacking opponents' motives and claiming free days erase all youth boredom are unsupported overreaches.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect these three analytical paragraphs evaluating M. Osei's essay 'Night Shift for Pollinators'. Which paragraph best applies Grade 6 informational-text lenses in writing (W.6.9b)?",
      choices: [
        "In the civic essay 'Night Shift for Pollinators,' naturalist M. Osei wants suburban neighborhoods to swap bright park floodlights for motion-activated amber lamps. Throughout the four sentences, the author discusses nocturnal moths, wildflowers, electricity savings, and porch lights. Overall, I agree with Osei because protecting backyard pollinators sounds really helpful for local gardens.",
        "M. Osei builds a partly supported case for motion-activated amber lighting. Two claims rest on clear evidence: an English study linking white LEDs to 62 percent fewer moth visits and utility audits showing 40 percent energy savings. Yet sentence 4 overreaches—offering zero proof that dark streets 'double local property values' while unfairly judging homeowners' motives.",
        "Osei demonstrates beyond doubt that any homeowner leaving a porch light glowing after dusk cares nothing about wildlife and that unlit suburban blocks will automatically double neighborhood real-estate prices within six months. Because the author cites a real three-year English moth study earlier in the essay, every claim through the final sentence carries full scientific authority.",
      ],
      correct: 1,
      rubric: {
        what: "applying Grade 6 informational-text standards—tracing arguments, distinguishing supported from unsupported claims, and analyzing author craft—in text-grounded writing",
        notYet: "Summarizes the nonfiction topic loosely or accepts/rejects the entire piece based on personal agreement without auditing claim-evidence links.",
        partly: "Identifies the author's main claim and one supporting detail, yet overlooks unsupported generalizations or gives minimal explanation of evidence strength.",
        yes: "Systematically traces the author's argument with textual citations, clearly distinguishing well-supported claims from unsupported assertions and explaining their effect on credibility.",
      },
    },
  },
};
