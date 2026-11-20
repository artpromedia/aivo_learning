/**
 * Wave 4 Grades 9–10 Writing skill lessons (`writing-g9`).
 *
 * Covers all 33 Grades 9–10 writing and language skills across sentence
 * construction and publication style (L.9-10.1–L.9-10.3a), nuanced
 * argumentative writing (W.9-10.1a–e), complex informative synthesis
 * (W.9-10.2a–f), full-craft narrative writing (W.9-10.3–3e), production,
 * revision, digital publishing, and routine scheduling (W.9-10.4–6, W.9-10.10),
 * and sustained inquiry, source attribution, and literary/nonfiction evidence
 * (W.9-10.7.sustained–W.9-10.9b).
 *
 * Every lesson follows the 7-phase instructional arc with authentic Grades 9–10
 * student drafts or source packets (`stimulus`), self-paced access, honest
 * digital criterion-recognition checks (R12), and observable composition rubrics.
 */

export const lessons = {
  // =========================================================================
  // SENTENCE CONSTRUCTION, CONVENTIONS & STYLE (7 skills)
  // =========================================================================

  "ccss.ela.l.9-10.1": {
    materials: "parallel-structure alignment strips, phrase-and-clause function cards (participial, absolute, relative, adverbial), and a Grade 9 op-ed draft",
    stimulus:
      "Student Op-Ed Draft — Extending Evening Bus Routes for High School Interns\n(1) Expanding Route 14 past 7:00 p.m. would help student interns commute reliably, finish clinic shifts, and saving families costly rideshare fares. (2) Buses running on twenty-minute headways, teenagers working in hospital labs could reach home before nine. (3) Although district leaders praised the youth apprenticeship program, they left transit funding out of the spring budget. (4) The route that serves the medical district currently terminates three blocks short of the north entrance.",
    teach:
      "Strong high-school prose pairs parallel structure with deliberate phrase and clause variety so complex ideas read cleanly. Parallel structure requires items joined by coordinating or correlative conjunctions to share the exact same grammatical form—so sentence 1 should align three base verbs ('commute', 'finish', and 'save') rather than switching into an -ing form ('saving'). Alongside symmetry, varied modifiers clarify how ideas relate: sentence 2 uses an absolute phrase ('Buses running on twenty-minute headways') to set a condition, sentence 3 opens with an adverbial clause ('Although district leaders praised...') to signal contrast, and sentence 4 embeds a relative clause ('that serves the medical district') to identify which route needs attention.",
    guided: {
      prompt: "Which revision of sentence 1 establishes clean parallel structure across all three benefits of extending Route 14?",
      choices: [
        "Expanding Route 14 past 7:00 p.m. would help student interns commute reliably, finish clinic shifts, and save families costly rideshare fares.",
        "Expanding Route 14 past 7:00 p.m. would help student interns commuting reliably, to finish clinic shifts, and saving families costly rideshare fares.",
        "Expanding Route 14 past 7:00 p.m. would help student interns with reliable commuting, clinic shifts finished, and to save families costly rideshare fares.",
      ],
      correct: 0,
      hint: "Match the third verb after 'and' to the base verb forms 'commute' and 'finish' that follow 'would help student interns'.",
    },
    practice: {
      prompt: "Examine how sentence 3 ('Although district leaders praised the youth apprenticeship program, they left transit funding out of the spring budget') organizes its ideas. What grammatical structure creates the contrast?",
      choices: [
        "A participial phrase modifying 'funding' to describe an ongoing action",
        "An introductory adverbial clause subordinating the praise to the budget omission",
        "A restrictive relative clause defining which leaders attended the meeting",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each underlined-style structure from the transit op-ed to the phrase or clause category it illustrates.",
      pairs: [
        ["'Buses running on twenty-minute headways' (sentence 2)", "Absolute phrase modifying the entire main clause"],
        ["'working in hospital labs' (sentence 2)", "Participial phrase acting as an adjective on 'teenagers'"],
        ["'Although district leaders praised the youth apprenticeship program' (sentence 3)", "Adverbial dependent clause establishing concession"],
        ["'that serves the medical district' (sentence 4)", "Relative clause specifying which route is discussed"],
      ],
    },
    check: {
      prompt: "A writer drafts a follow-up line using correlative conjunctions: 'Evening bus passes would not only widen access to paid internships but also reducing late-night traffic near campus.' Which revision restores grammatical balance?",
      choices: [
        "Evening bus passes would not only widen access to paid internships, and also reducing late-night traffic near campus.",
        "Evening bus passes would not only widening access to paid internships but also reducing late-night traffic near campus.",
        "Evening bus passes would not only widen access to paid internships but also reduce late-night traffic near campus.",
      ],
      correct: 2,
    },
    reteach:
      "To diagnose grammar control across a draft, run two quick structural checks. First, circle every series ('A, B, and C') and correlative pair ('not only...but also', 'either...or') and verify that each slot begins with the same part of speech—verb with verb, noun phrase with noun phrase, prepositional phrase with prepositional phrase. Second, look at sentence openings and modifiers: combining independent clauses with purposeful participial, absolute, relative, and adverbial structures replaces choppy repetition with explicit logical relationships like cause, concession, and condition.",
    transfer: {
      setting: "Robotics grant proposal",
      prompt: "A club treasurer writes: 'The stipend will fund precision sensors, purchasing replacement batteries, and to calibrate the vision camera.' Which edit makes the proposal line parallel and concise?",
      choices: [
        "The stipend will fund precision sensors, replacement batteries, and vision-camera calibration.",
        "The stipend will fund precision sensors, buying replacement batteries, and calibrating of the camera.",
        "The stipend will fund to buy precision sensors, replacement batteries, and camera calibration.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which two-sentence revision for a city council brief demonstrates both balanced parallel structure and purposeful clause variety without a dangling modifier?",
      choices: [
        "Funding the youth transit pass requires auditing ridership, surveying employers, and to revise route maps. Reaching the clinic safely, the city bus stops at the corner.",
        "Funding the youth transit pass requires auditing ridership, surveying employers, and revising route maps. Because evening clinics close after seven, an extended schedule protects teen commuters.",
        "Funding the youth transit pass requires auditing ridership, to survey employers, and route map revision. Although evening clinics close after seven, and an extended schedule protects teen commuters.",
      ],
      correct: 1,
      rubric: {
        what: "applying parallel structure and varied phrase and clause types accurately to clarify meaning in high-school prose",
        notYet: "Leaves unparallel verb or noun forms in lists and repeats simple subject-verb patterns without linking subordinate ideas clearly.",
        partly: "Repairs most parallel lists and includes some varied clauses, though one correlative pair or modifier still creates minor awkwardness.",
        yes: "Maintains exact grammatical symmetry in lists and correlative pairs while deploying varied phrases and clauses to express nuanced logical relationships.",
      },
    },
  },

  "ccss.ela.l.9-10.2": {
    materials: "copyediting checklist (capitalization, internal punctuation, spelling), colored editing pens, and a literary magazine foreword draft",
    stimulus:
      "Student Literary Magazine Foreword Draft — Voices Along the Red River\n(1) Last october, our editorial board interviewed twelve elders who lived through the Great Depression in southern Oklahoma. (2) Their recollections, preserved in audio transcripts reflect how drought reshaped neighborhood mutual aid. (3) The collection covers three recurring themes: dryland farming, railway migration, and storefront music halls. (4) Every contributor verified the pronounciation of family surnames before sending the manuscript to print.",
    teach:
      "Proofreading a complete passage means inspecting capitalization, punctuation, and spelling as an integrated system so mechanics never distract a reader from meaning. In the foreword draft, sentence 1 misses a calendar proper noun ('october' must be 'October') while rightly capitalizing the historical period 'Great Depression' and keeping the directional adjective 'southern' lowercase. Sentence 2 opens a nonrestrictive participial modifier ('preserved in audio transcripts') with a comma but drops the closing comma needed to set it off from the main verb 'reflect'. Sentence 3 uses a colon and serial commas cleanly, whereas sentence 4 contains a classic phonetic spelling slip ('pronounciation' instead of 'pronunciation').",
    guided: {
      prompt: "Which edit fixes the missing punctuation mark in sentence 2 ('Their recollections, preserved in audio transcripts reflect how drought reshaped neighborhood mutual aid')?",
      choices: [
        "Remove the comma after 'recollections' and place a semicolon after 'transcripts'.",
        "Add a closing comma after 'transcripts' so both sides of the nonrestrictive phrase are set off.",
        "Insert a colon after 'reflect' to separate the verb from the clause that follows.",
      ],
      correct: 1,
      hint: "A nonrestrictive phrase inserted in the middle of a sentence requires paired commas—one before it and one immediately after it.",
    },
    practice: {
      prompt: "Compare all four sentences in the literary magazine foreword. Which pair of corrections resolves the remaining capitalization and spelling errors in sentences 1 and 4?",
      choices: [
        "Capitalize 'Southern' in sentence 1 and change 'manuscript' to 'manuscripts' in sentence 4.",
        "Lowercase 'Great Depression' in sentence 1 and spell 'surnames' as 'sirnames' in sentence 4.",
        "Capitalize 'October' in sentence 1 and change 'pronounciation' to 'pronunciation' in sentence 4.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Assign each proofreading correction from a high-school humanities journal to the mechanical convention it applies.",
      pairs: [
        ["Changing 'the harlem renaissance' to 'the Harlem Renaissance'", "Capitalizing a recognized historical era"],
        ["Keeping 'my history teacher' lowercase while capitalizing 'World History II'", "Distinguishing a general field from an official course title"],
        ["Adding paired commas around ', a retired archivist,'", "Setting off a nonrestrictive appositive cleanly"],
        ["Correcting 'accomodate' to 'accommodate'", "Applying standard academic spelling with doubled consonants"],
      ],
    },
    check: {
      prompt: "A student adds an acknowledgments line: 'Special thanks go to Dr. Priya Nair, Curator of Regional Archives at the county Historical society, for verifying dates.' Which set of proofreading edits applies standard capitalization conventions?",
      choices: [
        "Lowercase 'curator of regional archives' as an appositive job title, keep 'Dr.' capitalized before the name, and capitalize the full organization name 'County Historical Society'.",
        "Keep 'Curator of Regional Archives' capitalized after the comma while lowercasing 'county historical society' because it follows the article 'the'.",
        "Lowercase 'dr.' before the surname while capitalizing 'Regional Archives' and leaving 'county' lowercase inside the institution's proper name.",
      ],
      correct: 0,
    },
    reteach:
      "Reading a finished draft once from top to bottom lets familiar sentences blur past your eye, so proofread in three targeted passes. Pass one scans proper nouns—months, official organization names, formal titles before a name, and historical periods—while leaving general compass directions and generic job titles lowercase. Pass two checks sentence boundaries and paired commas around interrupting phrases. Pass three reads sentence by sentence from the bottom up to isolate commonly misspelled academic words like 'pronunciation', 'occurrence', and 'separate'.",
    transfer: {
      setting: "Museum exhibit wall plaque",
      prompt: "Review this draft museum label: 'During the late Nineteenth century, textile workers in eastern Massachusetts, organized mutual-aid libraries to share technical manuals.' Which proofread version fixes both the capitalization and punctuation mistakes?",
      choices: [
        "During the late Nineteenth Century, textile workers in Eastern Massachusetts, organized mutual-aid libraries to share technical manuals.",
        "During the late nineteenth century, textile workers in eastern Massachusetts organized mutual-aid libraries to share technical manuals.",
        "During the late nineteenth century; textile workers in eastern Massachusetts, organized mutual-aid libraries to share technical manuals.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which proofread passage for an oral-history newsletter exhibits accurate capitalization, punctuation, and spelling throughout?",
      choices: [
        "In november, the Senior Seminar class archived recordings from northern Texas, however several fragile tapes needed digital restoration before independant listening.",
        "In November, the Senior Seminar class archived recordings from Northern Texas; however, several fragile tapes needed digital restoration before independant listening.",
        "In November, the senior seminar class archived recordings from northern Texas; however, several fragile tapes needed digital restoration before independent listening.",
      ],
      correct: 2,
      rubric: {
        what: "proofreading complete high-school passages for accurate capitalization, punctuation, and standard spelling",
        notYet: "Leaves multiple capitalization slips, unpaired interrupting commas, or spelling mistakes uncorrected across the passage.",
        partly: "Catches obvious end-mark or capitalization errors while overlooking subtle paired commas, proper-noun rules, or academic spellings.",
        yes: "Applies standard capitalization, internal punctuation, and spelling conventions accurately across an entire multi-sentence passage.",
      },
    },
  },

  "ccss.ela.l.9-10.2a": {
    materials: "independent-clause test strips, conjunctive-adverb cards (however, consequently, moreover, nevertheless), and an urban-forestry memo draft",
    stimulus:
      "Student Policy Memo Draft — Expanding Urban Tree Canopies\n(1) Mature street trees shade asphalt corridors during July heat waves, they also intercept stormwater before it overwhelms neighborhood drains. (2) Municipal nurseries can propagate native oaks at modest cost; however, young saplings require three summers of scheduled watering to survive. (3) Because compact sidewalk soil restricts root growth; engineers recommend structural soil cells under new plazas. (4) Shade canopy coverage averages 38 percent in hillside districts; it drops below 14 percent along industrial avenues.",
    teach:
      "A semicolon links two closely related independent clauses—each able to stand alone as a full sentence—without a coordinating conjunction like 'and' or 'but'. Sentence 4 uses a bare semicolon effectively to sharpen the numerical contrast between two neighborhoods, while sentence 2 pairs a semicolon with a conjunctive adverb ('however') followed by a comma to signal a qualification. Two frequent high-school pitfalls appear in sentences 1 and 3: sentence 1 joins two complete sentences with only a comma (a comma splice), whereas sentence 3 places a semicolon after a dependent clause ('Because compact sidewalk soil restricts root growth'), breaking a single complex sentence in half.",
    guided: {
      prompt: "How should sentence 1 ('Mature street trees shade asphalt corridors during July heat waves, they also intercept stormwater before it overwhelms neighborhood drains') be revised to repair the comma splice while showing an additive link?",
      choices: [
        "Mature street trees shade asphalt corridors during July heat waves, moreover, they intercept stormwater before it overwhelms neighborhood drains.",
        "Mature street trees shade asphalt corridors during July heat waves; and they also intercept stormwater before it overwhelms neighborhood drains.",
        "Mature street trees shade asphalt corridors during July heat waves; moreover, they intercept stormwater before it overwhelms neighborhood drains.",
      ],
      correct: 2,
      hint: "Place a semicolon before a conjunctive adverb like 'moreover' and a comma right after it—never pair a semicolon with 'and'.",
    },
    practice: {
      prompt: "Why does the semicolon in sentence 3 ('Because compact sidewalk soil restricts root growth; engineers recommend structural soil cells under new plazas') violate standard semicolon rules?",
      choices: [
        "The opening unit starting with 'Because' is a dependent clause rather than an independent clause.",
        "The word 'engineers' is a plural subject that requires a colon before its verb.",
        "A semicolon cannot appear in the same paragraph as a conjunctive adverb like 'however'.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each conjunctive adverb or semicolon construction to the exact logical relationship it signals between two independent clauses.",
      pairs: [
        ["'Saplings cost little; however, maintenance budgets are tight.'", "Contrast or qualification between two complete clauses"],
        ["'Permeable pavers absorb runoff; consequently, street flooding declines.'", "Cause-and-effect outcome following from the first clause"],
        ["'Shade cools bus shelters; furthermore, it extends pavement lifespan.'", "Addition of a second supporting point"],
        ["'Hillside avenues average 38 percent canopy; factory blocks average 14 percent.'", "Direct parallel juxtaposition without a transitional adverb"],
      ],
    },
    check: {
      prompt: "A writer joins two findings in a hydrology section: 'Drought stress slowed maple growth in 2024' and 'city foresters shifted future orders toward drought-tolerant bur oaks.' Which sentence punctuates the conjunctive adverb properly?",
      choices: [
        "Drought stress slowed maple growth in 2024, therefore; city foresters shifted future orders toward drought-tolerant bur oaks.",
        "Drought stress slowed maple growth in 2024; therefore, city foresters shifted future orders toward drought-tolerant bur oaks.",
        "Drought stress slowed maple growth in 2024; therefore city foresters shifted future orders toward drought-tolerant bur oaks.",
      ],
      correct: 1,
    },
    reteach:
      "Before placing a semicolon, run the two-door independence test: cover the semicolon and read the left side aloud, then read the right side aloud. If BOTH sides could take a period and stand as complete sentences, a semicolon fits—either alone for tight balance or paired with a conjunctive adverb plus a comma ('; consequently,' or '; nevertheless,'). If either side starts with a subordinator like 'because', 'although', or 'while' and cannot stand alone, swap the semicolon for a comma. Never leave a bare comma between two independent clauses without 'for, and, nor, but, or, yet, so'.",
    transfer: {
      setting: "Economics case study",
      prompt: "Edit this comma splice from a student market report: 'Local roasters faced higher shipping tariffs this quarter, nevertheless, neighborhood café demand remained steady.' Which version uses standard semicolon punctuation?",
      choices: [
        "Local roasters faced higher shipping tariffs this quarter; nevertheless neighborhood café demand remained steady.",
        "Local roasters faced higher shipping tariffs this quarter, nevertheless; neighborhood café demand remained steady.",
        "Local roasters faced higher shipping tariffs this quarter; nevertheless, neighborhood café demand remained steady.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which sentence demonstrates accurate semicolon linkage between closely related independent clauses with no comma splice or fragment error?",
      choices: [
        "The parks department planted four hundred elms last autumn; consequently, summer surface temperatures along Oak Street are projected to dip by three degrees.",
        "Although the parks department planted four hundred elms last autumn; summer surface temperatures along Oak Street are projected to dip by three degrees.",
        "The parks department planted four hundred elms last autumn, consequently, summer surface temperatures along Oak Street are projected to dip by three degrees.",
      ],
      correct: 0,
      rubric: {
        what: "using semicolons alone or with conjunctive adverbs to link closely related independent clauses without comma splices",
        notYet: "Leaves comma splices between complete sentences or inserts semicolons after dependent clauses that cannot stand alone.",
        partly: "Uses a semicolon between two independent clauses but omits the comma after a conjunctive adverb or chooses an mismatched connector.",
        yes: "Links closely related independent clauses accurately with bare semicolons or semicolon-conjunctive-adverb-comma patterns that clarify logic.",
      },
    },
  },

  "ccss.ela.l.9-10.2b": {
    materials: "independent-clause colon gate cards, list-and-quotation framing strips, and a civic history essay draft",
    stimulus:
      "Student History Essay Draft — Documenting the 1963 Local Sit-In Archive\n(1) High school archivists cataloged three primary artifact types from the basement vault: hand-lettered protest signs, diner receipts, and precinct logs. (2) Their research goals included: verifying eyewitness dates, interviewing retired printers, and mapping downtown routes. (3) One 1963 leaflet stated the coalition's objective plainly: 'Equal access to public counters is neither a favor nor a compromise; it is a civic right.' (4) Archivist Elena Ruiz emphasized that: the margins of those leaflets reveal how students debated nonviolent tactics overnight.",
    teach:
      "A colon acts like a directional signpost telling the reader that what follows—a formal list, an appositive explanation, or a quotation—completes the exact promise made before the mark. The core rule for high-school prose is simple: the words BEFORE the colon must form a complete independent clause. Sentences 1 and 3 obey that rule cleanly because 'High school archivists cataloged three primary artifact types from the basement vault' and 'One 1963 leaflet stated the coalition's objective plainly' can each stand alone. Sentences 2 and 4 break the rule by jamming a colon between a verb ('included') or subordinator ('that') and its direct complement.",
    guided: {
      prompt: "Which revision repairs the misplaced colon in sentence 2 ('Their research goals included: verifying eyewitness dates, interviewing retired printers, and mapping downtown routes')?",
      choices: [
        "Their research goals included verifying eyewitness dates, interviewing retired printers, and mapping downtown routes.",
        "Their research goals: included verifying eyewitness dates, interviewing retired printers, and mapping downtown routes.",
        "Their research goals included such tasks as: verifying eyewitness dates, interviewing retired printers, and mapping downtown routes.",
      ],
      correct: 0,
      hint: "Either delete the colon after the verb 'included' or rewrite the lead-in as a complete independent clause before keeping the colon.",
    },
    practice: {
      prompt: "Look at sentence 4 in the archive essay ('Archivist Elena Ruiz emphasized that: the margins of those leaflets reveal how students debated nonviolent tactics overnight'). Which revision uses a colon accurately to introduce her exact point?",
      choices: [
        "Archivist Elena Ruiz emphasized: that the margins of those leaflets reveal how students debated nonviolent tactics overnight.",
        "Archivist Elena Ruiz emphasized one overlooked clue: the margins of those leaflets reveal how students debated nonviolent tactics overnight.",
        "Archivist Elena Ruiz emphasized about: the margins of those leaflets revealing how students debated nonviolent tactics overnight.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each draft sentence by whether its colon usage follows standard conventions or splits a grammatical unit.",
      pairs: [
        ["'The exhibit spotlights two witnesses: a lunch-counter cook and a student editor.'", "Standard colon following an independent clause"],
        ["'The committee reviewed letters from: mayors, clergy, and bus drivers.'", "Misplaced colon directly after a preposition"],
        ["'King's letter answered critics directly: \"Injustice anywhere is a threat to justice everywhere.\"'", "Standard colon introducing a formal quotation"],
        ["'The preservation kit contains: acid-free folders, cotton gloves, and archival tape.'", "Misplaced colon directly after a transitive verb"],
      ],
    },
    check: {
      prompt: "A writer wants to introduce a full-sentence quotation from a 1964 city council transcript using a colon. Which framing sentence meets the independent-clause requirement?",
      choices: [
        "In her floor speech, Councilwoman Brooks argued that: \"Every neighborhood deserves equal library hours regardless of zip code.\"",
        "In her floor speech, Councilwoman Brooks said: \"Every neighborhood deserves equal library hours regardless of zip code.\"",
        "In her floor speech, Councilwoman Brooks framed the vote as a fairness test: \"Every neighborhood deserves equal library hours regardless of zip code.\"",
      ],
      correct: 2,
    },
    reteach:
      "Treat the colon as a gate that only opens after a grammatically complete thought. Cover everything from the colon onward and check whether the words to the left could end with a period. 'The folder held three items' passes, so a colon can announce the list. 'The folder held' or 'The folder included items such as' leaves the reader hanging mid-clause, so delete the colon or add a summary noun ('the following items:') to complete the sentence first. For quotations, use a comma after short dialogue tags like 'wrote,' and reserve the colon for a full-sentence analytical lead-in.",
    transfer: {
      setting: "Biology research abstract",
      prompt: "A student revises an abstract: 'Our watershed survey measured: dissolved nitrates, turbidity, and stream temperature across six stations.' Which version applies colon conventions accurately?",
      choices: [
        "Our watershed survey measured three core indicators across six stations: dissolved nitrates, turbidity, and stream temperature.",
        "Our watershed survey measured across six stations: dissolved nitrates, turbidity, and stream temperature.",
        "Our watershed survey focused on measuring: dissolved nitrates, turbidity, and stream temperature across six stations.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which sentence uses a colon accurately to introduce a formal quotation or appositive list without splitting a verb or preposition from its object?",
      choices: [
        "During the panel, the historian pointed to: three neglected diaries that documented the 1963 voter drive.",
        "The curator summarized the archive's central lesson in one line: \"Ordinary teenagers often leave the clearest record of civic change.\"",
        "The digital archive includes: scanned pamphlets, recorded oral histories, and interactive street maps from 1963.",
      ],
      correct: 1,
      rubric: {
        what: "using a colon after a complete independent clause to introduce a list, explanation, or formal quotation cleanly",
        notYet: "Inserts colons directly after verbs such as 'include' or prepositions such as 'such as', or uses colons where commas belong.",
        partly: "Uses a colon accurately before a simple list but splits a verb phrase when framing a formal quotation.",
        yes: "Precedes every colon with a grammatically complete independent clause that purposefully announces the list, appositive, or quotation.",
      },
    },
  },

  "ccss.ela.l.9-10.2c": {
    materials: "homophone and academic-trap reference matrix (affect/effect, principal/principle, complement/compliment, discrete/discreet), editing markers, and an engineering proposal draft",
    stimulus:
      "Student Engineering Proposal Draft — Solar-Powered Cold Storage for Community Gardens\n(1) Our design follows one guiding principal: keep harvested produce cool without drawing power from the main grid. (2) Insulated cedar panels will compliment the phase-change cooling packs by blocking afternoon radiant heat. (3) Before testing the full prototype, the team will monitor how humidity shifts affect battery efficiency across three discrete chambers. (4) We hope the demonstration will illicit feedback from local growers at the county agricultural site.",
    teach:
      "At the high-school level, spell-checkers catch obvious typos while sailing right past valid English words used in the wrong meaning slot. In the engineering proposal, sentence 1 confuses 'principal' (main or school leader) with 'principle' (a governing rule or scientific law). Sentence 2 uses 'compliment' (flattering praise) where the writer means 'complement' (to complete or enhance as a pair). Sentence 4 confuses 'illicit' (unlawful) with 'elicit' (to draw out a response). Meanwhile, sentence 3 gets two notoriously tricky pairs right: the verb 'affect' (to influence) and the adjective 'discrete' (separate, distinct—unlike 'discreet', meaning tactful or private).",
    guided: {
      prompt: "In sentences 1 and 2 of the cold-storage proposal, which pair of replacements fixes the meaning-changing spelling errors?",
      choices: [
        "Change 'principal' to 'principals' and change 'compliment' to 'complimentary'.",
        "Change 'principal' to 'principle' and change 'compliment' to 'complement'.",
        "Change 'produce' to 'products' and change 'radiant' to 'radient'.",
      ],
      correct: 1,
      hint: "Look for the spelling that means 'a fundamental rule' (ending in -le) and the verb meaning 'to enhance as a matching part' (spelled with an 'e' in the middle).",
    },
    practice: {
      prompt: "Examine sentences 3 and 4 of the proposal. Which correction resolves the word-choice trap in sentence 4 without altering an accurate spelling in sentence 3?",
      choices: [
        "Change 'discrete' in sentence 3 to 'discreet' because the chambers are enclosed.",
        "Change 'affect' in sentence 3 to 'effect' because battery efficiency is an outcome.",
        "Change 'illicit' in sentence 4 to 'elicit' because the team wants to draw out grower feedback.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each commonly confused academic word to the sentence context where its spelling conveys the intended meaning.",
      pairs: [
        ["'cite'", "The report must ___ two peer-reviewed energy studies."],
        ["'site'", "Contractors surveyed the southern ___ for solar exposure."],
        ["'effect'", "Ventilation louvers had a measurable ___ on cabinet temperature."],
        ["'precede'", "Sensor calibration must ___ the seventy-two-hour trial."],
      ],
    },
    check: {
      prompt: "A teammate drafts a budget summary: 'Stationary solar mounts resist high winds, and the principle cost lies in lithium-iron batteries rather than aluminum framing.' Which analysis accurately evaluates the underlined-target spellings ('Stationary' and 'principle')?",
      choices: [
        "'Stationary' is accurate for unmoving mounts, while 'principle' should be changed to 'principal' to mean 'primary'.",
        "'Stationary' should be changed to 'stationery', while 'principle' is accurate for a primary financial cost.",
        "Both 'Stationary' and 'principle' need revision to 'stationery' and 'principled' for technical accuracy.",
      ],
      correct: 0,
    },
    reteach:
      "Spell-checking academic prose requires meaning-first mnemonics for high-frequency traps that software ignores. Link 'principle' to 'rule' (both end in -le), 'principal' to 'main' or 'pal' (a person or primary sum), 'complement' to 'complete' (both take 'e'), 'stationary' to 'stand' (not moving) versus 'stationery' to 'letter' (writing paper), and 'elicit' to 'evoke' (both start with 'e', unlike 'illicit'/'illegal'). For non-homophone academic terms ('accommodate', 'occurrence', 'perseverance'), break the word into prefix, root, and suffix so doubled consonants stay visible.",
    transfer: {
      setting: "Psychology lab reflection",
      prompt: "Spot the spelling trap in this reflection: 'Quiet debriefings kept participant responses discreet, yet the researchers noticed a delayed affect on recall accuracy once lighting dimmed.' Which correction fixes the error?",
      choices: [
        "Replace 'discreet' with 'discrete' because participant identities were kept confidential.",
        "Replace 'affect' with 'effect' because the sentence requires a noun naming a measurable result.",
        "Replace 'yet' with 'because' and spell 'accuracy' as 'acuracy'.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which edited sentence from a science-fair abstract avoids every homophone and academic spelling trap?",
      choices: [
        "Before we precede to field trials, we must accomodate thermal expansion so the sensor array stays stationery.",
        "Before we proceed to field trials, we must accommodate thermal expansion so the sensor array stays stationery.",
        "Before we proceed to field trials, we must accommodate thermal expansion so the sensor array stays stationary.",
      ],
      correct: 2,
      rubric: {
        what: "identifying and correcting meaning-altering homophones and high-frequency academic spelling errors during proofreading",
        notYet: "Relies solely on automated spell-checkers, leaving confused word pairs like 'affect/effect' or 'principle/principal' unchanged.",
        partly: "Fixes obvious misspellings and common homophones but misses subtler academic pairs such as 'elicit/illicit' or 'complement/compliment'.",
        yes: "Detects and corrects both non-standard spellings and context-dependent homophones accurately across complex academic drafts.",
      },
    },
  },

  "ccss.ela.l.9-10.3": {
    materials: "audience-register sliding scale (colloquial / journalistic / formal-analytical), diction-swap cards, and paired cafeteria-composting drafts",
    stimulus:
      "Two Versions of a Student Report on School Cafeteria Composting\nVersion A (Student Podcast Script): \"Look around the lunchroom at 12:45 and you'll spot trays of untouched apples heading straight for the landfill. Last month our Eco-Club weighed one week's scraps—over 420 pounds—and talked the kitchen crew into testing three green sorting bins.\"\nVersion B (Draft Memo to the District Facilities Committee): \"Hey everyone, our lunchroom throws out crazy amounts of food every day, which is super wasteful. We weighed 420 pounds of scraps last month, so you guys should definitely buy commercial compost bins before next semester.\"",
    teach:
      "Language functions differently across settings: an effective high-school writer shifts syntax, vocabulary, and speaker-audience distance without distorting the core facts. Version A works well for a peer-hosted podcast because conversational second-person ('you'll spot'), contractions, and concrete imagery invite classmates into a familiar scene. Version B misfires because its informal greeting ('Hey everyone'), hyperbolic modifiers ('crazy amounts', 'super wasteful'), and directive slang ('you guys should definitely') clash with the expectations of a district facilities committee evaluating capital spending. Matching register to setting builds credibility while preserving the exact quantitative finding—420 pounds of weekly food waste.",
    guided: {
      prompt: "Which revision transforms Version B into language suited for a formal memo to the District Facilities Committee while retaining the 420-pound finding?",
      choices: [
        "Dear committee folks, our cafeteria tosses out 420 pounds of scraps weekly, which is honestly shocking and calls for commercial bins soon.",
        "To the District Facilities Committee: You really need to see the 420 pounds of food trash our lunchroom makes every single week before voting.",
        "To the District Facilities Committee: A one-week waste audit recorded 420 pounds of compostable cafeteria scraps; we request funding for three commercial sorting stations next semester.",
      ],
      correct: 2,
      hint: "Replace casual greetings, second-person lecturing, and exaggerated adjectives with measured third-person phrasing and a clear institutional request.",
    },
    practice: {
      prompt: "Why are contractions and direct address ('you'll spot') effective in Version A even though they would weaken a formal facilities proposal?",
      choices: [
        "A spoken peer podcast aims for immediate conversational engagement with listeners who share the lunchroom setting.",
        "Podcast scripts do not need accurate data, so informal wording replaces weighed evidence.",
        "Contractions are grammatically required whenever a sentence mentions a specific time of day.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each phrasing of the same sustainability finding to the real-world communication context it fits best.",
      pairs: [
        ["'Audits revealed a 34% diversion rate during the four-week pilot period.'", "Board of Education budget briefing"],
        ["'Slide fruit peels into the green bin—not the gray trash—before stacking your tray.'", "Cafeteria wall signage for students"],
        ["'Wait until you hear how much compost our lunch line generated before Thanksgiving break.'", "School radio or podcast opener"],
        ["'I coordinated daily scrap-weight logs and trained twelve student volunteers.'", "Summer environmental internship resume"],
      ],
    },
    check: {
      prompt: "A ninth-grader adapts the formal committee memo into a one-sentence announcement for morning homeroom slides. Which revision adjusts tone and syntax effectively for that audience without losing accuracy?",
      choices: [
        "Pursuant to the municipal waste audit, all students shall deposit organic matter exceeding zero grams into designated green receptacles.",
        "After our club weighed 420 pounds of lunch scraps in one week, new green compost bins are opening by the tray return this Monday.",
        "Nobody likes trashy cafeterias, so stop throwing apples away and respect the planet starting right now.",
      ],
      correct: 1,
    },
    reteach:
      "Before revising for context, diagnose three levers of register: distance (first/second person versus institutional third person), diction (everyday idioms versus precise domain terms), and sentence rhythm (short spoken beats versus compact analytical clauses). Never assume 'formal' means bloated or stiff—jargon like 'pursuant to' confuses peers just as slang like 'super wasteful' undermines a grant board. Ask two questions: who holds decision power here, and what tone lets them act on my information with minimal friction?",
    transfer: {
      setting: "Local clinic volunteer email",
      prompt: "A student emailing a clinic volunteer coordinator drafted: 'Yo Ms. Alvarez, I wanna shadow the physical therapists on Tuesdays if you have space, lmk asap!' Which revision calibrates the language cleanly for a professional workplace email?",
      choices: [
        "Hi Ms. Alvarez, I'm super stoked about physical therapy and would totally love to hang out at the clinic on Tuesdays whenever works!",
        "To Whom It May Concern: Pursuant to my career objectives, Tuesday observation privileges are hereby solicited immediately.",
        "Dear Ms. Alvarez, I am a ninth-grade student interested in physical therapy; would your clinic have openings for a Tuesday afternoon volunteer this spring?",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which pairing demonstrates deliberate, effective style adaptation of the same core message across two distinct settings?",
      choices: [
        "Science symposium poster: 'Thermal imaging showed a 9°F cooling drop beneath shade sails.' / Family newsletter blurb: 'New courtyard shade sails lowered midday bench temperatures by nine degrees.'",
        "Science symposium poster: 'Courtyard shade sails are awesome because benches stayed way cooler.' / Family newsletter blurb: 'Thermal imaging quantified a nine-degree reduction in surface irradiance.'",
        "Science symposium poster: 'Shade sails cooled benches.' / Family newsletter blurb: 'Shade sails cooled benches.'",
      ],
      correct: 0,
      rubric: {
        what: "adapting diction, syntax, and register deliberately to match audience, venue, and communicative purpose without distorting meaning",
        notYet: "Uses the same casual or overly stiff register regardless of audience, introducing slang into formal proposals or heavy jargon into peer notices.",
        partly: "Adjusts greeting and obvious slang for the target setting while keeping several mismatched verbs or tone shifts.",
        yes: "Calibrates vocabulary, sentence structure, and speaker-audience distance purposefully so every message fits its exact context.",
      },
    },
  },

  "ccss.ela.l.9-10.3a": {
    materials: "supplied MLA 9th-edition and APA 7th-edition mini-guides, citation markup cards, and a student humanities draft",
    stimulus:
      "Supplied Style-Manual Excerpt — MLA (Humanities) vs. APA (Social Sciences)\n• MLA In-Text: Author's last name and page number with no comma and no 'p.' → (Delgado 84). Titles of books/journals are italicized; short articles/poems take quotation marks; use Title Case.\n• APA In-Text: Author's last name and publication year separated by a comma; add 'p.' for direct quotes → (Delgado, 2023, p. 84). In References, book and article titles use sentence case (capitalize first word, first word after colon, and proper nouns).\n\nStudent Literature Paper Draft (Assigned Style: MLA)\n(1) In her essay Designing Civic Plazas, architect Sonia Delgado argues that shaded seating doubles afternoon foot traffic (Delgado, 2023, p. 84). (2) Her book, \"Streets That Gather,\" expands this point by comparing plazas in Oaxaca and Portland (p. 112).",
    teach:
      "Academic and professional outlets publish style manuals—such as MLA for literature, APA for psychology and social sciences, and Chicago/Turabian for history—so readers can trace sources and verify genre distinctions instantaneously. Conforming to a supplied manual means following its exact rules rather than blending habits from different classes. In the MLA literature draft above, sentence 1 borrows an APA year-and-page citation and forgets quotation marks around the essay title 'Designing Civic Plazas'. Sentence 2 reverses title formatting by placing a full-length book in quotation marks instead of italics and omits the author's surname—or repeats 'p.'—inside an MLA parenthetical citation.",
    guided: {
      prompt: "Using the supplied MLA guidelines above, which revision brings sentence 1 of the literature paper into full compliance?",
      choices: [
        "In her essay \"Designing Civic Plazas,\" architect Sonia Delgado argues that shaded seating doubles afternoon foot traffic (84).",
        "In her essay Designing Civic Plazas, architect Sonia Delgado argues that shaded seating doubles afternoon foot traffic (Delgado, 84).",
        "In her essay \"Designing civic plazas,\" architect Sonia Delgado argues that shaded seating doubles afternoon foot traffic (Delgado, 2023).",
      ],
      correct: 0,
      hint: "Under MLA rules, short essay titles take quotation marks in Title Case, and when the author's name already appears in the sentence, only the bare page number belongs inside parentheses.",
    },
    practice: {
      prompt: "Apply the supplied MLA rules to sentence 2 ('Her book, \"Streets That Gather,\" expands this point by comparing plazas in Oaxaca and Portland (p. 112)'). Which edit fixes both style violations?",
      choices: [
        "Change the book title to sentence case ('Streets that gather') and add the publication year after '112'.",
        "Italicize the book title (*Streets That Gather*) and replace '(p. 112)' with '(112)'.",
        "Keep quotation marks around the book title and change '(p. 112)' to '(Delgado, p. 112)'.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each formatted citation or title detail to the style manual rule it obeys from the supplied reference sheet.",
      pairs: [
        ["(Delgado 84) following a paraphrase without naming the author in prose", "MLA in-text citation format"],
        ["(Delgado, 2023, p. 84) following a direct quotation", "APA in-text citation format"],
        ["*Streets that gather: Urban seating in Oaxaca and Portland* (reference list)", "APA sentence-case book title"],
        ["\"Designing Civic Plazas\" inside a literature essay body", "MLA quotation marks and Title Case for a short essay"],
      ],
    },
    check: {
      prompt: "A psychology student prepares an APA 7th-edition Reference entry for Sonia Delgado's 2023 book *Streets That Gather: Urban Seating in Oaxaca and Portland* published by Civic Press. Which reference entry conforms to the supplied APA formatting and sentence-case rules?",
      choices: [
        "Delgado, Sonia. *Streets That Gather: Urban Seating in Oaxaca and Portland*. Civic Press, 2023.",
        "Delgado, S. (2023). \"Streets that gather: urban seating in Oaxaca and Portland.\" Civic Press.",
        "Delgado, S. (2023). *Streets that gather: Urban seating in Oaxaca and Portland*. Civic Press.",
      ],
      correct: 2,
    },
    reteach:
      "Never memorize style rules in a blur—consult the supplied manual line by line like a blueprint. Check three high-visibility slots in order: first, container formatting (italicize standalone works like books and journals; quote shorter works inside containers like articles, essays, and poems); second, capitalization rule (Title Case for MLA prose and Works Cited versus sentence case for APA reference titles, preserving proper nouns and the first word after a colon); third, parenthetical citation syntax (no comma or 'p.' in MLA; author, year, and 'p.' for quotes in APA).",
    transfer: {
      setting: "School journalism style check",
      prompt: "A school newspaper's supplied AP-style excerpt states: 'Spell out numbers one through nine; use numerals for 10 and above, and abbreviate months longer than five letters when paired with a specific date (Oct. 14).' Which lead obeys that house style?",
      choices: [
        "On Oct. 14, eight robotics captains briefed 14 middle-school visitors in the engineering wing.",
        "On October 14, 8 robotics captains briefed fourteen middle-school visitors in the engineering wing.",
        "On Oct. 14, 8 robotics captains briefed 14 middle-school visitors in the engineering wing.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An environmental sociology essay follows the supplied APA rules. Which sentence formats both the source reference and parenthetical citation according to APA conventions?",
      choices: [
        "Researchers recorded a 22% rise in evening park visits after lighting upgrades (Kwon 51).",
        "Researchers recorded a 22% rise in evening park visits after lighting upgrades (Kwon, 2024).",
        "Researchers recorded a 22% rise in evening park visits after lighting upgrades (Kwon, p. 51).",
      ],
      correct: 1,
      rubric: {
        what: "editing citations, titles, and mechanical conventions accurately to conform to a supplied disciplinary style manual",
        notYet: "Mixes conventions from different style guides or omits required punctuation, italics, or quotation marks on source titles.",
        partly: "Applies most guidelines from the supplied manual accurately while missing one convention such as sentence-case subtitles or 'p.' omission.",
        yes: "Conforms consistently to every rule in the supplied discipline-specific style guide across body text, citations, and reference entries.",
      },
    },
  },

  // =========================================================================
  // WRITING ROUTINE & ARGUMENTATIVE WRITING (6 skills: W.9-10.10, W.9-10.1a–e)
  // =========================================================================

  "ccss.ela.w.9-10.10": {
    materials: "two-scale workflow planner (Extended Multi-Week vs. Single-Session), milestone tracker cards, and a Grade 9 semester writing log",
    stimulus:
      "Grade 9 Semester Writing Schedule — Three Upcoming Assignments\n• Assignment 1 (3 Weeks): 1,500-word historical research essay comparing two regional labor strikes, requiring primary-source synthesis, peer review, and two full revisions.\n• Assignment 2 (3 Days): 500-word science-class policy memo weighing wetland restoration options for an engineering panel.\n• Assignment 3 (1 Class Period): 250-word analytical paragraph examining a turning point in an assigned short story.\nStudent's Current Habit: Uses the exact same routine for every assignment—drafting continuously from start to finish on the final evening without pausing for outline checks, source verification, or structural revision.",
    teach:
      "Writing routinely across high school requires matching your process to the scope, time frame, and disciplinary demands of each task rather than repeating one rigid habit. An extended three-week research essay needs spaced milestones—inquiry framing, source vetting, an architectural outline, a discovery draft, a cooling-off period, and targeted global revision before line editing. A three-day memo compresses research and drafting so day two stays open for audience-focused tightening, while a single-session literary paragraph benefits from five deliberate minutes of claim-and-quote selection before drafting and a calm final clarity pass. Treating all three tasks as a single late-night sprint strips extended pieces of the reflection they need to mature.",
    guided: {
      prompt: "Based on the semester writing schedule, which routine adjustment best serves Assignment 1 (the three-week historical research essay)?",
      choices: [
        "Draft all 1,500 words in one sitting during week one, then skip research checks so the essay stays spontaneous.",
        "Divide the three weeks into staged milestones—source gathering, thesis and outline review, full draft, cooling-off reflection, and separate structural and copyediting passes.",
        "Apply the single-period literary paragraph outline to all 1,500 words so every assignment follows identical steps.",
      ],
      correct: 1,
      hint: "Extended research projects need deliberate breathing room between inquiry, drafting, structural revision, and final proofreading.",
    },
    practice: {
      prompt: "For Assignment 3 (a single-period 250-word literary analysis paragraph), which writing workflow uses the shorter session most effectively?",
      choices: [
        "Spend half the period formatting a formal bibliography and composing an elaborate three-paragraph introduction.",
        "Begin writing immediately from the first sentence without choosing textual quotations or checking the prompt.",
        "Take a few calm minutes to select a focused claim and two exact lines from the story, draft cleanly, and reserve final minutes to check reasoning and clarity.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each stage of a flexible high-school writing routine with the time frame and writing purpose it fits most effectively.",
      pairs: [
        ["Maintaining an annotated research log and testing thesis revisions after peer feedback", "Extended multi-week research synthesis"],
        ["Sketching a three-box claim-evidence-warrant plan before drafting in one class period", "Short single-session analytical response"],
        ["Reviewing stakeholder data on day one, drafting on day two, and trimming jargon on day three", "Mid-length multi-day workplace or policy memo"],
        ["Keeping a weekly writer's notebook of questions, observations, and draft leads", "Ongoing cross-disciplinary writing practice"],
      ],
    },
    check: {
      prompt: "Why does building a brief pause—even twenty-four hours—between drafting and revising strengthen Assignment 2 (the three-day wetland policy memo)?",
      choices: [
        "Stepping away lets the writer return with fresh distance, making missing logic links and audience gaps easier to notice than they were during drafting.",
        "Stepping away guarantees the writer will memorize every technical wetland term without needing to check any reference notes.",
        "Stepping away removes the need to verify whether the memo addresses the engineering panel's evaluation criteria.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a flexible writing routine as adjusting shutter speed on a camera: different tasks call for different exposures. For extended assignments (weeks), map backward from the submission date so source checks, drafting, peer critique, and two distinct revision rounds never collide on the last evening. For multi-day drafts, protect at least one overnight reset before revising. For single-session responses, anchor yourself with a three-line micro-plan (claim, key evidence, closing point) before writing prose, then reread calmly for coherence rather than treating drafting and editing as a panicked blur.",
    transfer: {
      setting: "Dual-enrollment syllabus planning",
      prompt: "A tenth-grader enrolled in an introductory psychology seminar has both a weekly 300-word reading response and a month-long literature review on sleep research. How should the student structure their semester routine?",
      choices: [
        "Wait until the third week to start the literature review so it uses the same single-evening workflow as the weekly reading responses.",
        "Reserve a recurring weekday slot for concise reading responses while scheduling weekly research, synthesis-matrix, drafting, and revision milestones for the literature review.",
        "Write only the literature review all month and submit unplanned notes for the weekly reading responses.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which reflection demonstrates mature control of a flexible writing routine across extended and shorter assignments?",
      choices: [
        "I use one strict checklist for every writing assignment regardless of whether I have one period or four weeks, because consistency prevents adjustments.",
        "I treat extended papers as long single-sitting drafts so my voice never changes from paragraph one to the conclusion.",
        "I match my planning and revision cycles to each task's length and discipline—using micro-outlines for single-period analyses while scheduling research, feedback, and structural rewrites across multi-week projects.",
      ],
      correct: 2,
      rubric: {
        what: "planning and adapting a sustainable writing routine across extended and shorter time frames for diverse disciplines and audiences",
        notYet: "Approaches both single-session tasks and multi-week projects with one last-minute drafting pass and leaves no room for revision.",
        partly: "Plans milestones for longer essays or outlines shorter responses inconsistently, often collapsing drafting and final editing into one session.",
        yes: "Calibrates planning, research, drafting, reflection, and revision stages purposefully to fit both extended multi-week projects and shorter tasks.",
      },
    },
  },

  "ccss.ela.w.9-10.1a": {
    materials: "claim-vs-counterclaim T-chart, argument-architecture flow cards, and a high-school curriculum op-ed draft",
    stimulus:
      "Argument Introduction Draft — Expanding Dual-Enrollment Pathways Alongside AP Courses\n(1) High schools offer many different advanced classes, and students have strong opinions about which programs are best. (2) Advanced Placement courses are popular nationwide. (3) Some administrators argue that expanding AP sections is the cleanest way to maintain uniform grading standards across every district campus. (4) While uniform AP exams do offer standardized benchmarks for selective four-year admissions, our district should allocate at least half of its next advanced-academics expansion budget to tuition-free dual-enrollment partnerships with the community college—a model that awards guaranteed transfer credit, serves career-technical majors, and raises completion rates for first-generation scholars.",
    teach:
      "A high-school argument earns a reader's trust in the opening paragraph by mapping the exact disagreement before laying out proof. Notice how sentences 1 and 2 stall on vague throat-clearing ('many different advanced classes'), whereas sentences 3 and 4 execute W.9-10.1a crisply. Sentence 3 articulates a serious opposing view (administrators valuing standardized AP benchmarks), and sentence 4 introduces a precise, qualified claim ('allocate at least half of its next advanced-academics expansion budget to tuition-free dual-enrollment partnerships') that clearly distinguishes itself from that alternative while previewing three organized pillars: guaranteed credit, career-technical reach, and first-generation completion.",
    guided: {
      prompt: "Why do sentences 3 and 4 provide a stronger argumentative foundation than sentences 1 and 2?",
      choices: [
        "Sentences 3 and 4 avoid mentioning any rival perspective so the audience cannot question the author's preferred program.",
        "Sentences 3 and 4 replace specific budget recommendations with broad generalizations that every reader already agrees with.",
        "Sentences 3 and 4 explicitly distinguish a precise, qualified claim from a credible opposing claim and forecast the essay's supporting reasons.",
      ],
      correct: 2,
      hint: "Look for which sentences name the real point of disagreement, narrow the claim to a concrete policy action, and signal the essay's organizational map.",
    },
    practice: {
      prompt: "Suppose a writer wants to organize the body paragraphs directly from the roadmap inside sentence 4. Which sequence creates the clearest relationship among claim, counterclaims, reasons, and evidence?",
      choices: [
        "Section 1: Guaranteed transfer credit vs. single-exam risk; Section 2: Career-technical and first-generation completion data; Section 3: Addressing the AP grading-uniformity counterclaim with joint faculty syllabi.",
        "Section 1: A personal anecdote about homework stress; Section 2: Unrelated history of college tuition since 1950; Section 3: Repeating sentence 1 as a conclusion.",
        "Section 1: Listing every AP subject offered statewide; Section 2: Copying community college course numbers without linking them to the budget claim.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each opening sentence from a student argument portfolio by its exact role in mapping a disagreement.",
      pairs: [
        ["'Districts should pilot dual-enrollment cohorts in health sciences before adding new AP electives.'", "Precise, arguable policy claim"],
        ["'Proponents of AP-only expansion contend that national scoring rubrics protect rigor across schools.'", "Alternate or opposing claim clearly acknowledged"],
        ["'Dual-enrollment credit transfers reliably, lowers textbook debt, and retains career-bound juniors.'", "Organizational preview of supporting reasons"],
        ["'High school students take challenging courses to prepare for life after graduation.'", "Uncontroversial background statement, not a claim"],
      ],
    },
    check: {
      prompt: "A classmate submits this thesis for an essay on municipal youth curfews: 'Youth curfews are a controversial topic that has both good and bad points for teenagers and shop owners.' Which revision turns it into a precise claim distinguished from an opposing view?",
      choices: [
        "Youth curfews affect teenagers, store owners, and families in many complicated ways that neighborhood leaders should discuss carefully during upcoming city meetings.",
        "Although supporters contend that 10:00 p.m. curfews deter vandalism, cities should fund evening youth centers instead because curfews rarely lower crime while penalizing teen workers.",
        "Nobody wants downtown vandalism near local storefronts, so cities should trust teenagers to decide their own evening schedules without passing municipal ordinances at all.",
      ],
      correct: 1,
    },
    reteach:
      "Test every argumentative claim against three high-school criteria: precision, contestability, and architecture. First, trim throat-clearing ('There are many views on...') and sharpen the claim so a reader knows WHO should act, WHAT exact choice you defend, and HOW FAR your claim extends (avoiding 'all' or 'never' absolutes). Second, frame the opposing claim fairly—often using a 'While [opposing reasoning]...' clause—so readers immediately see where the two sides diverge. Third, arrange your body sections so every reason, piece of evidence, and counterclaim rebuttal follows the logical path your opening promised.",
    transfer: {
      setting: "School board public testimony",
      prompt: "A sophomore preparing three-minute testimony on phone-storage pouches wants to map the disagreement upfront. Which opening establishes a precise claim distinct from an opposing claim?",
      choices: [
        "Cell phones have become very common in high schools nationwide, and teachers, parents, and students hold strong differing opinions about how campuses should regulate them.",
        "Cell phones should never be carried by any teenager anywhere on public school grounds because digital screens distract learners and damage modern education completely.",
        "While families worry locked bags could delay emergency contact, our high school should adopt classroom caddies rather than building-wide pouches so lessons stay focused while hallway access remains.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which thesis and organizational plan best executes a nuanced Grades 9–10 argumentative opening?",
      choices: [
        "Claim: 'Although critics warn that weighted service-learning credits could crowd out lab electives, high schools should integrate a 40-hour civic project into senior government rather than adding a separate course.' Plan: (1) Curricular integration evidence, (2) Civic-retention outcomes, (3) Addressing elective-schedule limits with embedded hours.",
        "Claim: 'Community service is rewarding and helps local neighborhoods thrive.' Plan: (1) List five local charities, (2) Describe one volunteer Saturday, (3) Urge everyone to volunteer more.",
        "Claim: 'Schools must abolish traditional government classes immediately because volunteer work teaches everything students need.' Plan: (1) Criticize textbooks harshly, (2) Skip any mention of scheduling concerns.",
      ],
      correct: 0,
      rubric: {
        what: "introducing a precise, arguable claim distinguished from credible opposing claims and organizing reasons, counterclaims, and evidence coherently",
        notYet: "States a broad topic or uncontroversial fact without taking a precise position or identifying how an opposing claim differs.",
        partly: "States a clear position and hints at an opposing view, yet leaves the claim overly broad or disconnects body sections from the opening map.",
        yes: "Introduces a qualified, precise claim contrasted cleanly against a serious opposing view and structures reasons, counterclaims, and evidence along a transparent roadmap.",
      },
    },
  },

  "ccss.ela.w.9-10.1b": {
    materials: "two-sided evidence ledger (Strengths / Limitations), audience-concerns card deck, and a city planning hearing draft",
    stimulus:
      "Public Hearing Argument Draft — Protected Bike and Bus Lanes on Main Street\nClaim: The city should repurpose one curb parking lane along six blocks of Main Street into a protected transit-and-bike corridor.\nBody Excerpt:\n(1) Transit logs show that Route 5 buses lose an average of eleven minutes each afternoon stuck behind double-parked delivery vans along Main Street, delaying 1,400 daily commuters. (2) However, Main Street storefront owners raise a legitimate concern: removing 48 curbside meters could deter quick-stop errands and make access harder for shoppers with limited mobility, especially in winter. (3) A 2023 retail survey in four peer cities found that block-level foot traffic rose 12 percent within a year of adding protected lanes, though hardware and dry-cleaning shops initially reported a 6 percent dip in brief curbside pickups during the first quarter. (4) Pairing the new corridor with dedicated five-minute loading zones and accessible drop-off bays on each cross street addresses that real limitation without sacrificing reliable bus service for 1,400 riders.",
    teach:
      "Fair high-school argumentation refuses to knock down weak caricatures—it tests BOTH the claim and the strongest counterclaim against real evidence. In the Main Street draft, sentence 1 supplies concrete commuter data for the claim, while sentence 2 articulates the merchants' genuine concern for brief-errand and mobility-limited shoppers. Sentence 3 models rare intellectual honesty: it cites peer-city evidence showing a 12 percent rise in foot traffic AND openly notes a limitation—a 6 percent first-quarter dip for quick-pickup shops. By acknowledging what the opposing side gets right before proposing cross-street loading bays in sentence 4, the writer wins credibility with skeptical merchants and council members alike.",
    guided: {
      prompt: "How does sentence 3 ('A 2023 retail survey in four peer cities found that block-level foot traffic rose 12 percent... though hardware and dry-cleaning shops initially reported a 6 percent dip...') strengthen the writer's argument?",
      choices: [
        "It supplies empirical evidence while candidly weighing both a strength and an initial limitation, preparing the ground for a targeted mitigation.",
        "It disproves the writer's own claim so the city council will reject protected transit lanes entirely.",
        "It dismisses storefront owners as uninformed about modern transportation data.",
      ],
      correct: 0,
      hint: "Notice how naming a real first-quarter limitation builds trust with skeptical readers and sets up sentence 4's practical loading-zone compromise.",
    },
    practice: {
      prompt: "Imagine the hearing audience consists mostly of downtown business owners and disability-access advocates. Which additional piece of evidence would best anticipate their specific knowledge and concerns?",
      choices: [
        "A general quote praising the cardiovascular benefits of weekend cycling on rural mountain trails.",
        "A block-by-block map showing how cross-street accessible drop-off stalls keep curb-to-door distances under 80 feet while preserving delivery windows.",
        "A list of European capitals that banned private automobiles in their historic pedestrian squares.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each sentence a writer might add to the Main Street hearing draft by how it treats evidence and opposing perspectives.",
      pairs: [
        ["'Merchants worry about quick-pickup customers, a pattern confirmed by a 6% first-quarter drop in peer cities.'", "Fair counterclaim backed by credible evidence"],
        ["'Critics of bike lanes simply hate progress and refuse to look past their own parking spots.'", "Dismissive straw-man caricature without evidence"],
        ["'While cross-street bays preserve mobility access, they require active curb enforcement to stay clear.'", "Honest acknowledgment of a solution's limitation"],
        ["'Commuter surveys show 68% of Route 5 riders work hourly shifts where eleven-minute delays trigger pay penalties.'", "Audience-relevant evidence supporting the main claim"],
      ],
    },
    check: {
      prompt: "A classmate writes a draft arguing for year-round school calendars and includes this counterclaim: 'Some people say they like summer break because kids want to watch cartoons all day, which is clearly lazy.' Which revision develops the counterclaim fairly with evidence and anticipates parent concerns?",
      choices: [
        "Opponents only want long summers so students can avoid challenging academic work, sleep late every morning, and skip math practice for three full months.",
        "Although summer break is a long-standing school tradition, nearly everyone agrees that students forget essential algebra and reading habits between June and August.",
        "Parents and local employers rightly note that staggered three-week breaks complicate sibling childcare and trim teen summer earnings unless districts fund intersession camps.",
      ],
      correct: 2,
    },
    reteach:
      "Before finalizing an argumentative body section, run the 'strongest opponent' test: ask whether a thoughtful person on the opposite side would recognize their own best evidence in your counterclaim paragraph. Supply at least one concrete fact, statistic, or documented concern for the counterclaim—never reduce opponents to silly motives. Then evaluate BOTH sides' boundaries: state what your evidence proves well AND where its scope is limited (for example, short-term transition costs or local exceptions), showing the exact audience whose concerns you anticipated.",
    transfer: {
      setting: "State youth legislative brief",
      prompt: "Writing to rural and suburban lawmakers about expanding broadband subsidies via municipal fiber networks, a student wants to evaluate both sides fairly. Which passage balances strengths, limitations, and audience concerns?",
      choices: [
        "Municipal fiber cut household bills by 18% in three surveyed counties, yet private carriers rightly warn that upfront trenching debt can strain small towns with sparse tax bases unless state matching grants cap local bond risk.",
        "Municipal fiber is flawless everywhere, and private telecom companies oppose it purely because executives ignore rural families.",
        "Rural families use the internet for homework and telehealth, so lawmakers should read several telecom reports before deciding.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which body paragraph best demonstrates fair development of both claim and counterclaim, weighing strengths and limitations for a knowledgeable audience?",
      choices: [
        "Open-book unit exams lower test anxiety and mirror authentic workplace research where analysts consult references daily. Critics who prefer closed-book tests are merely clinging to outdated memorization drills that modern employers no longer value.",
        "Open-book exams cut panic-driven errors by 21% in a 2024 pilot and reward synthesis; however, cognitive studies caution that without brief recall quizzes beforehand, students waste exam time hunting definitions rather than analyzing complex problems.",
        "Open-book exams have both practical benefits and realistic drawbacks for high school classes. Many teenagers appreciate having reference notes available during assessments, while many teachers prefer traditional closed-book tests because they are simpler to proctor.",
      ],
      correct: 1,
      rubric: {
        what: "developing claims and counterclaims fairly with evidence while weighing strengths, limitations, and audience concerns",
        notYet: "Omits counterclaims altogether or dismisses opposing views with stereotypes rather than concrete evidence.",
        partly: "Acknowledges a credible counterclaim with minimal support but overlooks either the limitations of the main claim or the audience's primary concerns.",
        yes: "Develops both claim and counterclaim fairly using grounded evidence, candidly weighs strengths and limitations of both, and addresses audience concerns directly.",
      },
    },
  },

  "ccss.ela.w.9-10.1c": {
    materials: "logical-connector bridge cards (Concession / Rebuttal / Warrant / Addition), cohesion highlighters, and a media-literacy argument draft",
    stimulus:
      "Argument Draft — Requiring a Civic Media-Literacy Semester Before Graduation\n(1) High school students encounter hundreds of unverified news clips each week, yet few curricula teach lateral reading—the habit of checking an unfamiliar source across independent outlets before trusting its headline. (2) A Stanford Civic Online Reasoning study found that 82 percent of surveyed teenagers struggled to distinguish sponsored ads from reported articles. (3) ___ that gap affects how young voters weigh local ballot measures, embedding one media-literacy semester in sophomore social studies is a civic necessity rather than an optional elective. (4) ___ critics contend that adding a required module will squeeze out U.S. history content, teachers can fold lateral-reading labs directly into existing primary-source units without dropping a single historical era.",
    teach:
      "Cohesion in a high-school argument is not cosmetic polish—it exposes the logical wiring between claim, reason, evidence, and counterclaim. Generic signposts like 'First', 'Next', and 'Also' tell the reader sequence without explaining *logic*. In the media-literacy draft, sentence 1 pairs contrasting facts with 'yet', sentence 2 supplies empirical evidence (82 percent struggling to spot sponsored ads), and sentence 3 needs a causal clause ('Because that gap affects...') to bind that evidence directly to the policy claim. Sentence 4 needs a concessive subordinator ('Although critics contend...') so the reader immediately recognizes an objection before encountering the rebuttal in the main clause.",
    guided: {
      prompt: "Which pair of linking words or clauses fills the blanks in sentences 3 and 4 so the reader can trace the exact logic from evidence to claim and from counterclaim to rebuttal?",
      choices: [
        "Sentence 3: 'Similarly,' / Sentence 4: 'Furthermore,'",
        "Sentence 3: 'Because' / Sentence 4: 'Although'",
        "Sentence 3: 'Meanwhile,' / Sentence 4: 'Therefore,'",
      ],
      correct: 1,
      hint: "Sentence 3 shows why the 82% finding justifies the requirement (cause-to-claim), while sentence 4 introduces a rival concern before answering it (concession-to-rebuttal).",
    },
    practice: {
      prompt: "A writer wants to bridge the end of this paragraph into the next major section, which evaluates school-district training costs. Which section-opening transition creates true conceptual cohesion instead of mechanical numbering?",
      choices: [
        "Secondly, let us now move on to discuss the separate topic of teacher professional-development budgets across high schools.",
        "In addition, annual funding is another important financial matter that public school districts have to pay for every year.",
        "Folding verification labs into history units solves the scheduling squeeze, yet sustaining them raises a second question: funding teacher training.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each linking phrase or clause from an argumentative essay to the logical relationship it makes visible.",
      pairs: [
        ["'This 82% error rate underscores why...' (linking data to claim)", "Warrant showing how evidence supports a reason"],
        ["'Granted, district budgets are tight; nevertheless,...'", "Concession followed by a direct rebuttal"],
        ["'Beyond classroom quizzes, lateral reading also equips...'", "Expansion linking one major section to a broader implication"],
        ["'Unlike checklist drills that inspect a single webpage in isolation,...'", "Contrast sharpening a claim against an inferior alternative"],
      ],
    },
    check: {
      prompt: "Read these two sentences from a student draft: 'Fact-checking checklists often ask students to judge a site by its domain extension like .org. Anyone can purchase a .org address for under fifteen dollars.' Which combined revision clarifies the exact argumentative relationship between those two facts?",
      choices: [
        "Although checklist handouts often instruct students to trust .org domains, that rule misleads readers because any group can register a .org address for under fifteen dollars.",
        "Checklist handouts instruct students to judge sites by .org extensions, and also anyone can purchase a .org address for under fifteen dollars.",
        "Checklist handouts instruct students to judge sites by .org extensions; therefore, anyone can purchase a .org address for under fifteen dollars.",
      ],
      correct: 0,
    },
    reteach:
      "Audit cohesion by writing the logical job of every paragraph and sentence in the margin: CLAIM, REASON, EVIDENCE, WARRANT, COUNTERCLAIM, or REBUTTAL. Whenever two adjacent labels shift—say, from EVIDENCE to CLAIM, or from COUNTERCLAIM to REBUTTAL—inspect the seam between them. Replace vague additive words ('Also', 'And', 'Another thing') with precision connectors: causal clauses ('Because this trend persists...', 'Consequently...') to link proof to claims, and concessive structures ('While proponents rightly observe...', 'Yet that objection overlooks...') to pivot cleanly across opposing perspectives.",
    transfer: {
      setting: "Environmental policy op-ed",
      prompt: "A student links a watershed pollution statistic to a counterclaim about farm compliance costs: 'Nitrate runoff tripled after autumn storms. Small family farms cannot afford costly sensor grids overnight.' Which linking clause connects both major sections most cohesively?",
      choices: [
        "First, nitrate runoff tripled after autumn storms, and next, small family farms cannot afford costly sensor grids overnight.",
        "Even though tripled autumn nitrate levels make runoff monitoring urgent, mandating immediate sensor grids would strain small family farms unless state cooperatives share equipment costs.",
        "Nitrate runoff tripled after autumn storms; similarly, small family farms cannot afford costly sensor grids overnight.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short excerpt most clearly signals the relationships among evidence, claim, counterclaim, and rebuttal using varied cohesive clauses?",
      choices: [
        "Lateral-reading students verified bias three times more reliably. Also, schools should teach lateral reading. Next, some teachers worry about time. Furthermore, history classes already analyze primary sources.",
        "Lateral-reading students verified bias three times more reliably; however, schools should teach lateral reading, because some teachers worry about time, therefore history classes already analyze primary sources.",
        "Because students trained in lateral reading verified site credibility three times more reliably than peers using static checklists, districts have strong proof for updating media curricula. While curriculum directors legitimately worry about instructional minutes, embedding verification labs inside existing history units avoids displacing core content.",
      ],
      correct: 2,
      rubric: {
        what: "using varied words, phrases, and clauses to link major sections and clarify relationships among claims, reasons, evidence, and counterclaims",
        notYet: "Relies on bare sequence markers ('First', 'Also') or drops evidence and counterclaims side by side without signaling how they connect.",
        partly: "Uses basic transitions between sentences yet leaves major section shifts or counterclaim pivots abrupt or logically imprecise.",
        yes: "Deploys varied transitional clauses and backward-forward bridges that make every logical shift—warrant, concession, rebuttal, and section transition—unmistakable.",
      },
    },
  },

  "ccss.ela.w.9-10.1d": {
    materials: "tone-calibration strips (Loaded vs. Measured), discipline-norm checklist, and an attendance-software policy draft",
    stimulus:
      "Policy Argument Draft — Evaluating Algorithmic Attendance-Tracking Software\n(1) School districts obsessed with shiny tech gadgets have blindly handed student attendance data over to creepy algorithmic software companies. (2) These platforms flag students as 'chronic truancy risks' based on automated zip-code and tardy patterns. (3) Obviously, anyone with common sense can see that letting clueless code judge real teenagers is totally irresponsible and guaranteed to ruin trust forever. (4) Independent civil-rights audits, by contrast, note that opaque scoring models rarely disclose error rates across bus-dependent neighborhoods and offer families no formal appeal channel.",
    teach:
      "Maintaining a formal style and objective tone in high-school policy writing does not mean hiding your position—it means letting verified evidence carry the force of your claim rather than substituting emotional outrage. Compare sentences 1 and 3 with sentence 4 in the attendance-software draft. Sentences 1 and 3 lean on loaded adjectives ('obsessed', 'creepy', 'clueless'), mocking absolutes ('blindly', 'guaranteed to ruin trust forever'), and dismissive appeals ('anyone with common sense') that alienate policy readers. Sentence 4 makes an even sharper critique using restrained, verifiable language ('opaque scoring models', 'rarely disclose error rates', 'no formal appeal channel') aligned with public-policy norms.",
    guided: {
      prompt: "Which revision of sentence 1 preserves the writer's skeptical position while establishing a formal style and objective policy tone?",
      choices: [
        "District leaders who rush toward flashy software vendors are irresponsibly gambling away teenager privacy for zero benefit.",
        "Hey school boards, stop buying creepy tracking apps that spy on attendance without asking students first.",
        "Several school districts have adopted predictive attendance software without first establishing transparent data-governance standards or independent accuracy reviews.",
      ],
      correct: 2,
      hint: "Strip out mocking modifiers like 'obsessed', 'shiny', 'blindly', and 'creepy', and state the exact governance gap plainly.",
    },
    practice: {
      prompt: "Why does sentence 4 ('Independent civil-rights audits, by contrast, note that opaque scoring models rarely disclose error rates...') persuade a school-board committee more reliably than sentence 3?",
      choices: [
        "It grounds the critique in verifiable institutional findings and specific procedural flaws rather than hyperbolic accusations.",
        "It avoids taking any evaluative stance on predictive software so committee members never know the writer's view.",
        "It uses casual conversational expressions that make complex privacy regulations sound entertaining.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each argumentative phrasing from a student policy packet by the tone quality it exemplifies.",
      pairs: [
        ["'Opaque risk scores lack an appeal mechanism for bus-delayed families.'", "Measured, evidence-grounded formal critique"],
        ["'Only a clueless bureaucrat would trust robot code over teachers.'", "Personal insult replacing substantive reasoning"],
        ["'This policy will completely destroy school communities overnight.'", "Unsupported hyperbole overstating likely outcomes"],
        ["'The pilot report omitted error-rate comparisons across transit zones.'", "Objective identification of a methodological gap"],
      ],
    },
    check: {
      prompt: "A writer revises sentence 3 ('Obviously, anyone with common sense can see that letting clueless code judge real teenagers is totally irresponsible...'). Which version removes loaded wording while keeping the core concern sharp?",
      choices: [
        "Clearly, every smart parent agrees that bad algorithms treat teenagers unfairly and should be outlawed right away.",
        "Relying on unvalidated predictive scores to trigger disciplinary flags risks misclassifying bus-delayed students and eroding family trust in school outreach.",
        "Predictive software might maybe have some issues, so schools could possibly think about looking at it sometime.",
      ],
      correct: 1,
    },
    reteach:
      "When toning down an impassioned first draft, perform a 'loaded-word audit' before submitting. Circle three categories of tone breakers: insulting labels ('clueless', 'lazy', 'greedy'), conversation fillers ('obviously', 'literally', 'you guys'), and absolute exaggerations ('always', 'never', 'ruin forever'). Replace each circled phrase with the concrete evidence or mechanism behind your objection: instead of calling a software contract 'creepy and irresponsible', specify that it 'collects geolocation logs without parental opt-out or published accuracy audits'. Calm precision hits harder than volume.",
    transfer: {
      setting: "State health-committee testimony",
      prompt: "A student testifying on energy-drink marketing near high schools drafted: 'Greedy beverage corporations shamelessly hook exhausted teens on toxic caffeine bombs just to pad profits.' Which revision maintains formal style and objective tone for legislative testimony?",
      choices: [
        "Reckless soda executives clearly care nothing about teenagers' health as long as colorful caffeine cans keep flying off convenience-store shelves.",
        "Energy drinks are kind of sketchy for young people, and honestly high school students probably shouldn't chug them before morning algebra class.",
        "High-caffeine campaigns often target teens via youth sponsorships even though pediatric guidance warns over 100 mg daily disrupts adolescent sleep and heart rhythm.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which concluding policy recommendation demonstrates disciplined formal style and objective tone without sacrificing argumentative clarity?",
      choices: [
        "Before renewing predictive attendance contracts, districts should require independent bias testing, publish error rates by transit route, and guarantee families a timely human review of any automated flag.",
        "Districts need to wake up, dump these ridiculously intrusive tracking programs today, and apologize to every teenager they unfairly labeled.",
        "Attendance software is honestly a pretty messy situation, and I personally feel super uncomfortable whenever computers watch students.",
      ],
      correct: 0,
      rubric: {
        what: "establishing and maintaining a formal style and objective tone aligned with disciplinary norms across an argumentative text",
        notYet: "Relies on slang, sarcasm, personal attacks, or loaded exaggerations instead of reasoned claims and evidence.",
        partly: "Maintains a mostly academic voice while slipping into casual phrasing, second-person lecturing, or emotional hyperbole during counterarguments.",
        yes: "Sustains a restrained, formal, discipline-appropriate voice throughout, letting concrete evidence and precise wording carry persuasive force.",
      },
    },
  },

  "ccss.ela.w.9-10.1e": {
    materials: "warranted-conclusion diagnostic cards (Scope Check / Synthesis Check / No-New-Claims Check) and a school-start-time argument draft",
    stimulus:
      "Argument Body Summary — Shifting High School Opening Bells to 8:30 a.m.\n• Main Claim: Our district should shift high school first period from 7:30 a.m. to 8:30 a.m. beginning next autumn.\n• Body Evidence Covered: (1) Adolescent circadian-rhythm research from the American Academy of Pediatrics showing average sleep gains of 34 minutes per night after later starts; (2) A two-year neighboring-district audit reporting a 14% drop in first-period tardies and steadier morning attendance; (3) Counterclaim addressed: athletic practice overlap and elementary bus tier swaps, mitigated through staggered two-tier bus routing and lighted turf fields.\n\nDraft Conclusion Being Evaluated:\n\"In conclusion, high schools should start at 8:30 a.m. instead of 7:30 a.m. Starting later will also eliminate teen depression nationwide, double college acceptance rates, and save families thousands of dollars on breakfast groceries—plus, schools should shorten the school week to four days next.\"",
    teach:
      "An argumentative conclusion earns authority when it states only what the preceding evidence actually warrants—nothing narrower than a wooden copy-paste of the thesis, and nothing wilder than the body proved. The draft conclusion above breaks three rules of W.9-10.1e at once: it begins with a mechanical filler ('In conclusion') repeating the thesis flatly, inflates its modest documented sleep and attendance gains into sweeping unproved miracles ('eliminate teen depression nationwide', 'double college acceptance rates'), and bolts on a brand-new unargued policy ('four-day school weeks'). A warranted closing synthesizes the verified sleep and attendance trade-offs and shows why the mitigated bus plan makes 8:30 a.m. the soundest choice.",
    guided: {
      prompt: "Which revision replaces the flawed draft conclusion with a warranted closing that follows directly from the body evidence?",
      choices: [
        "Shifting opening bells to 8:30 a.m. will not solve every academic challenge, yet paired with staggered bus tiers and lighted evening fields, the change aligns high school schedules with adolescent sleep biology while curbing morning tardiness at manageable operational cost.",
        "To sum up, starting at 8:30 a.m. is great for teenagers, and districts should also fund free morning espresso bars and abolish standardized testing.",
        "In conclusion, our district should shift high school first period from 7:30 a.m. to 8:30 a.m. beginning next autumn because sleep is important.",
      ],
      correct: 0,
      hint: "Choose the ending that synthesizes the sleep, attendance, and bus-routing evidence already argued without sneaking in brand-new claims or overstating outcomes.",
    },
    practice: {
      prompt: "What specific flaw makes the phrase 'plus, schools should shorten the school week to four days next' harmful at the end of this argument?",
      choices: [
        "It uses formal academic vocabulary that clashes with earlier sentences about circadian rhythm.",
        "It introduces an unargued, unsupported policy proposal in the final sentence, pulling the reader away from the defended 8:30 a.m. claim.",
        "It summarizes the counterclaim about athletic practices too thoroughly.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Evaluate each candidate closing sentence for the 8:30 a.m. start-time argument by matching it to the conclusion quality it demonstrates.",
      pairs: [
        ["'With bus tiers adjusted, a 34-minute nightly sleep gain makes 8:30 a.m. a practical investment in student readiness.'", "Proportionate judgment warranted by body evidence"],
        ["'Later bells will guarantee straight A's for every sophomore in the state.'", "Overclaiming far beyond the cited studies"],
        ["'Furthermore, districts ought to replace printed textbooks with tablets to lower backpack injuries.'", "Unrelated new claim introduced in the conclusion"],
        ["'As stated before, high schools should start at 8:30 a.m. because of sleep, tardies, and buses.'", "Mechanical summary repeating the outline verbatim"],
      ],
    },
    check: {
      prompt: "A writer arguing for municipal compost pickup has defended two body points—landfill methane reduction and lowered hauling fees—and addressed odor concerns via sealed bins. Which concluding sentence follows from and supports that exact argument?",
      choices: [
        "Curbside composting will reverse global climate change single-handedly while convincing every resident to start a backyard vegetable farm.",
        "In conclusion, composting lowers methane, saves hauling money, and uses sealed bins, which are my three main reasons.",
        "Because sealed bins resolve neighborhood odor concerns while diversion cuts both landfill methane and municipal tipping fees, phased curbside composting offers the city a fiscally disciplined environmental upgrade.",
      ],
      correct: 2,
    },
    reteach:
      "Check every argumentative conclusion with a three-point warrant filter. First, scan for 'smuggled claims'—any brand-new policy, statistic, or villain that never appeared in the body must be cut or moved earlier. Second, test proportionality: verify that your verb strength matches your proof ('reduces tardiness' and 'aligns with circadian findings' rather than 'eliminates failure forever'). Third, elevate beyond mere repetition by answering 'So what now?': show how weighing your evidence against the addressed counterclaim leads naturally to the decision you ask the audience to adopt.",
    transfer: {
      setting: "Student council budget report",
      prompt: "After arguing across three paragraphs that funding an after-school peer writing center improves essay revision rates and relieves teacher grading load—while noting tutor training hours—which closing statement is best warranted?",
      choices: [
        "Even accounting for ten hours of autumn tutor training, a peer writing center delivers measurable revision gains and faculty relief within the existing student-activities budget.",
        "Funding peer tutors will make our high school rank first nationally in English scores and should be paired with longer lunch periods.",
        "In conclusion, peer writing centers improve revision, help teachers, and require tutor training.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which closing paragraph for an argument on expanding public-library evening hours models a warranted, evidence-grounded conclusion?",
      choices: [
        "Keeping branches open until 9:00 p.m. will end youth unemployment across the county and inspire every teenager to read fifty novels a year. Moreover, the city should build two new skate parks beside the library.",
        "Extending evening hours at two regional branches will not serve every neighborhood block equally, yet given documented after-dinner study demand from working families and the modest staffing overlap required, a targeted nine-o'clock schedule represents the city's highest-impact educational allocation.",
        "To conclude, libraries are wonderful places that help students study after dinner, so keeping them open later is a great idea that I strongly support.",
      ],
      correct: 1,
      rubric: {
        what: "writing an argumentative conclusion that synthesizes reasons and addressed counterclaims into a proportionate, evidence-warranted judgment",
        notYet: "Repeats the opening thesis word for word, introduces unargued new claims, or exaggerates beyond what the body evidence supports.",
        partly: "Connects back to the main claim and avoids unrelated claims, yet summarizes body points mechanically without articulating their combined significance.",
        yes: "Closes with a calibrated judgment that flows logically from the body's evidence and answered counterclaims without overclaiming.",
      },
    },
  },

  // =========================================================================
  // INFORMATIVE & EXPLANATORY WRITING (6 skills: W.9-10.2a–f)
  // =========================================================================

  "ccss.ela.w.9-10.2a": {
    materials: "comparison-matrix template, structural subheading strips, diagram-pairing cards, and an energy-storage explainer draft",
    stimulus:
      "Student Technical Explainer Draft — Storing Surplus Renewable Electricity\nWall-of-Text Draft:\n\"Solar panels peak at noon while household demand climbs after dusk, so power grids need storage. Lithium-ion battery banks respond in milliseconds and fit on compact suburban pads, though they typically discharge for two to four hours and rely on mined minerals. Pumped-storage hydropower pumps water uphill into an upper reservoir during off-peak hours and releases it through turbines later, supplying eight to twelve hours of energy across a fifty-year facility lifespan, yet it requires steep elevation changes and large land footprints. Both technologies stabilize renewable grids by shifting daytime electricity to evening peaks, so engineers increasingly combine them rather than treating them as identical substitutes.\"",
    teach:
      "Complex high-school explanations become navigable when the introduction frames the conceptual relationship upfront and the body organizes details into visible categories, headings, and graphics. The wall-of-text draft above holds strong technical facts, yet it bundles shared purpose, engineering mechanics, response time, storage duration, and siting constraints into one undifferentiated block. Reorganizing it under purposeful headings—first establishing the shared grid-balancing goal, then contrasting Lithium-Ion Batteries and Pumped-Storage Hydropower across matching criteria (response speed, duration, footprint), and pairing a side-by-side comparison table—lets a reader grasp both connections and distinctions at a glance.",
    guided: {
      prompt: "Which organizational structure best turns the energy-storage wall of text into a navigable explanation highlighting both connections and distinctions?",
      choices: [
        "Arrange every sentence chronologically by the exact calendar year each power plant was first patented.",
        "Open by framing the shared grid-balancing challenge, separate the two technologies under parallel subheadings using matching criteria, and add a side-by-side comparison table.",
        "Remove all details about pumped-storage hydropower so the passage covers only one technology in a single long paragraph.",
      ],
      correct: 1,
      hint: "Good informative architecture shows what two complex systems share before comparing them across identical criteria with helpful visual formatting.",
    },
    practice: {
      prompt: "Which graphic or formatting aid would genuinely enhance comprehension of this energy-storage explainer rather than decorating the page?",
      choices: [
        "A decorative stock photo of a sunset behind a city skyline with no technical labels.",
        "A full-page alphabetical glossary defining common words such as 'noon', 'water', and 'hours'.",
        "A compact comparison table contrasting response time, discharge duration, siting needs, and lifespan alongside a labeled two-reservoir cross-section diagram.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each structural element in a complex technical explainer to the comprehension problem it solves for the reader.",
      pairs: [
        ["Framing overview sentence linking solar peaks to evening demand", "Establishes why both technologies belong in the same discussion"],
        ["Parallel subheadings ('Response Speed and Duration' / 'Siting and Material Limits')", "Clarifies exact dimensions of distinction between systems"],
        ["Four-column comparison table summarizing quantitative specs", "Allows rapid cross-checking of numerical differences"],
        ["Labeled schematic of uphill pumping and downhill turbine release", "Makes an unfamiliar physical mechanism concrete visually"],
      ],
    },
    check: {
      prompt: "A writer drafts three candidate section headings for a biology explainer comparing mitosis and meiosis. Which set of headings creates the clearest conceptual organization?",
      choices: [
        "Shared Purpose of Cell Division / How Daughter Cells Differ in Chromosome Count / Biological Roles: Tissue Repair vs. Gamete Formation",
        "Part One: Introduction / Part Two: More Cell Facts / Part Three: Interesting Wrap-Up",
        "Cool Science Facts / Microscopic Pictures / Why Cells Are Amazing",
      ],
      correct: 0,
    },
    reteach:
      "When an informative draft feels dense, step back and draw its skeleton before rewriting a single sentence. First, check your introduction: does it name the unifying concept AND preview the main categories or distinctions ahead? Second, group related facts under matching criteria so the reader never hunts back and forth across paragraphs to compare Feature A with Feature B. Third, choose formatting purposefully: use informative subheadings that announce concepts (not generic 'Section 1'), reserve bulleted lists for parallel items, and include a table or labeled diagram whenever spatial or quantitative comparisons beat dense prose.",
    transfer: {
      setting: "Civic budget handbook",
      prompt: "A student team writing a municipal voter handbook must explain the differences between general-obligation bonds and revenue bonds for public infrastructure. Which layout plan makes the distinction clearest?",
      choices: [
        "Merge both bond types into one three-page narrative recounting every bridge built in the county since 1920.",
        "Begin with a shared definition of municipal borrowing, then organize parallel sections and a two-row table comparing repayment sources, voter-approval thresholds, and typical project types.",
        "List twenty technical finance acronyms in alphabetical order without grouping them by bond category.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which explanatory outline and multimedia pairing best organizes a complex Grades 9–10 topic so connections and distinctions stand out clearly?",
      choices: [
        "Topic: Earthquakes. Outline: Random facts about California, a dramatic rescue story, and a collage of cracked highways.",
        "Topic: Earthquakes. Outline: Paragraph 1 mentions P-waves and S-waves briefly; Paragraph 2 jumps to volcano eruptions; Paragraph 3 lists famous earthquakes in no particular order.",
        "Topic: Seismic Waves. Outline: (1) Shared origin at fault rupture; (2) Contrasting wave motion and travel media under parallel subheadings (Body Waves: P vs. S; Surface Waves); (3) Labeled wave-motion diagram plus a speed-and-medium comparison table.",
      ],
      correct: 2,
      rubric: {
        what: "introducing a complex topic and organizing ideas with parallel structure, purposeful headings, and comprehension-aiding graphics",
        notYet: "Presents informative facts in an ungrouped block of prose with vague headings or decorative visuals disconnected from key concepts.",
        partly: "Groups information into logical paragraphs and includes a heading or visual, though comparison criteria remain uneven across sections.",
        yes: "Frames the core relationship upfront, organizes complex ideas under parallel conceptual categories, and pairs purposeful formatting or graphics that clarify distinctions.",
      },
    },
  },

  "ccss.ela.w.9-10.2b": {
    materials: "audience-knowledge filter cards, detail-type matrix (Extended Definition / Quantitative Fact / Specialist Quotation / Concrete Example), and a drinking-water brief",
    stimulus:
      "Informative Brief Draft — Filtering Microplastics from Municipal Drinking Water\nAudience: High school families and neighborhood residents reading a local water-utility explainer.\nDraft Excerpt:\n\"Microplastics are tiny bits of plastic that show up in lots of places, including rivers. They are bad and come from trash. Water treatment plants clean water pretty thoroughly using special steps that work well most of the time. Scientists at universities are studying new membranes too.\"",
    teach:
      "Developing an informative topic thoroughly means selecting details that genuinely close your specific audience's knowledge gaps rather than padding with vague filler or irrelevant trivia. Look at why the draft brief leaves neighborhood readers empty-handed: 'tiny bits of plastic' omits a concrete scale definition (particles under 5 millimeters, down to microscopic synthetic fibers shed from laundry and tire wear), 'special steps that work well' hides the actual mechanism (coagulation-flocculation and sand filtration capturing roughly 80–90 percent of larger microplastics), and 'new membranes' never explains what ultrafiltration does or cites a water engineer's exact explanation.",
    guided: {
      prompt: "Which expansion best develops the opening line of the draft for neighborhood families using an extended definition and concrete examples?",
      choices: [
        "Microplastics are tiny plastic pieces that appear in lakes, farm soil, and city air all around the planet today because modern consumers use plastic products constantly.",
        "Polyethylene terephthalate polymers undergo photodegradation via ultraviolet cleavage into micro-particulate oligomers below 5,000 micrometers in aqueous suspensions.",
        "Microplastics—fragments under five millimeters, from eraser-sized pellets to invisible laundry fibers—enter local rivers chiefly through worn tires, synthetic fabrics, and weathered packaging.",
      ],
      correct: 2,
      hint: "Match the detail level to neighborhood readers: supply an exact measurement paired with an everyday visual scale plus concrete local sources.",
    },
    practice: {
      prompt: "Which added evidence most effectively fills the knowledge gap left by the vague claim 'Water treatment plants clean water pretty thoroughly using special steps'?",
      choices: [
        "Coagulant salts clump suspended particles so they settle out before rapid sand filters capture roughly 85 percent of microplastics over ten micrometers (AWWA, 2023).",
        "Our municipality constructed its original red-brick water tower back in 1911, and the main public reservoir sits right beside a popular weekend fishing pier.",
        "Water treatment plant employees wear steel-toed safety boots, inspect pump housings each morning, and record pressure gauge logs during overnight shifts.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each candidate detail for the drinking-water explainer to its development function (or identify it as off-target padding).",
      pairs: [
        ["'Microplastics measure under 5 mm—from sesame-seed pellets down to microscopic textile fibers.'", "Audience-accessible extended definition"],
        ["'Ultrafiltration membranes with 0.02-micrometer pores block over 99% of residual microfibers.'", "Relevant quantitative evidence showing mechanism"],
        ["'Dr. Hannah Okafor, environmental engineer, notes that \"washing-machine lint filters cut fiber release before water ever reaches a plant.\"'", "Credible specialist quotation adding actionable context"],
        ["'Plastic toys became widely popular in department stores during the 1950s.'", "Irrelevant trivia that does not advance water-filtration understanding"],
      ],
    },
    check: {
      prompt: "Suppose the same writer adapts this microplastics explainer for a ninth-grade chemistry symposium instead of general neighborhood families. How should the choice of supporting details adjust?",
      choices: [
        "Remove all measurements and replace mechanism details with personal stories about reusable water bottles.",
        "Retain core definitions while adding polymer density comparisons, electrostatic surface-charge interactions during coagulation, and micron-scale pore ratings.",
        "Keep every detail identical and merely enlarge the title font on the presentation poster.",
      ],
      correct: 1,
    },
    reteach:
      "To move an explanation past thin generalities, run every body paragraph through the 'FOUR-PILLAR DETAIL CHECK': (1) Have I defined unfamiliar terms in language my exact audience grasps? (2) Have I supplied verifiable facts or numbers rather than words like 'lots' or 'most'? (3) Have I illustrated abstract processes with a concrete mechanism or recognizable real-world example? (4) Does every quotation or detail directly illuminate my central explanation rather than drifting into side trivia? Cut filler aggressively and deepen the specifics that answer a reader's natural 'how?' and 'how much?' questions.",
    transfer: {
      setting: "High school astronomy exhibit",
      prompt: "Writing a museum placard for ninth-grade visitors on how the James Webb Space Telescope detects distant galaxies, which detail choice best develops the explanation for that audience?",
      choices: [
        "The telescope cost billions of dollars, took many years for international teams to launch into outer space, and produces colorful photographs that visitors and scientists enjoy browsing.",
        "Cryogenic HgCdTe focal-plane arrays maximize quantum efficiency across 0.6 to 28.5 micrometers via multi-layer Kapton sunshield radiative attenuation at L2 orbital equilibrium.",
        "Because cosmic expansion stretches ancient light into invisible infrared wavelengths, Webb's tennis-court sunshield cools its gold mirrors below minus 370°F to detect galaxies formed 13 billion years ago.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which informative paragraph on urban permeable pavement demonstrates well-chosen, sufficient, audience-appropriate development?",
      choices: [
        "Permeable pavement—concrete or asphalt with 15 to 25 percent air voids—lets storm runoff soak into a stone storage bed instead of flooding sewers. A three-year Chicago alley retrofit cut peak runoff by 74 percent, though crews must vacuum surface pores twice yearly to clear leaf silt.",
        "Permeable pavement is a clever kind of modern street material that lets rainwater soak straight downward through tiny gaps. Lots of major cities are testing it right now because flooded alleys are super frustrating during summer storms, and city workers report it really helps quite a bit.",
        "Hydraulic conductivity coefficients measured under ASTM C1701 infiltration protocols confirm Darcy-law laminar percolation across open-graded aggregate subbases whenever void porosity exceeds baseline structural tolerances throughout seasonal freeze-thaw cycles.",
      ],
      correct: 0,
      rubric: {
        what: "developing an informative topic with well-chosen, relevant, sufficient facts, extended definitions, concrete details, and quotations suited to the audience",
        notYet: "Relies on vague generalities ('tiny bits', 'works well') or drops unexplained technical jargon and off-topic trivia.",
        partly: "Supplies several accurate facts and examples yet leaves an essential technical term undefined or overlooks a key mechanism readers need.",
        yes: "Integrates accurate extended definitions, concrete examples, quantitative facts, and well-placed quotations calibrated precisely to the target audience's knowledge.",
      },
    },
  },

  "ccss.ela.w.9-10.2c": {
    materials: "backward-forward transition bridge strips, causal-chain mapping cards, and an Erie Canal historical explainer draft",
    stimulus:
      "Historical Explainer Draft — How the Erie Canal Rewired Early American Commerce\nSection 1 (Engineering the 363-Mile Route): Completed in 1825, the Erie Canal linked Lake Erie to the Hudson River across 83 stone locks that lifted barges more than 560 feet over upstate New York's terrain.\nSection 2 (Shrinking Freight Costs): [TRANSITION A] Shipping a ton of wheat from Buffalo to New York City plunged from roughly $100 over rutted wagon roads to under $10 by canal barge, cutting transit time from three weeks to eight days.\nSection 3 (Inland Cities and Farm Specialization): [TRANSITION B] Rochester grew from a mill hamlet into a national flour-milling center, while New England farmers—unable to match cheap Great Lakes grain—shifted toward dairy, orchards, and factory wage labor.",
    teach:
      "In a multi-section high-school explanation, transitions do far heavier lifting than single words like 'Next' or 'Also'—they carry the reader's understanding from one complex mechanism straight into the next. A backward-and-forward bridge names the key concept just established in the previous section and links it causally or conceptually to the new section's focus. For Transition A, referencing the completed 83-lock waterway shows *why* shipping costs collapsed. For Transition B, pointing directly to ten-dollar barge freight explains *how* cheaper transport triggered both Rochester's boom and New England's agricultural pivot.",
    guided: {
      prompt: "Which sentence at [TRANSITION A] best links Section 1 (the completed 363-mile lock network) to Section 2 (falling freight costs)?",
      choices: [
        "Once those 83 locks opened an unbroken Great Lakes-to-Atlantic corridor, the financial arithmetic of inland shipping transformed overnight.",
        "Second, let us turn our attention to a completely separate historical subject regarding nineteenth-century wheat pricing in New York.",
        "In addition, wooden freight barges were commonly pulled by teams of mules walking along packed dirt towpaths beside the canal water.",
      ],
      correct: 0,
      hint: "Look for a bridge clause that explicitly echoes the completed lock corridor from Section 1 while introducing the freight-cost transformation of Section 2.",
    },
    practice: {
      prompt: "Which clause at [TRANSITION B] most clearly clarifies how Section 2's freight-cost plunge reshaped inland cities and regional farming in Section 3?",
      choices: [
        "Meanwhile, carved limestone lock walls required costly masonry repairs each spring after freezing winter ice forced canal closures.",
        "This ninety-percent freight drop did more than enrich merchants—it redrew where Americans milled grain, built cities, and chose crops.",
        "Furthermore, the original Erie Canal extended 363 miles across upstate New York before connecting to Lake Erie at Buffalo.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each multi-section transition to the exact conceptual relationship it establishes between two sections of an informative essay.",
      pairs: [
        ["'While cheaper barges accelerated western grain exports, that same speed intensified competition for eastern soil.'", "Contrast revealing divergent regional effects of one cause"],
        ["'Because barge freight eliminated wagon bottlenecks, milling towns along the canal expanded rapidly.'", "Direct cause-and-effect bridge across sections"],
        ["'Beyond agricultural freight, the canal's engineering blueprints also launched a wider transportation shift: steam railroads.'", "Expansion connecting one historical stage to a subsequent development"],
        ["'To grasp why New York outpaced Philadelphia and Baltimore, one must trace how port tonnage responded after 1825.'", "Analytical pivot shifting focus to comparative evidence"],
      ],
    },
    check: {
      prompt: "A student wants to transition from Section 3 (economic growth along the canal) into a Section 4 examining displacement of Haudenosaunee (Iroquois) homelands and wetland alteration. Which opening sentence handles that shift with precision and cohesion?",
      choices: [
        "Next, another separate historical fact worth mentioning about the Erie Canal involves Indigenous communities and upstate wetlands during the 1830s.",
        "Similarly, Haudenosaunee communities and upstate New York wetlands experienced the exact same commercial prosperity enjoyed by Rochester flour millers.",
        "Yet Rochester's commercial boom carried steep human and ecological costs, intensifying state pressure on Haudenosaunee lands and draining Montezuma marshes.",
      ],
      correct: 2,
    },
    reteach:
      "When sections feel bolted together like separate index cards, build 'echo bridges' at the first sentence of each new section. Highlight the last big concept from Section 1 in blue and the opening concept of Section 2 in green. Draft one opening sentence that places a short blue echo in an introductory phrase or subordinate clause ('Armed with that ten-fold freight savings...', 'Even as canal cities boomed...') before introducing the green idea in the main clause. Vary your bridge syntax across the essay—alternating causal clauses, concessive pivots, and scale shifts—so your prose flows logically without sounding repetitive.",
    transfer: {
      setting: "Earth-science article",
      prompt: "An informative science article moves from Section 1 (how rising ocean temperatures trigger coral bleaching) to Section 2 (how bleached reefs reduce coastal storm-surge protection). Which transition creates the strongest conceptual link?",
      choices: [
        "When thermal stress bleaches corals and halts reef growth, structural erosion leaves low-lying shorelines far more exposed to hurricane storm surges.",
        "Also, Atlantic hurricanes are powerful tropical cyclones that flood roads and damage commercial buildings along coastal beaches every autumn.",
        "In conclusion, tropical coral reefs are colorful marine habitats found across warm shallow continental shelves around the equatorial globe.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which pair of section transitions best sustains cohesion across a three-part explanation of how lithium-ion recycling works (1. Collection & Discharge → 2. Mechanical Shredding into Black Mass → 3. Hydrometallurgical Metal Recovery)?",
      choices: [
        "To Section 2: 'Second, recycling workers place used batteries inside large industrial shredding machines.' / To Section 3: 'Third, chemical technicians pour liquid solutions over the scraps to remove metals.'",
        "To Section 2: 'Once collected packs are safely discharged, automated shredders reduce casings into mineral-rich black mass.' / To Section 3: 'Recovering pure cobalt and lithium from that black mass shifts the process from mechanical crushing to chemical leaching.'",
        "To Section 2: 'However, rechargeable lithium batteries power electric cars, smartphones, and portable laptops daily.' / To Section 3: 'On the other hand, mining fresh lithium requires substantial groundwater pumping across arid desert basins.'",
      ],
      correct: 1,
      rubric: {
        what: "using appropriate, varied transitions and echo-bridge clauses to link major sections and clarify relationships among complex ideas",
        notYet: "Moves abruptly between sections or repeats mechanical list markers ('First', 'Second', 'Also') that obscure conceptual links.",
        partly: "Uses accurate transitional phrases between paragraphs within a section but drops clear bridges when shifting between major conceptual sections.",
        yes: "Deploys varied backward-and-forward transitions that explicitly signal causal, contrastive, and sequential links across every major section.",
      },
    },
  },

  "ccss.ela.w.9-10.2d": {
    materials: "precision-upgrade strips (Vague Phrase -> Domain Term), context-clue framing cards, and a coastal-ecology explainer draft",
    stimulus:
      "Ecology Explainer Draft — How Coastal Salt Marshes Store Carbon\n(1) Coastal salt marshes hold way more trapped air-warming gas per acre than many inland forests. (2) Twice daily, salty ocean water floods the muddy flats and keeps oxygen out of the wet dirt underneath. (3) Because the soaked dirt has almost no air, dead marsh grass breaks down super slowly instead of rotting right away and letting bad gas escape back up. (4) Over decades, buried plant roots pile up layer by layer, locking away carbon underground unless developers drain or dredge the marsh.",
    teach:
      "Managing a complex academic topic requires precise verbs and domain-specific vocabulary—not to sound pompous, but because vague phrases like 'trapped air-warming gas' and 'wet dirt' blur the exact mechanism readers need to understand. Compare sentence 2's loose wording ('salty ocean water floods the muddy flats and keeps oxygen out of the wet dirt') with accurate ecology terms paired with brief context: 'twice-daily tidal inundation saturates the marsh's anaerobic sediment—oxygen-poor mud where decay slows dramatically'. Precise naming compacts wordy approximations into exact concepts while keeping the explanation crystal clear for a high-school audience.",
    guided: {
      prompt: "Which revision of sentences 1 and 2 replaces vague expressions with precise domain-specific vocabulary while staying clear to high-school readers?",
      choices: [
        "Coastal salt marshes store lots of important stuff per acre. Every day, ocean waves splash onto squishy mud and make it very wet underneath.",
        "Coastal salt marshes sequester far more atmospheric carbon per acre than many upland forests. Twice-daily tidal inundation saturates the underlying sediment, creating anaerobic—oxygen-poor—conditions below the surface.",
        "Coastal halophytic ecosystems maximize bio-geochemical flux via hyper-saline diurnal submergence across anoxic substrates.",
      ],
      correct: 1,
      hint: "Choose the revision that introduces accurate terms ('sequester', 'tidal inundation', 'anaerobic sediment') AND clarifies their meaning smoothly rather than either staying vague or burying readers in unexplained jargon.",
    },
    practice: {
      prompt: "Look at sentence 3 ('Because the soaked dirt has almost no air, dead marsh grass breaks down super slowly instead of rotting right away and letting bad gas escape back up'). Which edit upgrades the phrasing with exact scientific precision?",
      choices: [
        "Because the soggy shoreline ground stays really muddy all season, old grass stays around much longer and keeps unpleasant rotten smells trapped below.",
        "Because coastal marshes are wet natural places beside ocean bays, dead shore plants do not vanish immediately and keep the banks looking green.",
        "Because low-oxygen sediment slows microbial decomposition, dead cordgrass roots accumulate as carbon-rich peat instead of releasing CO2 immediately.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each loose everyday phrase from a first draft with the exact domain-specific replacement suited to a high-school science or social-studies explanation.",
      pairs: [
        ["'locking away air-warming gas underground'", "Carbon sequestration in coastal peat"],
        ["'oxygen-free wet dirt'", "Anaerobic sediment"],
        ["'when money buys less each year'", "Purchasing-power erosion during inflation"],
        ["'two sides sharing power in different government branches'", "Constitutional checks and balances"],
      ],
    },
    check: {
      prompt: "A writer adds a closing sentence about marsh loss: 'When bulldozers drain a salt marsh for condos, oxygen rushes into the mud and undoes centuries of storage.' Which verb upgrade makes the scientific process most exact?",
      choices: [
        "When drainage exposes buried peat to oxygen, rapid microbial oxidation releases centuries of stored carbon back into the atmosphere as carbon dioxide.",
        "When bulldozers mess up the squishy shore, the old dirt dries out and throws gas all over the neighborhood sky.",
        "When developers remodel coastal land, the marsh loses its nice natural vibes and stops helping the weather.",
      ],
      correct: 0,
    },
    reteach:
      "Upgrading precision does NOT mean running a thesaurus over every ordinary word—it means swapping fuzzy placeholders ('stuff', 'thing', 'gets bigger', 'bad gas', 'special part') for the exact disciplinary concept AND making sure any unfamiliar technical term earns a brief contextual gloss. Highlight every noun or verb that feels stretched or informal in your draft. Ask: 'What exact term would a biologist, economist, or historian use here?' Then pair that exact term with a crisp appositive or plain verb—like 'anaerobic (oxygen-poor) sediment'—so precision boosts clarity rather than creating a wall of jargon.",
    transfer: {
      setting: "Economics briefing note",
      prompt: "Revise this imprecise sentence from a student economics explainer: 'When a city limits how many apartments can be built while lots of new workers move in, rent prices shoot up way higher.' Which edit deploys accurate domain vocabulary cleanly?",
      choices: [
        "When towns stop building cool places to live and crowds show up, landlords charge crazy amounts of money.",
        "When restrictive zoning caps housing supply during rapid job-driven population growth, upward price pressure drives steep rent inflation.",
        "When inelastic residential elasticity bifurcates exogenous demographic accruals, equilibrium clearing vectors diverge.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short technical explanation manages topic complexity with precise domain language while remaining accessible to a Grades 9–10 reader?",
      choices: [
        "Vaccines put weak germ parts in your arm so your body's fighter cells practice beating up the bad bugs later on if they ever show up for real.",
        "Immunogenic epitope presentation potentiates clonal B-lymphocyte affinity maturation and anamnestic humoral neutralization upon re-exposure.",
        "A vaccine introduces a harmless antigen—a recognizable protein fragment from a pathogen—prompting the immune system to generate memory cells that mount a rapid antibody response if the actual virus later appears.",
      ],
      correct: 2,
      rubric: {
        what: "replacing loose approximations with precise verbs and domain-specific vocabulary calibrated cleanly to manage complex topics",
        notYet: "Depends on vague placeholders ('stuff', 'bad gas', 'breaks down super slowly') or stacks unexplained jargon that obscures meaning.",
        partly: "Incorporates several accurate technical terms while leaving casual verbs or imprecise nouns in key explanatory sentences.",
        yes: "Uses exact disciplinary terms and vivid, accurate verbs—paired with natural context clues—to make complex mechanisms clear and concise.",
      },
    },
  },

  "ccss.ela.w.9-10.2e": {
    materials: "voice-audit highlighter set (Analytical Facts vs. Personal Editorializing), discipline-style guide cards, and an economics explainer draft",
    stimulus:
      "Economics Explainer Draft — How Central Bank Interest-Rate Changes Reach Household Budgets\n(1) When the Federal Reserve raises its benchmark federal funds rate, commercial banks pay more to borrow overnight reserves from one another. (2) Honestly, higher borrowing costs can feel super stressful and unfair when you just want to buy a used car or start college! (3) Commercial lenders typically pass those higher funding costs along through elevated annual percentage rates on mortgages, auto loans, and variable credit cards. (4) Wait until you see the upside, though—savers finally get awesome returns on high-yield certificates of deposit, so everyone really ought to open one immediately.",
    teach:
      "An informative essay earns trust when its voice remains steady, formal, and objective—letting documented mechanisms speak without personal commentary intruding. Notice how sentences 1 and 3 in the economics draft maintain textbook-clear explanatory authority, whereas sentences 2 and 4 break that voice with exclamation marks, emotional reaction ('super stressful and unfair'), chatty second-person engagement ('Wait until you see'), and unsolicited financial advice ('everyone really ought to open one immediately'). Keeping explanation distinct from personal reaction lets readers weigh both borrowing costs and savings yields objectively.",
    guided: {
      prompt: "Which revision of sentence 4 preserves the economic fact about savers while restoring a formal style and objective explanatory tone?",
      choices: [
        "Luckily for savers, certificates of deposit suddenly pay awesome interest, so smart teenagers should grab one soon!",
        "You will probably be thrilled to learn that bank savings rates jump higher whenever the Fed hikes interest rates.",
        "At the same time, higher benchmark rates generally raise yields on savings accounts and certificates of deposit, increasing interest income for households holding cash reserves.",
      ],
      correct: 2,
      hint: "Remove conversational exclamations, value judgments like 'awesome', and direct commands telling readers what they ought to do.",
    },
    practice: {
      prompt: "What makes sentence 2 ('Honestly, higher borrowing costs can feel super stressful and unfair when you just want to buy a used car or start college!') clash with the disciplinary conventions of an economics explainer?",
      choices: [
        "It shifts from impartial analysis of monetary policy into conversational first- and second-person emotional judgment.",
        "It mentions used cars and college expenses, which have no connection to household borrowing.",
        "It uses third-person institutional nouns that make the paragraph sound overly distant.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each sentence from a student social-studies explainer as maintaining objective analytical voice or breaking into personal reaction / editorializing.",
      pairs: [
        ["'Higher mortgage rates reduce monthly purchasing power, which often cools residential home sales.'", "Objective analytical explanation"],
        ["'It is totally outrageous that first-time buyers have to deal with seven-percent loan rates.'", "Personal emotional reaction"],
        ["'Economists debate whether rate hikes slow inflation quickly enough to avoid rising unemployment.'", "Objective reporting of disciplinary debate"],
        ["'Take my advice and lock in a fixed-rate loan before the central bank meets next month!'", "Colloquial second-person directive"],
      ],
    },
    check: {
      prompt: "A writer wants to explain the exact household pressure hinted at in sentence 2 without losing objective tone. Which sentence replaces sentence 2 most effectively?",
      choices: [
        "Nobody likes paying extra car interest, and frankly the system feels tilted against young borrowers.",
        "Higher interest rates increase monthly financing payments on big-ticket purchases such as vehicles and homes, curbing consumer demand across credit-sensitive households.",
        "Car loans become way too pricey whenever banks decide to be stingy with interest rates.",
      ],
      correct: 1,
    },
    reteach:
      "When revising an informative text for objective tone, scan for four telltale intrusions: exclamation points, direct reader coaching ('you should', 'wait until you see'), personal emotion words ('honestly', 'awesome', 'unfair', 'crazy'), and prescriptive commands ('everyone ought to'). You do NOT need to ignore human impacts—an objective explainer can examine financial hardship, environmental damage, or ethical debate rigorously—just attribute value judgments to documented groups ('consumer advocates note...', 'household budget surveys show...') rather than speaking as an excited commentator.",
    transfer: {
      setting: "AP World History encyclopedia entry",
      prompt: "A student editing a reference entry on the 14th-century Silk Road trade networks spots this draft line: 'Caravanserai inns were seriously the coolest ancient hotels ever, and travelers must have felt super relieved after riding camels all day!' Which revision fits historical reference conventions?",
      choices: [
        "Caravanserai inns were truly amazing ancient hotels where exhausted merchants could finally kick back and swap fun stories.",
        "Caravanserais are a topic that lots of historians find really fascinating to read about in medieval journals.",
        "Spaced roughly a day's travel apart along major Silk Road corridors, fortified caravanserais offered merchants lodging, fresh water, livestock shelter, and secure courtyards for long-distance exchange.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which short explanatory excerpt maintains formal style and objective tone consistently across every sentence?",
      choices: [
        "Central banks adjust benchmark interest rates to balance two competing macroeconomic mandates: stabilizing consumer prices and sustaining employment. Tightening credit typically curbs inflation by slowing borrowing and investment, though policymakers must monitor lag effects carefully to avoid triggering sharp job losses.",
        "Central banks raise interest rates to fight scary inflation, which sounds smart on paper! Still, you should be careful because too many hikes can seriously wreck the job market for regular folks.",
        "In my personal opinion, the Federal Reserve has a super hard job balancing prices and jobs. Honestly, nobody really knows how interest rates will treat your wallet next year.",
      ],
      correct: 0,
      rubric: {
        what: "establishing and maintaining a formal style and objective explanatory tone distinct from personal reaction or advocacy",
        notYet: "Inserts exclamation points, casual slang, personal opinions, or direct reader advice into an informational explanation.",
        partly: "Presents most information objectively while letting conversational filler or emotional adjectives slip into transitions or examples.",
        yes: "Maintains an impartial, formal, discipline-aligned voice throughout so verified mechanisms and evidence carry the explanation.",
      },
    },
  },

  "ccss.ela.w.9-10.2f": {
    materials: "explanatory-conclusion rubric cards (Implications / Significance / Grounded Scope) and an urban-heat-island explainer draft",
    stimulus:
      "Public-Health Explainer Summary — Urban Heat-Island Mapping and Reflective Roofing\n• Section 1: Explains how dark asphalt and tar roofs absorb solar radiation, raising afternoon temperatures in dense neighborhoods 5°F to 9°F above shaded suburbs.\n• Section 2: Details satellite thermal mapping and high-albedo white roof coatings that reflect up to 80 percent of incoming sunlight, trimming peak building cooling loads by 10 to 15 percent.\n• Section 3: Notes practical limits—reflective coatings lose brightness without periodic washing and deliver smaller energy savings in cold-winter cities where winter heating needs offset summer cooling gains.\n\nWeak Draft Conclusion:\n\"In conclusion, dark asphalt gets hot, white roofs reflect sunlight, and washing roofs costs money. Therefore, every mayor who refuses to outlaw dark shingles tomorrow is ignoring basic science.\"",
    teach:
      "An informative conclusion does a different job from an argumentative closing: rather than launching a sudden political indictment or mechanically copying earlier topic sentences, it synthesizes the explanation to show *why this knowledge matters*—its practical implications, real-world significance, or key questions planners must weigh. The weak draft above first recites a flat three-item list and then jolts into an ungrounded attack on mayors, contradicting Section 3's nuance about cold-winter climates. A strong explanatory ending helps readers see how thermal mapping and climate-specific trade-offs guide smarter municipal cooling strategies.",
    guided: {
      prompt: "Which revision best replaces the weak draft conclusion by articulating the significance and practical implications of the preceding explanation?",
      choices: [
        "Viewed together, thermal maps and albedo limits show why urban cooling is never one-size-fits-all: planners can apply white coatings in hot-summer cities while favoring shade trees and insulation in cold-winter districts.",
        "To wrap up our overview, dark asphalt roofs absorb afternoon sunlight, white roof coatings reflect up to 80 percent of incoming rays, and surface dirt gradually makes painted roofs less bright over time.",
        "In conclusion, city councils must pass emergency ordinances outlawing every dark roof shingle nationwide before summer arrives, because no responsible municipal official could possibly disagree with clear heat data.",
      ],
      correct: 0,
      hint: "Choose the ending that explains what planners and readers can now understand or weigh using all three body sections—without jumping into an unsupported mandate.",
    },
    practice: {
      prompt: "Why does the second sentence of the weak draft ('Therefore, every mayor who refuses to outlaw dark shingles tomorrow is ignoring basic science') undermine the purpose of an informative conclusion?",
      choices: [
        "It uses too many satellite-mapping measurements from Section 2.",
        "It abandons impartial explanation for a sweeping polemical accusation that ignores the cold-winter trade-offs presented in Section 3.",
        "It introduces the concept of high-albedo roof coatings for the first time.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each candidate closing line for a science or history explainer by how well it fulfills W.9-10.2f.",
      pairs: [
        ["'Understanding these regional energy trade-offs helps city engineers target reflective coatings to the hottest blocks first.'", "Articulates practical implication grounded in the explanation"],
        ["'Tracing how thermal maps expose block-level heat gaps clarifies why public-health agencies treat urban design as preventive medicine.'", "Articulates broader significance connecting ideas cleanly"],
        ["'As explained above, asphalt absorbs heat, white roofs reflect heat, and cold cities need winter heating.'", "Mechanical recap repeating facts without synthesis"],
        ["'By the way, cities should also redesign school lunches and lower subway fares soon.'", "Unrelated digression disconnected from the body"],
      ],
    },
    check: {
      prompt: "An informative essay explains how antibiotic overuse in livestock and clinics accelerates bacterial resistance, and how rapid diagnostic swabs reduce unnecessary prescriptions. Which concluding statement best articulates the explanation's significance?",
      choices: [
        "In conclusion, bacteria evolve resistance when exposed to antibiotics, and rapid swabs check whether an infection is viral or bacterial.",
        "Doctors and farmers who ever prescribe antibiotics are reckless and must stop using modern medicine completely.",
        "Recognizing that bacterial evolution responds directly to prescribing patterns reframes antibiotic stewardship not as withholding care, but as preserving life-saving treatments for the infections that genuinely require them.",
      ],
      correct: 2,
    },
    reteach:
      "When an informative conclusion stalls at 'In conclusion, [list of three facts]', push yourself one step higher by answering two synthesis questions: (1) *What bigger pattern emerges when all sections are viewed together?* and (2) *What can a reader, citizen, scientist, or planner now recognize or decide differently because of this explanation?* Keep your tone steady and grounded strictly in the body's evidence—do not bolt on a sudden persuasive tirade or drop brand-new facts at the finish line.",
    transfer: {
      setting: "AP Human Geography explainer",
      prompt: "After explaining how coastal desalination plants supply fresh water to arid cities while requiring high electricity inputs and careful brine-discharge management, which concluding sentence best conveys why the explanation matters?",
      choices: [
        "Understanding both desalination's drought resilience and its energy-and-brine constraints reveals why water-scarce regions increasingly pair coastal plants with conservation and wastewater recycling rather than relying on ocean conversion alone.",
        "To summarize, desalination removes salt from seawater, uses lots of electricity, and leaves salty brine behind.",
        "Desalination is a miracle technology that solves every water problem on Earth, so coastal nations should dismantle all reservoirs immediately.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which closing paragraph for an explainer on pollinator-friendly highway medians demonstrates a grounded, significance-driven informative conclusion?",
      choices: [
        "In conclusion, planting native wildflowers along highway medians lowers mowing fuel costs, supports native bees, and requires three years of weed monitoring before roots establish.",
        "Viewing mowing savings alongside three-year establishment care reframes roadside medians from decorative green strips into functional ecological infrastructure—showing transportation agencies how modest upfront maintenance shifts can both trim long-term budgets and reconnect fragmented pollinator habitats.",
        "Everyone must demand that state highway departments fire mowing contractors immediately and plant wildflowers on every suburban lawn as well.",
      ],
      correct: 1,
      rubric: {
        what: "writing an informative conclusion that synthesizes key sections and articulates grounded implications or broader significance",
        notYet: "Ends abruptly, repeats earlier facts verbatim without synthesis, or pivots into an unsupported persuasive rant.",
        partly: "Summarizes the main explanatory points accurately yet only hints at their wider significance or practical implications.",
        yes: "Synthesizes the explanation's core ideas cleanly to articulate grounded implications, trade-offs, or significance in a consistent objective voice.",
      },
    },
  },

  // =========================================================================
  // NARRATIVE WRITING (6 skills: W.9-10.3, W.9-10.3a–e)
  // =========================================================================

  "ccss.ela.w.9-10.3": {
    materials: "narrative-coherence arc board (Situation / Developing Scenes / Motif Thread / Earned Reflection), revision strips, and a memoir draft",
    stimulus:
      "Memoir Draft Outline & Excerpt — The Last Shift at Cortez Print Shop\n• Opening Scene: On our final Saturday before the landlord takes back the lease, Uncle Mateo slides the heavy brass composing stick across the ink-stained oak counter and tells me we still have two hundred choir programs to trim.\n• Middle Scene (Current Draft): For the next two paragraphs, I list every printing press model manufactured in Germany between 1955 and 1982, then describe a completely unrelated soccer match I played two weeks earlier.\n• Closing Scene: At dusk, Uncle Mateo shuts off the overhead fluorescent lamps, hands me the brass composing stick wrapped in newsprint, and lets me turn the deadbolt on the storefront door for the last time.",
    teach:
      "A strong high-school narrative works like a calibrated instrument: opening conflict, scene choices, sensory motifs, pacing, and resolution all reinforce one unified human experience. Look at the memoir draft above: the opening and closing scenes already echo each other powerfully through the brass composing stick and the quiet ritual of finishing one final neighborhood order. The middle section breaks that unity by dropping an encyclopedia list of German press models and an unrelated soccer match into the emotional center of the piece. Bringing a narrative together means replacing those digressions with a developed scene—dialogue, physical rhythm, and private reflection—that deepens what the shop's closing means to both narrator and uncle.",
    guided: {
      prompt: "Which revision of the middle section best brings the print-shop memoir into a cohesive, unified whole?",
      choices: [
        "Expand the history of German printing factories to five paragraphs and add a bibliography at the end.",
        "Cut the press history and soccer digression, and write a focused scene showing the narrator and Uncle Mateo troubleshooting a paper jam together while unspoken memories of the shop surface through brief dialogue and quiet gestures.",
        "Delete the opening and closing scenes about the brass composing stick so the entire piece becomes a general essay about small-business rent.",
      ],
      correct: 1,
      hint: "Keep every scene serving the central relationship and farewell tension already established by the opening and closing moments.",
    },
    practice: {
      prompt: "Why does returning to the brass composing stick in both the opening and closing scenes strengthen the narrative's overall architecture?",
      choices: [
        "It supplies a technical specification needed to pass a printmaking certification exam.",
        "It fills extra space so the narrator does not have to describe Uncle Mateo's facial expressions.",
        "It serves as a concrete recurring motif that anchors the story's shift from working one last order to inheriting a family craft's memory.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each structural decision in a complete Grades 9–10 narrative to the craft purpose it serves.",
      pairs: [
        ["Opening with the final two hundred choir programs on closing day", "Grounds the reader immediately in concrete stakes and mood"],
        ["Cutting an unrelated soccer anecdote from the middle of the piece", "Protects thematic unity and emotional momentum"],
        ["Slowing the pace during the paper-jam exchange between uncle and niece", "Develops character tension through action and subtext"],
        ["Ending with the narrator turning the storefront deadbolt while holding the wrapped tool", "Lets a concrete action embody reflection without preaching"],
      ],
    },
    check: {
      prompt: "Before submitting a finished personal narrative about learning to repair a grandparent's sewing machine, a tenth-grader checks whole-piece unity. Which diagnostic question best tests whether all narrative elements work together?",
      choices: [
        "Do my opening situation, middle turning point, chosen sensory details, and final reflection all illuminate the same underlying tension or shift?",
        "Did I include at least twelve unusual adjectives per page regardless of whether they fit the scene's mood?",
        "Did I attach a formal thesis statement at the end of paragraph one listing three life lessons the reader must learn?",
      ],
      correct: 0,
    },
    reteach:
      "Treat a complete narrative as a single chord where four strings must vibrate in tune: (1) an orienting opening situation with clear stakes, (2) developed middle scenes where dialogue, pacing, and sensory detail advance character change, (3) clear event sequencing where each moment causes or complicates the next, and (4) an ending that echoes and reflects on what actually unfolded. During revision, read your outline from first beat to last beat and cut any detour—no matter how lively on its own—that pulls attention away from the story's core experience.",
    transfer: {
      setting: "Literary magazine revision workshop",
      prompt: "A fellow student brings a short story about two estranged sisters sorting their late grandmother's greenhouse. Halfway through, a three-page subplot introduces a neighbor's lost dog that never affects the sisters' conversation. What holistic craft feedback helps most?",
      choices: [
        "Add a fourth subplot about the neighbor's job interview so the story feels longer, busier, and packed with extra characters.",
        "Cut or fold the lost-dog detour into the greenhouse tension—perhaps a dispute over fragile cuttings—so every beat serves the sisters' arc.",
        "Replace all dialogue between the estranged sisters with an informational report explaining modern residential greenhouse irrigation systems.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which narrative blueprint demonstrates strong whole-story integration across opening, scene craft, sequencing, sensory detail, and reflection?",
      choices: [
        "Opening: Define courage from a standard dictionary and introduce track season broadly. Middle: Summarize three different weeks of afternoon practices in general sentences without dialogue. Ending: Close with 'And that is why perseverance always pays off in life.'",
        "Opening: Introduce six unrelated classmates trading jokes on a morning school bus. Middle: Jump backward five years without a time cue to recall a family beach trip. Ending: Stop mid-conversation in the cafeteria before returning to any conflict.",
        "Opening: Anchor a narrator tuning a borrowed cello backstage before a regional jury. Middle: Sequence a slipping peg, an accompanist's nod, and slowed tactile bow details charting the shift from panic to focus. Ending: Return the cello with quiet insight about trust.",
      ],
      correct: 2,
      rubric: {
        what: "shaping a complete narrative whose opening situation, scene techniques, sequence, telling details, and reflection operate as a unified whole",
        notYet: "Strings loosely connected episodes or digressions together without sustained conflict, developed scenes, or a grounded resolution.",
        partly: "Crafts vivid individual scenes or clear chronological beats while leaving a digressive middle section or an unearned conclusion.",
        yes: "Integrates orienting opening, purposeful scene craft, coherent event progression, telling details, and earned reflection into one cohesive literary experience.",
      },
    },
  },

  "ccss.ela.w.9-10.3a": {
    materials: "opening-hook comparison strips (Situation / POV Anchor / Stakes), orientation checklist, and a short-fiction opening draft",
    stimulus:
      "Three Draft Openings for a Short Story — 'Audition Room B'\nDraft 1: \"Nervousness is a common human emotion that many high school musicians experience during auditions. In this story, I will write about how Maya felt nervous before playing her trumpet for the all-district panel.\"\nDraft 2: \"He looked at her and she dropped it on the floor while they waited outside the door, though the other one had already left ten minutes earlier after hearing the bad news from inside.\"\nDraft 3: \"From the folding chair outside Room B, I counted four cracked ceiling tiles while the alto saxophone behind the frosted glass stumbled twice over the same sixteenth-note run. Beside my shoe, my trumpet case sat unlatched—still holding the sheet music I had copied by hand after losing my binder on the morning bus.\"",
    teach:
      "An effective narrative opening does two jobs simultaneously: it draws the reader straight into a concrete problem or observation AND quietly orients them to point of view, narrator, setting, and stakes. Draft 1 reads like a stiff five-paragraph essay thesis, announcing the story from the outside instead of entering it. Draft 2 plunges into action without orientation—unanchored pronouns ('He', 'her', 'it', 'they', 'the other one') leave the reader stranded. Draft 3 succeeds because within two sentences it establishes first-person perspective ('I counted'), physical place ('folding chair outside Room B'), auditory tension (a stumbling audition behind frosted glass), and an immediate personal complication (hand-copied music replacing a lost binder).",
    guided: {
      prompt: "Which specific orientation elements make Draft 3 work far better than Draft 1 and Draft 2?",
      choices: [
        "Draft 3 explicitly defines nervousness in sentence one and avoids mentioning any setting details until page two.",
        "Draft 3 uses ambiguous pronouns so readers have to guess who is waiting and what object was dropped.",
        "Draft 3 establishes a clear first-person point of view, concrete setting, auditory tension, and an immediate complication (hand-copied audition music) right inside the opening moment.",
      ],
      correct: 2,
      hint: "Look for how Draft 3 answers 'who is observing?', 'where are we?', and 'what concrete problem raises the stakes?' without lecturing the reader.",
    },
    practice: {
      prompt: "Suppose a writer chooses third-person limited point of view instead of first-person for Draft 3. Which opening preserves smooth reader orientation while shifting to third-person limited?",
      choices: [
        "From the folding chair outside Room B, Maya counted four cracked ceiling tiles while the saxophone behind the frosted glass faltered, her boot nudging the unlatched case that held her hand-copied etude.",
        "Maya is a ninth-grader who plays trumpet, and everyone in the hallway knew what every judge inside Room B was secretly thinking about her shoes.",
        "One should always keep audition music in a zipped folder, as Maya was about to discover during a very stressful Saturday morning.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Evaluate each narrative opening line by matching it to the craft strength or orientation flaw it demonstrates.",
      pairs: [
        ["'Standing on the damp porch with two mismatched suitcases, Eli checked his watch against the receding ferry horn.'", "Concrete situation, character anchor, and immediate stakes"],
        ["'This personal narrative will explain the valuable lesson I learned about friendship at summer camp.'", "Essay-style announcement instead of narrative immersion"],
        ["'They told him she wouldn't bring it back before the thing started at noon.'", "Disorienting pronoun cluster hiding characters and conflict"],
        ["'Our twin perspectives diverged the morning the river gauge crossed twelve feet: Devon watched the bridge, while I packed the cellar.'", "Deliberate dual-viewpoint orientation around a clear crisis"],
      ],
    },
    check: {
      prompt: "How should the writer of Draft 3 smoothly progress from the opening waiting-room moment into the audition itself without an abrupt jump?",
      choices: [
        "Insert a two-paragraph lecture explaining the history of brass instruments in American public schools.",
        "Have the frosted door swing open as a proctor calls the narrator's number, letting the narrator clasp the hand-copied sheets and cross the threshold into the bright room.",
        "Skip directly to the dinner table two days later without showing the narrator standing up or entering Room B.",
      ],
      correct: 1,
    },
    reteach:
      "When an opening feels either stiff or confusing, run the 'FOUR-CORNER ORIENTATION CHECK' on your first paragraph: (1) Whose eyes are we looking through (clear POV)? (2) Where are their feet planted right now (concrete space)? (3) What immediate situation, tension, or sharp observation sets the story in motion? (4) Could a first-time reader name who 'he/she/they' refers to without guessing? Replace essay-like summaries ('In this story I will tell...') with a live sensory moment that pulls the reader seamlessly onto the first step of the event sequence.",
    transfer: {
      setting: "Creative-writing anthology contest",
      prompt: "A classmate's short-story opening begins: 'Change is hard for teenagers who move to a new city. This story is about Jonas moving to Tacoma and trying to make friends at a community darkroom.' Which revision opens around a clear situation and point of view?",
      choices: [
        "Moving to a new city is universally challenging, especially when you are fourteen and enjoy photography.",
        "He walked into the room and she handed him the bottle while they watched the timer glow red in the dark.",
        "Under the amber safelight of the Tacoma community darkroom, Jonas pinched his damp photo tongs tighter as three regular members went silent the instant he stepped up to the developer tray.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which opening paragraph engages and orients the reader cleanly by establishing situation, point of view, character, and smooth forward progression?",
      choices: [
        "Ten minutes before the robotics scrimmage, Priya balanced our cracked chassis on her knees while solder fumes drifted past the bleachers. When the referee called Match Four, neither of us admitted the spare gear still sat on my kitchen table.",
        "Robotics tournaments teach perseverance, teamwork, and clear communication under pressure. In this personal narrative, I will describe a stressful Saturday when my teammate Priya and I forgot an essential gear before Match Four and felt overwhelmed.",
        "She grabbed it from him near the long metal bench while they whispered anxiously over whether the other piece had snapped during the earlier round right before the loud gym whistle sounded across the floor.",
      ],
      correct: 0,
      rubric: {
        what: "opening a narrative around a clear situation or observation that establishes point of view, characters, and smooth progression",
        notYet: "Announces the story like an essay thesis or drops unanchored pronouns and actions that leave the reader disoriented.",
        partly: "Introduces a relatable character and setting quickly yet delays the central situation or shifts point of view inconsistently.",
        yes: "Engages and orients the reader immediately with an anchored point of view, concrete situation, grounded characters, and seamless forward momentum.",
      },
    },
  },

  "ccss.ela.w.9-10.3b": {
    materials: "scene-craft toolkit cards (Subtextual Dialogue / Pacing Zoom / Interior Reflection / Parallel Threads) and a backstage fiction scene",
    stimulus:
      "Short Fiction Scene Draft — Intermission in the Sound Booth\nFlat Summary Version:\n\"During intermission of the spring play, Caleb was mad at Tessa because she missed a microphone cue during Act One. They argued briefly in the sound booth while the actors downstairs got ready for Act Two. Caleb realized he had also made a mistake earlier and felt calmer.\"\n\nExpanded Scene Excerpt (In Progress):\n(1) Downstairs through the booth glass, stagehands rolled the cardboard porch into place while the lead actress whispered her opening line to an empty front row. (2) Inside the cramped booth, Tessa kept her eyes fixed on the fader strips. \"Channel four crackled before I even touched it,\" she said, rolling a strip of neon spike tape between her thumb and forefinger. (3) Caleb looked at the scribbled cue sheet—his own hasty arrow pointing to line twelve instead of line ten—and felt the sharp accusation he had rehearsed dissolve into an awkward warmth behind his collar.",
    teach:
      "Developing a scene in high-school fiction means replacing flat summary ('Caleb was mad... They argued... Caleb realized') with active narrative techniques that let the reader *experience* tension unfolding. Notice four deliberate choices in the expanded excerpt: sentence 1 weaves a parallel plot thread downstairs (actors prepping Act Two) against the confined booth tension; sentence 2 uses subtextual dialogue paired with restless physical gesture (rolling neon tape) to reveal Tessa's defensiveness without saying 'she felt defensive'; sentence 3 slows the pacing to a close-up beat on the misdrawn arrow, opening space for honest interior reflection as Caleb recognizes his own share of the error.",
    guided: {
      prompt: "How do sentences 2 and 3 improve on the flat summary version through specific narrative techniques?",
      choices: [
        "They replace summary labels ('mad', 'realized') with defensive dialogue, a revealing gesture, slowed pacing on the cue sheet, and concrete interior reflection.",
        "They speed through the entire play in three abstract sentences so the reader never sees what the characters notice or say.",
        "They remove every reference to Act Two downstairs so only one character appears in the scene.",
      ],
      correct: 0,
      hint: "Compare how 'Tessa kept her eyes fixed... rolling spike tape' and Caleb spotting his own misdrawn arrow *show* conflict and change rather than merely naming emotions.",
    },
    practice: {
      prompt: "Which follow-up line of dialogue and action best sustains subtext and pacing rather than slipping back into flat summary?",
      choices: [
        "\"I am sorry I was angry at you because I now realize my arrow was wrong and we should cooperate as friends,\" Caleb explained thoroughly.",
        "Caleb picked up a fresh red marker, crossed out his arrow on line twelve, and slid the headset back beside her elbow. \"My arrow's two lines late,\" he murmured as the house lights dimmed to half. \"Want me to call Act Two five beats early?\"",
        "Then Caleb apologized nicely and Tessa forgave him immediately, so the entire second act ran without any problems at all.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each craft move from the sound-booth excerpt to the narrative technique it executes.",
      pairs: [
        ["Watching stagehands roll the porch downstairs while conflict simmers upstairs", "Weaving parallel plot threads to build dramatic pressure"],
        ["'\"Channel four crackled before I even touched it,\" she said, rolling neon tape'", "Dialogue paired with revealing action to show subtext"],
        ["Lingering beat-by-beat on the misdrawn arrow at line twelve", "Deliberate pacing slowdown at an emotional turning point"],
        ["'felt the sharp accusation he had rehearsed dissolve into an awkward warmth'", "Interior reflection tracking a character's internal shift"],
      ],
    },
    check: {
      prompt: "When revising a draft where an entire crucial conversation happens in one rushed sentence ('We fought about college plans at dinner and I walked out'), which craft adjustment uses pacing most purposefully?",
      choices: [
        "Delete the dinner conversation entirely and write a brief footnote summarizing what each parent prefers.",
        "Expand the unimportant drive to the grocery store beforehand into two pages while leaving the dinner argument as one sentence.",
        "Slow the camera down during the dinner exchange—breaking it into clipped dialogue lines, table silences, and brief interior thoughts—while compressing routine transitions before and after.",
      ],
      correct: 2,
    },
    reteach:
      "Think like a film editor balancing summary and scene. Compress routine travel or hours of waiting into one clean sentence, then *zoom in* whenever two characters want conflicting things or a narrator's understanding shifts. Inside a zoomed-in scene, layer four tools: (1) dialogue that sounds spoken and carries unspoken tension, (2) small physical actions revealing nerves or hesitation, (3) momentary interior reflection showing how the narrator processes what just happened, and (4) background movement or a parallel thread (like dimming house lights) that puts a real clock under the moment.",
    transfer: {
      setting: "Historical fiction workshop",
      prompt: "A student drafting a historical scene set in a 1943 shipyard writes: 'Hannah was scared of the welding torch at first, and her supervisor Mara encouraged her until she felt confident.' Which revision develops the moment through dialogue, pacing, and reflection?",
      choices: [
        "\"Keep your wrist loose—steel smells fear,\" Mara called over the rivet hammer, tapping Hannah's glove. Behind dark hood glass, Hannah paused one full breath before striking the arc, startled as the blue spark steadied.",
        "Hannah felt very frightened holding the hot welding tool at the loud wartime shipyard, so her supervisor Mara delivered a long motivational speech about manufacturing quotas until Hannah smiled proudly.",
        "Welding cargo ship hulls during World War II required thick leather gauntlets, darkened safety masks, steady ventilation, and patient floor supervision for newly hired civilian yard workers.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which short scene excerpt uses dialogue, deliberate pacing, description, and reflection together to develop character complexity?",
      choices: [
        "Devon felt very nervous about telling Coach Ramirez he had to miss Friday's track meet for his evening shift at the neighborhood bakery. He explained clearly that his family needed the paycheck hours, and Coach understood immediately.",
        "In the gym office, the muffled buzzer echoed as Devon folded his bakery apron in his pocket. \"My shift starts at four Friday,\" he said, eyes on the ankle chart. Coach set down his pen slowly before nodding once: \"Bring your spikes Monday—family bread beats a dual meet.\"",
        "Devon walked into the bright, spacious, immaculate, echoing gymnasium office feeling deeply anxious, stressed, worried, and conflicted about the difficult moral tension between team athletic loyalty and personal household economic responsibility.",
      ],
      correct: 1,
      rubric: {
        what: "developing narrative scenes using purposeful dialogue, pacing control, sensory action, reflection, and parallel threads",
        notYet: "Summarizes emotional turning points abstractly ('was mad', 'felt calmer') without building live dialogue, pacing shifts, or concrete character beats.",
        partly: "Includes realistic dialogue or physical description yet rushes through key turning points without interior reflection or pacing control.",
        yes: "Layers subtextual dialogue, deliberate pacing slowdowns, concrete gestures, interior reflection, and parallel action to reveal character depth.",
      },
    },
  },

  "ccss.ela.w.9-10.3c": {
    materials: "event-sequence timeline cards (Linear / Flashback Anchor / Foreshadowing / Time Bridge) and a personal-narrative draft",
    stimulus:
      "Personal Narrative Draft — Rebuilding the Greenhouse Frame\nCurrent Disjointed Sequence:\n(A) Two years earlier, my grandfather had shown me how to clamp bowed cedar ribs with soaked canvas straps so they would not splinter in winter wind.\n(B) By sunset Sunday, the new polycarbonate panels caught the orange sky cleanly, and the basil trays sat sheltered inside.\n(C) On Saturday morning, the March windstorm peeled the old fiberglass roof straight off the wooden ridge beam.\n(D) Kneeling beside the snapped slats Saturday afternoon, I remembered the rough feel of wet canvas straps in my palms and grabbed two cotton drop cloths from the shed.",
    teach:
      "Effective narrative sequencing does not have to stay strictly chronological—high-school writers use flashbacks, foreshadowing, and time bridges deliberately so every scene builds directly on the one before it. In the draft above, the four beats feel jumbled because Beat A floats unanchored at the start before the storm even happens, and Beat B spoils Sunday's triumphant finish before Saturday's crisis and problem-solving unfold. Arranging them so the storm hits first (C), then letting the snapped cedar trigger a clearly anchored flashback to grandfather's clamping lesson (D + A), and finally moving through clear temporal transitions to Sunday's completion (B) turns scattered scenes into a rising, coherent arc.",
    guided: {
      prompt: "Which sequence arranges Beats A–D so the flashback feels causally motivated and every event builds cleanly toward the ending?",
      choices: [
        "B → A → C → D, starting with the finished greenhouse and ending with the broken slats.",
        "C → D (anchoring A as a brief flashback triggered by the snapped wood) → B, letting the storm crisis summon the memory that solves the Saturday repair and earns Sunday's sunset finish.",
        "A → B → C → D, keeping the original order so the reader finishes with the middle of Saturday afternoon.",
      ],
      correct: 1,
      hint: "Anchor a flashback inside a present-tense trigger (snapped slats on Saturday afternoon) so the reader sees why the memory matters right before it solves the problem.",
    },
    practice: {
      prompt: "When transitioning out of the two-year-earlier flashback (Beat A) back into Saturday afternoon's repair, which sentence creates a seamless time bridge without jarring the reader?",
      choices: [
        "Now let us end the flashback and jump forward twenty-four months back to the present story.",
        "Cedar is a durable softwood species native to the Pacific Northwest and widely sold at lumberyards.",
        "Blinking back into the March drizzle, I soaked two folded drop cloths in the rainwater barrel and cinched them around the split ridge beam just as his calloused hands had taught me.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each narrative sequencing technique to the structural job it performs in a multi-scene high-school story.",
      pairs: [
        ["Planting an early glance at a rusted padlock before the storm locks the shed", "Foreshadowing that prepares a later complication naturally"],
        ["Entering a childhood memory via the smell of wet cedar during a crisis", "Anchored flashback grounded in a sensory trigger"],
        ["'Three rainy evenings later, only the eastern gable remained unsealed.'", "Clean temporal transition compressing routine passage of time"],
        ["Cutting back to the present rainstorm immediately after a remembered lesson", "Return bridge restoring forward causal momentum"],
      ],
    },
    check: {
      prompt: "A writer uses a frame structure—opening briefly with Sunday evening's completed greenhouse (Beat B) before rewinding to Saturday morning's storm. What cue is essential so readers follow that non-linear sequence effortlessly?",
      choices: [
        "Clear temporal markers and verb-tense anchors—such as 'Thirty-six hours earlier, nothing had stood intact'—marking both the entry into the past and the return to Sunday sunset.",
        "Switching randomly between past tense and present tense inside the same paragraph so time feels unpredictable.",
        "Removing all day names ('Saturday', 'Sunday') and weather cues so the chronology stays completely mysterious.",
      ],
      correct: 0,
    },
    reteach:
      "Check event sequencing by laying your scenes on four index cards and testing the hinge between each pair with the words 'BECAUSE OF THIS' or 'MEANWHILE'. If two adjacent scenes connect only with 'and then', tighten their causal link or reorder them. Whenever you step backward into a flashback or leap forward across days, place a clear sensory or temporal anchor at BOTH doors—the door stepping into the shift ('Two winters earlier...') and the door stepping back ('Shaking rain from my sleeves, I tightened the strap...')—so readers never lose their footing.",
    transfer: {
      setting: "Audio-documentary memoir script",
      prompt: "A student scripting a personal memoir about competing in a state debate final opens with the silent thirty seconds before the judges enter, then wants to trace how three months of library prep led to that silence. Which sequencing choice keeps listeners oriented?",
      choices: [
        "Jump randomly between October, January, and November debate rounds without naming months, explaining setbacks, or linking events causally.",
        "Hold the quiet final-room opening, pivot with 'Back in October, our first round collapsed in four minutes,' and build chronologically back to that silence.",
        "Announce the judges' final tournament scores in paragraph one, then spend three paragraphs explaining general debate rules unrelated to the finals.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short sequence of three connected beats demonstrates deliberate event progression and seamless temporal transitions?",
      choices: [
        "We painted the east wall mural on Friday afternoon. Last summer I bought green canvas sneakers downtown. On Wednesday the principal approved our sketch, and then heavy rain soaked the courtyard Monday.",
        "First, the severe evening storm arrived over town. Second, the neighborhood electrical power went out completely. Third, we located two camping flashlights. Fourth, the streetlamps came back on. Fifth, we went to sleep.",
        "Before dusk, the hairline crack in the creek levee looked narrow enough to step across. By midnight, sideways rain turned that seam into a muddy spill across our gravel, sending my brother and me back for the sandbags we had stacked two Octobers earlier.",
      ],
      correct: 2,
      rubric: {
        what: "sequencing narrative events with clear temporal anchors, causal progression, and purposeful techniques such as anchored flashbacks or foreshadowing",
        notYet: "Orders events randomly or leaps across time frames without cues, leaving readers unsure how moments connect.",
        partly: "Follows a mostly clear chronological line yet relies on flat 'then' connectors or drops an unanchored time jump.",
        yes: "Arranges scenes so each beat builds causally on the last, using crisp temporal markers, foreshadowing, or anchored flashbacks smoothly.",
      },
    },
  },

  "ccss.ela.w.9-10.3d": {
    materials: "precision-and-sensory revision strips (Generic vs. Telling Detail), mood-alignment cards, and a coastal descriptive draft",
    stimulus:
      "Descriptive Narrative Draft — Low Tide at the Salt Flats\nVague Draft Version:\n\"Early in the morning, we walked out onto the wet flats near the ocean. The ground was really messy and smelled bad, and the air felt super cold on our faces. There were lots of birds making loud noises near the water. My sister pointed at a very interesting, cool, shimmering, shiny creature sitting in a little puddle beside an old broken wooden thing.\"",
    teach:
      "Vivid high-school prose relies on *telling details*—a few sharp nouns, exact verbs, and mood-aligned sensory impressions—rather than piling up generic intensifiers ('really messy', 'super cold') or redundant adjective strings ('interesting, cool, shimmering, shiny'). Look at how the draft blurs the scene: 'birds making loud noises' hides what kind of bird and what sound, while 'an old broken wooden thing' erases the history of the shoreline. Replacing vague clusters with one crisp image—'marsh wrens rattling through the cordgrass' or 'a translucent moon jellyfish pulsing inside a tide-scoured puddle beside splintered pier pilings'—lets the reader build the scene instantly.",
    guided: {
      prompt: "Which revision of the final sentence replaces redundant adjectives and vague nouns with precise words and telling sensory details?",
      choices: [
        "My sister pointed at a super neat, very glistening, extremely fascinating sea animal lying in a tiny watery spot next to a very old damaged piece of wood.",
        "My sister showed me a nice marine organism located in some leftover seawater near an aging timber structure.",
        "My sister crouched beside a splintered cedar piling and pointed into a brackish pool where a palm-sized horseshoe crab nudged the silt with its barbed tail.",
      ],
      correct: 2,
      hint: "Look for concrete species- and material-specific nouns ('cedar piling', 'horseshoe crab', 'silt') paired with an active, visual verb instead of stacked generic adjectives.",
    },
    practice: {
      prompt: "How could the writer revise 'The ground was really messy and smelled bad, and the air felt super cold on our faces' so every sensory detail serves a crisp dawn mood?",
      choices: [
        "Black tide-flat mud sucked at our boot heels with a sharp tang of brine and wet kelp while the off-shore mist stung our cheekbones.",
        "The surface was extremely dirty, produced an unpleasant odor, and featured low ambient temperatures on our skin.",
        "The ground was gross and stinky, and the freezing chilly frigid wind blew coldly across our freezing faces.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each descriptive phrase from a student creative-writing notebook by the craft quality it illustrates.",
      pairs: [
        ["'salt-crusted pilings leaning at forty degrees into the fog'", "Telling concrete detail grounding setting visually"],
        ["'a very big, massive, huge, enormous gray cloud'", "Redundant adjective stacking diluting precision"],
        ["'sandpipers stitching tiny triangles across the wet marl'", "Precise metaphorical verb creating immediate motion"],
        ["'some weird stuff floating around near the nice water'", "Vague placeholder language offering no visual picture"],
      ],
    },
    check: {
      prompt: "A student wants the salt-flats morning to feel tense and foreboding rather than peaceful as an incoming squall approaches. Which sensory detail fits that exact mood best?",
      choices: [
        "Playful gulls hopped along the sparkling foam like confetti tossed at a summer parade.",
        "The tide channel flattened to pewter gray, and every gull lifted at once—wheeling inland without a single cry as sulfur-cold air rolled off the bay.",
        "A moderately dense atmospheric disturbance approached the coastline with elevated humidity levels.",
      ],
      correct: 1,
    },
    reteach:
      "When descriptive writing falls flat, resist the urge to add more adjectives—instead, upgrade your NOUNS and VERBS first. Circle every vague noun ('thing', 'stuff', 'bird', 'noise', 'water') and substitute the exact object ('cedar piling', 'curlew', 'kettle-whistle', 'brackish channel'). Next, circle weak 'was + intensifier' pairings ('was really loud', 'was very shiny') and trade them for one active sensory verb ('rattled', 'glinted', 'sucked at our heels'). Finally, engage more than sight alone—one exact sound, smell, or tactile sensation matched to the scene's emotional mood outshines ten generic adjectives.",
    transfer: {
      setting: "Place-based feature essay",
      prompt: "A sophomore writing a feature profile of a bustling neighborhood auto-repair garage wants to replace 'The garage was loud, oily, and crowded with busy mechanics working on cars.' Which revision delivers telling, vivid sensory precision?",
      choices: [
        "The auto facility was extremely noisy, very greasy, and quite full of hardworking technicians repairing various vehicles.",
        "The really loud, messy, hectic, chaotic garage smelled totally greasy while lots of workers fixed things fast.",
        "Pneumatic lug wrenches barked under the hydraulic lifts while the sharp bite of brake cleaner mixed with hot axle grease and the radio hummed cumbia from a dented shelf.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which short descriptive passage demonstrates high-school mastery of precise vocabulary, telling details, and mood-aligned sensory language?",
      choices: [
        "At 5:40 a.m., frost stenciled the bus-stop plexiglass in fern-like ridges while diesel exhaust hung white in the sodium streetlamp glow. Across the avenue, the bakery's iron shutter rattled upward, spilling cardamom steam onto the curb.",
        "Early in the freezing cold morning, the bus stop was super icy and looked really neat in the bright yellow light. Across the road, a very nice bakery opened its old metal door and smelled extremely delicious.",
        "At dawn, low-temperature crystalline condensation adhered to transparent shelter panels while vehicular emissions dissipated near a commercial baking establishment.",
      ],
      correct: 0,
      rubric: {
        what: "using precise words, active verbs, telling concrete details, and mood-aligned sensory language to make scenes vivid",
        notYet: "Depends on vague nouns ('thing', 'stuff'), generic intensifiers ('super', 'really'), or redundant strings of adjectives.",
        partly: "Includes occasional vivid images yet mixes sharp details with generic placeholders or mood-clashing descriptions.",
        yes: "Selects exact nouns, active verbs, and multi-sensory telling details consistently calibrated to the narrative's tone and mood.",
      },
    },
  },

  "ccss.ela.w.9-10.3e": {
    materials: "ending-craft diagnostic cards (Earned Reflection / Callback Image / Moralizing Trap / Sudden Fix) and a personal-narrative ending draft",
    stimulus:
      "Personal Narrative Summary & Ending Draft — Translating at the County Permit Counter\n• Story Summary: Throughout the narrative, fifteen-year-old Mateo accompanies his father—an experienced carpenter who speaks rapid Spanish and halting English—to the county office to renew a contractor permit. When an impatient clerk rattles off zoning jargon and pushes back a form stamped 'INCOMPLETE', Mateo freezes at first, embarrassed by the line staring behind them, before steadying himself, asking the clerk to repeat the exact code citation slowly, and translating each requirement line by line with his father's quiet diagrams.\n\nWeak Draft Ending:\n\"And that is why we should all always be brave and respectful to our parents no matter what happens in life! Then the clerk suddenly apologized, gave my dad a free lifetime permit, and everyone in the waiting room stood up and clapped.\"",
    teach:
      "A narrative conclusion resonates when it grows organically out of what the narrator actually experienced, observed, or resolved—showing *how* the moment altered their perspective rather than slapping on a fable moral or a fairy-tale miracle. The weak draft above commits both classic ending errors: it preaches a Hallmark slogan ('And that is why we should all always be brave...') and invents an implausible triumph (a free lifetime permit and a clapping waiting room) that erases the real dignity of the scene. An earned ending stays faithful to the county counter's quiet reality—perhaps returning to Mateo's father checking off the revised box in pencil as Mateo realizes his embarrassment has given way to steady partnership.",
    guided: {
      prompt: "Which revision best replaces the weak ending so it follows directly from and reflects authentically on what happened at the permit counter?",
      choices: [
        "Walking back to the truck with the yellow checklist folded inside Dad's clipboard, I stopped counting stares at Window Three; as his carpenter's pencil circled Tuesday's inspection, I felt less caught between languages than reading the same blueprint.",
        "In conclusion, translating technical paperwork for family members is an important civic responsibility that teaches bilingual teenagers valuable patience, poise, and communication skills they will rely on throughout adulthood.",
        "Suddenly the county director stepped from the back hallway, praised my flawless bilingual phrasing before the entire lobby, and handed my beaming father an approved five-year license with zero inspection fees.",
      ],
      correct: 0,
      hint: "Look for an ending grounded in concrete objects from the story (the checklist, carpenter's pencil) that reveals an honest internal shift without lecturing or inventing miracles.",
    },
    practice: {
      prompt: "Why does the sentence 'And that is why we should all always be brave and respectful to our parents no matter what happens in life!' weaken the closing of this memoir?",
      choices: [
        "It uses too many concrete details about the county permit form and the waiting room.",
        "It replaces the narrator's specific earned insight with a generic moral lecture that tells the reader what to think instead of letting the experience speak.",
        "It leaves the permit application unresolved, which violates all narrative writing conventions.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Evaluate each narrative ending choice by matching it to the conclusion pattern it represents.",
      pairs: [
        ["Returning to the father's carpenter's pencil as the narrator notes a shift from embarrassment to partnership", "Earned reflection anchored in a story callback"],
        ["'The moral of my story is that patience and family love conquer every obstacle.'", "Preachy slogan disconnected from concrete narrative craft"],
        ["'Out of nowhere, the clerk canceled all permit fees forever and everyone applauded.'", "Unrealistic sudden fix that breaks emotional truth"],
        ["Ending cleanly with the narrator calmly noting the clerk's code number while realizing some friction stays unresolved", "Subtle, realistic resolution honoring complexity"],
      ],
    },
    check: {
      prompt: "In a short story where two lifelong friends disagree bitterly over splitting a shared music studio—and do not fully reconcile by the final scene—how can the writer still craft a satisfying W.9-10.3e conclusion?",
      choices: [
        "Force both friends to hug suddenly on the very last line so the story closes cheerfully regardless of their unresolved dispute.",
        "Cut the narrative off abruptly in the middle of an unrelated hallway conversation without referencing the shared studio again.",
        "Close on a grounded gesture—leaving the spare key beside the mixing board—paired with quiet reflection on both loss and independence.",
      ],
      correct: 2,
    },
    reteach:
      "When an ending feels preachy or tacked on, cross out any line that begins with 'And that is why...', 'I learned that everyone should...', or 'In conclusion'. Look back at paragraphs one and two for a concrete object, sound, or gesture you introduced earlier (a clipboard, a brass tool, an unlatched case). Bring that detail back in the final beat and ask: *What looks, sounds, or feels subtly different to the narrator now compared to the opening?* Let that quiet contrast carry the reflection—readers trust an insight they watch the narrator earn.",
    transfer: {
      setting: "College-readiness personal essay",
      prompt: "A tenth-grader drafting a personal narrative about restoring a rusted neighborhood bicycle that still squeaks slightly in third gear wants an authentic closing. Which final sentence grows organically from the experience?",
      choices: [
        "Coasting down Elm Street at dusk, I listened to the faint click in third gear—no longer a flaw to hide, just proof that patience and grease can carry an imperfect frame farther than waiting for a brand-new start.",
        "Therefore, every young person should learn mechanical maintenance because recycling old bicycles saves money and helps the environment.",
        "The next morning a local bike shop owner noticed my repair work, handed me a brand-new carbon racing frame for free, and invited me to compete in Europe.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which concluding passage for a memoir about spending a first summer working on a grandmother's orchard crew demonstrates an earned, reflective narrative ending?",
      choices: [
        "In summary, summer orchard work is exhausting yet deeply rewarding, and I am truly grateful I learned the timeless lesson that hard physical labor builds strong character for everyone.",
        "That final Friday, my shoulders still ached from the canvas strap, yet when Grandma set two bruised peaches on the porch rail, I recognized her quiet measure—not spotless fruit, but showing up steadily before sunrise.",
        "Then an unexpected August rainstorm doubled the orchard's harvest profits overnight, my sore shoulder muscles vanished completely, and neighbors celebrated me as the top picker in the entire county.",
      ],
      correct: 1,
      rubric: {
        what: "crafting a narrative conclusion that follows organically from prior events and reflects meaningfully on what changed or was observed",
        notYet: "Ends abruptly, imposes a clichéd moral slogan, or invents an unearned sudden fix that contradicts the narrative's reality.",
        partly: "Resolves the plot logically yet explains the takeaway too heavily instead of anchoring reflection in concrete narrative details.",
        yes: "Closes seamlessly from the preceding events using grounded imagery and honest reflection that reveals what the experience altered.",
      },
    },
  },

  // =========================================================================
  // PRODUCTION, REVISION & DIGITAL PUBLISHING (3 skills: W.9-10.4–6)
  // =========================================================================

  "ccss.ela.w.9-10.4": {
    materials: "TPA (Task / Purpose / Audience) alignment rubric cards, red/green diagnostic tabs, and a youth arts grant draft",
    stimulus:
      "Assignment Brief & Student Draft — Grant Request to the Harbor Youth Arts Foundation\n• Task: Submit a 400-word funding request for $1,800 to purchase ceramic kiln shelving and lead-free glazes for an after-school neighborhood studio.\n• Purpose: Persuade the foundation's grant committee that the equipment is needed, costed responsibly, and beneficial to local teens.\n• Audience: Five adult arts-foundation trustees reviewing forty competing community applications.\n\nStudent Draft Excerpt:\n\"Ceramics has been my absolute favorite hobby since seventh grade when I sculpted a crooked blue mug for my mom! Ancient Greek pottery also tells historians a lot about Mediterranean trade routes, including red-figure amphorae from Athens. Our studio is really fun and everyone loves hanging out there after seventh period, so we would really appreciate any funds you might be able to spare someday.\"",
    teach:
      "Clear, coherent writing starts with checking whether your development, organization, and style actually perform the job set by the task, purpose, and audience. In the grant excerpt above, every sentence wanders away from the job: the opening memoir about a seventh-grade mug fits a personal essay, the detour into Ancient Greek amphorae belongs in a world-history report, and the closing ('any funds you might be able to spare someday') omits the exact $1,800 budget request, itemized shelving and glaze needs, and teen participation metrics that five busy foundation trustees need in order to approve funding.",
    guided: {
      prompt: "Which diagnosis pinpoints why the student's draft falls short of its assigned task, purpose, and audience?",
      choices: [
        "The draft contains too many budget spreadsheets and intimidating ceramic engineering formulas for arts trustees.",
        "The draft blends personal memoir and ancient-history trivia instead of organizing concrete studio demand, itemized $1,800 equipment costs, and community impact in a focused grant-proposal register.",
        "The draft is too formal and distant because foundation trustees expect exclamation marks and personal childhood memories.",
      ],
      correct: 1,
      hint: "Compare what the trustees actually need to decide on a $1,800 grant against what the current draft spends its words discussing.",
    },
    practice: {
      prompt: "Which opening sentence immediately aligns development, organization, and style with the Harbor Youth Arts Foundation grant brief?",
      choices: [
        "Since seventh grade, clay has taught me how patience turns messy lumps of earth into meaningful personal gifts.",
        "Across three millennia, Mediterranean artisans refined ceramic firing methods to store olive oil and ceremonial wine.",
        "The Westside Youth Ceramics Collective requests $1,800 to replace warped kiln shelves and stock lead-free glazes, expanding weekly after-school studio capacity from 18 to 32 neighborhood teens.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each writing choice to the task-purpose-audience alignment check it passes or misses.",
      pairs: [
        ["Opening a grant brief with the exact funding amount, equipment items, and teen reach", "Development and structure aligned to decision-making trustees"],
        ["Inserting a paragraph on Ancient Greek amphorae into a local studio budget request", "Off-purpose content drift unrelated to the grant criteria"],
        ["Formatting a lab safety briefing as numbered action steps with bold hazard icons", "Organization and style matched to a procedural workshop task"],
        ["Using dense legal statutes inside an invitation flyer for ninth-grade club night", "Register mismatch misaligned with a peer teen audience"],
      ],
    },
    check: {
      prompt: "Suppose the same ceramics student is next asked to write a 300-word feature column for the school newspaper celebrating the studio's spring showcase. How should task, purpose, and audience reshape the piece compared to the grant request?",
      choices: [
        "Shift from an itemized budget pitch to vivid human-interest storytelling—spotlighting student artists, quoting their creative process, and closing with exhibit dates and gallery location for classmates and families.",
        "Submit the exact same itemized $1,800 equipment invoice and trustee cover letter so the newspaper column stays businesslike.",
        "Remove all mention of student artists and write a technical manual on electrical kiln wiring codes.",
      ],
      correct: 0,
    },
    reteach:
      "Before finalizing any draft, run the three-question TPA audit in the top margin: (1) TASK—does my piece deliver the exact genre, scope, and required components asked for? (2) PURPOSE—does every paragraph actually advance what the piece is trying to do (persuade, explain, instruct, reflect), or did interesting side facts hijack the middle? (3) AUDIENCE—what does this specific reader already know, care about, and need to act on? Cut well-written sentences ruthlessly whenever they belong to a different job than the one in front of you.",
    transfer: {
      setting: "Municipal parks public comment",
      prompt: "A tenth-grader writes a public comment letter to the Parks Commission asking them to repair cracked tennis courts at Lincoln Park before summer camps open. Which structural plan best matches task, purpose, and audience?",
      choices: [
        "Write a four-page narrative recounting the history of international tennis championships before briefly mentioning Lincoln Park in the closing sentence.",
        "Open with Lincoln Park's cracked-surface safety risk and summer camp enrollment, propose a phased resurfacing schedule, and request formal agenda review.",
        "Send a brief informal message complaining bluntly that city parks staff ignore neighborhood upkeep and never fix broken recreation courts on schedule.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which draft excerpt demonstrates full alignment of development, organization, and style to its stated task (an internship cover email to a neighborhood architectural studio)?",
      choices: [
        "Architecture is a super fascinating field! Ever since I built wooden block towers at age five, I loved tall downtown skyscrapers, and Gothic cathedrals across medieval France also relied on stone flying buttresses to support high vaulted ceilings.",
        "To Whom It May Concern: Attached please find a twelve-page academic dissertation analyzing post-war modernist zoning ordinances, highway easements, and suburban tax districts across mid-sized American metropolitan areas between 1950 and 1985.",
        "Dear Ms. Lin, As a tenth-grader in CAD II, I am applying for your summer drafting internship. This year I modeled three community-garden shade pavilions in SketchUp and verified load specs with our shop team; two portfolio sheets are attached, and I would welcome an interview.",
      ],
      correct: 2,
      rubric: {
        what: "evaluating and producing clear, coherent writing whose development, organization, and style match task, purpose, and audience",
        notYet: "Includes off-topic digressions, leaves out required task elements, or uses a register mismatched to the intended audience.",
        partly: "Addresses the core task and appropriate register in most sections while keeping a few tangential details or structural gaps.",
        yes: "Aligns content selection, organizational structure, and stylistic register purposefully with the exact task, rhetorical purpose, and reader needs.",
      },
    },
  },

  "ccss.ela.w.9-10.5": {
    materials: "revision-priority triage ladder (Global Purpose/Structure -> Evidence/Counterclaim -> Paragraph Flow -> Line Editing) and a tutoring-center proposal draft",
    stimulus:
      "Second-Draft Proposal — Launching a Student Peer-Tutoring Center\nIntended Audience: Principal Alvarez and Department Chairs evaluating feasibility.\nDraft Summary & Peer Review Notes:\n• Paragraph 1: Tells a warm story about studying algebra with a friend at a coffee shop, but never states a concrete proposal for how the school center would operate.\n• Paragraph 2: Claims 'peer tutoring raises grades across every subject' with zero school data or pilot outcomes, and skips how tutors will be trained or supervised.\n• Paragraph 3: Lists snack preferences for the tutoring room.\n• Surface Notes: Two missing commas and one misspelled word ('seperate' instead of 'separate').",
    teach:
      "Skilled high-school writers separate *revision* (re-seeing what matters most for purpose and audience) from *copyediting* (polishing commas and spelling). Looking at the peer-tutoring draft above, spending twenty minutes fixing two commas and 'seperate' while leaving an absent proposal, unsupported claims, missing supervision details, and a snack paragraph would polish the surface of a broken plan. Effective revision tackles global priorities first—defining an operational model for Principal Alvarez, replacing the snack paragraph with faculty-oversight and training specifics, adding credible achievement evidence, or even trying a completely new opening approach before touching sentence-level mechanics.",
    guided: {
      prompt: "Applying a high-impact revision plan for Principal Alvarez and Department Chairs, which step should the writer prioritize FIRST?",
      choices: [
        "Correct 'seperate' to 'separate' and add the two missing commas, then submit the proposal right away.",
        "Keep the coffee-shop anecdote and snack list unchanged while replacing ordinary verbs with longer thesaurus synonyms.",
        "Restructure the draft globally—replace the snack paragraph and unfocused opener with a concrete operating claim, credible tutoring evidence, and a clear tutor-training and faculty-supervision plan.",
      ],
      correct: 2,
      hint: "Tackle higher-order gaps that determine whether school leaders can say yes (purpose, operational feasibility, evidence) before fixing small surface mechanics.",
    },
    practice: {
      prompt: "When is 'trying a new approach' (rather than tweaking individual sentences) the smartest revision move on this tutoring proposal?",
      choices: [
        "When the narrative-anecdote frame hides staffing, schedule, and oversight answers—making a headed problem-solution proposal far clearer for department chairs.",
        "When only one nonrestrictive comma is missing in the closing paragraph of an otherwise well-organized, evidence-backed administrative proposal.",
        "When a peer reviewer suggests switching the document typeface from twelve-point serif to eleven-point sans-serif before printing final copies.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Rank or categorize each revision action on the peer-tutoring draft as a high-priority global revision or a final-stage surface edit.",
      pairs: [
        ["Adding a section explaining teacher-vetted tutor training and drop-in attendance logs", "High-priority global revision addressing audience concerns"],
        ["Rebuilding the narrative opening into an executive summary of the pilot model", "Strategic new approach improving purpose alignment"],
        ["Replacing the snack list with peer-tutoring pass-rate data from a neighboring high school", "High-priority evidence and development revision"],
        ["Fixing 'seperate' and inserting two commas around a nonrestrictive phrase", "Final-stage copyediting pass after content stabilizes"],
      ],
    },
    check: {
      prompt: "A student receives three peer comments on a history essay draft: (1) 'Your thesis claims railroads unified the West, yet your body paragraphs only describe steamboat canals,' (2) 'Paragraph 4 repeats Paragraph 2's main point,' and (3) 'Missing semicolon on page 3.' Which revision sequence shows the strongest judgment?",
      choices: [
        "Fix the semicolon first, then reformat page margins, and leave the thesis-body mismatch untouched so the word count stays high.",
        "Resolve the thesis-body mismatch first, consolidate the redundant paragraphs second, and complete semicolon copyediting last once every paragraph is in final position.",
        "Delete the thesis completely so the essay has no claim to contradict the body paragraphs.",
      ],
      correct: 1,
    },
    reteach:
      "Never polish sentences you may need to cut! Follow the inverted-pyramid revision protocol on every serious high-school draft: Tier 1 (Purpose & Audience Fit)—does the draft answer the reader's biggest doubts, or do I need a fresh organizational approach? Tier 2 (Evidence & Reasoning)—where are unsupported assertions, missing counterarguments, or filler paragraphs? Tier 3 (Cohesion & Clarity)—do transitions and paragraph order carry the logic smoothly? Tier 4 (Copyediting)—ONLY after Tiers 1–3 hold firm, proofread commas, semicolons, citations, and spelling.",
    transfer: {
      setting: "Science fair research report",
      prompt: "Two days before a regional science fair, a student's adviser flags that the Discussion section merely repeats raw temperature numbers without explaining *why* Trial 3 diverged from the hypothesis—while also circling two minor hyphen typos. Which revision choice addresses what matters most?",
      choices: [
        "Spend the evening fixing the two hyphens and decorating the cover page border while keeping the Discussion unchanged.",
        "Delete Trial 3's raw data table completely so the Discussion does not have to explain an unexpected result.",
        "Prioritize rewriting the Discussion to analyze experimental variables behind Trial 3's divergence and note follow-up test designs, then resolve the two hyphen edits during a brief final proofread.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which revision log best illustrates purposeful planning, global revision, willingness to try a new approach, and disciplined late-stage editing?",
      choices: [
        "Pass 1: Replaced the coffee-shop opener with a headed pilot proposal covering supervision and room scheduling. Pass 2: Cut snacks and added neighboring-school pass-rate data. Pass 3: Tightened transitions, then fixed 'seperate' and paired commas.",
        "Pass 1: Corrected 'seperate' and inserted two commas around a modifying phrase. Pass 2: Ran automated spell-check across all three paragraphs. Pass 3: Upgraded 'good' to 'beneficial' while keeping the coffee-shop story and snack list intact.",
        "Pass 1: Added vivid sensory adjectives to the opening coffee-shop story. Pass 2: Expanded the snack preferences list with beverage options. Pass 3: Adjusted page margins and line spacing so the proposal filled two clean sheets without changing evidence.",
      ],
      correct: 0,
      rubric: {
        what: "planning and executing high-impact revisions—prioritizing purpose, audience, structure, or a new approach before surface editing",
        notYet: "Limits revision to fixing spelling or swapping isolated words while leaving major structural, evidence, or audience gaps unresolved.",
        partly: "Identifies a major weakness and revises one section substantially, yet misses an equally critical organizational or audience gap.",
        yes: "Triage-plans revision systematically—resolving global purpose, audience, structure, and evidence gaps (trying a new approach when warranted) before final copyediting.",
      },
    },
  },

  "ccss.ela.w.9-10.6": {
    materials: "digital-layout wireframe cards (Anchor Links / Scannable Headings / Alt Text / Version Log) and a civic web-guide draft",
    stimulus:
      "Student Digital Civic Guide Draft — 'Youth Pre-Registration & School Board Meetings'\nCurrent Plain-Text Web Upload:\n\"Welcome to our webpage! To read the county voter pre-registration rules, go to https://www.county-elections.gov/forms/2026/youth_prereg_packet_v4_final.pdf and click here for the school board calendar and click here for public-comment speaker signup. Below is a 1,400-word unbroken paragraph covering eligibility ages, required ID documents, meeting dates, speaking time limits, and how to submit written testimony. [Image uploaded: IMG_4821.jpg with no caption or alt text.] Last edited: sometime last year.\"",
    teach:
      "Publishing writing digitally means exploiting what the web does uniquely well—flexible navigation, meaningful hyperlinking, accessible visual framing, and transparent live updates—rather than pasting a static print essay onto a screen. The uploaded civic guide wastes every digital affordance: raw URLs and vague 'click here' links confuse both sighted scanners and screen-reader users, a 1,400-word wall of text buries urgent deadlines, an unlabeled 'IMG_4821.jpg' locks out non-visual readers, and 'sometime last year' leaves civic voters unsure whether deadlines are still current. Upgrading it with descriptive anchor text, an in-page jump menu, clean modular sections, concise alt text, and a dated changelog turns static prose into a living public tool.",
    guided: {
      prompt: "Which hyperlink revision best replaces the raw URL and repeated 'click here' phrases for both sighted readers and screen-reader accessibility?",
      choices: [
        "Use descriptive anchor text naming each destination—such as 'County Youth Voter Pre-Registration Packet (PDF)', '2026 School Board Meeting Calendar', and 'Public-Comment Speaker Registration Form'.",
        "Keep 'click here' on every link and highlight each phrase in flashing neon yellow so visitors spot them easily.",
        "Paste all three full sixty-character web addresses side by side in bold uppercase inside the opening sentence.",
      ],
      correct: 0,
      hint: "Descriptive anchor text tells a reader—including someone tabbing link-to-link via screen reader or switch—exactly where each link leads before activating it.",
    },
    practice: {
      prompt: "How should the team restructure the 1,400-word unbroken paragraph so busy high-school students and families can jump straight to what they need on phones or laptops?",
      choices: [
        "Split the 1,400 words into two 700-word blocks separated only by a decorative horizontal line.",
        "Add a top jump-link table of contents ('Eligibility', 'Documents Needed', 'Board Meeting Dates', 'How to Submit Testimony') linked to concise modular sections with clear subheadings and bulleted checklists.",
        "Convert the entire 1,400-word text into a single unsearchable JPEG screenshot so formatting never shifts on mobile screens.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each digital publishing improvement to the exact user need or technology capability it leverages.",
      pairs: [
        ["Descriptive link labels ('Download 2026 Youth Pre-Registration Form')", "Supports scanability and screen-reader navigation cleanly"],
        ["In-page anchor menu linking directly to four topic headings", "Lets readers move non-linearly to the exact section they need"],
        ["Concise alt text describing a flowchart of speaker-signup steps", "Ensures visual diagrams remain accessible to non-visual readers"],
        ["Dated 'Updated Oct. 2026: Added November board budget hearing date' note", "Exploits digital publishing's capacity for transparent live updates"],
      ],
    },
    check: {
      prompt: "Two weeks after publishing the digital guide, the county board moves its public-comment deadline from 48 hours to 24 hours before each meeting. Which update practice models responsible W.9-10.6 publishing?",
      choices: [
        "Leave the outdated 48-hour rule online until next school year so the original published text stays untouched.",
        "Silently delete the entire speaker-signup section without telling returning visitors why it vanished.",
        "Update the deadline directly in the 'How to Submit Testimony' module, verify the embedded registration link still works, and add a brief dated changelog note at the top or footer.",
      ],
      correct: 2,
    },
    reteach:
      "Treat digital publishing as interactive information design rather than putting ink on glass. Run a five-part web-readiness check before hitting publish: (1) Links—does every link use meaningful anchor text naming its exact destination (zero bare URLs, zero 'click here')? (2) Navigation—can a reader jump directly to subtopics through headings, anchor menus, or expandable panels? (3) Visuals—does every chart or photo carry accurate alt text and a clear caption? (4) Formatting—is key text real selectable HTML/text rather than locked inside flat images? (5) Maintenance—does the page display a visible 'Last updated' date and brief revision note when facts change?",
    transfer: {
      setting: "Shared STEM lab wiki",
      prompt: "A biology class co-authors an online watershed-monitoring wiki that receives new nitrate readings every month. Which publishing workflow best leverages digital collaboration and dynamic display?",
      choices: [
        "Maintain a structured wiki with monthly jump-linked data tables, embedded source links to EPA testing thresholds, alt-text-captioned site maps, and a contributor revision log noting each month's sampling date.",
        "Upload twelve separate untitled PDF scans named 'scan1.pdf' through 'scan12.pdf' with no index or summary.",
        "Paste all twelve months of raw numbers into one long unheaded blog post titled 'Science Stuff' without dates or links.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which digital-publishing plan for a school club's online Career & Internship Handbook best demonstrates W.9-10.6 mastery?",
      choices: [
        "Upload a single scanned image of a five-page printed packet with bare web addresses typed along the bottom margin, no alt text, and no visible update date.",
        "Publish a modular guide with a jump-link directory (Resumes, Employers, Deadlines), descriptive links to verified portals, alt text on resume diagrams, and a quarterly changelog.",
        "Post a single 2,000-word continuous essay explaining why teen internships build career skills, linked only to one external homepage labeled 'click here' at the end.",
      ],
      correct: 1,
      rubric: {
        what: "using digital tools, meaningful hyperlinks, modular navigation, accessible media descriptions, and update logs to publish and maintain clear online writing",
        notYet: "Pastes unformatted walls of text online with bare URLs, vague 'click here' links, unlabeled visuals, or outdated unchecked facts.",
        partly: "Adds basic headings or working links yet omits descriptive anchor text, accessible alt text, or clear version-update cues.",
        yes: "Leverages digital navigation, descriptive hyperlinks, modular layout, accessible visuals, and transparent update logs so readers navigate and verify living content effortlessly.",
      },
    },
  },

  // =========================================================================
  // RESEARCH, SOURCE INTEGRATION & TEXTUAL EVIDENCE (5 skills: W.9-10.7–9b)
  // =========================================================================

  "ccss.ela.w.9-10.7.sustained": {
    materials: "inquiry-scope slider (Too Broad / Focused / Too Narrow), multi-source synthesis matrix, and a regional-transit research log",
    stimulus:
      "Student Sustained Research Inquiry Log — Regional Passenger Rail & Rural Commuting\n• Initial Question (Week 1): \"What is the history of trains around the world?\"\n• Second Attempt (Week 1 Afternoon): \"How many blue passenger seats were installed on Train #407 in Boone County on May 3, 1962?\"\n• Emerging Finding (Week 2): State Department of Transportation records show regional commuter rail ridership fell after 1968 highway construction, yet three neighboring counties launched successful state-backed feeder bus-to-rail corridors in 2019—raising questions about startup funding and winter reliability.\n• Week 3 Outline Problem: Draft currently devotes Paragraph 1 entirely to Source A, Paragraph 2 entirely to Source B, and Paragraph 3 entirely to Source C without ever putting the sources in conversation.",
    teach:
      "Sustained high-school research is an iterative loop—not a straight line from a frozen topic to three isolated book reports. Look at the inquiry log above: Week 1's opening question ('trains around the world') is far too broad for a focused investigation, while the second attempt ('blue passenger seats on May 3, 1962') narrows into a single trivia fact with no room for analysis. Week 2's emerging evidence points toward a strong, researchable question—such as evaluating how midwestern counties pair feeder buses with regional rail to restore commuter access despite winter maintenance and startup-cost hurdles. In Week 3, true synthesis means reorganizing paragraphs around shared themes (funding models, ridership trade-offs, weather reliability) where Sources A, B, and C corroborate or complicate one another.",
    guided: {
      prompt: "Using Week 2's emerging findings, which reshaped research question strikes the right sustained-inquiry focus—neither overly broad nor dead-end narrow?",
      choices: [
        "How have steam, diesel, and electric passenger locomotives transformed commerce across every continent since 1830?",
        "How effectively have state-backed feeder buses restored midwestern rural rail ridership since 2019, and what funding or winter barriers remain?",
        "What exact shade of blue vinyl seat upholstery did railroad mechanics install on Train #407 in Boone County in May 1962?",
      ],
      correct: 1,
      hint: "A sustained research question anchors a manageable place, time window, and analytical tension ('how effectively... and what barriers remain?') informed by your initial sources.",
    },
    practice: {
      prompt: "How should the student fix the Week 3 outline problem where Paragraph 1 summarizes Source A, Paragraph 2 summarizes Source B, and Paragraph 3 summarizes Source C separately?",
      choices: [
        "Add a fourth standalone paragraph summarizing Source D on its own so the report presents a wider bibliography of individual sources.",
        "Remove Sources B and C completely so the entire essay follows Source A's sequence smoothly without juggling conflicting statistics.",
        "Reorganize sections by analytical theme—Ridership Recovery, Operating Costs, and Winter Reliability—putting Sources A, B, and C in conversation.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each mid-project research adjustment by how it reshapes or synthesizes a sustained inquiry.",
      pairs: [
        ["Narrowing 'trains worldwide' to 'post-2019 midwestern county feeder-bus-to-rail corridors'", "Narrowing an overly broad topic into an investigable question"],
        ["Widening 'seat counts on one 1962 train' to 'post-1968 commuter ridership shifts across four rural counties'", "Broadening a dead-end trivia query into a meaningful inquiry"],
        ["Adding a sub-question on winter snow delays after two transit audits flag January cancellations", "Adjusting inquiry direction in response to new source evidence"],
        ["Pairing DOT ridership statistics with rural mayor interviews under one thematic heading", "Synthesizing multiple sources around a shared analytical point"],
      ],
    },
    check: {
      prompt: "Midway through researching how local school districts finance electric school buses, a ninth-grader discovers only one short news clipping on their own town's single pilot bus, leaving too little evidence for a multi-source report. Which adjustment demonstrates skilled W.9-10.7 inquiry control?",
      choices: [
        "Broaden slightly to compare electric-bus financing, charging setups, and winter range across four comparable districts statewide while keeping the local pilot as a case study.",
        "Keep the original single-bus scope and fill the remaining body paragraphs with personal speculation about how electric motors and school budgets probably operate.",
        "Narrow the research question even further to locate the exact vendor purchase invoice number and paint color code of the single town pilot bus.",
      ],
      correct: 0,
    },
    reteach:
      "Treat your research question as a living hypothesis that evolves through three checkpoints. Checkpoint 1 (Scope): if your search returns ten million hits, narrow by region, decade, policy mechanism, or comparison group; if it returns one isolated fact, broaden to the surrounding pattern or comparable cases. Checkpoint 2 (Gap Pivot): after reading your first three authoritative sources, list one unexpected complication they revealed and fold it directly into a revised sub-question. Checkpoint 3 (Synthesis Grid): build a table with themes across the rows and sources across the columns—then draft by ROW (theme), never by COLUMN (one source per paragraph).",
    transfer: {
      setting: "AP Environmental Science project",
      prompt: "A student researching 'ocean plastic pollution' realizes the topic is unmanageably huge, yet their backup question ('how many plastic forks washed onto Cove Beach on July 4?') yields only one volunteer tally. Which inquiry revision creates a strong sustained project?",
      choices: [
        "Keep 'ocean plastic pollution' unchanged and write two brief encyclopedia sentences summarizing plastic debris in every major ocean basin worldwide.",
        "Refocus on how municipal storm-drain trash traps across three coastal watersheds curb estuary plastic, synthesizing city audit logs, marine counts, and upkeep costs.",
        "Switch entirely to counting how many disposable plastic forks the school cafeteria ordered during last Tuesday's lunch shift and charting that single total.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which short research-report excerpt demonstrates true multi-source synthesis around a focused inquiry rather than one-source-at-a-time summary?",
      choices: [
        "First, the State DOT report discusses rural bus funding and regional ridership totals from 2019 to 2024. Next, Professor Malik's operations study covers winter ice challenges on rural lines. Finally, Mayor Ortiz's testimony describes local county budgets.",
        "Passenger trains have carried travelers across North America since the nineteenth century, and regional transit buses also transport rural workers and students to jobs, clinics, and high schools across many counties every weekday morning.",
        "While State DOT logs show feeder shuttles lifted rural rail boardings 28 percent across three counties since 2019, Professor Malik's winter audit and Mayor Ortiz's budget testimony warn that unheated shelters and January ice delays erode gains without steady upkeep grants.",
      ],
      correct: 2,
      rubric: {
        what: "formulating and refining a focused research inquiry as evidence emerges and synthesizing multiple sources thematically",
        notYet: "Keeps an unmanageably broad or trivial dead-end question and summarizes one source per paragraph without connecting findings.",
        partly: "Narrows the research question sensibly yet still groups paragraphs mostly source-by-source with only brief cross-references.",
        yes: "Adjusts inquiry scope responsively as new sources reveal gaps and synthesizes corroborating and contrasting sources cleanly around shared analytical themes.",
      },
    },
  },

  "ccss.ela.w.9-10.8": {
    materials: "advanced-search operator guide (quotes, site:, minus, date filter), source-vetting rubric, paraphrase-vs-patchwriting cards, and a songbird-migration packet",
    stimulus:
      "Student Research Packet — Urban 'Lights-Out' Programs & Migratory Songbirds\n• Original Source Passage (Audubon Ornithology Report, Dr. Maya Chen, 2024, p. 19): \"Nocturnal migratory songbirds orient using starfields and Earth's magnetic cues; illuminated glass office towers disorient low-flying flocks during overcast nights, causing fatal window collisions that drop by roughly 60 percent when buildings dim non-essential exterior lights between 11 p.m. and 6 a.m.\"\n• Student Paraphrase Attempt A: \"Nocturnal migratory songbirds navigate using starfields and Earth's magnetic signals; lit-up glass office buildings disorient low-flying birds on cloudy nights, leading to deadly window strikes that fall by about 60 percent when towers dim unnecessary outside lighting from 11 p.m. to 6 a.m.\"\n• Source Candidate List: (1) Peer-reviewed ornithology study in *Ecological Applications* (2024); (2) Anonymous blog post selling frosted window decals claiming 'cities hate wildlife'; (3) Municipal Building Department 2025 compliance report (`.gov`).",
    teach:
      "Responsible high-school research integrates four connected habits: precision searching, critical source vetting, selective integration, and plagiarism-free attribution. First, advanced search operators—exact phrases (`\"lights out\"`), domain filters (`site:.gov` or `site:.edu`), and exclusions (`-hotel`)—surface authoritative studies like Sources 1 and 3 over commercial blogs like Source 2. Second, notice why Student Paraphrase Attempt A still counts as *patchwriting plagiarism*: even though it swaps a few synonyms ('orient' → 'navigate', 'overcast' → 'cloudy') and drops a citation, it copies Dr. Chen's exact sentence architecture and clause order without credit. Genuine paraphrasing recasts the core mechanism in original syntax AND cites Dr. Chen transparently.",
    guided: {
      prompt: "Which search query most effectively uses advanced search operators to locate authoritative municipal or academic data on city lights-out bird programs while filtering out unrelated hotel or tourism pages?",
      choices: [
        "birds windows buildings city lights night hotels tourism",
        "why are downtown office skyscrapers so bright at night blog",
        "\"lights out\" \"migratory birds\" (site:.gov OR site:.edu) -hotel -tourism",
      ],
      correct: 2,
      hint: "Combine exact quotation marks for multi-word concepts, domain limits (`site:.gov` / `site:.edu`) for authoritative outlets, and minus signs to exclude off-topic commercial results.",
    },
    practice: {
      prompt: "Why does Student Paraphrase Attempt A fail academic integrity standards even though several individual words were swapped for synonyms?",
      choices: [
        "It retains the source's sentence structure and clause sequence almost identically (patchwriting) and omits an in-text citation crediting Dr. Chen.",
        "It summarizes an ornithology report accurately in fewer than fifty words without copying every single letter.",
        "It mentions the exact 60 percent collision reduction figure instead of rounding to a vague estimate.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each research or integration move from the migratory-bird packet by the W.9-10.8 standard it fulfills or violates.",
      pairs: [
        ["Prioritizing the peer-reviewed journal and `.gov` compliance report over the decal vendor's blog", "Assessing source authority, relevance, and commercial bias"],
        ["Swapping three adjectives in Dr. Chen's sentence while keeping her exact clause structure and omitting a citation", "Patchwriting plagiarism failing attribution rules"],
        ["Restating the 60% drop in original syntax while quoting only 'magnetic cues' and citing (Chen 19)", "Selective integration with authentic paraphrase and standard citation"],
        ["Pasting a twelve-line unintroduced block quote covering Dr. Chen's entire biography and methods", "Unselective quote-dumping disrupting essay flow"],
      ],
    },
    check: {
      prompt: "Which integration of Dr. Chen's 2024 finding (page 19) avoids plagiarism, maintains smooth essay flow, and follows standard MLA citation format?",
      choices: [
        "\"Nocturnal migratory songbirds orient using starfields and Earth's magnetic cues; illuminated glass office towers disorient low-flying flocks during overcast nights, causing fatal window collisions that drop by roughly 60 percent when buildings dim non-essential exterior lights between 11 p.m. and 6 a.m.\"",
        "Because overcast skies pull nocturnal songbirds closer to lit glass facades that disrupt their celestial and magnetic navigation, turning off non-essential tower lights overnight—between 11 p.m. and 6 a.m.—cuts deadly building collisions by nearly 60 percent (Chen 19).",
        "Dr. Chen says birds navigate using starfields and magnetic cues, and illuminated glass towers disorient low-flying flocks during overcast nights, causing window collisions that drop 60 percent when lights dim.",
      ],
      correct: 1,
    },
    reteach:
      "Prevent accidental plagiarism with the 'Close-the-Tab Paraphrase Routine'. Read a short authoritative passage until you grasp its logic, then close or cover the source before writing the idea in your own sentence structure—starting from a different clause angle than the original author used. Reopen the source to verify numerical accuracy, enclose any distinctive retained phrasing of three or more words inside quotation marks, and attach a standard in-text citation matching your Works Cited or References list immediately—even for paraphrases and statistics, never just direct quotes.",
    transfer: {
      setting: "History capstone source check",
      prompt: "A tenth-grader researching the 1930s Civilian Conservation Corps finds three web results: a National Park Service archival brief with primary payroll records, a commercial outdoor-gear store blog repeating unsourced anecdotes, and a university historian's journal article. How should the writer use these sources?",
      choices: [
        "Rely primarily on the commercial outdoor-gear blog because its casual storytelling tone is easiest to quote without formatting formal citations.",
        "Copy the university historian's opening paragraph verbatim without quotation marks or citations because historical payroll statistics count as public facts.",
        "Draw verified payroll data from the National Park Service archive and university journal, discard the commercial blog, and cite every borrowed fact or paraphrase.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which draft excerpt best demonstrates authoritative source selection, selective integration that preserves prose flow, authentic paraphrasing, and accurate citation?",
      choices: [
        "Municipal compliance audits confirm that voluntary lights-out pledges cut collision fatalities dramatically only when downtown property managers join consistently; in one 2025 city review, buildings dimming decorative facade floodlights after 11 p.m. recorded 58 percent fewer dawn bird strikes during peak spring migration (Department of Buildings 14), corroborating ornithological evidence that artificial glare overrides birds' nocturnal navigation cues (Chen 19).",
        "According to a random blog selling frosted decals, cities completely hate wildlife and refuse to turn off lights. Also, nocturnal migratory songbirds orient using starfields and Earth's magnetic cues; illuminated glass office towers disorient low-flying flocks during overcast nights, causing fatal window collisions.",
        "Here is a quote: \"Nocturnal migratory songbirds orient using starfields and Earth's magnetic cues.\" That proves birds fly at night. Here is another quote from a website I found online about office buildings.",
      ],
      correct: 0,
      rubric: {
        what: "gathering authoritative sources via targeted searches, evaluating usefulness, integrating evidence selectively without plagiarism, and citing in standard format",
        notYet: "Relies on unvetted or biased sites, dumps unintegrated quotes, patchwrites source phrasing, or omits standard citations.",
        partly: "Selects mostly trustworthy sources and cites direct quotes yet drops citations on paraphrases or leans too closely on original sentence structures.",
        yes: "Uses advanced search and credibility vetting consistently, weaves authentic paraphrases and selective quotations smoothly into prose, and credits every source in standard format.",
      },
    },
  },

  "ccss.ela.w.9-10.9": {
    materials: "claim-evidence-unpacking frame cards (Quote Integration / Analytical Warrant / Inference Check) and paired 1898 waterworks excerpts",
    stimulus:
      "Paired Informational Excerpts — 1898 Municipal Waterworks Debate\n• Text A (1898 Editorial, *Riverdale Daily Chronicle*): \"Private water franchises treat clean mains as a dividend engine rather than a civic safeguard; while hilltop mansions draw clear pressure all July, tenement hydrants along Foundry Row run rust-brown whenever fire brigades tap the line.\"\n• Text B (Modern Urban Historian Clara Benton, 2022): \"City buyouts of private water companies in the late 1890s succeeded less from anti-business ideology than from coalitions uniting public-health physicians, fire insurers alarmed by low hydrant pressure, and working-class residents demanding equitable service.\"\n\nStudent Draft Paragraph (Needs Evidence Revision):\n\"In 1898, people in Riverdale were really upset about private water companies. 'Private water franchises treat clean mains as a dividend engine rather than a civic safeguard.' This quote shows they were mad. Historian Clara Benton also proves that everyone in 1898 wanted to outlaw private businesses completely.\"",
    teach:
      "Drawing textual evidence into analytical writing requires three disciplined moves: *selecting* exact phrasing that earns its keep, *embedding* it syntactically into your own prose rather than dropping a standalone 'island quote', and *unpacking* how the text's specific words justify your interpretation without twisting the source's meaning. In the student draft above, the quotation from Text A floats detached followed by a circular caption ('This quote shows they were mad'), and the final sentence misreads Text B directly—Benton explicitly argues that buyouts stemmed from practical health and fire-safety coalitions *rather than* anti-business ideology.",
    guided: {
      prompt: "Which revision cleanly embeds Text A's concrete details and unpacks *how* the editorial builds its case for municipal water ownership?",
      choices: [
        "By contrasting 'hilltop mansions' enjoying steady summer flow with 'Foundry Row' hydrants running 'rust-brown,' the 1898 editorial frames private water ownership as an unequal hazard that compromises both public sanitation and firefighting safety.",
        "The editorial says 'tenement hydrants along Foundry Row run rust-brown.' This interesting quotation proves my point that water mattered back then.",
        "Text A proves that hilltop mansion owners built their own private fire brigades in 1898 so they would not have to share water with Foundry Row.",
      ],
      correct: 0,
      hint: "Choose the revision that weaves brief, exact phrases into a single analytical sentence and explains *what* that contrast demonstrates without inventing unsupported facts.",
    },
    practice: {
      prompt: "Why does the student draft's final sentence ('Historian Clara Benton also proves that everyone in 1898 wanted to outlaw private businesses completely') fail W.9-10.9 textual-evidence standards?",
      choices: [
        "It summarizes Benton's idea instead of copying her entire sentence inside quotation marks.",
        "It contradicts Text B directly, which states that municipal buyouts grew out of practical health, insurance, and equity coalitions rather than sweeping anti-business ideology.",
        "It mentions a secondary historical commentator in the same paragraph as an 1898 primary newspaper source.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each student evidence move from a text-analysis workshop by the analytical strength or error it exhibits.",
      pairs: [
        ["Weaving 'dividend engine' vs. 'civic safeguard' into a sentence unpacking profit-versus-public-safety tension", "Embedded phrasing paired with focused analytical warrant"],
        ["Dropping a full quoted sentence on its own line followed only by 'This quote shows the problem'", "Unanchored island quote with circular commentary"],
        ["Citing Benton to show fire insurers joined physicians and residents in backing public water mains", "Accurate textual inference faithful to the source's scope"],
        ["Claiming Text B proves nineteenth-century cities outlawed all private enterprise", "Distorted over-inference contradicted by the cited text"],
      ],
    },
    check: {
      prompt: "How can a writer put Text A and Text B to work *together* inside one analytical sentence supporting the claim that municipal buyouts appealed across social classes?",
      choices: [
        "Text A describes clear hilltop mains and rusty Foundry Row hydrants in 1898, and Text B is a modern history essay published in 2022.",
        "Clara Benton disagrees sharply with the 1898 editorial because she focuses on public-health physicians while the editorial never mentions doctors.",
        "Text A's warning that Foundry Row hydrants 'run rust-brown whenever fire brigades tap the line' illustrates the dual health and fire crisis Benton notes united doctors, insurers, and workers.",
      ],
      correct: 2,
    },
    reteach:
      "Check every analytical paragraph with the 'WEAVE → UNPACK → VERIFY' rule. First, WEAVE: trim quotations to the sharpest four-to-ten words and anchor them grammatically inside your own sentence rather than dropping standalone quote islands. Second, UNPACK: follow every piece of evidence with analysis naming *how* a specific image, contrast, or causal link proves your claim—never settle for 'This quote proves my point.' Third, VERIFY: reread the original source sentence beside your claim to make certain you haven't stretched a nuanced point ('less from anti-business ideology') into an exaggerated claim the text never makes.",
    transfer: {
      setting: "Literary character-analysis essay",
      prompt: "Analyzing a novel passage where a nervous witness 'folded the subpoena into quarters until its creases turned white, yet answered each question in a flat, measured tone,' which analytical sentence makes the textual evidence do real interpretive work?",
      choices: [
        "Although the witness projects composure through a 'flat, measured tone,' her repetitive folding of the subpoena 'until its creases turned white' betrays quiet physical tension beneath her controlled testimony.",
        "\"Folded the subpoena into quarters until its creases turned white.\" This line shows that the witness held paper during the courtroom scene.",
        "The passage proves the witness was furious at the judge and planned to tear up the subpoena in front of the jury.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which short analytical paragraph draws textual evidence cleanly from both Text A and Text B to support an accurate, well-unpacked claim?",
      choices: [
        "In 1898, residents in Riverdale were extremely frustrated with private water companies. 'Private water franchises treat clean mains as a dividend engine.' Also, Clara Benton wrote about coalitions in 2022. Both excerpts prove that nobody supported private businesses anywhere in the 1890s.",
        "Late-nineteenth-century reformers won water buyouts by exposing tangible civic hazards rather than preaching ideology. Contrasting clear flow in 'hilltop mansions' with 'rust-brown' Foundry Row fire hydrants, the 1898 editorial highlights the exact sanitation and fire dangers Benton notes united physicians, insurers, and working families.",
        "The 1898 newspaper editorial uses dramatic expressions like 'civic safeguard' and 'Foundry Row,' which are memorable historical words. Clara Benton also mentions city buyouts of private water companies in her 2022 essay, reminding modern readers that clean municipal water is essential.",
      ],
      correct: 1,
      rubric: {
        what: "selecting, embedding, and unpacking accurate textual evidence from literary or informational texts to substantiate analytical claims",
        notYet: "Drops unanchored quotes with circular commentary ('this quote shows') or distorts what the source text actually says.",
        partly: "Selects accurate quotations and explains their general meaning yet leaves quotes loosely attached or overlooks key textual nuances.",
        yes: "Embeds concise, high-value textual evidence seamlessly, unpacks how specific wording supports the claim, and keeps every inference faithful to the text.",
      },
    },
  },

  "ccss.ela.w.9-10.9a": {
    materials: "source-vs-transformation comparison grid (Perspective / Setting / Imagery / Theme), literary-evidence highlighters, and paired Icarus excerpts",
    stimulus:
      "Paired Literary Texts — Classical Source & Contemporary Transformation\n• Source Summary (Ovid, *Metamorphoses*, Book VIII — Daedalus and Icarus): Master craftsman Daedalus fashions wings of feathers and wax to escape Crete, warning his son Icarus to keep a middle course between sea spray and sun. Exhilarated by flight, young Icarus soars too high, melting the wax and plunging into the sea while a grieving Daedalus watches helplessly from the middle air.\n• Contemporary Poem Excerpt — 'Wax and Steel' (Nadia Osei, 2023):\n  \"My master warns of hubris, tracing safe middle beams across the blueprint,\n   never mentioning that his own locked tower was what forced me toward the glass.\n   I do not climb to rival any sun; I climb because the lower floor smells of stale varnish\n   and every cautious margin he draws leaves my draft bench half an inch from the wall.\"",
    teach:
      "Writing about a literary transformation (applying RL.9-10.9 inside literary analysis) means moving beyond spot-the-difference lists ('Ovid has wings; Osei has blueprints') to interpret *why* the later author altered specific elements and *what new meaning* those shifts generate. Compare the two texts above: Ovid tells the tale through an external narrator focused on a father's warning and a boy's reckless thrill, making hubris the moral warning. Nadia Osei shifts directly into first-person perspective inside the apprentice's voice, relocates feathers and wax into an architect's 'blueprint' and 'locked tower,' and reframes the upward climb—not as foolish pride ('rival any sun'), but as resistance against suffocating control ('cautious margin' leaving no room to create).",
    guided: {
      prompt: "Which interpretive claim best explains how Nadia Osei transforms Ovid's Icarus myth rather than merely listing surface differences?",
      choices: [
        "Ovid's myth takes place in ancient Crete with real bird feathers, whereas Nadia Osei's poem takes place inside a modern architecture studio with varnish and blueprints.",
        "By shifting from Ovid's external moral cautionary tale into the apprentice's first-person voice, Osei recasts Icarus's upward climb from reckless hubris into a deliberate struggle against a mentor's stifling control.",
        "Osei agrees entirely with Ovid that young apprentices ruin good projects whenever they refuse to follow older teachers' exact margins.",
      ],
      correct: 1,
      hint: "Strong literary-transformation claims connect a concrete craft shift (point of view, metaphor, or motive) directly to the new thematic meaning it creates.",
    },
    practice: {
      prompt: "Which paired textual evidence best supports an essay paragraph analyzing how Osei complicates the father/mentor figure from Ovid's myth?",
      choices: [
        "Noting that both texts contain the word 'sun' and that both feature two people working together.",
        "Quoting only Ovid's description of wax melting in sunlight without referencing any lines from 'Wax and Steel'.",
        "Contrasting Ovid's grieving Daedalus warning of a safe middle course with Osei's speaker accusing the master of 'never mentioning that his own locked tower was what forced me toward the glass.'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each analytical observation about 'Wax and Steel' and Ovid's myth to the literary-transformation dimension it examines.",
      pairs: [
        ["Moving from third-person narration focused on Daedalus's grief to the apprentice's defiant 'I'", "Point-of-view shift reclaiming a silenced character's agency"],
        ["Translating Crete's labyrinth and wax wings into a 'locked tower,' 'blueprint,' and 'stale varnish'", "Setting and imagery update anchoring myth in workplace mentorship"],
        ["Refuting 'I do not climb to rival any sun' to challenge classic hubris readings", "Thematic inversion questioning who defines recklessness"],
        ["Echoing 'safe middle beams' directly against Daedalus's 'middle course'", "Deliberate verbal allusion signaling dialogue with the source"],
      ],
    },
    check: {
      prompt: "A ninth-grader writes this draft thesis about a modern short story that reimagines *Romeo and Juliet* from the perspective of Juliet's Nurse: 'Both texts have Juliet and the Nurse, and one is a play from the 1590s while the other is a short story.' Which revision turns it into a genuine W.9-10.9a literary-transformation thesis?",
      choices: [
        "By centering the Nurse's precarious economic dependence on the Capulet household, the modern short story transforms Shakespeare's comic confidante into a tragic worker whose loyalty to Juliet is constrained by survival rather than fickleness.",
        "Shakespeare wrote *Romeo and Juliet* in verse over four hundred years ago, whereas modern authors prefer prose paragraphs with modern names.",
        "The modern short story is better than Shakespeare's play because it uses shorter chapters and avoids old-fashioned Elizabethan vocabulary.",
      ],
      correct: 0,
    },
    reteach:
      "When writing an analysis of how a newer work draws on and transforms an earlier literary source, organize your reasoning around the 'KEEP → CHANGE → MEANING' triangle. First, identify one unmistakable anchor the later author KEEPS (an image like the 'middle course', a character pairing, or a pivotal dilemma) so readers see the deliberate allusion. Second, pinpoint what the later author CHANGES (whose voice speaks, what drives the action, what setting reframes the stakes). Third, prove what NEW MEANING that shift unlocks using tight side-by-side quotations from both works—never stopping at a surface list of differences.",
    transfer: {
      setting: "Comparative literature seminar paper",
      prompt: "A modern novelist retells the Greek myth of Penelope weaving at Ithaca—not as passive fidelity while waiting for Odysseus, but as a shrewd diplomatic strategy stalling power-hungry nobles so she can govern the island's grain stores herself. Which body-paragraph topic sentence frames that transformation analytically?",
      choices: [
        "In both the *Odyssey* and the modern novel, Penelope weaves cloth on a wooden loom inside a palace hall while suitors eat downstairs.",
        "Whereas Homer's loom primarily symbolizes Penelope's patient devotion to an absent king, the modern novelist transforms her daily weaving and unweaving into deliberate statecraft—buying time to manage Ithaca's economy independently.",
        "Ancient Greek myths had very different customs from today, so modern readers enjoy reading novels about strong leaders.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which literary-analysis paragraph best integrates dual-text evidence to interpret how 'Wax and Steel' draws on and transforms Ovid's Icarus myth?",
      choices: [
        "Ovid wrote a famous classical myth about Icarus flying too close to the sun with wax wings built by his father Daedalus. Nadia Osei wrote a modern poem called 'Wax and Steel' about an apprentice architect. Both poems mention the sun and safe middle lines, which proves Osei read Ovid before drafting.",
        "Nadia Osei completely rejects Ovid's classical myth and invents an unrelated workplace monologue with zero ties to Daedalus or Icarus, because modern blueprints, glass towers, and wood varnish belong to twenty-first-century engineering studios rather than ancient Greek feathers and Crete.",
        "While Osei echoes Daedalus's 'middle course' in the master's 'safe middle beams,' she flips Ovid's moral verdict by giving the apprentice the voice. Rather than reckless thrill, her speaker insists, 'I do not climb to rival any sun,' blaming the master's 'locked tower' and 'cautious margin'—recasting youthful risk as a bid for creative room.",
      ],
      correct: 2,
      rubric: {
        what: "writing a text-supported literary analysis explaining how a later work draws on and transforms an earlier source to generate new meaning",
        notYet: "Lists surface similarities or differences between the two texts without interpreting how the transformation alters theme, character, or perspective.",
        partly: "Identifies a meaningful thematic shift in the later work yet cites evidence from only one text or leaves key allusions unexamined.",
        yes: "Builds a nuanced interpretive argument showing how specific shifts in voice, imagery, or plot transform the source text's meaning, supported by paired evidence from both works.",
      },
    },
  },

  "ccss.ela.w.9-10.9b": {
    materials: "argument-evaluation checklist (Claim / Valid Reasoning / Relevant & Sufficient Evidence / Logical Fallacies) and a library-kiosk op-ed excerpt",
    stimulus:
      "Nonfiction Op-Ed Under Critique — 'Replace Neighborhood Branches with 24-Hour Book Kiosks' (Councilman D. Vance, *Metro Dispatch*, 2026)\n(1) \"City taxpayers face a stark choice: either close five aging neighborhood library branches and install automated book-vending kiosks, or watch municipal property taxes spiral out of control by autumn.\" (2) \"Last Tuesday morning at 10:00 a.m., I visited the Cedar Street branch and counted only nine patrons browsing paperback shelves—proving that brick-and-mortar libraries are obsolete relics nobody under forty uses.\" (3) \"Automated kiosks dispense popular novels at one-fifth the heating cost of an older brick building and stay open past midnight for shift workers.\"",
    teach:
      "Writing an evidence-based critique of literary nonfiction (applying RI.9-10.8 inside analytical writing) does NOT mean ranting about whether you personally like libraries—it means testing the author's claims, logical validity, and evidentiary sufficiency fairly sentence by sentence. In Councilman Vance's op-ed, sentence 3 offers one genuinely relevant, reasonable operational point (lower heating costs and late-night pickup access for shift workers). However, sentence 1 commits a *false dilemma* by pretending only two extreme fiscal choices exist while ignoring phased maintenance or regional grants, and sentence 2 commits a *hasty generalization*—treating a single Tuesday-morning headcount of paperback browsers as sufficient proof that no one under forty uses libraries, while omitting after-school study rooms, broadband terminals, and weekend turnout.",
    guided: {
      prompt: "Which critique accurately identifies the reasoning flaw and evidentiary gap in sentence 2 ('Last Tuesday morning at 10:00 a.m., I visited the Cedar Street branch and counted only nine patrons browsing paperback shelves—proving that brick-and-mortar libraries are obsolete relics...')?",
      choices: [
        "Sentence 2 proves conclusively that libraries should shut down because nine patrons is below city building-code minimums.",
        "Sentence 2 commits a personal insult against librarians without citing any visit to a neighborhood branch.",
        "Sentence 2 relies on an unrepresentative single-hour sample during school and work hours—a hasty generalization that ignores after-school teen study traffic, computer access, and full-week circulation data.",
      ],
      correct: 2,
      hint: "Evaluate whether counting nine paperback browsers at 10:00 a.m. on a Tuesday is sufficient, representative evidence for claiming 'nobody under forty' uses libraries.",
    },
    practice: {
      prompt: "How should a fair, evidence-based critique evaluate sentence 1 ('either close five aging neighborhood library branches... or watch municipal property taxes spiral out of control by autumn')?",
      choices: [
        "Identify it as a false dilemma that artificially narrows municipal budgeting to two extreme outcomes while omitting audited budget figures or intermediate options like shared-use leases and energy retrofits.",
        "Accept the binary as valid reasoning because municipal budgets can only ever choose between closing libraries or raising taxes dramatically.",
        "Dismiss the entire op-ed without reading sentence 3 because council members never understand neighborhood needs.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each analytical judgment about Councilman Vance's op-ed to the RI.9-10.8 evaluation criterion it applies.",
      pairs: [
        ["Flagging 'either close five branches or watch taxes spiral' as an artificially narrowed choice", "Identifying fallacious reasoning (false dilemma)"],
        ["Noting that one Tuesday 10:00 a.m. visit cannot prove 'nobody under forty' uses branches", "Assessing insufficient, unrepresentative evidence (hasty generalization)"],
        ["Pointing out that branch heating costs and 24-hour shift-worker pickup are relevant fiscal considerations", "Acknowledging a valid, relevant premise fairly"],
        ["Checking whether Vance supplies any municipal tax-projection data to back 'spiral out of control'", "Testing whether an alarming claim is backed by verifiable support"],
      ],
    },
    check: {
      prompt: "Why does acknowledging the partial merit of sentence 3 (lower heating costs and late-night pickup access) actually make a student's critical essay MORE persuasive?",
      choices: [
        "It adds extra paragraphs to the essay so the student writer avoids having to analyze logical fallacies or missing municipal budget data.",
        "It signals fair-minded analysis—separating a valid cost point from the fallacies and thin data that keep the op-ed from earning closure.",
        "It proves that automated book-vending kiosks serve neighborhood teenagers, retirees, and job seekers far better than staffed branches.",
      ],
      correct: 1,
    },
    reteach:
      "Build every nonfiction argument critique around three objective questions rather than gut agreement or disagreement: (1) DELINEATE—what exact claim and premises does the author put forward? (2) TEST EVIDENCE—are the facts relevant to the claim, verifiable, and sufficient (not a single cherry-picked Tuesday morning)? (3) TEST REASONING—does the conclusion logically follow, or does the author lean on a fallacy like false dilemma ('only two choices'), hasty generalization (one anecdote standing for a whole city), or straw-man distortion? Credit any solid premise honestly, then show precisely where the reasoning stops earning the conclusion.",
    transfer: {
      setting: "Civic speech analysis essay",
      prompt: "A guest speaker argues that high schools should drop all laboratory science classes in favor of online simulations, citing one software vendor's promotional brochure and claiming, 'Either schools switch exclusively to virtual labs or students fall permanently behind the modern economy.' Which critical thesis evaluates the speech rigorously?",
      choices: [
        "The speaker is mistaken about virtual simulations because high school science classes have traditionally used glass beakers and microscopes that students enjoy handling.",
        "The speaker constructs an airtight educational case because commercial technology executives understand modern workforce skills far better than local school boards do.",
        "While simulations can model hazardous reactions safely, the speech does not earn ending physical labs—relying on one vendor's brochure and a false dilemma ignoring hybrid models.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which critique paragraph most effectively evaluates Councilman Vance's op-ed by delineating its claims, testing reasoning validity and evidence sufficiency, and maintaining analytical fairness?",
      choices: [
        "Vance raises one valid point—kiosks cut heating overhead and allow late-night pickups—yet fails to earn branch closures. He sets up a false dilemma ('close five branches' or watch taxes 'spiral') with zero budget figures, and generalizes hastily from nine Tuesday 10:00 a.m. browsers while omitting after-school teen and Wi-Fi use.",
        "Councilman Vance clearly dislikes public reading and wants to ruin neighborhood life across our entire city! Public libraries are cherished community treasures filled with inspiring books, so his insulting op-ed makes zero reasonable arguments and deserves no serious consideration from voters or city council members.",
        "In his 2026 *Metro Dispatch* op-ed, Councilman Vance argues that the municipality should close five aging neighborhood library branches and install automated 24-hour book-vending kiosks instead, pointing out that he counted nine paperback browsers Tuesday morning and noting that small kiosks require lower building heat.",
      ],
      correct: 0,
      rubric: {
        what: "writing a fair, evidence-based critique of nonfiction that delineates claims, evaluates reasoning validity and evidence sufficiency, and identifies fallacies",
        notYet: "Merely summarizes the nonfiction text or argues personal preference for the topic without testing the author's evidence or reasoning.",
        partly: "Identifies one weak claim or missing statistic accurately yet overlooks fallacious reasoning or omits fair recognition of valid premises.",
        yes: "Delineates the argument precisely, tests evidentiary relevance and sufficiency, names logical fallacies accurately with textual citations, and judges fairly whether the conclusion is earned.",
      },
    },
  },
};
