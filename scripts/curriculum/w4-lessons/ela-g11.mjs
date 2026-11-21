/**
 * Wave 4 Grade 11–12 Reading & Receptive Rhetoric skill lessons (`ela-g11`).
 *
 * Covers all 27 Grades 11–12 CCSS-ELA reading, vocabulary, literature,
 * informational text, seminal/foundational U.S. document, and receptive
 * rhetorical evaluation skills (`L.11-12.4–6`, `RI.11-12.1–6, 8–10`,
 * `RL.11-12.1–4, 6–7, 9–10`, and `SL.11-12.3`).
 *
 * Every lesson follows the 7-phase instructional arc with authentic Grades 11–12
 * literary, informational, historical, or captioned-transcript excerpts (`stimulus`),
 * self-paced access across voice, text, captions, sign, and AAC without judging
 * spoken delivery, balanced answer keys, and observable summative rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY & NUANCED LANGUAGE (9 skills)
  // =========================================================================

  "ccss.ela.l.11-12.4": {
    materials: "annotated energy-policy excerpts, strategy-triage cards, and a two-column vocabulary log",
    stimulus:
      "District Geothermal Briefing — Excerpt\n" +
      "Planners initially balked at drilling deep thermal wells because upfront excavation costs seemed steep. Yet municipal engineers argued that cities could amortize the capital loan over forty winters while delivering steady baseload heat that neither wind lulls nor cloud cover interrupts. A few recalcitrant councilors still resisted replacing gas boilers, insisting on local subsidiarity so each neighborhood utility could decide its own transition timeline.",
    teach:
      "Demanding high-school and college texts rarely hand you a single obvious clue for every unfamiliar word. Skilled readers combine three tools flexibly: sentence context, word parts, and targeted reference checks. Look at 'amortize' in the geothermal briefing: the clue 'capital loan over forty winters' plus the root 'mort-' (bringing a debt down to zero) narrows its sense to spreading repayment across scheduled intervals. By contrast, 'subsidiarity' offers only a partial context clue ('each neighborhood utility could decide'), so pairing that clue with a civic glossary confirms it means assigning decisions to the most local capable authority.",
    guided: {
      prompt: "In the geothermal briefing, which combined strategy best pins down the meaning of 'recalcitrant' without guessing wildly?",
      choices: [
        "Pair 'still resisted replacing gas boilers' with a dictionary check confirming stubborn defiance.",
        "Rely solely on the prefix 're-' to infer that councilors wanted to repeat an older energy audit.",
        "Replace 'recalcitrant' with 'cautious' based only on its position before 'councilors' in the clause.",
      ],
      correct: 0,
      hint: "Connect what the councilors actually did in the sentence with a quick verification of tone and degree.",
    },
    practice: {
      prompt: "Based on the surrounding clause 'neither wind lulls nor cloud cover interrupts,' what does 'baseload' most accurately signify in this excerpt?",
      choices: [
        "Emergency backup energy activated strictly whenever a regional power grid suffers sudden blackouts.",
        "Continuous foundational power supply maintained steadily regardless of shifting weather conditions.",
        "Discounted seasonal heating fuel reserved exclusively for rural industrial manufacturing facilities.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each unfamiliar term scenario to the best combination of vocabulary strategies for resolving it accurately.",
      pairs: [
        ["'amortize the capital loan over forty winters'", "Blend root knowledge with the surrounding timeframe clue"],
        ["'insisting on local subsidiarity so each neighborhood decides'", "Pair the governance hint with a specialized policy glossary"],
        ["'steady baseload heat unaffected by wind lulls'", "Use the contrast clause and compound parts 'base' plus 'load'"],
        ["'balked at drilling deep thermal wells'", "Read the causal link to 'upfront excavation costs seemed steep'"],
      ],
    },
    check: {
      prompt: "A journal essay states: 'Rather than issuing a sweeping fiat, the watershed board convened growers to negotiate pumping quotas.' Which reading integrates both the contrast clue and a word check?",
      choices: [
        "A fiat is a shared irrigation canal constructed and maintained jointly by neighboring farms.",
        "A fiat is an engineering survey measuring underground aquifer levels across dry summer seasons.",
        "A fiat is a binding unilateral decree issued by authority without collaborative consent.",
      ],
      correct: 2,
    },
    reteach:
      "Treat an unknown academic word like a puzzle with more than one lock. First, read the full sentence before and after the word to spot contrast signals like 'yet' or 'rather than.' Second, scan for familiar roots, prefixes, or compound pieces that narrow the domain. Third, whenever a technical or legal term carries a sharper meaning than context alone supplies, verify your inference in a discipline-specific glossary or dictionary before moving on.",
    transfer: {
      setting: "Civic budget hearing packet",
      prompt: "A transit report notes: 'Because toll revenues proved fungible under the revised charter, commissioners redirected bridge surpluses to rail signals.' Which strategy combo confirms what 'fungible' means here?",
      choices: [
        "Link 'redirected bridge surpluses to rail signals' with a financial glossary confirming interchangeable funds.",
        "Assume from the sound of 'fungible' that aging concrete bridges suffered seasonal moisture damage during winter storms.",
        "Skip the term altogether because surrounding municipal nouns already explain every legal boundary on charter spending.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this science-policy sentence: 'Although early vaccine cold-chain models looked brittle, decentralized solar clinics made rural distribution remarkably resilient.' Which explanation models independent multi-strategy decoding of 'brittle' here?",
      choices: [
        "Read 'brittle' literally as cracked glass vials because medical supply chains routinely transport doses inside glass containers.",
        "Combine the 'Although' contrast against 'resilient' with figurative knowledge of breakable materials to infer fragile under disruption.",
        "Infer that 'brittle' describes underfunded rural clinics because early public-health pilots typically begin with small municipal grants.",
      ],
      correct: 1,
      rubric: {
        what: "selecting and combining context, morphology, and reference strategies to clarify unfamiliar Grades 11–12 vocabulary",
        notYet: "Relies on a single surface guess or sound-alike association while bypassing sentence contrasts and verification tools.",
        partly: "Applies one valid clue such as context or a root, yet leaves technical precision or tone unverified.",
        yes: "Flexibly combines syntactic context, word structure, and targeted reference checks to establish exact disciplinary meaning.",
      },
    },
  },

  "ccss.ela.l.11-12.4a": {
    materials: "syntax-role highlighters, fresco conservation text strips, and a part-of-speech tracking chart",
    stimulus:
      "Fresco Conservation Field Report — Excerpt\n" +
      "(1) Conservators used dilute limewater to temper the harsh cobalt pigment before brushing it onto damp plaster. (2) Months later, the plaster's iron-hard temper resisted the humid gallery air better than adjacent panels. (3) Still, the chief restorer cautioned interns to keep an even temper when micro-cracks forced tedious rework. (4) Each provisional patch remained reversible until archival photographs confirmed the original brushstroke.",
    teach:
      "In complex prose, a single word can shift jobs from one sentence to the next, and its grammatical slot narrows its meaning immediately. Look at 'temper' across the conservation report. In sentence 1, it follows 'to' and takes a direct object ('the harsh cobalt pigment'), signaling a transitive verb meaning to soften or moderate. In sentence 2, 'plaster's iron-hard temper' places it as a noun paired with physical hardness, referring to material resilience. By sentence 3, 'an even temper' linked to frustrated interns shifts the noun to emotional composure. Tracking syntax—what the word modifies, acts upon, or names—stops you from forcing one memorized definition onto every appearance.",
    guided: {
      prompt: "How does the grammatical position of 'temper' in sentence 1 distinguish its meaning from its role in sentence 2?",
      choices: [
        "In sentence 1 it describes the restorer's calm emotional state, whereas in sentence 2 it labels a historical painting period.",
        "In sentence 1 it acts as an infinitive verb softening pigment, while in sentence 2 it names plaster toughness.",
        "In both sentences it functions as a descriptive adjective referring to bright mineral colors applied across gallery walls.",
      ],
      correct: 1,
      hint: "Look closely at the words directly before 'temper' ('to' in sentence 1 versus 'iron-hard' in sentence 2).",
    },
    practice: {
      prompt: "In sentence 4, which syntactic and contextual cues narrow 'provisional' to its exact sense in conservation work?",
      choices: [
        "It modifies 'archival photographs' and signals permanent institutional custody over museum records.",
        "It acts as a transitive verb instructing junior interns to supply extra pigment brushes before midday.",
        "It modifies 'patch' alongside 'remained reversible until,' marking a temporary repair open to revision.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each use of 'check' across an architectural inspection memo to the meaning revealed by its sentence role.",
      pairs: [
        ["'Engineers installed steel ties to check outward wall bowing.'", "Verb meaning to halt or restrain unwanted movement"],
        ["'The masonry passed every structural check before reopening.'", "Noun meaning a formal verification test or inspection"],
        ["'Inspectors logged a fine hairline check along the dry oak beam.'", "Noun meaning a narrow lengthwise split in seasoned timber"],
        ["'Budget analysts verified the contractor's final check for accuracy.'", "Noun meaning a written financial payment order"],
      ],
    },
    check: {
      prompt: "Consider these two sentences from a biography: 'The senator refused to brook delays on the housing bill. Downstream, a narrow brook divided the two county parcels.' What does syntax reveal about the first 'brook'?",
      choices: [
        "Following 'refused to' before 'delays,' it functions as a transitive verb meaning to tolerate.",
        "Placed directly after 'refused to,' it serves as a geographic metaphor comparing legislation to meltwater.",
        "Positioned right beside 'housing bill,' it works as an adjective describing an unusually rapid floor vote.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever a familiar word looks strange in an advanced text, pause and label its grammatical job before guessing its definition. Ask three fast structural questions: Does 'to' or an auxiliary verb signal an action? Does an article or possessive noun like 'the plaster's' signal a thing or quality? Does it sit before a noun to qualify it? Once you lock in the part of speech and its direct object or modifier, irrelevant dictionary senses drop away.",
    transfer: {
      setting: "Appellate brief reading",
      prompt: "A court opinion reads: 'Although lower tribunals may table procedural motions, the panel declined to table the constitutional claim, placing the docket on the clerk's table for oral argument.' How do the two uses of 'table' differ?",
      choices: [
        "Both occurrences describe organizing numerical court testimony into neat comparative columns for jurors.",
        "The first occurrence names courtroom wooden furniture, whereas the second occurrence means postponing review.",
        "The first occurrence is a verb meaning to postpone formally, whereas the second is a noun naming the physical surface.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this historical-ecology passage: 'Repeated fires can husband native prairie grasses by clearing woody rivals, yet careless grazing undermines that careful husbanding.' How does grammatical function clarify 'husband' here?",
      choices: [
        "Following 'can' with 'native prairie grasses' as object, it acts as a verb meaning to conserve prudently.",
        "Paired directly with 'native prairie grasses,' it operates as a noun referring to rural ranchers who manage grazing land.",
        "Linked closely to 'repeated fires,' it functions as an adverb specifying that controlled burns happen once each decade.",
      ],
      correct: 0,
      rubric: {
        what: "using syntactic position, clause function, and evolving textual roles to narrow unfamiliar or multi-meaning terms",
        notYet: "Applies an everyday default definition without checking part of speech or surrounding grammatical links.",
        partly: "Identifies the word's part of speech in one sentence, yet misses how its shifting grammatical slot changes meaning across the passage.",
        yes: "Uses clause position, modifiers, and objects accurately to distinguish shifting senses of a demanding term across sentences.",
      },
    },
  },

  "ccss.ela.l.11-12.4b": {
    materials: "morphological derivation matrix, urban-ecology review strips, and suffix-shift reference cards",
    stimulus:
      "Urban Hydrology Review — Excerpt\n" +
      "Older asphalt parking lots remain nearly impermeable, forcing storm runoff directly into strained river channels. By contrast, porous concrete allows rainwater to permeate into gravel beds below. City planners now measure surface permeability before issuing commercial permits. Where industrial solvents lingered, crews launched soil remediation rather than quick cosmetic paving, ensuring that remedial trenches intercepted toxins before groundwater could stratify into stagnant, oxygen-poor layers.",
    teach:
      "Academic writing constantly reshapes a single root across nouns, verbs, adjectives, and adverbs to match the exact logical slot a sentence requires. In the hydrology review, 'permeate' carries the action of rainwater passing through stone, 'impermeable' negates that property as an adjective describing asphalt, and 'permeability' turns the property into a measurable noun planners can quantify. Notice the same precision with 'remediation' (the structured process of cleaning contaminated soil) versus 'remedial' (an adjective describing trenches designed to correct harm). Mastering derivational patterns lets you compress wordy clauses without muddying technical meaning.",
    guided: {
      prompt: "If an engineer revises 'groundwater could stratify into stagnant layers' into a noun-focused headline naming the phenomenon itself, which derived form preserves the intended sense?",
      choices: [
        "Engineers monitor groundwater stratified across urban aquifers throughout dry summer seasons.",
        "Engineers monitor groundwater stratifying gradually beneath urban aquifers.",
        "Engineers monitor groundwater stratification across urban aquifers during dry months.",
      ],
      correct: 2,
      hint: "Choose the suffix that converts the verb 'stratify' into an abstract noun naming the resulting layered state.",
    },
    practice: {
      prompt: "A student rewrites the remediation sentence as: 'Crews built remediation trenches to capture solvents.' Why does 'remedial trenches' fit standard morphological patterns better?",
      choices: [
        "The suffix '-al' forms an adjective modifying 'trenches,' whereas '-tion' names the cleanup process.",
        "The suffix '-al' converts the root into a plural verb agreeing cleanly with 'crews' at the clause opening.",
        "The suffix '-tion' belongs strictly to legal charters and cannot modify concrete nouns in engineering prose.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each derived word from the urban-ecology family to the grammatical and conceptual role its affix creates.",
      pairs: [
        ["'impermeable'", "Prefix 'im-' plus '-able' marks a surface that blocks passage"],
        ["'permeability'", "Suffix '-ity' converts a physical trait into a measurable noun"],
        ["'remediate'", "Verb stem expressing the action of reversing environmental damage"],
        ["'stratified'", "Participial adjective describing water already divided into layers"],
      ],
    },
    check: {
      prompt: "An essay on public acoustics states: 'Glass lobbies amplify hallway echoes, so designers add felt baffles to achieve acoustic ____.' Which morphological form completes the sentence accurately?",
      choices: [
        "attenuate, because the infinitive clause requires a base transitive verb directly after 'acoustic.'",
        "attenuation, because the noun slot after 'acoustic' names measurable sound reduction.",
        "attenuative, because the sentence closes with a descriptive modifier linked back to 'designers.'",
      ],
      correct: 1,
    },
    reteach:
      "Suffixes act like adapters that plug one root idea into different grammatical sockets. Endings such as '-tion', '-ity', and '-ment' create nouns that name processes, qualities, or states ('stratification', 'permeability'). Endings such as '-al', '-ive', '-able', and '-ous' create adjectives that qualify a noun ('remedial', 'porous'). Endings such as '-ate', '-ify', and '-ize' usually signal verbs carrying action ('remediate', 'stratify'). Check the word right before and after the blank so the adapter matches the socket.",
    transfer: {
      setting: "Materials science lab abstract",
      prompt: "A student writes: 'The suspension's high ____ allowed chemists to ____ the emulsion without separating its layers.' Which pair of related forms fills both slots accurately?",
      choices: [
        "stable / stability, placing an adjective after the possessive modifier and a noun directly after 'to.'",
        "stability / stabilize, placing a quality noun after 'high' and an action verb directly after 'to.'",
        "stability / stably, placing a quality noun after 'high' and a manner adverb directly after 'to.'",
      ],
      correct: 1,
    },
    show: {
      prompt: "A policy analyst wants to condense 'The commission decided that the evidence was valid and made the license legally binding' using precise forms of 'valid.' Which revision succeeds?",
      choices: [
        "The commission validity the evidence and issued a validate license after reviewing records.",
        "The commission validated the evidence and issued a validly license after reviewing records.",
        "The commission validated the evidence and confirmed the license's validity after reviewing records.",
      ],
      correct: 2,
      rubric: {
        what: "applying derivational prefixes and suffixes to shift technical roots accurately across parts of speech and meanings",
        notYet: "Places a noun, verb, or adjective form into a mismatched syntactic slot or alters the root's core meaning unintentionally.",
        partly: "Reshapes one root accurately in a familiar slot, while another derived form in the sentence creates awkward or mismatched grammar.",
        yes: "Consistently selects exact derivational forms to fit syntactic slots while preserving technical precision and concision.",
      },
    },
  },

  "ccss.ela.l.11-12.4c": {
    materials: "comparative reference cards (collegiate dictionary, legal glossary, etymology guide) and diplomatic-text excerpts",
    stimulus:
      "Comparative Reference Packet for 'sanction'\n" +
      "• Collegiate Dictionary: san·ction /ˈsaŋk-shən/ n. 1. Official approval or authorization. 2. A coercive measure, such as an economic penalty, adopted to compel compliance. v. 1. To authorize formally. 2. To penalize for violating a rule.\n" +
      "• International Law Glossary: Under treaty law, 'sanctions' (typically plural) denote collective trade, financial, or diplomatic restrictions imposed on a state, whereas 'sanction' (singular, uncountable) often denotes formal legal ratification.\n" +
      "• Etymology & Usage Note: From Latin 'sancire' ('to make sacred, decree as binding'). Because a binding decree both authorizes lawful conduct and enforces penalties for breach, the English noun evolved opposite-leaning senses (an auto-antonym).",
    teach:
      "Not every reference tool answers the same question, and college-level reading requires picking the right reference for the exact uncertainty in front of you. A general collegiate dictionary shows syllable stress, pronunciation symbols, and numbered core definitions. A specialized legal or scientific glossary clarifies domain conventions—like how plural 'sanctions' in treaty law almost always signals trade penalties, while singular 'without the court's sanction' signals formal authorization. Meanwhile, an etymology and usage guide explains why a word carries competing connotations or disputed usage so you avoid accidental ambiguity in your own prose.",
    guided: {
      prompt: "A student reading a foreign-policy article sees 'The council declined to sanction the maritime blockade' and cannot tell whether the council refused to approve it or refused to penalize it. Which reference entry in the packet best explains why this ambiguity occurs?",
      choices: [
        "The Etymology & Usage Note, tracing both approval and enforcement back to Latin 'sancire.'",
        "The phonetic transcription /ˈsaŋk-shən/, which separates the approval sense from the penalty sense by stress.",
        "The International Law Glossary's plural note, proving singular 'sanction' as a verb only means trade fines.",
      ],
      correct: 0,
      hint: "Look for the reference section that explains how one historical root gave rise to two opposing senses.",
    },
    practice: {
      prompt: "A speaker prepares to read aloud a civic debate script containing both 'a formal PRO-test' and 'delegates pro-TEST the ruling,' plus the Latin legal phrase 'pro bono.' Which reference feature should the speaker check first?",
      choices: [
        "A general thesaurus grouping broad synonyms for civic demonstrations alongside charitable volunteer service.",
        "A historical reference index cataloging nineteenth-century civic protests and courtroom speeches in date order.",
        "A dictionary's syllable-stress marks paired with a legal glossary defining 'pro bono' in formal usage.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific reading or editing question to the specialized or general reference tool best suited to answer it.",
      pairs: [
        ["Checking whether 'data' takes singular or plural verbs in an APA lab manuscript", "Disciplinary usage panel or style manual"],
        ["Confirming where syllable stress falls in 'CON-tract' (noun) vs. 'con-TRACT' (verb)", "General collegiate dictionary pronunciation entry"],
        ["Verifying what 'standing' means when a judge dismisses a constitutional lawsuit", "Specialized legal dictionary or glossary"],
        ["Tracing how 'quarantine' evolved from Italian 'quaranta giorni' (forty days)", "Etymological dictionary"],
      ],
    },
    check: {
      prompt: "Why would relying exclusively on an automated synonym finder create an error when drafting an essay about a Supreme Court 'dissent'?",
      choices: [
        "Automated synonym lists omit regional spelling variations used across federal appellate opinions.",
        "Synonym lists flatten legal precision, offering loose matches like 'quarrel' for a formal minority judicial opinion.",
        "Automated synonym lists organize entries strictly as verbs and omit technical nouns required in civic essays.",
      ],
      correct: 1,
    },
    reteach:
      "Match your lookup tool to your exact gap instead of grabbing the first search result. Use a collegiate dictionary for pronunciation, stress shifts, part of speech, and standard definitions. Turn to a discipline-specific glossary—legal, medical, financial, or literary—whenever an everyday word like 'consideration,' 'culture,' or 'sanction' carries a narrow specialist rule. Open an etymology or usage guide when you need historical origin, subtle connotation shifts, or editorial standards.",
    transfer: {
      setting: "Editorial fact-checking desk",
      prompt: "A high-school journalist checks a quote from an environmental economist who warned against 'moral hazard' in flood insurance. A general dictionary defines 'moral' and 'hazard' separately, leaving the quote opaque. What is the strongest next step?",
      choices: [
        "Consult an economics glossary to verify 'moral hazard' as a compound term for insulated risk-taking.",
        "Replace 'moral hazard' with 'unethical danger' by combining the two separate general dictionary definitions directly.",
        "Cut the phrase from the article because compound disciplinary terms rarely belong in general-interest news stories.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A senior annotating an 1850s abolitionist speech encounters 'franchise' used without reference to commercial restaurants. Which reference workflow resolves its historical meaning and confirms modern usage?",
      choices: [
        "Consult a contemporary business glossary alone and conclude the abolitionist criticized nineteenth-century commercial chains.",
        "Check an unabridged historical dictionary for 'voting rights' and review modern usage notes before writing a footnote.",
        "Inspect the word's rhyme patterns and vowel-stress markings inside a standard pronunciation guide to infer its civic sense.",
      ],
      correct: 1,
      rubric: {
        what: "selecting and comparing general, specialized, etymological, and usage reference entries to resolve exact word details",
        notYet: "Defaults to a single surface definition or loose synonym without consulting specialized or historical reference features.",
        partly: "Consults a general dictionary accurately, yet overlooks disciplinary glossaries, usage notes, or pronunciation stress differences.",
        yes: "Chooses and cross-checks the exact reference tools needed to resolve pronunciation, etymology, technical sense, and standard usage.",
      },
    },
  },

  "ccss.ela.l.11-12.4d": {
    materials: "provisional glossary worksheet, archival cable-laying passage, and verification revision cards",
    stimulus:
      "Transatlantic Telegraph Archive (1866) — Excerpt\n" +
      "When the Great Eastern steamed into icy swells, deckhands anchored the paying-out gear so the heavy cable drum would hold fast against the pitch of the hull. Engineers feared that sharp seabed ridges would cleave the gutta-percha sheath, exposing the copper core to saltwater. Yet wherever tarred hemp had been wound tightly, the outer armor continued to cleave to the insulation across two thousand nautical miles of ocean floor.\n" +
      "Student's Provisional Glossary Notes:\n" +
      "• fast = moving at high speed\n" +
      "• cleave = split violently apart (applies to both appearances)",
    teach:
      "A first-pass context guess is a smart starting hypothesis, never a finished answer. Notice how the student's provisional notes break down when tested closely against the 1866 telegraph passage. In 'hold fast against the pitch of the hull,' 'moving at high speed' contradicts the action of anchoring gear; checking context and a dictionary confirms the older adverbial sense of 'fast' meaning firmly fixed or immovable. Even subtler, 'cleave' appears twice with opposite meanings: seabed ridges 'cleave' (split apart) the sheath, whereas tarred hemp continues to 'cleave to' (cling tightly to) the insulation. Verifying provisional notes catches definitions that are too narrow, too broad, or inverted.",
    guided: {
      prompt: "Which revision fixes the student's provisional glossary note for 'cleave' after re-reading both sentences and consulting a dictionary?",
      choices: [
        "Keep 'split violently apart' for both sentences because a single writer never deploys two senses of a verb in one paragraph.",
        "Change both entries to 'cushion gently' because wound tarred hemp shielded the deep-sea copper core from ocean water.",
        "List two distinct senses: 'split apart' with a direct object ('sheath') and 'cling firmly' with 'to' ('insulation').",
      ],
      correct: 2,
      hint: "Compare what follows 'cleave' in sentence 2 ('the sheath') versus sentence 3 ('to the insulation').",
    },
    practice: {
      prompt: "Why does the student's provisional gloss 'moving at high speed' for 'fast' fail verification inside the first sentence?",
      choices: [
        "Because 'hold fast' describes deck crews adjusting heavy winches swiftly before approaching swells strike the stern.",
        "Because anchoring gear against a pitching hull requires immobility, confirming 'securely fixed.'",
        "Because nineteenth-century cable steamers lacked the engine power to use 'fast' for ocean velocity at all.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each flawed provisional glossary note to the verification diagnostic that reveals why it needs revision.",
      pairs: [
        ["Defining 'fast' in 'hold fast' as 'moving rapidly'", "Contradicts the physical stability described by 'anchored'"],
        ["Defining 'cleave' solely as 'split apart' for every appearance", "Too narrow to cover the intransitive 'cleave to' sense ('cling')"],
        ["Defining 'gutta-percha' simply as 'ship equipment'", "Too broad to distinguish an insulating tree-resin coating from deck machinery"],
        ["Defining 'pitch' in 'pitch of the hull' as 'sales proposal'", "Imports a modern business sense incompatible with maritime motion"],
      ],
    },
    check: {
      prompt: "Reading an essay on courtroom testimony, a student provisionally defines 'qualified' in 'a qualified endorsement of the eyewitness' as 'having impressive professional credentials.' After checking the next sentence—'She backed his timeline but questioned his estimate of distance'—how should the student revise the note?",
      choices: [
        "Revise it to 'limited or partial,' matching the distance reservation added in the next sentence.",
        "Keep 'impressive professional credentials,' because courtroom witnesses must prove expertise before testifying.",
        "Broaden it to 'completely dismissed,' because questioning distance cancels out the timeline endorsement.",
      ],
      correct: 0,
    },
    reteach:
      "Always put a provisional word meaning through a two-step stress test. First, plug your draft definition directly back into the sentence to see if the logic holds cleanly—'anchored the gear so the drum would hold rapidly' immediately sounds broken. Second, look at the following sentence and a dictionary entry to check whether your gloss is too broad (covering unrelated things), too narrow (missing a second sense in the passage), or pulled from the wrong domain.",
    transfer: {
      setting: "Biology literature seminar",
      prompt: "In an evolutionary-biology article, a student provisionally glosses 'plastic' in 'phenotypic plastic response to drought' as 'synthetic petroleum-based material.' The next line explains that roots elongate rapidly in dry soil and widen in wet soil. Which revised gloss passes verification?",
      choices: [
        "Manufactured polymer coating applied by botanists to shield desert seedlings from ultraviolet light.",
        "Permanent inherited mutation that locks root length into a single unchanging measurement.",
        "Adaptable capacity of an organism to reshape traits under shifting environments.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A reader annotating a political biography provisionally notes that 'want' in 'the region suffered from a want of navigable roads' means 'an enthusiastic public desire.' Which verification adjustment corrects the note?",
      choices: [
        "Revise 'want' to 'scarcity or lack,' matching both the noun slot 'a want of' and the verb 'suffered from.'",
        "Retain 'enthusiastic public desire,' because rural residents hoped lawmakers would fund paved roads.",
        "Expand 'want' to 'excessive oversupply,' because rural provinces often maintain too many unpaved trails.",
      ],
      correct: 0,
      rubric: {
        what: "testing preliminary word inferences against surrounding textual evidence and reference checks to refine overly broad, narrow, or inverted definitions",
        notYet: "Retains an initial guess even when substituting it back into the text contradicts surrounding syntax or logic.",
        partly: "Spots that an initial definition clashes with context, yet substitutes a vague paraphrase without verifying exact sense.",
        yes: "Systematically tests provisional glosses in context and via references, revising them accurately when clues show mismatch, breadth, or narrowness.",
      },
    },
  },

  "ccss.ela.l.11-12.5": {
    materials: "dual-reading annotation margins, literary-essay excerpt cards, and evidence-weighing T-charts",
    stimulus:
      "Coastal Lighthouse Ledger — Literary Nonfiction Excerpt\n" +
      "Every winter evening, the brass chronometer on the keeper's desk kept a merciless peace. Its steady tick audited the fog creeping over the breakwater, reminding the crew that dry shelter on the rock was never an inheritance—only a short-term lease signed nightly with the tide.",
    teach:
      "Rich figurative language rarely collapses into one flat paraphrase. In the lighthouse excerpt, financial diction—'audited,' 'inheritance,' and 'short-term lease'—casts human safety against the sea as a fragile, revocable contract rather than permanent possession. Yet a thoughtful peer might also notice how 'steady tick' and 'kept a ... peace' highlight disciplined vigilance that holds chaos at bay. Defending a nuanced reading at the Grade 11–12 level means articulating your primary claim clearly while accounting for that secondary resonance rather than pretending the opposing texture does not exist.",
    guided: {
      prompt: "Which interpretation best defends the financial metaphor in the lighthouse excerpt while fairly accounting for the protective resonance of 'peace' and 'steady tick'?",
      choices: [
        "The passage depicts the tower as an untroubled coastal haven insulated permanently from winter storms and tidal risk.",
        "Although 'steady tick' and 'peace' affirm disciplined order, 'audited' and 'lease' reveal that shelter stays temporary.",
        "The lighthouse keeper literally negotiated nightly rental receipts with maritime inspectors whenever coastal fog arrived.",
      ],
      correct: 1,
      hint: "Look for the reading that honors both the order suggested by 'peace' and the vulnerability built into 'lease.'",
    },
    practice: {
      prompt: "How does pairing the adjective 'merciless' with the noun 'peace' complicate the tone of the opening sentence?",
      choices: [
        "It implies calm inside the tower depends on strict, unforgiving routine rather than quiet comfort.",
        "It suggests the keeper resented the clockmaker for shipping noisy brass instruments to the coastal station.",
        "It cancels out any sense of quiet in the room by implying relentless storm sirens and panicked shouting.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each figurative phrase from the coastal ledger to the layered connotation it contributes to the passage.",
      pairs: [
        ["'kept a merciless peace'", "Combines orderly calm with strict, unyielding discipline"],
        ["'audited the fog'", "Turns mechanical timekeeping into watchful accounting against risk"],
        ["'never an inheritance'", "Rejects the illusion of permanent, effortless ownership"],
        ["'lease signed nightly with the tide'", "Frames survival as a provisional bargain continually renewed"],
      ],
    },
    check: {
      prompt: "In a poem about an abandoned orchard, a speaker calls gnarled apple trees 'generous pensioners still paying coin in bruised fruit.' A classmate argues the image is purely celebratory because of 'generous.' Which response offers a stronger nuanced defense?",
      choices: [
        "Agree fully that 'generous' removes any hint of decline and proves the orchard thrives commercially.",
        "Reject 'generous' as bitter sarcasm because neglected trees yield nothing worth gathering for neighbors.",
        "Honor the warmth of 'generous' while noting that 'pensioners' and 'bruised fruit' temper praise with quiet aging.",
      ],
      correct: 2,
    },
    reteach:
      "When two readers disagree about a metaphor's tone, check whether the writer intentionally blended opposing word associations. Circle every word that pulls toward comfort, order, or praise in one color, and every word that pulls toward cost, fragility, or tension in another. A strong literary defense names how those two currents press against each other—often using a 'while X, Y' structure—instead of discarding half the text.",
    transfer: {
      setting: "Book review editorial conference",
      prompt: "A critic describes a memoir's prose as 'surgical tenderness—she lays bare her family's old wounds with a steady blade.' How should an editor defend a balanced reading of this figurative praise?",
      choices: [
        "Treat 'blade' strictly as hostile cruelty, arguing that the critic accuses the memoirist of betraying family privacy.",
        "Pair 'tenderness' (empathy) with 'surgical' and 'blade' (unsentimental precision meant to heal).",
        "Read 'surgical' literally as biographical proof that the memoirist practiced clinical medicine before writing books.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Consider this line from a civic essay: 'A public archive is both a vault and a commons, guarding fragile memory from the very hands invited to turn its pages.' Which statement defends a nuanced reading while accounting for another valid emphasis?",
      choices: [
        "The sentence insists public archives should seal collections away from community visitors permanently to stop paper decay.",
        "The sentence celebrates unrestricted public handling while dismissing protective vaults as outdated symbols of institutional secrecy.",
        "While 'commons' affirms democratic open access, pairing it with 'vault' exposes a lasting tension between preservation and use.",
      ],
      correct: 2,
      rubric: {
        what: "defending an evidence-backed interpretation of figurative nuance while accounting for competing textual resonances",
        notYet: "Flattens layered figurative language into a literal paraphrase or one-sided claim that ignores countervailing diction.",
        partly: "Explains one figurative layer accurately, yet omits or dismisses a second connotation active in the same image.",
        yes: "Articulates a well-supported reading of figurative word relationships while integrating secondary or contrasting nuances cleanly.",
      },
    },
  },

  "ccss.ela.l.11-12.5a": {
    materials: "rhetorical-figures sorting deck, digital-archive commentary excerpts, and effect-analysis frames",
    stimulus:
      "Column on Digital Over-Archiving — Excerpt\n" +
      "Every municipal department now backs up its draft emails across three continents, amassing enough duplicate memos to sink Lake Michigan twice over. Officials call this total recall an administrative triumph. Yet the city archivist offered a quieter warning at Tuesday's hearing: by preserving every ephemeral scrap without judgment, we have engineered a far more efficient form of forgetting.",
    teach:
      "Hyperbole and paradox both push past literal fact, yet they do completely different analytical work in a text. Hyperbole magnifies scale to an unmistakable extreme—'enough duplicate memos to sink Lake Michigan twice over'—to expose absurdity or sharpen satirical critique without expecting anyone to weigh emails against a Great Lake. Paradox pairs two seemingly contradictory ideas—'preserving every scrap' producing 'efficient forgetting'—to reveal a deeper hidden truth: when trivial clutter buries essential records, retrieval collapses. To analyze either figure at a high-school level, move past merely naming the device and explain what insight or shift in judgment it triggers for the reader.",
    guided: {
      prompt: "What specific rhetorical function does the hyperbole 'to sink Lake Michigan twice over' perform in the opening sentence?",
      choices: [
        "It magnifies absurd file duplication dramatically to undercut officials' boast of 'administrative triumph.'",
        "It supplies a rough statistical gauge of how many gigabytes municipal cloud servers store across regional offices.",
        "It cautions local residents that heated runoff from municipal server cooling towers threatens Great Lakes shipping routes.",
      ],
      correct: 0,
      hint: "Think about how exaggerating storage bulk prepares the reader to question the officials' celebratory claim.",
    },
    practice: {
      prompt: "Why does the archivist's paradox—'preserving every ephemeral scrap' yields 'a far more efficient form of forgetting'—make logical sense once unpacked?",
      choices: [
        "Because municipal cloud servers automatically purge archived files every thirty days whenever memory reaches capacity.",
        "Because hoarding uncurated noise overwhelms search, burying vital records beyond practical recovery.",
        "Because professional historians refuse to cite electronic municipal drafts unless clerks print them on cotton paper.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each figure of speech from civic and literary essays to the exact analytical role it plays in context.",
      pairs: [
        ["'enough duplicate memos to sink Lake Michigan twice over'", "Hyperbole satirizing unchecked institutional clutter"],
        ["'preserving every scrap engineers efficient forgetting'", "Paradox exposing how total storage destroys selective memory"],
        ["'The committee spent ten thousand hours debating a comma.'", "Hyperbole mocking procedural nitpicking over trivial detail"],
        ["'True freedom in an orchestra begins with strict obedience to the tempo.'", "Paradox revealing how shared constraint enables creative harmony"],
      ],
    },
    check: {
      prompt: "An urban essayist writes: 'The more expressways a metropolis pours to outrun congestion, the faster gridlock catches up to the outskirts.' Which analysis captures this paradox's role in the essay?",
      choices: [
        "It exaggerates commuter highway velocity to praise ambitious suburban infrastructure spending.",
        "It slips into an unintended self-contradiction that leaves the author's transit stance unclear.",
        "It crystallizes induced demand by showing how wider roads paradoxically draw more traffic.",
      ],
      correct: 2,
    },
    reteach:
      "Unpack hyperbole and paradox with two separate questions. For hyperbole, ask: 'What real flaw or intensity is the writer stretching past believable limits, and what attitude—satire, awe, exasperation—does that stretch create?' For paradox, ask: 'Under what real-world condition can both halves of this apparent contradiction be true at the same time?' Answering those questions turns simple label-spotting into genuine textual analysis.",
    transfer: {
      setting: "Literary criticism seminar",
      prompt: "A theater critic writes of a minimalist staging of *Macbeth*: 'By stripping the stage bare of castles and crowns, the director crowded every corner with dread.' What does this paradox communicate about the staging?",
      choices: [
        "Minimal props disoriented theatergoers who expected historically accurate stone castles and royal banners.",
        "Visual emptiness heightened psychological dread by making audiences' imaginations supply the menace.",
        "The director lacked scenic funding and accidentally left bare backstage rigging exposed to spectators.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A commentary on smartphone alerts remarks: 'My pocket vibrated a million times before breakfast, proving that constant connection has made us unreachable.' How do the hyperbole and paradox work together here?",
      choices: [
        "The hyperbole mocks nonstop alerts while the paradox shows how perpetual distraction erodes genuine presence.",
        "The hyperbole estimates daily messaging traffic while the paradox critiques weak cellular coverage during morning commutes.",
        "Both figures dismiss digital communication as legally hazardous while avoiding any larger claim about human attention.",
      ],
      correct: 0,
      rubric: {
        what: "interpreting hyperbole and paradox in context and explaining how each shapes meaning, tone, or argument",
        notYet: "Reads exaggerated or paradoxical phrasing literally or names the device without explaining its textual effect.",
        partly: "Identifies whether a phrase is hyperbole or paradox and hints at its literal idea, yet omits its rhetorical impact on the passage.",
        yes: "Accurately unpacks the underlying logic of hyperbole and paradox and connects each device directly to the writer's purpose and tone.",
      },
    },
  },

  "ccss.ela.l.11-12.5b": {
    materials: "denotation-connotation spectrum strips, hospital-audit draft excerpts, and register-check cards",
    stimulus:
      "Public Hospital Financial Audit — Draft Revision Excerpt\n" +
      "Draft Sentence 1: 'The rural clinic's [frugal / parsimonious / austere] purchasing policy kept bandage and reagent inventories intact during supply disruptions.'\n" +
      "Draft Sentence 2: 'After independent auditors [scrutinized / pried into / inspected] three billing ledgers, the vendor [conceded / capitulated to / acknowledged] a clerical overcharge of $14,200.'",
    teach:
      "Words sharing nearly identical dictionary definitions can steer a passage's judgment and register in sharply different directions. In Draft Sentence 1, 'frugal,' 'parsimonious,' and 'austere' all describe restrained spending, yet 'frugal' commends prudent stewardship, 'parsimonious' accuses leadership of stinginess, and 'austere' emphasizes stark deprivation. Similarly, in Draft Sentence 2, 'pried into' insinuates intrusive meddling unsuitable for an objective audit, whereas 'scrutinized' conveys rigorous official review. Picking the strongest word requires checking both connotation (favorable, neutral, or critical) and register (measured institutional prose versus dramatic rhetoric).",
    guided: {
      prompt: "In Draft Sentence 1, which choice best preserves an objective, favorable judgment of prudent inventory management during disruptions?",
      choices: [
        "'parsimonious,' because it emphasizes that clinic buyers refused to pay standard rates for critical medical tools.",
        "'austere,' because it portrays the clinic's waiting areas as stark and cheerless for visiting patients.",
        "'frugal,' because it commends disciplined stewardship without implying harmful stinginess.",
      ],
      correct: 2,
      hint: "Look at the positive outcome—'kept bandage and reagent inventories intact'—and pick the modifier whose connotation matches prudent care.",
    },
    practice: {
      prompt: "In Draft Sentence 2, why is 'acknowledged' a more accurate choice than 'capitulated to' for a vendor correcting a documented clerical overcharge?",
      choices: [
        "'Acknowledged' fits neutral audit prose for a verified error, whereas 'capitulated to' implies defeat under force.",
        "'Capitulated to' implies the vendor never received any invoice payment, whereas 'acknowledged' proves criminal fraud.",
        "'Acknowledged' saves space in financial spreadsheets, whereas 'capitulated to' violates agreement after a singular subject.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each near-synonym from an investigative profile to the subtle attitude or register it projects.",
      pairs: [
        ["'scrutinized' (vs. 'glanced at')", "Thorough, methodical official examination"],
        ["'pried into' (vs. 'audited')", "Nosy, unwarranted intrusion into private affairs"],
        ["'parsimonious' (vs. 'frugal')", "Critical judgment of excessive, tightfisted reluctance to spend"],
        ["'steadfast' (vs. 'obstinate')", "Admiring praise for principled firmness under pressure"],
      ],
    },
    check: {
      prompt: "A historical biographer revises: 'Despite four rejected grant proposals, the marine chemist remained ____ in pursuing deep-sea coral sampling.' Which word preserves admiring scholarly tone without implying blind stubbornness?",
      choices: [
        "pigheaded, because it conveys forceful stubbornness in pushing back against federal budget committees.",
        "tenacious, because it honors steady persistence against serious institutional barriers.",
        "fixated, because it stresses an unhealthy inability to notice alternative marine research questions.",
      ],
      correct: 1,
    },
    reteach:
      "When weighing words with overlapping denotations, place them along a three-point attitude scale: approving, neutral/analytical, or disapproving. Then test the sentence's genre and evidence. A courtroom brief or financial audit demands cool precision ('scrutinized,' 'acknowledged'), whereas a critical editorial might intentionally select a sharper edge ('parsimonious,' 'capitulated')—provided the evidence actually earns that heat.",
    transfer: {
      setting: "Diplomatic communiqué drafting",
      prompt: "A student drafting a Model UN trade resolution wants to state calmly that two delegations hold opposing tariff targets without sounding inflammatory. Which phrasing fits diplomatic register best?",
      choices: [
        "The two delegations clashed bitterly in a hostile stalemate over seasonal agricultural duties.",
        "The two delegations bickered relentlessly over minor technical details in agricultural duties.",
        "The two delegations maintained divergent positions regarding transitional agricultural duties.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A literary critic reviews a minimalist novel whose spare dialogue leaves strong emotion unspoken. Which sentence defends the most precise synonym choice for that style?",
      choices: [
        "Calling the dialogue 'reticent' rather than 'taciturn' or 'cagey' captures deliberate emotional restraint without implying sullenness or deceit.",
        "Calling the dialogue 'cagey' rather than 'reticent' highlights the novelist's warm candor and generous psychological openness toward readers.",
        "Calling the dialogue 'wordy' rather than 'spare' shows that minimalist writers rely on lengthy monologues to conceal character feeling.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing connotative and register nuances among near-synonyms to fit textual evidence and purpose",
        notYet: "Treats near-synonyms as interchangeable or selects a word whose connotation clashes with the passage's stance or register.",
        partly: "Chooses an appropriate synonym intuitively, yet offers only a broad preference without explaining the specific connotation or register shift.",
        yes: "Selects and defends the precise word choice by contrasting denotative overlap against subtle differences in implication, tone, and register.",
      },
    },
  },

  "ccss.ela.l.11-12.6": {
    materials: "clinical-ethics onboarding packet, academic-vocabulary index cards, and workplace-register checklists",
    stimulus:
      "Mock Institutional Review Board (IRB) Onboarding Brief — Excerpt\n" +
      "Before approving a youth nutrition study, board reviewers check four safeguards. First, investigators must establish clinical equipoise—genuine uncertainty among experts over which meal intervention works better—so no participant receives a knowingly inferior plan. Second, researchers must track a clearly defined cohort across the full semester while flagging any confounding variable, such as sudden athletic-season training shifts. Third, students may register informed dissent even after guardians consent. Finally, published tables require strict redaction of identifiers before external review.",
    teach:
      "College seminars and specialized workplaces expect you to acquire unfamiliar terminology proactively and put it to accurate communicative use—not simply memorize flashcards for a quiz. Look at how the IRB onboarding brief anchors both domain-specific terms ('equipoise,' 'redaction') and cross-disciplinary academic terms ('cohort,' 'confounding variable'). Each term compresses a precise operational standard into one or two words: calling a tracked group a 'cohort' immediately tells peers you mean participants sharing a defined starting period, while 'confounding variable' pinpoints an outside factor that could distort causal conclusions. Building a working lexicon means noting each term's exact boundary conditions so you deploy it cleanly in fresh tasks.",
    guided: {
      prompt: "During a mock IRB debate, a reviewer notices that half the nutrition-study participants joined varsity track mid-semester, doubling their daily calorie burn. Which term from the onboarding brief names this threat to the study's validity?",
      choices: [
        "Clinical equipoise, because school coaches disagreed over daily sprint warm-up drills.",
        "A confounding variable, because an unmeasured outside shift could skew causal results.",
        "Strict redaction, because athletic rosters omitted participants' last names from scoreboards.",
      ],
      correct: 1,
      hint: "Look for the term describing an outside change that competes with the meal intervention to explain the outcome.",
    },
    practice: {
      prompt: "A high-school intern summarizes the youth safeguard by writing: 'Even when parents sign permission forms, participants retain the right to refuse enrollment.' Which precise term from the brief replaces 'right to refuse enrollment' accurately?",
      choices: [
        "Cohort attrition, because student enrollees exit after the final semester survey concludes.",
        "Clinical equipoise, because guardians and researchers debate weekly cafeteria nutrition menus.",
        "Informed dissent, because a minor actively declines participation after learning the plan.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each workplace or academic scenario to the college- and career-ready term that names it most precisely.",
      pairs: [
        ["Blacking out student ID numbers and addresses before releasing survey spreadsheets", "Redaction"],
        ["Tracking all ninth-grade robotics enrollees from fall 2026 through graduation", "Cohort"],
        ["Confirming experts genuinely do not yet know whether Tutor A or Tutor B outperforms", "Equipoise"],
        ["Noting that weekend library closures coincided with a drop in reading logs", "Confounding variable"],
      ],
    },
    check: {
      prompt: "Entering an unfamiliar urban-planning internship, a student reads a zoning docket mentioning 'variance,' 'easement,' and 'setback.' Which independent vocabulary-building routine best prepares the student to draft accurate meeting notes?",
      choices: [
        "Build a concise domain glossary pairing each zoning definition with a concrete parcel example and contrast.",
        "Swap specialist zoning nouns for casual substitutes like 'rule exception' inside official public minutes.",
        "Wait until the final internship week to check municipal terms so early meeting summaries stay uncluttered.",
      ],
      correct: 0,
    },
    reteach:
      "When stepping into an unfamiliar academic discipline or job setting, build a lean four-part entry for each essential term: (1) its exact domain definition, (2) a concrete workplace scenario where it applies, (3) a nearby non-example so you do not overextend it, and (4) the verb or modifier it naturally pairs with (such as 'establish equipoise' or 'control for a confounding variable'). Practicing those collocations lets you speak and write with authentic disciplinary authority.",
    transfer: {
      setting: "Software accessibility audit brief",
      prompt: "A student joins an accessibility-testing workshop and learns three domain terms: 'keyboard trap' (focus cannot exit a widget without a mouse), 'contrast ratio' (luminance difference between text and background), and 'semantic landmark' (structural region like nav or main). Which bug report deploys this specialist vocabulary accurately?",
      choices: [
        "The modal calendar produces a semantic landmark whenever pale gray labels create a low keyboard trap against white borders.",
        "The modal calendar creates a keyboard trap for tab users, and its footer links miss minimum contrast ratio.",
        "The modal calendar improves contrast ratio automatically whenever engineers strip all semantic landmarks from the navigation bar.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A senior prepares a briefing memo for a community solar cooperative after learning three new finance terms: 'amortization,' 'kilowatt-hour tariff,' and 'fiduciary duty.' Which memo line demonstrates accurate, college-and-career-ready command of those terms?",
      choices: [
        "Cooperative trustees hold a kilowatt-hour tariff to keep amortization courteous during quarterly neighborhood meetings.",
        "Our fiduciary duty requires lowering roof sunlight angles so each solar array charges members an amortization fee.",
        "Under their fiduciary duty to member-owners, trustees compared twenty-year loan amortization schedules against projected kilowatt-hour tariffs.",
      ],
      correct: 2,
      rubric: {
        what: "independently acquiring and accurately deploying general academic and domain-specific vocabulary for unfamiliar disciplinary tasks",
        notYet: "Substitutes vague everyday wording for essential specialist terms or uses domain terminology inaccurately in new contexts.",
        partly: "Defines unfamiliar academic or workplace terms accurately in isolation, while applying one loosely or awkwardly in context.",
        yes: "Builds domain-specific terminology proactively and deploys terms with exact conceptual boundaries and natural collocations.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT & SEMINAL U.S. DOCUMENTS (9 skills)
  // =========================================================================

  "ccss.ela.ri.11-12.1": {
    materials: "three-column evidence matrix (explicit, inferred, uncertain), Dust Bowl forestry excerpt, and citation flags",
    stimulus:
      "Great Plains Shelterbelt Audit (1941) — Excerpt\n" +
      "Between 1935 and 1940, forestry crews planted over 18,000 miles of multi-row windbreaks from North Dakota to Texas. Field surveys across forty sandy-loam counties recorded a 74 percent sapling survival rate where farmers cultivated soil strips between young trees, compared with 39 percent on untended plots. Anemometer readings positioned leeward of mature cottonwood belts showed midday wind velocity dropping by roughly half during spring dust storms. However, county extension offices lost several 1939 wheat-harvest ledgers during a courthouse fire, leaving net grain-yield gains inside sheltered parcels unverified for that drought year.",
    teach:
      "Thorough textual evidence in Grades 11–12 informational reading goes beyond quoting an explicit number. You must distinguish three distinct categories: facts directly stated on the page, logical inferences well-supported by combining clues, and open gaps where the source itself marks uncertainty. In the 1941 shelterbelt audit, the 74 percent versus 39 percent survival gap explicitly states survey results, and pairing those numbers with 'where farmers cultivated soil strips' strongly supports the inference that active landowner maintenance boosted survival. Yet claiming the windbreaks doubled 1939 wheat profits overreaches the evidence, because the final sentence explicitly flags missing courthouse ledgers.",
    guided: {
      prompt: "Which conclusion is most strongly supported as a valid inference from the shelterbelt audit without overstepping its documented evidence?",
      choices: [
        "Active soil cultivation between rows substantially raised sapling survival across sandy-loam counties.",
        "Sheltered wheat parcels yielded twice as many bushels per acre as open fields throughout the 1939 drought.",
        "Forestry teams halted shelterbelt planting across Texas after observing low cottonwood survival on sandy soil.",
      ],
      correct: 0,
      hint: "Compare the survival percentages on cultivated versus untended plots, and avoid claiming anything about the missing 1939 yield ledgers.",
    },
    practice: {
      prompt: "Which question does the 1941 shelterbelt excerpt explicitly leave unresolved for a researcher citing it?",
      choices: [
        "Whether mature cottonwood rows measurably lowered midday wind speeds during spring dust storms.",
        "Whether sheltered parcels achieved verified wheat-yield gains during the 1939 drought.",
        "Whether federal forestry crews planted multi-row windbreaks across states from North Dakota to Texas.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each claim about the 1941 shelterbelt audit to its accurate evidentiary status.",
      pairs: [
        ["Crews planted more than 18,000 miles of windbreaks between 1935 and 1940.", "Explicitly stated fact"],
        ["Landowner soil care was a major factor in whether saplings survived.", "Well-supported inference"],
        ["Windbreaks increased 1939 wheat harvests across affected counties.", "Left uncertain by missing records"],
        ["Mature cottonwood rows cut leeward midday wind speed by roughly half.", "Explicitly stated measurement"],
      ],
    },
    check: {
      prompt: "An urban-forestry report states: 'Neighborhoods adding 400 street trees recorded 3.2°F cooler summer sidewalk temperatures over five years; electric utility data for indoor cooling bills were unavailable at publication.' Which citation honors the report's exact limits?",
      choices: [
        "Cite the 3.2°F sidewalk drop while explicitly flagging that indoor utility-bill impacts remain unverified.",
        "Cite the 3.2°F sidewalk cooling drop as conclusive evidence that household summer electric bills declined by thirty percent.",
        "Discard the 3.2°F outdoor sidewalk measurement altogether because municipal utility billing ledgers were still pending.",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating a nonfiction claim, audit every sentence with three labels: E for explicit fact, I for supported inference, and U for uncertain boundary. Never allow an inference to quietly swallow a caveat like 'unverified,' 'incomplete,' or 'unavailable.' Naming exactly where a source's record runs out actually strengthens your academic credibility rather than weakening your argument.",
    transfer: {
      setting: "Public-health briefing review",
      prompt: "A state clinic summary reports that expanded evening hours raised flu-shot uptake by 28 percent among hourly transit workers, while adding that survey forms did not track whether returning patients previously used private pharmacies. Which summary avoids overclaiming?",
      choices: [
        "Evening clinic hours proved that neighborhood retail pharmacies lost 28 percent of their seasonal flu-shot patients.",
        "Evening clinic hours produced zero reliable public-health value because intake forms omitted past pharmacy visits.",
        "Evening hours coincided with a 28 percent clinic uptake rise, though records cannot separate new recipients from switchers.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this archaeology note: 'Pollen cores from the dry lakebed show maize cultivation ceasing around 1310 CE alongside thicker charcoal layers; no surviving oral or written chronicles explain whether residents departed abruptly or relocated gradually.' Which analytical statement cites strong evidence while marking textual uncertainty accurately?",
      choices: [
        "Charcoal and pollen cores conclusively demonstrate that a single catastrophic wildfire drove sudden abandonment in 1310 CE.",
        "Pollen and charcoal cores indicate reduced maize farming and burning near 1310 CE while leaving relocation pace and cause open.",
        "Without written chronicles, lakebed pollen and charcoal layers provide no dependable record of agricultural shifts around 1310 CE.",
      ],
      correct: 1,
      rubric: {
        what: "citing thorough explicit and inferential evidence from informational texts while accurately marking where the text leaves matters uncertain",
        notYet: "Treats speculation as textual fact or ignores explicit caveats noting missing data or unresolved questions.",
        partly: "Cites relevant explicit facts accurately, yet either overstates an inference or overlooks the passage's stated boundary of certainty.",
        yes: "Distinguishes explicit facts, warranted inferences, and textual uncertainties cleanly with exact supporting evidence.",
      },
    },
  },

  "ccss.ela.ri.11-12.10": {
    materials: "section-synthesis graphic organizer, literary-nonfiction essay excerpt, and tension-tracking sticky flags",
    stimulus:
      "After Dark in the Illuminated City — Literary Nonfiction Excerpt\n" +
      "Section I: For third-shift nurses waiting at 3:00 a.m. bus stops, broad sodium streetlights are not decoration; they are democratic infrastructure that extends civic safety beyond sunset.\n" +
      "Section II: Yet two hundred feet overhead, that same upward glare disorients nocturnal songbirds following starlight across coastal flyways, sending thousands colliding into lit office towers each autumn.\n" +
      "Section III: Shielded amber fixtures dim skyglow without plunging sidewalks into blackness, though merchants worry softer light cools late-night foot traffic. No single switch reconciles human security, commercial habit, and ecological night.",
    teach:
      "Comprehending demanding literary nonfiction in Grades 11–12 means holding competing truths in view rather than forcing a complex essay into a simplistic 'for or against' slogan. Notice how this three-section essay intentionally builds tension across its parts. Section I grounds artificial lighting in real human equity for night-shift workers. Section II pivots sharply via 'Yet' to document severe ecological harm to migratory birds. Section III avoids an easy fairy-tale resolution: shielded fixtures narrow the gap, yet economic concerns persist. Sustaining comprehension across difficult nonfiction means tracking how each section qualifies, challenges, or complicates the one before it.",
    guided: {
      prompt: "Which reading accounts accurately for the tension built across Sections I, II, and III without flattening any part of the essay?",
      choices: [
        "The author urges cities to darken municipal corridors immediately because avian migration outweighs late-night commuter safety.",
        "The author weighs night-shift safety against avian loss, concluding technical fixes help while civic trade-offs persist.",
        "The author treats avian collision data as minor collateral loss so downtown retailers can retain bright upward streetlights.",
      ],
      correct: 1,
      hint: "Check whether the essay picks one absolute winner in Section III or holds safety, ecology, and commerce in ongoing balance.",
    },
    practice: {
      prompt: "How does Section III complicate the contrast established between Sections I and II?",
      choices: [
        "It offers a partial fix—shielded amber lamps—while noting merchant worries keep the dilemma open.",
        "It overturns Section II by arguing that nocturnal songbirds rely on skyscraper beams to navigate storms.",
        "It erases Section I's focus on nurses by claiming almost no transit riders wait at stops after midnight.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each section or pivot in the literary-nonfiction essay to the conceptual work it performs in building the whole reading.",
      pairs: [
        ["Section I (3:00 a.m. bus stop)", "Establishes nighttime illumination as vital public equity"],
        ["Section II ('Yet two hundred feet overhead')", "Introduces ecological collateral harm from upward glare"],
        ["Section III ('Shielded amber fixtures')", "Tests a partial engineering mitigation"],
        ["Section III ('No single switch reconciles')", "Refuses false simplicity by naming enduring civic trade-offs"],
      ],
    },
    check: {
      prompt: "In a demanding essay on historical monuments, Part 1 honors neighborhood attachment to a century-old civic arch, Part 2 exposes how its inscription erased immigrant builders, and Part 3 weighs plaques versus relocation. Which interpretive stance best sustains comprehension across all three parts?",
      choices: [
        "Treat Part 1 as introductory filler and summarize strictly Part 2 because historical critique carries higher moral weight.",
        "Assume the essayist slips into unintended contradiction because Part 1 sounds far more affectionate than Part 2.",
        "Track how the essay holds civic attachment and historical omission in tension before weighing imperfect remedies.",
      ],
      correct: 2,
    },
    reteach:
      "When a challenging nonfiction essay seems to pull in two directions, resist picking one half and throwing the other away. Write a one-line stake for each section in the margin—what value is protected here? Then circle pivot words ('yet,' 'though,' 'however') that connect those stakes. Finally, write a synthesis sentence beginning with 'Although Section I establishes..., Section II complicates this by..., leading Section III to...' to hold the full architecture intact.",
    transfer: {
      setting: "Capstone seminar text briefing",
      prompt: "A dense long-form essay on wilderness firefighting opens by praising Indigenous cultural burning that sustains pine ecosystems, next examines why suburban homebuilding near forest edges makes insurers demand total fire suppression, and closes by noting that suppression deepens fuel loads for future megafires. Which synthesis preserves the essay's full tension?",
      choices: [
        "Short-term suppression demanded by insurers clashes with ecological burning and paradoxically deepens future megafire risk.",
        "Suburban homeowners near western forest edges consistently favor ecological burning over residential fire-insurance coverage.",
        "Total fire suppression rarely protects nearby residential subdivisions and should be discontinued without regional land-use reforms.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this literary-nonfiction excerpt: 'Translation rescues a novel from linguistic isolation, carrying its cadence across borders; yet every fluent rendering quietly trims away idioms that refuse to travel, leaving readers both richer and subtly estranged from the original.' Which interpretation captures this passage's full complexity?",
      choices: [
        "Literary translation should be discouraged because trimming untranslatable regional idioms ruins classic novels permanently.",
        "Skilled fluent translations preserve original regional idioms completely intact whenever translators master both languages deeply.",
        "Translation expands cultural access while incurring inevitable interpretive loss, holding enrichment and estrangement together.",
      ],
      correct: 2,
      rubric: {
        what: "independently comprehending demanding Grades 11–12 literary nonfiction by tracking and integrating unresolved tensions across sections",
        notYet: "Reduces multi-layered nonfiction to a single one-sided opinion or treats deliberate qualification as author contradiction.",
        partly: "Captures two contrasting points accurately, yet lists them separately without explaining how later sections complicate earlier claims.",
        yes: "Synthesizes competing claims, qualifying pivots, and unresolved trade-offs across demanding literary nonfiction cleanly and accurately.",
      },
    },
  },

  "ccss.ela.ri.11-12.2": {
    materials: "dual-thread summary frame, seed-library essay excerpt, and objectivity audit checklist",
    stimulus:
      "Vaults of Living Soil — Excerpt\n" +
      "Across arid basins of the American Southwest, neighborhood seed libraries lend heirloom squash and tepary-bean varieties adapted over generations to brief monsoon rains. Because commercial agribusiness prioritizes uniform hybrids bred for irrigated shipping, these community collections preserve genetic resilience that industrial catalogs have quietly dropped. Yet saving seeds requires more than glass jars and cold rooms: it depends on reciprocal civic trust, as borrowers return fresh harvest seed each autumn. When restrictive corporate licensing rules treat saved seed as proprietary software, those legal barriers threaten both agricultural biodiversity and the cooperative culture that sustains it.",
    teach:
      "At the Grade 11–12 level, sophisticated nonfiction rarely develops just one isolated main idea; instead, two or more central ideas interlock and reinforce each other. In 'Vaults of Living Soil,' Thread A tracks biological resilience—local heirloom seeds preserve drought traits abandoned by commercial monocultures. Thread B tracks social governance—seed libraries survive only through reciprocal community trust, which strict licensing rules can undermine. Look at the closing sentence: the two threads merge because legal restrictions erode the civic reciprocity that keeps biodiversity alive. An objective summary condenses both interacting ideas cleanly without inserting personal cheerleading or judging whether corporate farming is 'evil.'",
    guided: {
      prompt: "Which objective summary best captures both interacting central ideas of 'Vaults of Living Soil' without dropping their connection or adding editorial bias?",
      choices: [
        "Southwest community seed libraries are heroic grassroots alternatives exposing selfish agribusiness corporations across arid farming valleys.",
        "Commercial farms rely on uniform irrigated squash hybrids while neighborhood volunteers keep heirloom tepary beans inside cold glass jars.",
        "Seed libraries preserve drought-hardy crop diversity omitted by uniform agribusiness, yet depend on civic reciprocity that strict licensing can erode.",
      ],
      correct: 2,
      hint: "Check that your choice includes both genetic resilience and civic reciprocity—and uses neutral, non-judgmental reporting verbs.",
    },
    practice: {
      prompt: "How do the excerpt's two central ideas interact by the final sentence?",
      choices: [
        "Genetic biodiversity gradually replaces the need for neighborhood trust once glass seed jars are cataloged properly.",
        "Restrictive licensing disrupts the civic reciprocity communities depend on to sustain drought-adapted biodiversity.",
        "Commercial hybrids and heirloom tepary beans compete strictly over regional shipping speed rather than governance.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each analytical sentence to the summary quality criterion it best demonstrates or violates.",
      pairs: [
        ["'Seed libraries safeguard drought traits while relying on autumn borrower reciprocity.'", "Captures both interacting central ideas objectively"],
        ["'Greedy patent lawyers ruin honest rural farmers' traditions.'", "Injects loaded personal judgment instead of objective tone"],
        ["'Tepary beans grow well in brief Southwest monsoon rains.'", "Focuses on a single concrete detail rather than interacting themes"],
        ["'Licensing rules that block seed saving weaken both civic trust and genetic variety.'", "Synthesizes how the legal thread impacts the ecological thread"],
      ],
    },
    check: {
      prompt: "A nonfiction article explores public libraries by weaving two threads: (1) free digital lending widens textbook access for low-income teens, and (2) expiring publisher e-book licenses strain municipal budgets far more than print books. Which concise summary preserves both interacting threads objectively?",
      choices: [
        "Public libraries ought to retire print bookstacks immediately because high-school readers increasingly prefer digital tablets.",
        "Digital lending widens teen access, yet recurring e-book licensing costs strain budgets and limit collection growth.",
        "Dedicated municipal librarians rightly oppose unfair publishing contracts that inflate seasonal e-book fees each year.",
      ],
      correct: 1,
    },
    reteach:
      "Build a Grade 11–12 objective summary in three disciplined steps. First, name Central Idea A (often the material or scientific trend) and Central Idea B (often the social, economic, or ethical condition). Second, join them with a relational connector—'depends on,' 'reinforces,' or 'is constrained by'—to show how they interact. Third, strip out cheerleading or accusing adjectives ('noble,' 'terrible,' 'heroic') so your summary reports the author's analysis faithfully and concisely.",
    transfer: {
      setting: "Policy research abstract",
      prompt: "An essay on coastal mangrove restoration argues both that dense root webs buffer storm surges more cheaply than concrete seawalls and that restoration stalls unless local fishing cooperatives share stewardship income. Which abstract sentence keeps both ideas interacting objectively?",
      choices: [
        "Mangroves buffer storm surges cost-effectively, yet lasting upkeep depends on sharing stewardship revenue with local fishers.",
        "Concrete seawalls represent stubborn bureaucratic habits that coastal engineers cling to despite lush mangrove beauty.",
        "Dense mangrove root networks flourish along tropical coastlines and provide sheltered nursery habitat for juvenile fish.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this excerpt: 'Open-source weather stations let rural towns detect flash floods minutes earlier than distant radar alone; however, sustained accuracy requires trained volunteer technicians to recalibrate sensors after every hailstorm, turning low-cost hardware into an ongoing civic commitment.' Which objective summary preserves the interacting central ideas?",
      choices: [
        "Dedicated rural volunteers find repairing local storm gauges far more satisfying than consulting distant regional radar maps.",
        "Inexpensive open-source weather stations reliably eliminate rural flash-flood danger without ongoing local municipal support.",
        "Rural weather stations speed flood alerts beyond distant radar, yet depend on steady volunteer calibration as a civic commitment.",
      ],
      correct: 2,
      rubric: {
        what: "identifying two or more interacting central ideas in informational text and condensing them into an accurate, objective summary",
        notYet: "Summarizes only one isolated thread, copies narrow supporting examples, or injects subjective opinion into the account.",
        partly: "Identifies two relevant central ideas neutrally, yet lists them side by side without showing how one shapes or constrains the other.",
        yes: "Distills multiple central ideas concisely in neutral prose while showing precisely how they interact across the analysis.",
      },
    },
  },

  "ccss.ela.ri.11-12.3": {
    materials: "causal-network mapping cards, railway-timekeeping history excerpt, and link-justification stems",
    stimulus:
      "Inventing Standard Time (1869–1883) — Historical Analysis Excerpt\n" +
      "Before 1883, more than three hundred American towns set clocks by local solar noon, creating over fifty incompatible railway schedules. When meteorologist Cleveland Abbe needed simultaneous weather readings from telegraph stations to forecast Great Lakes storms, mismatched town clocks scrambled his arrival timestamps. Abbe's campaign for uniform time zones found an eager ally in railroad manager William Allen, whose dispatchers feared head-on collisions along single-track lines. Once telegraph lines carried synchronized observatory pulses across rail corridors, merchants and city councils reluctantly surrendered local solar noon to four standardized national zones.",
    teach:
      "Complex historical and scientific explanations rarely run in a single straight line like dominoes; instead, distinct individuals, technologies, and institutional pressures converge. Look at how four elements interact in 'Inventing Standard Time.' First, the problem—fifty conflicting rail schedules—created safety risks for dispatchers like William Allen. Simultaneously, Cleveland Abbe's meteorological need for synchronized storm timestamps supplied an intellectual blueprint. Telegraph infrastructure acted as the enabling bridge, transmitting observatory signals across regions so railroads could adopt four zones—which in turn compelled merchants and town councils to yield local solar noon. Justifying links means proving why one event enabled or pressured another rather than merely listing events in date order.",
    guided: {
      prompt: "How did Cleveland Abbe's weather-forecasting work interact with William Allen's railway priorities to advance standardized time zones?",
      choices: [
        "Abbe's need for synchronized storm timestamps supplied the time-zone model Allen used to curb rail clashes.",
        "Allen funded Abbe to relocate Great Lakes weather observatories directly aboard express passenger locomotives.",
        "Abbe resisted uniform zones because local solar noon made telegraph storm alerts simpler for ports to compare.",
      ],
      correct: 0,
      hint: "Trace how Abbe's forecasting problem and Allen's rail-safety problem pointed toward the exact same technical solution.",
    },
    practice: {
      prompt: "What distinct role did telegraph lines play within this sequence of institutional change?",
      choices: [
        "They pressured municipal councils to prohibit regional railroad freight corridors across county borders.",
        "They replaced observatory astronomers with automated mechanical pendulums inside downtown commercial offices.",
        "They carried synchronized observatory pulses across rail lines, making uniform time zones operable.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each actor or factor in the 1869–1883 timekeeping account to its causal link in the explanation.",
      pairs: [
        ["Conflicting local solar clocks", "Created fifty incompatible schedules and collision risks"],
        ["Cleveland Abbe's storm timestamps", "Motivated the conceptual design of uniform time zones"],
        ["Telegraph observatory pulses", "Enabled real-time synchronization across distant stations"],
        ["Merchant and council adoption", "Followed rail adoption as civic authority shifted from local sun to national zones"],
      ],
    },
    check: {
      prompt: "Which analytical link would NOT be justified by the 'Inventing Standard Time' excerpt?",
      choices: [
        "City councils enthusiastically enacted national zones decades before railroads sought reform.",
        "Collision hazards along single-track lines gave railroad managers strong practical motive for standard time.",
        "Standardized national zones grew out of converging scientific, technological, and commercial pressures.",
      ],
      correct: 0,
    },
    reteach:
      "When mapping a complex nonfiction explanation, draw arrows labeled with exact relationship verbs—'triggered,' 'enabled,' 'allied with,' or 'compelled'—instead of blank lines. Ask two checking questions for every arrow: Could Event B have happened without Factor A? Does the text actually trace that link, or did the events merely occur in the same decade? Naming the exact mechanism behind each link separates high-level causal analysis from simple timeline recitation.",
    transfer: {
      setting: "Public-infrastructure case study",
      prompt: "A historical analysis explains that the 1956 shipping container did not lower global freight costs on its own: crane redesigns at deepwater ports, revised trucking-chassis standards, and union-port transition accords all interacted before dockside loading fell from days to hours. Which statement best justifies the links among these developments?",
      choices: [
        "Patented steel shipping boxes instantly eliminated manual dockside cargo handling across deepwater ports overnight.",
        "Containerization cut dock times only because box standards interacted with crane redesigns, chassis rules, and labor accords.",
        "Highway trucking standards and deepwater port cranes evolved independently without altering transoceanic freight timelines.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this science-history summary: 'Cheap glass lenses in seventeenth-century Dutch spectacle shops enabled Antoni van Leeuwenhoek to grind single-lens microscopes; his detailed letters to London's Royal Society then drew skeptical naturalists to replicate his pond-water drawings, launching microbiology as a collaborative discipline.' Which analysis best justifies the sequence of interactions?",
      choices: [
        "London's Royal Society shipped Dutch optical spectacles to Leeuwenhoek so he could publish commercial lens catalogs.",
        "Accessible lenses enabled Leeuwenhoek's instrument, while Royal Society replication turned private notes into shared science.",
        "Collaborative microbiology emerged primarily because Dutch canal water held far larger aquatic microbes than English streams.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how specific individuals, ideas, technologies, and events interact and develop across a complex informational explanation",
        notYet: "Lists names or events in chronological order without explaining how one factor enabled, pressured, or reshaped another.",
        partly: "Explains one direct cause-and-effect link accurately, yet misses how multiple actors or conditions converged across the sequence.",
        yes: "Maps multi-factor causal and enabling links across individuals, ideas, and events and justifies each connection with exact textual logic.",
      },
    },
  },

  "ccss.ela.ri.11-12.4": {
    materials: "evolving-term tracker, algorithmic-fairness essay excerpt, and qualification highlighters",
    stimulus:
      "What 'Fairness' Measures — Essay Excerpt\n" +
      "Paragraph 1: Early builders of automated scholarship screeners defined fairness simply as blindness: delete applicants' names, neighborhoods, and demographic boxes, and let math decide.\n" +
      "Paragraph 2: Yet audits soon showed that 'blind' formulas still reproduced unequal barriers whenever proxy variables—such as advanced-course counts tied to local school funding—stood in for zip codes.\n" +
      "Paragraph 3: Mathematicians therefore refined fairness into competing formal standards: equal error rates across student groups versus equal predictive accuracy for each individual score—two definitions that, under unequal baseline resources, often cannot be satisfied simultaneously.",
    teach:
      "In rigorous nonfiction, authors rarely define a pivotal concept once and leave it frozen; they refine, narrow, or complicate that term across paragraphs as new evidence arrives. Follow how 'fairness' evolves across this essay. Paragraph 1 introduces a baseline operational definition: procedural blindness (stripping demographic labels). Paragraph 2 qualifies that naive model by showing how hidden 'proxy variables' smuggle bias back in. Paragraph 3 transforms 'fairness' from a single rule into a mathematical tension between group error parity and individual score calibration. Tracking how an author upgrades a key term keeps your notes aligned with the text's real argument.",
    guided: {
      prompt: "How does Paragraph 2 require a reader to revise an initial glossary note defining 'fairness' simply as 'removing demographic labels'?",
      choices: [
        "It argues that explicit demographic fields are the sole inputs scholarship reviewers ought to evaluate.",
        "It demonstrates that automated formulas never reproduce disparities linked to neighborhood school funding.",
        "It adds a crucial qualification: deleting explicit labels still allows proxy variables to encode disparity.",
      ],
      correct: 2,
      hint: "Look at what 'proxy variables' do even after names and demographic boxes are deleted.",
    },
    practice: {
      prompt: "By Paragraph 3, what key shift occurs in how the author uses the term 'fairness'?",
      choices: [
        "It moves from one deletion rule to a pair of competing mathematical metrics that can conflict.",
        "It shifts from statistical design into a purely personal feeling expressed by scholarship applicants.",
        "It circles back unchanged to Paragraph 1's rule of stripping names and addresses from applications.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each stage of the essay to the revised glossary entry it establishes for 'fairness.'",
      pairs: [
        ["Paragraph 1 ('blindness: delete demographic boxes')", "Baseline procedural definition: omitting explicit identity fields"],
        ["Paragraph 2 ('proxy variables ... stood in for zip codes')", "Critical qualification: indirect inputs preserve hidden disparity"],
        ["Paragraph 3 ('equal error rates vs. predictive accuracy')", "Technical refinement: distinct formal metrics in tension"],
        ["Paragraph 3 ('cannot be satisfied simultaneously')", "Boundary insight: choosing a fairness metric requires value judgment"],
      ],
    },
    check: {
      prompt: "Why does the author place quotation marks around 'blind' in Paragraph 2 ('audits soon showed that \"blind\" formulas still reproduced unequal barriers')?",
      choices: [
        "To reference an actual visual impairment documented among automated-software interface designers.",
        "To name a proprietary brand of commercial scholarship-screening software sold to state boards.",
        "To mark skeptical distance, signaling that supposedly neutral formulas still detect demographics indirectly.",
      ],
      correct: 2,
    },
    reteach:
      "When a writer repeats one anchor word—like 'fairness,' 'liberty,' or 'efficiency'—throughout an essay, maintain a three-stage glossary card: (1) Opening definition: how does the text first introduce it? (2) Complication: what exception, critique, or technical term qualifies it midway? (3) Mature definition: what fuller, sharper meaning does the term carry by the conclusion? Revising your glossary as you read mirrors the author's own deepening inquiry.",
    transfer: {
      setting: "Environmental-policy reading group",
      prompt: "A climate essay first defines 'carbon neutral' as balancing factory emissions with tree-planting offsets, next notes that wildfires can burn offset forests within ten years, and finally redefines durable 'carbon neutrality' as pairing direct emissions cuts with verified permanent storage. Which glossary revision tracks the author's refinement accurately?",
      choices: [
        "Delete 'carbon neutral' completely because seasonal wildfires erase every distinction between tree offsets and emissions cuts.",
        "Revise the note from basic offset balancing to direct emissions cuts paired with verified durable storage.",
        "Preserve the opening offset definition intact because introductory paragraphs always supply a text's definitive sense.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this architecture excerpt: 'At first, \"accessible design\" meant bolting a steel ramp onto a courthouse's rear delivery door. Later advocates reframed accessibility as universal design—step-free main entries, acoustic clarity, and clear sightlines that welcome wheelchairs, strollers, and low-vision visitors through the same front portal.' How does the author refine 'accessible design' across the excerpt?",
      choices: [
        "From a rear-door compliance add-on to an integrated front-entry standard welcoming diverse visitors.",
        "From an inclusive civic philosophy serving every resident to a narrow code governing rear freight docks.",
        "From a concert-hall acoustic standard to a purely ornamental choice for courthouse marble lobbies.",
      ],
      correct: 0,
      rubric: {
        what: "tracking figurative, connotative, and technical shifts as an author qualifies and refines a key term across an informational text",
        notYet: "Locks onto the opening definition of a central term and ignores later qualifications, ironic framing, or technical refinements.",
        partly: "Notes that a key term changes meaning later in the text, yet summarizes the revision vaguely without tracing specific qualifiers.",
        yes: "Tracks each textual qualification precisely and revises the term's working definition to capture its full evolved nuance.",
      },
    },
  },

  "ccss.ela.ri.11-12.5": {
    materials: "argument-architecture cards, right-to-repair essay outline, and structural-effectiveness rubric strips",
    stimulus:
      "Op-Ed Structure Blueprint: 'Who Owns the Tractor in the Barn?'\n" +
      "• Part I (Opening Vignette): Narrates a Kansas wheat grower losing two days of harvest before a storm because a $90 sensor fault locks the combine until a dealer technician enters a proprietary password.\n" +
      "• Part II (Concession): Explicitly grants manufacturers' legitimate grounds for protecting emissions software and preventing unsafe engine tampering.\n" +
      "• Part III (Rebuttal & Data): Presents repair-shop logs proving 78 percent of harvest delays involve routine sensor swaps unrelated to emissions, and shows how independent mechanics already service trucks safely under federal diagnostic-port laws.\n" +
      "• Part IV (Proposal): Outlines targeted legislation granting diagnostic manuals and reset codes while keeping emissions tampering illegal.",
    teach:
      "Evaluating an argument's structure means testing how the sequence of moves makes the case clearer, more persuasive, or more engaging—not just sketching an outline. Look at why this op-ed places Part II (the concession) right after the emotional harvest vignette and BEFORE presenting its main rebuttal data. Opening with a concrete high-stakes story immediately clarifies why a technical software dispute matters to real lives. Granting manufacturers' emissions and safety concerns early disarms skeptical readers and signals fairness, so when Part III arrives with the 78 percent log figure and automotive precedent, the rebuttal lands with far greater force and prepares the narrow, credible policy proposal in Part IV.",
    guided: {
      prompt: "Why does placing Part II (granting emissions and safety concerns) before Part III (independent-mechanic data) strengthen the essay's persuasiveness?",
      choices: [
        "It leaves readers uncertain which policy side the writer endorses before springing a closing twist.",
        "It builds credibility early and isolates real safety concerns so Part III can rebut broad lockouts.",
        "It pads word count to standard op-ed length while postponing technical repair statistics until the end.",
      ],
      correct: 1,
      hint: "Think about how addressing an opponent's strongest objection early affects how readers receive the rebuttal data that follows.",
    },
    practice: {
      prompt: "What distinct structural effect would likely be lost if the author cut Part I's harvest vignette and opened immediately with Part IV's statutory text?",
      choices: [
        "Equipment manufacturers would instantly lose statutory authority to file software patents on combines.",
        "The independent-mechanic repair percentages presented in Part III would become statistically invalid.",
        "Readers would lose the human urgency that makes a technical diagnostic-code statute vivid and clear.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each structural decision in the right-to-repair op-ed to the rhetorical effect it produces for readers.",
      pairs: [
        ["Opening with the stalled wheat combine before a storm", "Makes an abstract software dispute vivid and urgent"],
        ["Acknowledging emissions and safety concerns in Part II", "Builds ethos and pre-empts the strongest counterargument"],
        ["Pairing 78% sensor logs with automotive precedent in Part III", "Demonstrates both scale of harm and proven safe feasibility"],
        ["Closing with targeted diagnostic access while banning tampering", "Translates evidence into a proportional, actionable solution"],
      ],
    },
    check: {
      prompt: "A critique argues that an environmental report's structure weakens clarity because it buries its core methodology flaws in Appendix D while asserting sweeping conclusions on page 1. Which evaluation accurately tests that structural flaw?",
      choices: [
        "Appendices never belong inside formal nonfiction reports regardless of how dense technical methods become.",
        "Hiding pivotal method limits inside back pages distorts how readers weigh page-one conclusions.",
        "Opening with conclusions on page 1 is always weak because readers prefer waiting until closing pages.",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate structure by running a 'move-test': ask what happens if you reorder, cut, or delay a specific section. Good exposition or argument sequences information to match how a questioning reader thinks—first anchoring the stakes, next defining terms or acknowledging serious objections, then laying out verified evidence, and finally drawing conclusions proportional to that proof. Point out both where an arrangement boosts clarity or conviction and where a misplaced section clouds judgment.",
    transfer: {
      setting: "Editorial board critique",
      prompt: "A student editorial advocating later high-school start times spends its first four paragraphs citing dense melatonin charts before mentioning student athletics or bus routes in one rushed final sentence. Which structural critique is most insightful?",
      choices: [
        "Cut every melatonin chart immediately because quantitative sleep data lower engagement in school newspapers.",
        "Retain the current sequence unchanged because regional bus tiers and athletics lie outside start-time debates.",
        "Biology grounds the thesis well, yet rushing bus and sports constraints into one closing line weakens persuasion.",
      ],
      correct: 2,
    },
    show: {
      prompt: "An investigative magazine profile of a clean-water engineer alternates chronologically between her childhood flood memories and present-day levee hearings, ending each pair with a shared technical lesson. Which statement best evaluates the effectiveness of this alternating structure?",
      choices: [
        "Pairing flood memories with levee hearings makes engineering vivid and links lived stakes to civic judgment when clearly signaled.",
        "Interleaving childhood scenes with modern hearings disqualifies nonfiction journalism because profiles must remain strictly linear.",
        "Alternating narrative threads serve strictly to disguise thin reporting whenever writers lack complete public-hearing transcripts.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing and evaluating how an author's structural arrangement enhances or hinders clarity, engagement, and persuasiveness",
        notYet: "Summarizes the content of each paragraph without evaluating how their order or framing affects the reader.",
        partly: "Identifies one structural move such as an opening hook or concession, yet gives a generic praise or critique disconnected from audience impact.",
        yes: "Evaluates specific structural placements and transitions with concrete reasoning about clarity, engagement, credibility, and counterargument handling.",
      },
    },
  },

  "ccss.ela.ri.11-12.6": {
    materials: "rhetorical-force annotation guide, estuary-preservation speech excerpt, and syntax-diction analysis cards",
    stimulus:
      "Address to the Harbor Trustees on Preserving Heron Marsh — Excerpt\n" +
      "You call these forty acres of cordgrass 'unimproved acreage.' Look closer at what requires no improvement: every high tide filters silt through roots woven tighter than any masonry wall; every autumn, juvenile striped bass shelter in channels no dredge can mimic; every hurricane season, this quiet sponge drinks the surge that would otherwise knock at our warehouse doors. To flatten this marsh for a short-lived cargo lot is not progress; it is trading a living seawall that asks no salary for a bill our grandchildren will pay in concrete.",
    teach:
      "When a nonfiction passage hits with memorable force, style and substance are working as one engine rather than separate layers. Look at how the speaker addresses the Harbor Trustees. First, she reframes their bureaucratic label ('unimproved acreage') with crisp irony ('what requires no improvement') to expose a hidden bias in their vocabulary. Next, she drives home ecological value through anaphora—repeating 'every high tide... every autumn... every hurricane season'—so rhythm itself mirrors steady, cyclical service. Finally, she closes with an antithesis and economic metaphor ('living seawall that asks no salary' versus 'a bill our grandchildren will pay'), matching trustees' own fiscal language to compel civic stewardship.",
    guided: {
      prompt: "How does the speaker's opening move—quoting 'unimproved acreage' and replying 'Look closer at what requires no improvement'—advance her rhetorical purpose?",
      choices: [
        "It praises municipal trustees for crafting accurate ecological labels for coastal marshland habitats.",
        "It flips trustees' dismissive real-estate jargon to frame the marsh as perfected natural infrastructure.",
        "It concedes that forty acres of coastal cordgrass contribute zero measurable value near harbor depots.",
      ],
      correct: 1,
      hint: "Notice how repeating the word 'improvement' flips the trustees' assumption that undeveloped land is useless.",
    },
    practice: {
      prompt: "What persuasive effect does the parallel cadence ('every high tide... every autumn... every hurricane season') create in the middle sentence?",
      choices: [
        "Its rhythmic accumulation stresses continuous year-round ecological services outlasting short commercial gains.",
        "Its extended syntax deliberately distracts trustees from remembering that cargo warehouses sit far inland.",
        "Its triple phrasing proves that severe hurricanes strike the estuary harbor during every autumn high tide.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each stylistic choice in the Harbor Trustees address to how it generates persuasive power or beauty.",
      pairs: [
        ["Reclaiming 'unimproved acreage'", "Exposes commercial bias hidden inside neutral-sounding jargon"],
        ["Triple anaphora ('every high tide... autumn... season')", "Builds rhythmic momentum mimicking tireless natural protection"],
        ["'this quiet sponge drinks the surge'", "Uses vivid sensory metaphor to make flood absorption tangible"],
        ["'a living seawall that asks no salary'", "Translates ecological defense into fiscal terms trustees value"],
      ],
    },
    check: {
      prompt: "Why is the closing contrast—'trading a living seawall that asks no salary for a bill our grandchildren will pay in concrete'—especially tailored to an audience of municipal Harbor Trustees?",
      choices: [
        "Trustees spend personal weekends birdwatching in tidal creeks and prefer avoiding fiscal comparisons.",
        "It drops ecological claims altogether to forecast exact concrete market rates fifty years from now.",
        "It translates conservation into trustees' own fiscal and legacy ledger, exposing dredging as costly.",
      ],
      correct: 2,
    },
    reteach:
      "To explain why a nonfiction passage feels powerful, never stop at 'the author uses strong diction and metaphors.' Connect three gears every time: (1) What is the writer's exact purpose and audience? (2) What specific stylistic device appears—anaphora, antithesis, reframed jargon, understated irony, or audience-matched metaphor? (3) How does that device move this specific audience closer to seeing or feeling the writer's point?",
    transfer: {
      setting: "Public commencement speech analysis",
      prompt: "Speaking to graduating community-college technicians, a keynote speaker declares: 'Anyone can buy a shining machine; only craftspeople keep a city's water clean, its clinics powered, and its bridges quiet underfoot.' How do antithesis and concrete parallelism generate power here?",
      choices: [
        "Antithesis elevates skilled upkeep above passive buying, while the concrete triad anchors civic dignity.",
        "The opening clause criticizes industrial engineers for purchasing new factory tools instead of manual wrenches.",
        "The parallel triad proves municipal water utilities, medical clinics, and bridges share one administrative office.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this essay closing on endangered languages: 'When an elder's dialect falls silent, we do not merely misplace a shelf of synonyms; we lose a library of botany, weather lore, and kinship honed over ten centuries—and no search engine can re-index a voice once gone.' Which analysis best accounts for the passage's rhetorical force?",
      choices: [
        "The writer employs light understatement to assure readers that modern search engines preserve elders' spoken dialects reliably.",
        "Antithesis ('not merely... we lose') and the 'library' metaphor elevate language loss into irreplaceable cultural knowledge.",
        "The writer concentrates on dictionary definitions of 'synonyms' to persuade software engineers to design faster word indices.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how point of view, audience alignment, diction, syntax, and figurative craft generate rhetorical power or beauty in nonfiction",
        notYet: "Names isolated devices like repetition or metaphor without tying them to the writer's purpose, audience, or persuasive impact.",
        partly: "Identifies the writer's purpose and one stylistic feature accurately, yet explains the connection to audience impact broadly.",
        yes: "Demonstrates specifically how diction, syntax, cadence, and reframing work together with content to persuade or move the intended audience.",
      },
    },
  },

  "ccss.ela.ri.11-12.8": {
    materials: "syllogism-mapping cards, Federalist No. 51 and Marbury v. Madison excerpts, and constitutional-reasoning checklists",
    stimulus:
      "Seminal U.S. Constitutional Reasoning — Paired Public-Domain Excerpts\n" +
      "Text A — James Madison, Federalist No. 51 (1788):\n" +
      "\"Ambition must be made to counteract ambition. The interest of the man must be connected with the constitutional rights of the place.\" Later in the same paragraph: \"If men were angels, no government would be necessary. If angels were to govern men, neither external nor internal controls on government would be necessary.\"\n" +
      "Text B — Chief Justice John Marshall, Marbury v. Madison (1803):\n" +
      "\"It is emphatically the province and duty of the judicial department to say what the law is. Those who apply the rule to particular cases, must of necessity expound and interpret that rule. If two laws conflict with each other, the courts must decide on the operation of each.\"",
    teach:
      "Evaluating seminal U.S. documents means dissecting their logical architecture—premises, constitutional principles, and institutional deductions—rather than treating classic texts as slogans to memorize. In Federalist No. 51, Madison builds from a realist premise about human nature ('men are not angels') to an institutional design rule: because moral virtue alone cannot restrain power, constitutional branches must possess overlapping incentives ('ambition counteracting ambition') so each checks the others. In Marbury v. Madison, Chief Justice Marshall constructs a tight legal syllogism: (1) a written constitution is superior paramount law, (2) courts must apply law to decide concrete cases, and (3) when an ordinary statute conflicts with the Constitution, judges must declare the conflicting statute void. Rigorous evaluation checks both the tightness of those links and what assumptions—such as judicial neutrality or branch parity—they depend on.",
    guided: {
      prompt: "In Text A, how does Madison's premise ('If men were angels, no government would be necessary') logically drive his constitutional conclusion?",
      choices: [
        "Because human leaders remain fallible, liberty requires built-in institutional checks rather than goodwill alone.",
        "Because ordinary citizens lack civic judgment, an unchecked executive must override congressional elections routinely.",
        "Because elected officials act selflessly in office, public elections render internal separation of powers redundant.",
      ],
      correct: 0,
      hint: "Connect Madison's view of imperfect human nature directly to why he insists on both external and internal structural controls.",
    },
    practice: {
      prompt: "What logical step bridges Marshall's claim that courts 'apply the rule to particular cases' to the doctrine of judicial review in Text B?",
      choices: [
        "Federal judges draft replacement statutory bills beside congressional committees whenever two provisions clash.",
        "Citizens convene direct popular referenda inside courtrooms whenever two constitutional clauses appear to conflict.",
        "Deciding concrete cases where a statute and higher Constitution clash obliges courts to enforce the Constitution.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each proposition from Federalist No. 51 and Marbury v. Madison to its role in constitutional reasoning.",
      pairs: [
        ["Human beings are fallible rather than angelic.", "Foundational anthropological premise"],
        ["Linking officeholders' self-interest to institutional powers checks abuse.", "Structural separation-of-powers principle"],
        ["Courts must interpret rules when applying them to specific disputes.", "Legal premise establishing interpretive duty"],
        ["When a statute conflicts with the Constitution, the higher law governs.", "Deductive conclusion grounding judicial review"],
      ],
    },
    check: {
      prompt: "A constitutional seminar student evaluates Marshall's syllogism in Text B by asking: 'Does deciding that a written Constitution is supreme automatically prove that courts—rather than Congress or the President—hold the final word on constitutional meaning?' Why is this a sharp Grade 11–12 evaluation?",
      choices: [
        "It misreads Text B because Chief Justice Marshall never argued that the U.S. Constitution was written down.",
        "It surfaces an unstated premise—that judicial readings bind co-equal branches—without distorting Marshall's text.",
        "It overturns constitutional supremacy by showing congressional statutes always outrank constitutional text.",
      ],
      correct: 1,
    },
    reteach:
      "When delineating legal or constitutional reasoning, lay out the argument like a three-step proof: Premise 1 (basic principle or view of human nature), Premise 2 (constitutional rule or institutional duty), and Conclusion (binding legal or structural outcome). Then evaluate on two levels: Internal validity—does the conclusion genuinely follow from the premises? And critical assumptions—what happens if one premise (such as branch balance or equal institutional authority) is contested in practice?",
    transfer: {
      setting: "Moot-court oral-argument prep",
      prompt: "In a landmark First Amendment dissent, a justice argues: 'The best test of truth is the power of the thought to get itself accepted in the competition of the market, unless an expression threatens imminent lawless harm.' Which evaluation accurately delineates this public-advocacy reasoning?",
      choices: [
        "The justice treats free expression as an absolute license shielding imminent violent threats whenever speakers seem sincere.",
        "The justice rejects open public debate because commercial markets cannot test philosophical claims reliably under any rule.",
        "The justice pairs a truth-testing premise with an imminent-harm limit—an argument assuming public forums stay open and fair.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Comparing Text A (Madison) and Text B (Marshall), which evaluation best characterizes the constitutional reasoning shared across both seminal U.S. texts?",
      choices: [
        "Both anchor limited government in institutional checks—Madison via branch incentives and Marshall via judicial supremacy of higher law.",
        "Both contend that unchecked legislative majorities serve as the single surest guarantor of minority constitutional protections nationwide.",
        "Both depend primarily on vivid biographical stories about colonial governors rather than deductive premises about institutional design.",
      ],
      correct: 0,
      rubric: {
        what: "delineating premises, constitutional principles, and legal deductions in seminal U.S. texts and evaluating their logical strength and assumptions",
        notYet: "Paraphrases famous quotations loosely without identifying underlying premises, constitutional principles, or logical connections.",
        partly: "Accurately identifies a premise and conclusion in one foundational text, yet leaves underlying assumptions or legal logic unexamined.",
        yes: "Delineates premises, constitutional rules, and conclusions cleanly while offering sharp, evidence-grounded evaluation of reasoning and assumptions.",
      },
    },
  },

  "ccss.ela.ri.11-12.9": {
    materials: "side-by-side historical document cards (1776 & 1848), rhetorical-echo highlighters, and context timeline",
    stimulus:
      "Foundational U.S. Documents in Dialogue — Paired Public-Domain Excerpts\n" +
      "Document A — The Declaration of Independence (July 4, 1776):\n" +
      "\"We hold these truths to be self-evident, that all men are created equal, that they are endowed by their Creator with certain unalienable Rights, that among these are Life, Liberty and the pursuit of Happiness.\" It continues: \"But when a long train of abuses and usurpations, pursuing invariably the same Object evinces a design to reduce them under absolute Despotism, it is their right, it is their duty, to throw off such Government, and to provide new Guards for their future security.\"\n" +
      "Document B — Elizabeth Cady Stanton, Declaration of Sentiments (Seneca Falls, July 1848):\n" +
      "\"We hold these truths to be self-evident: that all men and women are created equal; that they are endowed by their Creator with certain inalienable rights; that among these are life, liberty, and the pursuit of happiness.\" It continues: \"The history of mankind is a history of repeated injuries and usurpations on the part of man toward woman, having in direct object the establishment of an absolute tyranny over her. To prove this, let facts be submitted to a candid world.\"",
    teach:
      "Seventeenth-, eighteenth-, and nineteenth-century foundational U.S. documents form an ongoing public conversation, with later reformers consciously echoing earlier civic language to test whether the nation lives up to its stated ideals. In 1776, Jefferson and the Continental Congress drafted Document A to justify political separation from Britain before an international public, combining Enlightenment natural-rights premises with a formal list of royal grievances. Seventy-two years later at Seneca Falls, Elizabeth Cady Stanton did not invent a brand-new vocabulary from scratch—she deliberately mirrored the Declaration's cadence, structure, and exact legal words ('usurpations,' 'absolute tyranny,' 'let facts be submitted') while inserting two transformative words: 'and women.' Reading these texts in historical context reveals how strategic rhetorical imitation forces an American audience to confront the gap between revered revolutionary principles and nineteenth-century legal exclusion.",
    guided: {
      prompt: "Why did Elizabeth Cady Stanton mirror the exact opening cadence and grievance structure of the 1776 Declaration rather than drafting an entirely unrelated manifest style in 1848?",
      choices: [
        "Because nineteenth-century conventions legally required civic petitions to copy congressional preambles word for word.",
        "Because Stanton had not yet assembled concrete legal examples of property and voting restrictions facing women.",
        "Because echoing revered founding prose framed women's suffrage as fulfilling America's own stated ideals.",
      ],
      correct: 2,
      hint: "Consider how 1848 American readers already felt about the 1776 Declaration and what happens when a reformer invokes its authority.",
    },
    practice: {
      prompt: "How do the historical purpose and remedy of Document A (1776) differ sharply from those of Document B (1848) despite their shared structure?",
      choices: [
        "Document A seeks parliamentary seats inside Britain, whereas Document B urges women to found a separate sovereign republic.",
        "Document A justifies territorial separation from Britain, whereas Document B claims full legal equality inside the U.S. republic.",
        "Both documents petition King George III directly to repeal colonial commercial duties across North American ports.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each thematic or rhetorical feature across the 1776 and 1848 foundational texts to its historical significance.",
      pairs: [
        ["Adding 'and women' to 'all men are created equal'", "Exposes legal exclusion inside a universally phrased founding creed"],
        ["'let facts be submitted to a candid world'", "Invokes Enlightenment evidentiary appeal to impartial public judgment"],
        ["'throw off such Government' (1776)", "Justifies armed and political severance from imperial authority"],
        ["Replacing 'King of Great Britain' with legal barriers against women (1848)", "Redirects anti-tyranny logic toward domestic statutes and civil disenfranchisement"],
      ],
    },
    check: {
      prompt: "Both foundational documents rely on the Enlightenment phrase 'self-evident' truths paired with formal grievance catalogs. How do those two moves work together historically?",
      choices: [
        "Universal natural-rights axioms set the moral standard while factual grievances prove specific violations.",
        "Calling rights 'self-evident' removes any need for historical proof, leaving the grievance catalog ornamental.",
        "Both writers attach grievance lists chiefly to showcase neoclassical rhythm rather than convince skeptical readers.",
      ],
      correct: 0,
    },
    reteach:
      "When reading foundational 17th- to 19th-century U.S. documents side by side, examine three historical anchors: (1) Exigence—what concrete political crisis prompted this document in its exact year? (2) Audience—who needed convincing, from foreign monarchs to skeptical domestic voters? (3) Rhetorical inheritance—how does a later text echo, expand, or challenge an earlier document's vocabulary to widen the circle of civic rights?",
    transfer: {
      setting: "Nineteenth-century civic archive seminar",
      prompt: "In 1852, Frederick Douglass asked an audience celebrating July 4th: 'What, to the American slave, is your 4th of July?' while still praising the Declaration's 'saving principles' as ring-bolts of freedom. How does this rhetorical strategy parallel Stanton's 1848 move in Document B?",
      choices: [
        "Both speakers reject eighteenth-century founding texts completely as irrelevant tools for fighting contemporary injustice.",
        "Both use revered founding principles as a yardstick to expose current hypocrisy and demand equal citizenship.",
        "Both speakers claim the 1776 Declaration already secured universal civil equality for every resident without reform.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare how John Winthrop's 1630 'A Model of Christian Charity' ('a city upon a hill') and the 1776 Declaration of Independence ('endowed by their Creator with certain unalienable Rights') frame civic obligation for their distinct historical eras. Which comparison is most accurate?",
      choices: [
        "Both seventeenth- and eighteenth-century documents urge religious congregations to dissolve written civil charters entirely.",
        "Winthrop centered purely on Enlightenment parliamentary tariffs, while the 1776 Declaration centered strictly on Puritan church covenants.",
        "Winthrop grounds civic cohesion in a sacred communal covenant, while the 1776 Declaration grounds legitimacy in natural rights and consent.",
      ],
      correct: 2,
      rubric: {
        what: "analyzing 17th-, 18th-, and 19th-century foundational U.S. documents for historical purpose, audience, shared themes, and rhetorical strategy",
        notYet: "Reads foundational historical texts out of context or notices surface word matches without explaining their historical or rhetorical purpose.",
        partly: "Identifies shared themes across two foundational documents, yet only broadly connects rhetorical echoes to differing historical goals.",
        yes: "Accurately links rhetorical structures, historical audiences, and evolving civic purposes across foundational U.S. documents.",
      },
    },
  },

  // =========================================================================
  // LITERATURE & RECEPTIVE RHETORICAL EVALUATION (9 skills)
  // =========================================================================

  "ccss.ela.rl.11-12.1": {
    materials: "two-column literary evidence log (supported inference vs. open ambiguity), short-fiction excerpt, and line-citation strips",
    stimulus:
      "The Estate Inventory — Short Fiction Excerpt\n" +
      "Mara cataloged their grandfather's watchmaking lathes while Eli emptied the workbench drawers across the room. When a small brass key chimed against the tin tray, Eli glanced at Mara's back, slipped the key into his cuff pocket, and announced in a flat voice, 'Just bent springs in this one.' Neither sibling spoke again until dusk. Before stepping into the rain, Eli folded the notarized shop deed—already transferred solely to Mara's name—and weighted it beneath her teacup without looking up.",
    teach:
      "Literary interpretation in Grades 11–12 demands both thorough textual proof and honest restraint where a writer deliberately withholds certainty. In 'The Estate Inventory,' the text gives unmistakable evidence for explicit action and careful inference: Eli conceals the brass key deliberately (glancing at Mara's back, hiding it in his cuff, lying about 'just bent springs'), and the silent afternoon paired with avoiding eye contact implies unresolved tension between the siblings. Yet Eli's closing act—leaving the shop deed solely in Mara's name—refuses any simple 'greedy brother' verdict. We cannot verify from the passage what the brass key unlocks or whether Eli hid it out of sentiment, guilt, or private protection; strong literary readers defend what the text supports while marking that motive as an intentional open question.",
    guided: {
      prompt: "Which reading of Eli's actions is strongly backed by explicit details in 'The Estate Inventory' without claiming what the passage refuses to settle?",
      choices: [
        "Eli deliberately hides the brass key from Mara while simultaneously transferring shop ownership solely to her.",
        "Eli pockets the brass key because he intends to unlock the workshop after dark and claim rare pocket watches.",
        "Eli accidentally brushes the brass key into his sleeve while eagerly informing Mara that she inherited the shop.",
      ],
      correct: 0,
      hint: "Separate what Eli visibly does with the key and the deed from any unstated backstory about what the key opens.",
    },
    practice: {
      prompt: "Which question does the excerpt deliberately leave uncertain for readers rather than resolving through textual evidence?",
      choices: [
        "Whether Mara stood facing away from Eli when the brass key rang against the workbench tin tray.",
        "What the concealed brass key unlocks and what private motive leads Eli to hide it.",
        "Whether Eli transferred the notarized workshop deed exclusively to Mara before leaving in the rain.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each interpretive claim about 'The Estate Inventory' to its accurate level of textual support.",
      pairs: [
        ["Eli tells Mara the drawer holds only bent springs after pocketing a brass key.", "Explicit textual fact"],
        ["An unspoken rift or awkward reserve separates the siblings during the inventory.", "Inference supported by silence and averted gaze"],
        ["The brass key unlocks a secret ledger containing family debts.", "Speculation beyond textual evidence"],
        ["Eli's private reason for taking the key while giving away the deed remains unresolved.", "Intentional literary ambiguity"],
      ],
    },
    check: {
      prompt: "In a seminar discussion of 'The Estate Inventory,' a student claims: 'The story proves Eli is purely selfish because he lied about the drawer.' Which textual counter-evidence best tests the limits of that claim?",
      choices: [
        "Eli's flat voice demonstrates he simply forgot the brass key sat inside the drawer rather than lying.",
        "Mara ignored the teacup beside the watch lathes, so Eli's deceptive remark produced no practical harm.",
        "Voluntarily transferring the entire workshop deed solely to Mara complicates any purely selfish verdict.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a sharp boundary between warranted inference and invented plot. A warranted inference links at least two concrete textual signals—such as Eli checking Mara's back plus saying 'just bent springs' to establish deliberate concealment. An open question arises whenever the author supplies contradictory clues (secrecy paired with generosity) and withholds interior thoughts. State what the lines prove, quote the exact details, and name clearly where the story leaves interpretation open.",
    transfer: {
      setting: "Drama rehearsal table-read",
      prompt: "In the closing lines of a one-act play, a retired pianist hands her prized metronome to her estranged niece, says softly, 'Keep steady time without me,' and exits before the niece can reply. Which actor's note respects both supported inference and textual openness?",
      choices: [
        "The gift and farewell confirm deliberate parting, yet leave open whether the aunt feels peace or resignation.",
        "The parting line confirms the aunt booked passage abroad next Tuesday to open a conservatory for pianists.",
        "Because the aunt walks offstage briskly, the script offers zero textual clues about her bond with her niece.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this literary vignette: 'Every winter, the retired captain painted the hull of his dry-docked schooner white, though its timbers sat twenty miles inland behind a dairy barn. Neighbors called it stubborn grief; his daughter noticed he always sang while stirring the turpentine.' Which critical statement balances thorough evidence with acknowledged uncertainty?",
      choices: [
        "The vignette confirms the captain plans to haul the painted schooner back to harbor once county roads thaw in spring.",
        "Concrete details show devoted upkeep and quiet joy while leaving unresolved whether grief, craft pride, or both drive him.",
        "Neighbors' persistent village gossip outweighs the daughter's witness, proving only bitter sorrow draws him to the hull.",
      ],
      correct: 1,
      rubric: {
        what: "citing thorough literary evidence for explicit meaning and inferences while marking deliberate textual ambiguities accurately",
        notYet: "Treats invented backstory as textual proof or ignores complicating details that keep a character's motive open.",
        partly: "Supports one straightforward inference with quotes, yet overlooks where the author intentionally leaves meaning unsettled.",
        yes: "Combines precise textual citations to defend warranted inferences while clearly articulating what the literary text leaves uncertain.",
      },
    },
  },

  "ccss.ela.rl.11-12.10": {
    materials: "volta-tracking poetry sheet, lyric poem excerpt, and iterative interpretation log",
    stimulus:
      "Night Shift at the Foundry Gate — Original Lyric Poem\n" +
      "At dusk he laced his steel-toed boots with care,\n" +
      "Measured his thermos to the silver rim,\n" +
      "And walked the cinder yard without despair,\n" +
      "As though the furnace answered back to him.\n" +
      "We praised the steady iron in his stride,\n" +
      "The paycheck folded neatly by the sink,\n" +
      "The quiet craft he carried like a pride\n" +
      "That needed neither witness nor applause.\n" +
      "Yet after midnight, when the whistle blew,\n" +
      "I watched him rinse the soot from knuckles scarred,\n" +
      "And wondered if the gate he stepped back through\n" +
      "Was loyalty—or walls without a door.\n" +
      "Morning returned his boots beside the mat,\n" +
      "Two dark parentheses around his day.",
    teach:
      "Sustaining comprehension across complex poetry, drama, and fiction requires holding an initial reading loosely enough to revise it when form and imagery pivot. Look at the first eight lines of 'Night Shift at the Foundry Gate': orderly rhythm, 'steady iron,' and 'quiet craft' invite a straightforward tribute to dignified labor. Then line 9 ('Yet after midnight') executes a classic poetic turn—or volta—shifting from family praise to private witnessing of 'knuckles scarred' and the uneasy choice between 'loyalty' and 'walls without a door.' Rather than discarding the opening dignity, the closing image ('two dark parentheses around his day') holds both admiration and confinement in lasting ambiguity.",
    guided: {
      prompt: "How must an attentive reader revise an initial interpretation formed during lines 1–8 once the volta arrives at lines 9–14?",
      choices: [
        "Discard lines 1–8 as bitter sarcasm because the speaker openly despises industrial craft work throughout the poem.",
        "Preserve the purely celebratory reading unchanged because the closing boots merely highlight neat household order.",
        "Hold craft dignity alongside rising doubt over whether his endurance stems from devotion or economic entrapment.",
      ],
      correct: 2,
      hint: "Track the pivot word 'Yet' at line 9 and the unresolved question 'loyalty—or walls without a door.'",
    },
    practice: {
      prompt: "What layered meaning does the closing metaphor—the boots as 'two dark parentheses around his day'—add to the poem's ambiguity?",
      choices: [
        "It brackets his waking life with labor, holding structured order and quiet containment together.",
        "It signals that the father retired permanently the very next dawn and never crossed the yard again.",
        "It turns the ending into a playful grammar comparison linking punctuation marks to boot polish.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural movement in 'Night Shift at the Foundry Gate' to how it develops and complicates meaning.",
      pairs: [
        ["Lines 1–4 ('laced his steel-toed boots with care')", "Establishes disciplined ritual and calm command"],
        ["Lines 5–8 ('We praised the steady iron in his stride')", "Presents the family's admiring outward narrative"],
        ["Lines 9–12 ('Yet after midnight... loyalty—or walls without a door')", "Introduces the volta questioning devotion versus constraint"],
        ["Lines 13–14 ('Two dark parentheses around his day')", "Leaves order and enclosure suspended without neat closure"],
      ],
    },
    check: {
      prompt: "While reading a complex multi-act tragedy, a reader initially views a royal counselor as purely loyal in Act I, notices private asides showing fear of the crown in Act III, and sees him burn a crucial letter in Act IV. Which reading habit sustains strong Grade 11–12 comprehension?",
      choices: [
        "Anchor on Act I as the counselor's unchanging nature and dismiss Act III's private asides as incidental plot noise.",
        "Revise the character model across acts, tracking how fear and survival gradually complicate earlier loyalty.",
        "Postpone interpreting individual dramatic scenes until consulting a published study guide after Act V closes.",
      ],
      correct: 1,
    },
    reteach:
      "Complex literature rewards recursive reading—checking your own working hypothesis at every structural turn. In poems, mark the volta or stanza shift ('yet,' 'but,' time-of-day shift). In fiction or drama, notice when perspective narrows from collective 'we' to solitary 'I' or when a concrete object (like boots or a whistle) returns with darker weight. Ask: 'What did I think this meant halfway through, and what does the closing image compel me to hold alongside that first impression?'",
    transfer: {
      setting: "Senior literature seminar portfolio",
      prompt: "A complex short story opens with a grandfather proudly showing his grandson a wall of framed civic awards, gradually reveals dusty unsold paintings stacked behind the furnace, and ends with the grandson quietly turning one painting toward the cellar light. Which sustained reading tracks the full arc without collapsing its ambiguity?",
      choices: [
        "Public honor and buried artistic longing stay in quiet tension, leaving the grandson's closing gesture open.",
        "The narrative argues civic awards are hollow deceptions and every elder secretly regrets neighborhood service.",
        "The closing scene emphasizes basement housekeeping because canvases stored beside furnaces pose fire hazards.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this compact dramatic monologue excerpt: 'Of course I opened every ledger to the inspectors—let them count each brass tack twice. Only a fool keeps secrets in a glass house; still, I notice nobody asks who built the glass, or why the curtains disappeared last autumn.' Which sustained interpretation tracks its shift and ambiguity accurately?",
      choices: [
        "The speaker delivers earnest praise for diligent municipal inspectors who maintain transparent glass architecture carefully.",
        "The speaker straightforwardly confesses to embezzling brass fasteners from the warehouse during last autumn's audit.",
        "Moving from performative openness to 'still,' the speaker voices wary resentment, leaving guilt versus scrutiny unresolved.",
      ],
      correct: 2,
      rubric: {
        what: "sustaining and revising an interpretation across complex Grades 11–12 stories, poems, and dramas while tracking structural pivots and ambiguity",
        notYet: "Holds rigidly onto a first-impression summary and overlooks tonal turns, structural pivots, or unresolved ending images.",
        partly: "Notices a shift in tone or perspective midway through a work, yet resolves the closing ambiguity too neatly into one fixed lesson.",
        yes: "Tracks structural pivots and evolving imagery across complex literary forms, revising interpretations cleanly while preserving deliberate ambiguity.",
      },
    },
  },

  "ccss.ela.rl.11-12.2.summary": {
    materials: "dual-theme tension map, short-story excerpt cards, and objective-summary checklist",
    stimulus:
      "The Bridge Inspector's Retirement — Short Narrative Excerpt\n" +
      "Three weeks before retiring, chief inspector Tomas climbed the lower truss of the Riverbend Span—the very girders his late father had riveted in 1968. Under flaking gray paint, Tomas traced two hairline fractures spreading beside a bearing pin. Down at the depot, senior union stewards reminded him gently that logging a Category-One fault would shut the commuter span for months, trigger layoffs, and tarnish the original crew's legendary craftsmanship. That evening, Tomas set his father's brass plumb bob beside the official ledger, photographed every millimeter of steel fatigue, and signed the closure order anyway.",
    teach:
      "Condensing a rich literary narrative into an objective summary does not mean reducing it to one tidy moral like 'honesty is the best policy.' In 'The Bridge Inspector's Retirement,' two distinct themes push directly against each other: (1) civic duty versus communal loyalty (protecting commuters at the cost of colleagues' livelihoods), and (2) inherited pride versus physical mortality/obsolescence (honoring a father's historic craft while confronting that aging steel eventually fails). Notice the quiet emblem of his father's brass plumb bob placed beside the ledger: Tomas does not reject his heritage to do his duty—he carries the weight of both themes into one painful decision. A strong Grade 11–12 summary reports the plot objectively while keeping that thematic tension intact.",
    guided: {
      prompt: "Which summary best condenses 'The Bridge Inspector's Retirement' objectively while preserving the tension between its interacting themes?",
      choices: [
        "Tomas heroically overrules selfish union stewards trying to conceal cracked bridge steel so he can retire with public praise and personal honor.",
        "Near retirement, Tomas finds fractures in the bridge his father riveted; weighing safety against layoffs and legacy, he files the closure beside the plumb bob.",
        "Veteran inspector Tomas climbs the lower truss of a 1968 commuter span, visits coworkers at the depot, and places an heirloom brass tool beside his desk ledger.",
      ],
      correct: 1,
      hint: "Look for a neutral summary that names both public duty and loyalty/heritage tension without turning the stewards into cartoon villains.",
    },
    practice: {
      prompt: "How do the themes of generational pride and public responsibility interact in Tomas's final action with his father's brass plumb bob?",
      choices: [
        "Discarding the brass plumb bob lets Tomas signal that older crews' craftsmanship no longer merits civic pride.",
        "Concealing the fractures lets Tomas place inherited family pride above public engineering duties permanently.",
        "Setting the plumb bob beside the ledger shows honoring craft legacy requires honest stewardship even when work ages.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each literary element in 'The Bridge Inspector's Retirement' to the thematic thread it develops.",
      pairs: [
        ["Girders his late father riveted in 1968", "Generational legacy and inherited pride"],
        ["Union stewards' warning about months of layoffs", "Communal loyalty and economic cost"],
        ["Hairline fractures spreading beside a bearing pin", "Inevitable physical wear testing past achievement"],
        ["Signing the closure order beside the brass plumb bob", "Convergence of professional duty and authentic honor"],
      ],
    },
    check: {
      prompt: "Why does the one-line summary 'Tomas learns that safety always matters more than friends' fall short of a Grade 11–12 literary account of this passage?",
      choices: [
        "It collapses competing themes into a slogan, erasing worker layoffs and quiet grief over his father's aging craft.",
        "It spoils the final ledger signature prematurely instead of preserving suspense about whether Tomas closed the span.",
        "It names Tomas directly instead of referring strictly to 'the aging protagonist' throughout a formal literary synopsis.",
      ],
      correct: 0,
    },
    reteach:
      "When summarizing complex fiction, run a two-part check before finalizing your paragraph. First, confirm objectivity: did you describe characters' actions and conflicts neutrally without adding dramatic judgment words ('heroic,' 'greedy,' 'evil')? Second, confirm thematic tension: did you preserve BOTH forces pulling on the protagonist—never erasing the cost of the decision? Good literary summaries stay brief without flattening complexity.",
    transfer: {
      setting: "Literary journal synopsis note",
      prompt: "A short story follows a bilingual daughter translating at her mother's medical appointment; she wants both to shield her mother from frightening technical prognosis jargon and to honor her mother's right to make informed decisions, ultimately choosing candid translation softened by steady touch. Which objective synopsis preserves the interacting themes?",
      choices: [
        "An impatient clinic physician uses intimidating medical jargon until a courageous daughter rescues her worried mother.",
        "A bilingual daughter accompanies her mother to a weekday clinic checkup, listens carefully, and shares the ride home.",
        "Pulled between protective care and adult autonomy, a translating daughter chooses candid clarity with quiet reassurance.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this narrative sketch: 'When the town orchestra lost its municipal grant, conductor Nadia faced a split vote: play crowd-pleasing film medleys to sell out the auditorium, or program a local composer's difficult new symphony to a half-empty hall. She opened the season with the film medley in Act I and the new symphony in Act II, earning polite applause from neither purists nor sponsors—yet keeping every musician paid.' Which objective summary preserves the interacting themes without flattening them?",
      choices: [
        "Conductor Nadia selfishly betrays artistic integrity by sidelining local symphonies purely for commercial ticket revenue.",
        "After losing funding, Nadia pairs film music with a new symphony—balancing survival against ambition in an uneasy compromise.",
        "Following a municipal budget cut, a regional orchestra schedules two contrasting musical halves inside the town auditorium.",
      ],
      correct: 1,
      rubric: {
        what: "determining two or more interacting themes in literature and composing a concise, objective summary that preserves their tension",
        notYet: "Reduces a layered narrative to a flat moral slogan, omits a major competing theme, or inserts judgmental bias.",
        partly: "Summarizes plot events neutrally and names one central theme accurately, yet loses how a second theme complicates the outcome.",
        yes: "Condenses plot events objectively while capturing how two or more themes intersect and create genuine narrative tension.",
      },
    },
  },

  "ccss.ela.rl.11-12.3": {
    materials: "dramaturgy choice cards (setting, chronology, staging), two-scene play excerpt, and cause-effect story web",
    stimulus:
      "The Orchard Lease — Two-Scene Drama Excerpt\n" +
      "Act I, Scene 2 (Present — County Auction Hall): Windowless fluorescent room. Metal folding chairs scrape. HOLLIS, crisp coat buttoned, taps a brass gavel beside a parcel map. CLARA sits in the back row clutching a folded rent receipt; she speaks only six words across two pages: 'Section four was never fallow, Hollis.'\n" +
      "Act II, Scene 1 (Six Months Earlier — Frost-Silvered Apple Orchard at Dawn): Wide open hillside under pale sky. CLARA moves briskly between smudging pots, directing neighbors with easy authority while HOLLIS hovers awkwardly by the fence gate in city shoes, waiting for her permission to step across the ditch.",
    teach:
      "Every structural choice a fiction writer or playwright makes—where a scene unfolds, in what chronological order events appear, and how characters occupy physical space—actively reshapes meaning. In 'The Orchard Lease,' notice two interlocking craft decisions. First, the playwright opens *in media res* inside a cramped, windowless auction hall rather than chronologically in the orchard; seeing Clara reduced to six spare words first makes the flashback's reversal startling. Second, contrasting physical settings transforms power dynamics without a single speech explaining the shift: under fluorescent auction lights, Hollis commands the gavel while Clara sits sidelined, whereas on the frosted orchard hillside six months earlier, Clara commands the landscape and Hollis lingers hesitantly at the ditch.",
    guided: {
      prompt: "How does placing the fluorescent auction-hall scene BEFORE the dawn orchard flashback reshape an audience's understanding of Clara and Hollis?",
      choices: [
        "It implies Clara lacked practical experience running orchard frost protection until Hollis coached her in Act II.",
        "Seeing Clara silenced at auction first makes her flashback orchard authority feel like a stark loss.",
        "It scrambles chronological clarity accidentally so viewers cannot identify which character wears city shoes.",
      ],
      correct: 1,
      hint: "Compare how you feel watching Clara command the hillside AFTER already witnessing her quiet marginalization at the auction.",
    },
    practice: {
      prompt: "How do the contrasting stage directions—'crisp coat buttoned, taps a brass gavel' versus 'hovers awkwardly by the fence gate in city shoes'—develop character through setting?",
      choices: [
        "They reveal Hollis's authority relies on legal rooms and fades once he enters Clara's physical landscape.",
        "They imply Hollis privately enjoys orchard harvesting far more than presiding over county parcel auctions.",
        "They act strictly as wardrobe prompts ensuring actors swap formal coats neatly between theatrical acts.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each storytelling decision in 'The Orchard Lease' to the dramatic effect it creates across character, setting, and action.",
      pairs: [
        ["Non-linear opening at the county auction hall", "Establishes impending loss before revealing what is at stake"],
        ["Windowless fluorescent room with scraping metal chairs", "Creates sterile institutional pressure isolating Clara"],
        ["Clara speaking only six words across two pages", "Conveys guarded restraint and institutional silencing"],
        ["Wide frosted hillside where Hollis pauses at the ditch", "Reverses spatial authority to highlight Clara's lived stewardship"],
      ],
    },
    check: {
      prompt: "If a film director reorganized 'The Orchard Lease' into strict chronological order—opening cheerfully in the orchard before moving to the auction—how would that structural choice alter the dramatic tension?",
      choices: [
        "Chronological sequencing would prevent actors from displaying the folded rent receipt during Act I dialogue.",
        "Chronological order builds gradual dread instead of casting tragic hindsight over Clara's earlier mastery.",
        "Rearranging dramatic chronology never shifts audience tension whenever the spoken script stays identical.",
      ],
      correct: 1,
    },
    reteach:
      "When analyzing narrative or dramatic craft, ask the 'Why here? Why now?' pair of questions. Why place this conversation in a cramped corridor instead of a wide field? Why open near the crisis and flash back instead of starting at the beginning? Connect every setting detail, stage direction, or pacing shift directly to what it reveals about power, character motivation, or emotional irony.",
    transfer: {
      setting: "Novel craft workshop",
      prompt: "A novel about two estranged sisters tells Chapters 1–3 from the older sister's tidy urban apartment as she organizes a wedding seating chart, then abruptly jumps in Chapter 4 to the younger sister sitting beside their mother's noisy rural hospital monitor. How does this structural juxtaposition relate setting and character?",
      choices: [
        "It demonstrates both sisters maintain parallel daily routines despite living across separate postal regions.",
        "It suggests the novelist lost continuity with the urban wedding subplot partway through Chapter 3.",
        "Contrasting tidy seating charts against hospital noise exposes the sisters' unspoken emotional gulf.",
      ],
      correct: 2,
    },
    show: {
      prompt: "In a play's final act, a playwright chooses to keep a long-awaited family reunion offstage behind frosted glass doors while the audience watches only the younger brother nervously straightening silverware in the silent dining room. Which analysis best connects this staging choice to character and plot?",
      choices: [
        "Keeping the reunion offstage shifts focus onto the brother's anxious exclusion and fragile bid for order.",
        "Placing ensemble actors behind frosted glass reduces stage lighting demands without shaping character meaning.",
        "Blocking the reunion from audience sight confirms that no estranged relatives actually arrived behind the doors.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how an author's choices regarding setting, action order, pacing, and characterization interact to shape literary meaning",
        notYet: "Describes plot events or setting features separately without explaining how authorial decisions shape character or tension.",
        partly: "Identifies one effective choice such as flashback or contrasting setting, yet links it only loosely to character dynamics.",
        yes: "Explains clearly how interrelated choices of structure, setting, and action order actively construct character power, pacing, and dramatic impact.",
      },
    },
  },

  "ccss.ela.rl.11-12.4": {
    materials: "double-meaning diction tracker, atmospheric prose excerpt, and tone-shift color tabs",
    stimulus:
      "Salt Ledger — Literary Prose Excerpt\n" +
      "By November, the winter estuary kept its grievances iced under glass. Along the deserted pier, Nora tallied what the season had spent: two cracked hulls, one unanswered letter, and a harbor that no longer harbored anyone waiting for her name. Still, beneath the frozen crust, the dark current kept its own unhurried account—neither forgiving debts nor announcing when the thaw would collect.",
    teach:
      "In skilled literature, a single word often vibrates on two registers simultaneously, enriching meaning and steering tone quietly beneath the surface. Look closely at the layered diction in 'Salt Ledger.' 'Spent' carries both physical exhaustion and financial outflow; 'account' evokes both a merchant's ledger and a remembered story; and 'a harbor that no longer harbored' splits one root into a literal coastal anchorage and an emotional refuge. Meanwhile, fresh figurative personification—'kept its grievances iced under glass' and 'when the thaw would collect'—transforms a cold landscape into a watchful creditor, shifting the tone from quiet seasonal inventory into taut, understated foreboding.",
    guided: {
      prompt: "How does the phrase 'a harbor that no longer harbored anyone waiting for her name' use multiple-meaning wordplay to deepen the passage's mood?",
      choices: [
        "Contrasting the physical port ('harbor') with protective sheltering ('harbored') highlights lost welcome.",
        "Repeating the same maritime root word twice signals that Nora forgot the official name of her home port.",
        "Linking coastal shipping piers to personal names indicates municipal leaders recently renamed the ferry dock.",
      ],
      correct: 0,
      hint: "Contrast the literal geographic noun 'harbor' with the protective human sense of the verb 'harbored.'",
    },
    practice: {
      prompt: "Which layered meanings converge in the phrase 'the dark current kept its own unhurried account'?",
      choices: [
        "Literal electrical wiring beneath winter dock pilings paired with an automated bank savings password.",
        "Strictly contemporary calendar dates paired with a brief tourist brochure describing estuary fishing.",
        "Tidal water flow ('current') paired with an ongoing ledger ('account'), evoking suppressed reckoning.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each layered word or fresh image from 'Salt Ledger' to the dual meaning or tonal shift it contributes.",
      pairs: [
        ["'kept its grievances iced under glass'", "Personifies frozen stillness as suppressed resentment barely sealed"],
        ["'tallied what the season had spent'", "Blends financial cost with emotional and physical depletion"],
        ["'a harbor that no longer harbored'", "Plays literal coastal refuge against vanished personal belonging"],
        ["'when the thaw would collect'", "Extends debt imagery to create quiet, inevitable foreboding"],
      ],
    },
    check: {
      prompt: "How does the tone evolve from the opening sentence ('kept its grievances iced under glass') to the closing clause ('neither forgiving debts nor announcing when the thaw would collect')?",
      choices: [
        "From hushed, frozen containment into quiet, relentless foreboding of an inevitable reckoning.",
        "From cheerful winter nostalgia into light comic banter over routine wooden boat repairs.",
        "From technical marine-weather charting into an inviting coastal seasonal travel brochure.",
      ],
      correct: 0,
    },
    reteach:
      "When an ordinary literary word feels unusually charged—like 'spent,' 'current,' 'account,' or 'grave'—pause and list two distinct meanings side by side: its literal physical sense in the scene and its figurative or relational sense. Next, check whether neighboring words echo that second field (like 'tallied,' 'debts,' 'collect' building a ledger motif). Tracing an extended cluster of double-meaning words reveals how an author shapes tone without ever shouting an emotion.",
    transfer: {
      setting: "Poetry close-reading seminar",
      prompt: "In a poem about an aging watchmaker, a line reads: 'His patient hands still mend the hours that stole his sight, winding small springs to keep tomorrow civil.' What fresh effect does 'keep tomorrow civil' generate?",
      choices: [
        "It explains that local watchmakers must observe courteous municipal ordinances during morning business hours.",
        "It casts timekeeping as a delicate ritual holding looming loss polite and restrained rather than overwhelming.",
        "It complains that modern mechanical clocks tick far louder than nineteenth-century brass pocket watches.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this literary line: 'After the verdict, the courtroom air felt heavily charged, though every ceiling fixture hung dark and silent.' How does the layered adjective 'charged' shape meaning and tone here?",
      choices: [
        "It reports literally that building electricians left uninsulated overhead wiring exposed above the jury box.",
        "It signifies that courthouse bailiffs levied steep admission charges on spectators before locking the hallway doors.",
        "Blending electrical tension with legal accusation and emotion, it makes the dark room feel poised to erupt.",
      ],
      correct: 2,
      rubric: {
        what: "unpacking figurative, connotative, multiple-meaning, and fresh word choices and explaining their cumulative impact on meaning and tone",
        notYet: "Limits analysis to one literal dictionary sense or labels a passage's tone broadly without citing specific word choices.",
        partly: "Identifies one figurative image or secondary meaning accurately, yet stops short of tracing how word clusters shape tone across the passage.",
        yes: "Traces layered double meanings and fresh imagery with precision, connecting specific lexical patterns directly to tonal nuance.",
      },
    },
  },

  "ccss.ela.rl.11-12.6": {
    materials: "literal-vs.-implied gap chart, satirical civic-minutes excerpt, and irony-cue highlighters",
    stimulus:
      "Minutes of the Committee for Ornamental Progress — Satirical Excerpt\n" +
      "Item 4: The Committee unanimously applauded Tuesday's brisk demolition of the Elm Street Community Clinic's shaded courtyard—an unruly patch of oak trees and folding benches that had long offended passersby with the sight of neighbors cooling off for free. In its place rises our proudest triumph: a twelve-foot polished granite obelisk inscribed 'In Celebration of Public Wellness.' Though three elderly patients experienced minor fainting spells in the unshaded parking apron during the ribbon cutting, the Chairman reassured attendees that genuine civic elevation always entails modest afternoon warmth.",
    teach:
      "When reading satire, irony, or understatement, grasping point of view means measuring the gap between what a narrator literally praises and what the author actually exposes. In 'Minutes of the Committee for Ornamental Progress,' the clerk's literal words overflow with self-congratulatory civic pride ('unanimously applauded,' 'proudest triumph,' 'genuine civic elevation'). Yet every concrete fact inside the sentence undercuts that praise: demolishing real shaded seating for patients to erect a blazing granite monument about 'Public Wellness' is piercing situational and verbal irony. Calling elderly fainting spells 'modest afternoon warmth' exemplifies satirical understatement, revealing bureaucratic callousness far more sharply than an angry speech ever could.",
    guided: {
      prompt: "How does the narrator's phrase 'offended passersby with the sight of neighbors cooling off for free' reveal the author's satirical point of view?",
      choices: [
        "It voices the author's sincere conviction that mature shade oaks and benches degrade neighborhood appearance.",
        "It records a genuine municipal health code prohibiting folding seating beside Elm Street clinic sidewalks.",
        "Having the clerk call free shade an 'offense' exposes the committee's absurd contempt for public relief.",
      ],
      correct: 2,
      hint: "Ask whether the author shares the clerk's outrage at neighbors resting in free shade—or uses that absurdity to indict the committee.",
    },
    practice: {
      prompt: "What specific satiric effect does the Chairman's understatement—calling elderly patients' fainting spells 'modest afternoon warmth'—accomplish?",
      choices: [
        "It confirms that outdoor temperatures during Tuesday's ribbon cutting remained comfortably mild for guests.",
        "It exposes callous bureaucratic euphemism minimizing real human harm to shield a hollow monument.",
        "It shows the Chairman swiftly ordered emergency shade canopies for elderly clinic patients afterward.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each passage detail from 'Minutes of the Committee for Ornamental Progress' to the ironic or satiric device at work.",
      pairs: [
        ["Demolishing a shaded clinic courtyard to build a granite 'Public Wellness' monument", "Situational irony exposing hollow civic symbolism"],
        ["'genuine civic elevation always entails modest afternoon warmth'", "Understatement masking physical harm with bland jargon"],
        ["'offended passersby with the sight of neighbors cooling off for free'", "Satirical inversion mocking elitist disdain for public commons"],
        ["Enthusiastic bureaucratic minutes style ('Item 4... unanimously applauded')", "Deadpan persona letting official complacency indict itself"],
      ],
    },
    check: {
      prompt: "Why does the author keep the clerk completely serious and oblivious rather than having the narrator break character to shout 'The committee is cruel and hypocritical'?",
      choices: [
        "The clerk genuinely lacks formal vocabulary to express moral outrage inside official municipal transcripts.",
        "Maintaining an oblivious narrator hides which clinic building the demolition crew actually cleared Tuesday.",
        "Letting smug official prose indict itself invites readers to judge the hypocrisy actively, sharpening satire.",
      ],
      correct: 2,
    },
    reteach:
      "Spot irony and satire with the 'Three-Column Gap Test': Column 1 records what the narrator literally says ('modest afternoon warmth'); Column 2 records the factual reality tucked beside it ('three elderly patients experienced fainting spells in an unshaded lot'); Column 3 names the human folly or institutional hypocrisy exposed by that collision. Whenever polite, upbeat language calmly describes an absurd or harmful outcome, the author is asking you to read directly against the narrator's literal praise.",
    transfer: {
      setting: "Modern satirical essay analysis",
      prompt: "A satirical tech newsletter praises a new $400 'Mindful Silence Subscription' that sends twenty daily phone alerts reminding subscribers how peacefully unplugged they are. What is the real target of the writer's irony?",
      choices: [
        "Commercial wellness marketing selling calm while recreating the exact distraction it promises to cure.",
        "Hardware engineers who design smartphone displays that stay dim under bright afternoon sunshine.",
        "Subscribers who prefer reading weekend print newspapers quietly without receiving digital alerts.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this dramatic speech from a complacent landlord in a satirical play: 'Certainly the stairwell handrail wobbles slightly—nothing invigorates a tenant's morning balance quite like a brisk brush with gravity.' Which analysis accurately distinguishes literal statement from implied meaning?",
      choices: [
        "The playwright genuinely recommends loose apartment handrails as an inventive daily balance drill for tenants.",
        "Glib understatement ('wobbles slightly') and mock praise ('invigorates') expose the landlord's stingy indifference.",
        "The landlord earnestly cautions tenants to summon licensed structural carpenters before climbing the stairwell.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing literal statement from implied authorial meaning in satire, irony, sarcasm, and understatement",
        notYet: "Takes an ironic or satirical narrator's literal claims at face value or misidentifies the target being critiqued.",
        partly: "Recognizes that a narrator is being ironic or absurd, yet states the implied critique broadly without analyzing specific understated or inverted lines.",
        yes: "Pinpoints the exact contrast between literal wording and underlying reality, explaining how irony, understatement, or deadpan persona drives the author's critique.",
      },
    },
  },

  "ccss.ela.rl.11-12.7": {
    materials: "source-script comparison sheet (Hamlet III.1), paired director-production notes, and textual-fit rubric cards",
    stimulus:
      "Dramatic Source Text — William Shakespeare, Hamlet, Act III, Scene 1 (Public Domain)\n" +
      "HAMLET: Where's your father?\n" +
      "OPHELIA: At home, my lord.\n" +
      "HAMLET: Let the doors be shut upon him, that he may play the fool nowhere but in's own house. Farewell.\n" +
      "OPHELIA: O, help him, you sweet heavens!\n" +
      "HAMLET: If thou dost marry, I'll give thee this plague for thy dowry: be thou as chaste as ice, as pure as snow, thou shalt not escape calumny. Get thee to a nunnery, go. Farewell.\n" +
      "Competing Stage Interpretations:\n" +
      "• Staging A (Eavesdropper-Spotted): Right before 'Where's your father?', Hamlet catches sight of Polonius's boot shifting behind the tapestry; his abrupt fury aims past Ophelia to unnerve the hidden spies while warning her away from court corruption.\n" +
      "• Staging B (Unprompted Rupture): Polonius and Claudius remain completely invisible behind a high gallery grille; Hamlet never detects them, making his sudden question a paranoid test and his tirade an inward explosion of disillusionment.",
    teach:
      "Shakespeare's printed script supplies dialogue without specifying every glance, pause, or hidden curtain rustle—which is why strong directors and readers can build genuinely competing interpretations grounded in the exact same words. Evaluating multiple adaptations means judging how tightly each choice fits the source text rather than declaring one production 'the only right version.' Look at Staging A versus Staging B of Hamlet III.1. Staging A fits Hamlet's sudden abrupt pivot ('Where's your father?') and his bitter warning about 'calumny' by showing he knows Ophelia's answer ('At home') is a pressured lie spoken for concealed listeners. Staging B equally draws on real textual clues—Ophelia's terrified plea ('O, help him, you sweet heavens!') makes stark emotional sense if she sees unprovoked volatility rather than a coded warning. Judging adaptations requires checking what textual lines each version illuminates and what nuances it dims.",
    guided: {
      prompt: "Which exact moment in Shakespeare's dialogue provides the strongest textual footing for Staging A's decision to have Hamlet notice Polonius behind the tapestry?",
      choices: [
        "Hamlet's sudden 'Where's your father?' followed instantly by mocking Polonius as a 'fool' after 'At home.'",
        "Ophelia's formal greeting 'my lord,' which explicitly names Claudius standing beside the upper gallery grille.",
        "Hamlet's reference to 'snow' and 'ice,' which signals the exchange must unfold outdoors during a winter storm.",
      ],
      correct: 0,
      hint: "Look for the line where Hamlet's tone snaps directly toward Polonius right after Ophelia gives an answer the audience knows is untrue.",
    },
    practice: {
      prompt: "What distinct textual detail does Staging B (where Hamlet never spots the eavesdroppers) highlight more sharply than Staging A?",
      choices: [
        "It underscores Hamlet's relaxed comic friendship with Polonius throughout the Danish court.",
        "It intensifies Ophelia's alarmed plea ('O, help him, you sweet heavens!') by framing his rage as erratic despair.",
        "It cuts Polonius from Act III altogether so Claudius never overhears Hamlet speaking with Ophelia.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each directorial or adaptive choice to the evaluative judgment that best tests its fit with the source script.",
      pairs: [
        ["Staging A: curtain rustle cues 'Where's your father?'", "Explains Hamlet's sudden shift as reaction to Ophelia's forced deception"],
        ["Staging B: invisible eavesdroppers behind high grille", "Emphasizes inward volatility and justifies Ophelia's alarm over his mind"],
        ["Cutting Ophelia's prayer ('O, help him, you sweet heavens!')", "Erases Ophelia's compassionate agency and reduces her to a passive prop"],
        ["Delivering 'Get thee to a nunnery' as urgent whispered warning", "Draws on 'escape calumny' to frame harsh diction as protective alarm"],
      ],
    },
    check: {
      prompt: "A modern film adaptation keeps every line of the Act III, Scene 1 excerpt, yet inserts a silent cutaway showing Ophelia willingly texting Polonius the meeting location earlier that morning. How should a literary critic evaluate this adaptive choice?",
      choices: [
        "It reframes Ophelia as a willing informer, sharpening betrayal while risking flattening her anguished prayer.",
        "It automatically breaks Shakespeare's drama because screen adaptations cannot introduce props invented after 1600.",
        "It leaves viewers' reading of Ophelia unchanged because silent visual cutaways never reshape spoken dialogue.",
      ],
      correct: 0,
    },
    reteach:
      "Judge competing performances or adaptations using a three-question textual-fit test: (1) Anchor—which exact lines in the source text support this staging, tone, or pacing? (2) Gain—what psychological motive or theme becomes clearer because of this choice? (3) Trade-off—what line, silence, or ambiguity in the source text gets softened or pushed into the background? Comparing adaptations side by side shows that performance is itself a form of close reading.",
    transfer: {
      setting: "Audio-drama production critique",
      prompt: "Two audio actors record Robert Frost's 'The Road Not Taken.' Reader 1 delivers the closing 'I shall be telling this with a sigh' in a triumphant, heroic swell, whereas Reader 2 pauses wryly before 'with a sigh' and accents the earlier lines admitting both roads were worn 'really about the same.' Which evaluation best judges these competing performances against the poem?",
      choices: [
        "Reader 1's triumphant swell honors every stanza equally without softening any qualifying details about the two roads.",
        "Reader 2's wry pause matches the poem's ironic admissions about equal wear, whereas Reader 1 leans into popular myth.",
        "Neither audio performance can be tested against the poem because lyric verse exists solely for silent printed study.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two graphic-novel adaptations of a gothic short story whose original prose never states whether the narrator's haunting vision is supernatural or fever-induced. Edition 1 draws a crisp, solid ghost standing beside clear furniture; Edition 2 blurs overlapping ink shadows inside the narrator's feverish reflection in a windowpane. Which judgment best evaluates both adaptations against the source text?",
      choices: [
        "Edition 1 is artistically stronger solely because crisp black-and-white ink lines print more cleanly on glossy paper.",
        "Both graphic novels misread the prose automatically because illustrated panels can never represent literary ambiguity.",
        "Edition 2 preserves the prose's ambiguity via blurred reflections, whereas Edition 1 commits to a supernatural reading.",
      ],
      correct: 2,
      rubric: {
        what: "evaluating multiple stage, audio, film, or visual interpretations of a literary work against exact textual cues and trade-offs",
        notYet: "Judges an adaptation purely by personal taste or surface accuracy without testing how choices fit specific source lines.",
        partly: "Identifies a clear difference between two adaptations, yet explains only broadly how each connects back to the original text.",
        yes: "Evaluates competing adaptations rigorously by citing exact source lines each version illuminates and naming the interpretive trade-offs each creates.",
      },
    },
  },

  "ccss.ela.rl.11-12.9": {
    materials: "American-period comparison chart (Transcendentalism vs. Realism), paired Walden & Gilman excerpts, and theme-contrast cards",
    stimulus:
      "Individual Conscience & Social Conformity — Paired Public-Domain American Literature\n" +
      "Passage A — Henry David Thoreau, Walden (1854, American Romanticism / Transcendentalism):\n" +
      "\"I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.\" In his Conclusion: \"If a man does not keep pace with his companions, perhaps it is because he hears a different drummer. Let him step to the music which he hears, however measured or far away.\"\n" +
      "Passage B — Charlotte Perkins Gilman, 'The Yellow Wallpaper' (1892, Late-Nineteenth-Century Realism):\n" +
      "\"John is a physician, and perhaps—I would not say it to a living soul, of course, but this is dead paper and a great relief to my mind—perhaps that is one reason I do not get well faster.\" Moments later: \"Personally, I disagree with their ideas. Personally, I believe that congenial work, with excitement and change, would do me good. But what is one to do?\"",
    teach:
      "Foundational eighteenth-, nineteenth-, and early-twentieth-century American writers repeatedly return to core cultural questions—above all, the clash between individual selfhood and social conformity—yet each era's historical conditions reshape how that theme plays out. In Passage A (1854), Henry David Thoreau writes from mid-nineteenth-century Transcendentalist confidence: assuming mobility, legal autonomy, and economic self-sufficiency, he urges the nonconformist simply to walk away to the woods and 'step to the music which he hears.' Thirty-eight years later in Passage B (1892), Charlotte Perkins Gilman confronts the same urge for independent self-direction under late-nineteenth-century domestic and medical authority: her narrator knows her own mind ('Personally, I disagree'), yet can confess dissent only to 'dead paper' before asking the devastating Realist question, 'But what is one to do?' Comparing these periods shows how gender, social power, and literary movement turn one shared American theme into strikingly different realities.",
    guided: {
      prompt: "How do Thoreau (1854) and Gilman (1892) diverge sharply in treating the shared American theme of individual autonomy versus social conformity?",
      choices: [
        "Thoreau distrusts personal autonomy in favor of medical oversight, whereas Gilman urges readers to retreat alone into woodland cabins.",
        "Both writers treat nonconformity as an unrestricted individual choice open equally to any citizen who disagrees with household advice.",
        "Thoreau treats nonconformity as empowering voluntary withdrawal, whereas Gilman exposes medical and marital power silencing dissent.",
      ],
      correct: 2,
      hint: "Contrast Thoreau's confident imperative ('Let him step to the music') with Gilman's trapped rhetorical question ('But what is one to do?').",
    },
    practice: {
      prompt: "What does Gilman's parenthetical aside—'I would not say it to a living soul, of course, but this is dead paper'—reveal when placed directly beside Thoreau's public manifesto in Passage A?",
      choices: [
        "Thoreau speaks openly as an autonomous agent, while Gilman's narrator hides dissent inside secret pages.",
        "Gilman's narrator trusts printed books far less than frank daily conversations with her physician husband.",
        "Nineteenth-century American Realists abandoned intimate first-person narration in favor of detached reporting.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each literary feature from the 1854 and 1892 American texts to the period sensibility it embodies.",
      pairs: [
        ["'I went to the woods because I wished to live deliberately' (Thoreau)", "Transcendentalist faith in voluntary solitude and self-reliance"],
        ["'hears a different drummer' (Thoreau)", "Romantic metaphor celebrating nonconformist inward rhythm"],
        ["'this is dead paper and a great relief to my mind' (Gilman)", "Realist portrait of constrained voice seeking private outlet"],
        ["'Personally, I disagree... But what is one to do?' (Gilman)", "Critique of institutional power limiting self-determination"],
      ],
    },
    check: {
      prompt: "Why does pairing 'Walden' with 'The Yellow Wallpaper' sharpen a Grade 11–12 reader's grasp of nineteenth-century American literature more than studying either text alone?",
      choices: [
        "It demonstrates both writers inhabited identical New England woodland cabins throughout the 1850s.",
        "It confirms mid-century Transcendentalist philosophy left zero imprint on later nineteenth-century fiction.",
        "It tests Romantic self-reliance against late-century domestic and medical limits, exposing hidden privileges.",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two foundational American texts from different periods (such as Enlightenment, Romanticism/Transcendentalism, Realism, or early Modernism), run a three-part matrix: (1) Shared theme—what recurring American question joins both texts (freedom, identity, justice, ambition)? (2) Period lens—what social realities or literary conventions shape each writer's vantage point? (3) Concrete contrast—quote one signature line from each text showing how the earlier promise gets echoed, tested, or fractured by the later writer.",
    transfer: {
      setting: "American literature comparative essay",
      prompt: "A senior compares Benjamin Franklin's 1791 *Autobiography*—portraying upward mobility through disciplined self-improvement charts—with Anzia Yezierska's early-twentieth-century immigrant fiction depicting garment workers exhausting every waking hour against steep tenement rents. Which comparative thesis is strongest?",
      choices: [
        "Franklin's Enlightenment confidence in methodical self-making collides with Yezierska's early-twentieth-century critique of structural class barriers.",
        "Franklin and Yezierska offer matching optimistic guides proving methodical effort eliminates economic poverty across every American century.",
        "Yezierska rejects writing in English prose altogether because eighteenth-century autobiographies prohibited realistic urban tenement settings.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare how Phillis Wheatley's 1773 neoclassical poem 'On Being Brought from Africa to America' and Langston Hughes's 1926 Harlem Renaissance lyric 'I, Too' both address belonging in America across distinct literary periods. Which analysis is most accurate?",
      choices: [
        "Both eighteenth- and early-twentieth-century poets sidestep racial exclusion completely so their verses function purely as timeless nature meditations.",
        "Wheatley uses neoclassical heroic couplets and moral argument for spiritual equality, whereas Hughes uses modern free verse to assert future civic inclusion.",
        "Wheatley pioneered unrhymed free verse to break colonial norms, whereas Hughes revived strict heroic couplets modeled on eighteenth-century newspapers.",
      ],
      correct: 1,
      rubric: {
        what: "comparing how foundational 18th-, 19th-, and early-20th-century American texts treat shared themes across distinct historical and literary periods",
        notYet: "Summarizes two period texts separately or notes only surface topic overlap without connecting contrasts to historical or literary context.",
        partly: "Identifies a genuine thematic similarity and one difference between period texts, yet leaves literary form or historical context underexamined.",
        yes: "Synthesizes how writers across American literary periods reshape a shared theme through distinct historical realities, perspectives, and formal choices.",
      },
    },
  },

  "ccss.ela.sl.11-12.3": {
    materials: "captioned public-hearing transcript packet, premise-and-evidence audit cards, and accessible multimodal response choices (text, captions, ASL, AAC, or voice)",
    stimulus:
      "City Council Transit Hearing — Captioned Transcript Excerpt (Accessible via Print, Live Captions, ASL Interpretation, AAC, or Audio)\n" +
      "[SPEAKER MORALES — Downtown Merchants Association]:\n" +
      "\"Council members, regional transit data from 2025 show that 64 percent of weekday visitors arriving along the Cedar Rail Spur corridor drive personal vehicles from outlying towns. Converting that spur into a dedicated bus-only lane strips away the one artery keeping family storefronts alive. Ask yourselves plainly: either we pave this corridor for commerce tomorrow, or we watch Main Street lock its doors forever. We cannot gamble forty small businesses on an untested transit experiment.\"",
    teach:
      "Evaluating a speaker's point of view, reasoning, and rhetoric focuses strictly on the substance of the message—stance, premises, evidentiary links, word choice, emphasis, and tone—and works identically whether you access the message through spoken audio, live captions, ASL interpretation, AAC-assisted speech, or a printed transcript. Never judge a speaker's vocal fluency, accent, or delivery style; instead, dissect the argument itself. In this captioned hearing transcript, Speaker Morales opens with one concrete, relevant datum (64 percent of weekday visitors currently arrive by car). Yet watch how the logic leaps next: assuming that current driver share proves a bus lane will kill storefronts rests on an unstated premise that drivers cannot shift modes or use nearby streets. Worse, the closing ultimatum ('either we pave... or watch Main Street lock its doors forever') introduces a false dilemma paired with loaded urgency ('strips away,' 'gamble,' 'untested experiment') designed to pressure council votes through fear rather than fuller evidence.",
    guided: {
      prompt: "In the captioned hearing transcript, which flaw weakens the link between Speaker Morales's 2025 driver statistic and the conclusion that a bus lane will shutter storefronts?",
      choices: [
        "The statistic comes from a regional transit agency survey, and regional data cannot inform city corridor decisions.",
        "It assumes without proof that drivers will abandon Main Street instead of shifting modes or nearby parking.",
        "The speaker cited a concrete percentage instead of sharing vivid personal stories from downtown shop owners.",
      ],
      correct: 1,
      hint: "Look at the missing logical bridge between '64 percent currently drive' and 'a bus lane locks Main Street's doors forever.'",
    },
    practice: {
      prompt: "How do the speaker's word choices—'strips away,' 'gamble,' and 'untested experiment'—and the 'either ... or' framing work together rhetorically?",
      choices: [
        "They supply neutral technical definitions drawn from municipal bus-lane traffic engineering manuals.",
        "They constructively invite councilors to compare several phased downtown transit pilot options.",
        "They pair loaded risk language with a false dichotomy to frame planning options as reckless ruin.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each excerpted element from the city-council transcript into the rhetorical or reasoning category that describes it accurately.",
      pairs: [
        ["'64 percent of weekday visitors drive personal vehicles' (2025 survey)", "Verifiable empirical evidence"],
        ["'Converting the spur kills family storefronts' (skipping mode-shift data)", "Unstated causal premise"],
        ["'Either pave for commerce tomorrow or watch Main Street lock its doors forever'", "False dichotomy"],
        ["'strips away,' 'gamble,' 'untested experiment'", "Loaded rhetorical framing"],
      ],
    },
    check: {
      prompt: "A student evaluating a recorded or captioned community-board presentation writes two critiques: Critique 1 notes that the speaker paused frequently and used an AAC communication device; Critique 2 notes that the speaker cited outdated 2012 budget figures to justify a 2026 tax increase without addressing inflation. Which critique fulfills rigorous rhetorical evaluation?",
      choices: [
        "Critique 1, because vocal pacing and communication modality directly determine whether a speaker's logic holds.",
        "Critique 2, because rhetorical evaluation judges evidence and reasoning—never vocal pacing or AAC modality.",
        "Both critiques equally, because pause frequency and inflation-adjusted budget data evaluate the same logical link.",
      ],
      correct: 1,
    },
    reteach:
      "Audit any speaker's message—whether via audio, captions, ASL, AAC output, or transcript—using four substantive checkpoints: (1) Stance & Interest: whose perspective does the speaker represent? (2) Evidence Check: which specific facts are verifiable, and what counter-data are missing? (3) Logic Bridge: do any hidden premises, hasty generalizations, or false 'either/or' choices stretch the conclusion? (4) Rhetorical Tone & Word Choice: where do charged words or emphatic repetition steer listeners emotionally? Focusing purely on substance keeps your critique fair, accessible, and sharp.",
    transfer: {
      setting: "School-board budget testimony",
      prompt: "Reading live captions of a school-board speaker opposing extended library hours, you see: 'Library visits dropped slightly during last January's snowstorms, proving students have zero interest in evening study halls; pouring tax dollars into empty rooms is pure fiscal vanity.' Which evaluation diagnoses the speaker's reasoning and rhetoric most accurately?",
      choices: [
        "The testimony builds a sound case because mid-January winter attendance reliably represents student demand year-round.",
        "The testimony preserves strictly objective fiscal language and avoids emotionally charged labels throughout the appeal.",
        "The testimony overgeneralizes from snowstorm dips while using charged labels ('fiscal vanity') to reject a pilot.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review this captioned podcast commentary: 'Last quarter's water report recorded zero lead violations across our twelve public schools—proof our aging 1950s pipes need no replacement funds at all; only alarmists seeking headlines keep pushing costly upgrades.' Which evaluation best assesses the speaker's point of view, premises, evidence, and rhetoric?",
      choices: [
        "Citing one valid report, the speaker assumes past compliance ensures future safety in 70-year-old pipes and dismisses critics as 'alarmists.'",
        "Because the podcast commentator maintained an assured, unhurried delivery throughout the segment, the opposition to pipe upgrades is verified.",
        "The speaker provides zero empirical evidence of any kind, rendering the quarterly school water-testing report entirely unsubstantiated.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating a speaker's point of view, premises, logical links, evidence, word choice, emphasis, and tone via audio, captions, ASL, AAC, or transcript",
        notYet: "Repeats a speaker's claim at face value or focuses on vocal delivery or communication modality instead of substantive reasoning and rhetoric.",
        partly: "Identifies a speaker's stance and either one logical gap or one loaded phrase, yet does not connect premises, evidence, and tone together.",
        yes: "Rigorously evaluates stance, empirical evidence, unstated premises, fallacies, word choice, and tone across accessible transcripts or presentations without judging delivery modality.",
      },
    },
  },
};
